using System.Runtime.InteropServices;
using Interop.UIAutomationClient;

namespace MistLakeOverlay;

/// <summary>
/// Native Windows UI Automation (COM UIA 3.0 via CUIAutomation8Class) composer tracker:
/// - Matches Antigravity's composer node: ControlType.ComboBox (50003) / Edit (50004) ("Message input").
/// - Reads ONLY CurrentControlType, CurrentName (for label hint), and CurrentBoundingRectangle
///   (NEVER reads ValuePattern or user-typed text!).
/// - Caches matched composer element for O(1) <1ms updates; throttles rescans (>= 1200ms).
/// </summary>
internal sealed class UiaComposerTracker : IDisposable
{
    private const int UIA_ControlTypePropertyId = 30003;
    private const int UIA_ComboBoxControlTypeId = 50003;
    private const int UIA_EditControlTypeId = 50004;
    private const int UIA_DocumentControlTypeId = 50030;
    private const int UIA_WindowControlTypeId = 50032;

    private IUIAutomation? _uia;
    private IUIAutomationTreeWalker? _walker;
    private IUIAutomationCondition? _inputCond;
    private IUIAutomationElement? _cachedElem;
    private IntPtr _cachedHwnd;
    private long _lastFullScanMs;
    private Win32Native.RECT _lastWinRect;

    public bool Enabled { get; set; } = true;
    public bool LastHitFromUia { get; private set; }
    public string LastStatus { get; private set; } = "init";

    public UiaComposerTracker()
    {
        try
        {
            _uia = new CUIAutomation8Class();
            InitConditions();
            LastStatus = "uia8-ready";
        }
        catch (Exception ex1)
        {
            try
            {
                _uia = new CUIAutomationClass();
                InitConditions();
                LastStatus = "uia-ready";
            }
            catch (Exception ex2)
            {
                _uia = null;
                _walker = null;
                LastStatus = $"uia-init-fail:{ex1.Message}/{ex2.Message}";
            }
        }
    }

    private void InitConditions()
    {
        if (_uia == null) return;
        _walker = _uia.ControlViewWalker;
        var cCombo = _uia.CreatePropertyCondition(UIA_ControlTypePropertyId, UIA_ComboBoxControlTypeId);
        var cEdit = _uia.CreatePropertyCondition(UIA_ControlTypePropertyId, UIA_EditControlTypeId);
        _inputCond = _uia.CreateOrCondition(cCombo, cEdit);
    }

    public void InvalidateCache()
    {
        if (_cachedElem != null)
        {
            try { Marshal.FinalReleaseComObject(_cachedElem); } catch { }
            _cachedElem = null;
        }
        _cachedHwnd = IntPtr.Zero;
    }

    public bool TryGetComposerRect(IntPtr targetHwnd, Win32Native.RECT winRect, double dpiScale, out Win32Native.RECT composerRect)
    {
        composerRect = default;
        LastHitFromUia = false;

        if (!Enabled || _uia == null || _walker == null || _inputCond == null || targetHwnd == IntPtr.Zero)
            return false;

        bool sizeChanged = Math.Abs(winRect.Width - _lastWinRect.Width) > 4 || Math.Abs(winRect.Height - _lastWinRect.Height) > 4;
        _lastWinRect = winRect;

        // 1. O(1) fast path: read cached composer element directly (<1ms)
        if (_cachedElem != null && _cachedHwnd == targetHwnd && !sizeChanged)
        {
            if (TryReadPlausibleRect(_cachedElem, winRect, dpiScale, out var r))
            {
                composerRect = ExpandToCardIfClose(_cachedElem, r, winRect, dpiScale);
                LastHitFromUia = true;
                LastStatus = "cached-hit";
                return true;
            }
            InvalidateCache();
        }

        // 2. Throttled native COM FindAll(ComboBox | Edit) scan
        long now = Environment.TickCount64;
        if (!sizeChanged && now - _lastFullScanMs < 1200)
            return false;
        _lastFullScanMs = now;

        IUIAutomationElement? root = null;
        IUIAutomationElementArray? items = null;
        try
        {
            root = _uia.ElementFromHandle(targetHwnd);
            if (root == null) { LastStatus = "no-root"; return false; }

            items = root.FindAll(TreeScope.TreeScope_Descendants, _inputCond);
            int count = items?.Length ?? 0;

            IUIAutomationElement? bestElem = null;
            Win32Native.RECT bestRect = default;
            int bestScore = int.MinValue;

            for (int i = 0; i < count; i++)
            {
                IUIAutomationElement? elem = null;
                bool keep = false;
                try
                {
                    elem = items!.GetElement(i);
                    if (elem != null && TryReadPlausibleRect(elem, winRect, dpiScale, out var br))
                    {
                        string nm = "";
                        try { nm = elem.CurrentName ?? ""; } catch { }
                        int score = ScoreCandidate(nm, br, winRect, dpiScale);
                        if (score > bestScore)
                        {
                            if (bestElem != null)
                                try { Marshal.FinalReleaseComObject(bestElem); } catch { }
                            bestScore = score;
                            bestElem = elem;
                            bestRect = br;
                            keep = true;
                        }
                    }
                }
                catch { }
                finally
                {
                    if (!keep && elem != null)
                        try { Marshal.FinalReleaseComObject(elem); } catch { }
                }
            }

            if (bestElem != null && bestScore >= 50)
            {
                InvalidateCache();
                _cachedElem = bestElem;
                _cachedHwnd = targetHwnd;
                composerRect = ExpandToCardIfClose(bestElem, bestRect, winRect, dpiScale);
                LastHitFromUia = true;
                LastStatus = $"composer-hit(n={count},score={bestScore})";
                return true;
            }

            if (bestElem != null)
                try { Marshal.FinalReleaseComObject(bestElem); } catch { }
            LastStatus = $"no-match(n={count})";
        }
        catch (Exception ex)
        {
            LastStatus = $"scan-err:{ex.Message}";
            InvalidateCache();
        }
        finally
        {
            if (items != null) try { Marshal.FinalReleaseComObject(items); } catch { }
            if (root != null) try { Marshal.FinalReleaseComObject(root); } catch { }
        }
        return false;
    }

    private static bool TryReadPlausibleRect(IUIAutomationElement elem, Win32Native.RECT winRect, double dpiScale, out Win32Native.RECT rect)
    {
        rect = default;
        try
        {
            var r = elem.CurrentBoundingRectangle;
            int w = r.right - r.left;
            int h = r.bottom - r.top;
            double dw = w / dpiScale;
            double dh = h / dpiScale;
            if (dw < 220 || dw > 1400 || dh < 18 || dh > 400) return false;
            if (r.left < winRect.Left - 8 || r.right > winRect.Right + 8) return false;
            if (r.top < winRect.Top + 100 || r.bottom > winRect.Bottom + 8) return false;
            rect = new Win32Native.RECT { Left = r.left, Top = r.top, Right = r.right, Bottom = r.bottom };
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static int ScoreCandidate(string name, Win32Native.RECT r, Win32Native.RECT winRect, double dpiScale)
    {
        double distBottom = (winRect.Bottom - r.Bottom) / dpiScale;
        double dw = r.Width / dpiScale;
        double dh = r.Height / dpiScale;

        int score = 40;
        if (name.Contains("Message input", StringComparison.OrdinalIgnoreCase)
            || name.Contains("Ask anything", StringComparison.OrdinalIgnoreCase)
            || name.Contains("输入", StringComparison.OrdinalIgnoreCase))
        {
            score += 90;
        }

        if (distBottom >= 10 && distBottom <= 180) score += 35;
        else if (distBottom > 180 && distBottom <= (winRect.Height / dpiScale) * 0.58) score += 15;
        else score -= 30;

        if (dw >= 320 && dw <= 1150) score += 25;
        if (dh >= 22 && dh <= 280) score += 15;

        double relLeft = (r.Left - winRect.Left) / Math.Max(1.0, winRect.Width);
        if (relLeft > 0.08 && relLeft < 0.60) score += 15;

        return score;
    }

    private Win32Native.RECT ExpandToCardIfClose(IUIAutomationElement elem, Win32Native.RECT inner, Win32Native.RECT winRect, double dpiScale)
    {
        if (_walker == null) return inner;
        var best = inner;
        IUIAutomationElement? cur = elem;
        bool owned = false;
        try
        {
            for (int i = 0; i < 4; i++)
            {
                var parent = _walker.GetParentElement(cur);
                if (owned) try { Marshal.FinalReleaseComObject(cur); } catch { }
                if (parent == null) break;
                cur = parent;
                owned = true;

                int ct = cur.CurrentControlType;
                if (ct == UIA_DocumentControlTypeId || ct == UIA_WindowControlTypeId) break;

                var pr = cur.CurrentBoundingRectangle;
                int pw = pr.right - pr.left;
                int ph = pr.bottom - pr.top;
                double dpw = pw / dpiScale;
                double dph = ph / dpiScale;
                if (pw >= inner.Width && dpw <= inner.Width / dpiScale + 80
                    && ph >= inner.Height && dph <= inner.Height / dpiScale + 95
                    && pr.left >= winRect.Left && pr.right <= winRect.Right)
                {
                    best = new Win32Native.RECT { Left = pr.left, Top = pr.top, Right = pr.right, Bottom = pr.bottom };
                }
            }
        }
        catch { }
        finally
        {
            if (owned && cur != null) try { Marshal.FinalReleaseComObject(cur); } catch { }
        }
        return best;
    }

    public void Dispose()
    {
        InvalidateCache();
        if (_inputCond != null) { try { Marshal.FinalReleaseComObject(_inputCond); } catch { } _inputCond = null; }
        if (_walker != null) { try { Marshal.FinalReleaseComObject(_walker); } catch { } _walker = null; }
        if (_uia != null) { try { Marshal.FinalReleaseComObject(_uia); } catch { } _uia = null; }
    }
}
