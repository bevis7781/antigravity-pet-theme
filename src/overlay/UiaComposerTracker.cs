using System.Runtime.InteropServices;
using Interop.UIAutomationClient;

namespace MistLakeOverlay;

/// <summary>
/// Native Windows UI Automation (COM UIA 3.0 via CUIAutomation8Class) composer tracker:
/// - Precisely locks onto Antigravity's outer "surface-composer" card around ComboBox/Edit ("Message input" / "消息输入框")
///   so the companion rides smoothly up and down in real time as multi-line prompts or attachments grow/shrink the composer.
/// - Explicitly ignores input boxes inside embedded webview browser tabs (e.g. external web pages open inside Antigravity).
/// - Reads ONLY CurrentControlType, CurrentName, CurrentClassName, and CurrentBoundingRectangle
///   (NEVER reads ValuePattern or user-typed text!).
/// - Caches matched composer card for O(1) <1ms updates; throttles rescans (>= 1200ms).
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
    private IUIAutomationElement? _cachedInputElem;
    private IUIAutomationElement? _cachedCardElem;
    private bool _cachedIsVerifiedComposer;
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
        if (_cachedCardElem != null)
        {
            try { Marshal.FinalReleaseComObject(_cachedCardElem); } catch { }
            _cachedCardElem = null;
        }
        if (_cachedInputElem != null)
        {
            try { Marshal.FinalReleaseComObject(_cachedInputElem); } catch { }
            _cachedInputElem = null;
        }
        _cachedIsVerifiedComposer = false;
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
        long now = Environment.TickCount64;

        // 1. O(1) fast path: read cached outer surface-composer card (or input element) directly (<0.5ms).
        //    Reading the live surface-composer card tracks multi-line growth/shrink and attachments every 33ms!
        //    If the cached hit wasn't a verified surface-composer card, periodically re-verify every 2s so
        //    an embedded browser input can never hijack the lock permanently.
        bool forceReverify = !_cachedIsVerifiedComposer && (now - _lastFullScanMs >= 2000);
        if (_cachedHwnd == targetHwnd && !sizeChanged && !forceReverify)
        {
            if (_cachedCardElem != null && TryReadPlausibleRect(_cachedCardElem, winRect, dpiScale, maxHeightDip: 560, out var cardRect))
            {
                composerRect = cardRect;
                LastHitFromUia = true;
                LastStatus = _cachedIsVerifiedComposer ? "cached-surface-composer" : "cached-card";
                return true;
            }
            if (_cachedInputElem != null && TryReadPlausibleRect(_cachedInputElem, winRect, dpiScale, maxHeightDip: 460, out var inputRect))
            {
                var info = InspectAncestors(_cachedInputElem, inputRect, winRect, dpiScale, keepCardElem: true);
                if (info.CardElem != null)
                {
                    if (_cachedCardElem != null) try { Marshal.FinalReleaseComObject(_cachedCardElem); } catch { }
                    _cachedCardElem = info.CardElem;
                    _cachedIsVerifiedComposer = info.IsSurfaceComposer;
                }
                composerRect = info.CardRect;
                LastHitFromUia = true;
                LastStatus = _cachedIsVerifiedComposer ? "cached-surface-rebound" : "cached-input";
                return true;
            }
            InvalidateCache();
        }

        // 2. Throttled native COM FindAll(ComboBox | Edit) scan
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

            IUIAutomationElement? bestInput = null;
            IUIAutomationElement? bestCard = null;
            Win32Native.RECT bestCardRect = default;
            bool bestIsSurfaceComposer = false;
            int bestScore = int.MinValue;

            for (int i = 0; i < count; i++)
            {
                IUIAutomationElement? elem = null;
                IUIAutomationElement? candCard = null;
                bool keepInput = false;
                bool keepCard = false;
                try
                {
                    elem = items!.GetElement(i);
                    if (elem != null && TryReadPlausibleRect(elem, winRect, dpiScale, maxHeightDip: 460, out var br))
                    {
                        string nm = "";
                        int ct = 0;
                        try { nm = elem.CurrentName ?? ""; } catch { }
                        try { ct = elem.CurrentControlType; } catch { }

                        var anc = InspectAncestors(elem, br, winRect, dpiScale, keepCardElem: true);
                        candCard = anc.CardElem;

                        int score = ScoreCandidate(nm, ct, br, anc, winRect, dpiScale);
                        if (score > bestScore)
                        {
                            if (bestInput != null) try { Marshal.FinalReleaseComObject(bestInput); } catch { }
                            if (bestCard != null) try { Marshal.FinalReleaseComObject(bestCard); } catch { }
                            bestScore = score;
                            bestInput = elem;
                            bestCard = candCard;
                            bestCardRect = anc.CardRect;
                            bestIsSurfaceComposer = anc.IsSurfaceComposer;
                            keepInput = true;
                            keepCard = true;
                        }
                    }
                }
                catch { }
                finally
                {
                    if (!keepCard && candCard != null) try { Marshal.FinalReleaseComObject(candCard); } catch { }
                    if (!keepInput && elem != null) try { Marshal.FinalReleaseComObject(elem); } catch { }
                }
            }

            if (bestInput != null && bestScore >= 60)
            {
                InvalidateCache();
                _cachedInputElem = bestInput;
                _cachedCardElem = bestCard;
                _cachedIsVerifiedComposer = bestIsSurfaceComposer;
                _cachedHwnd = targetHwnd;
                composerRect = bestCardRect;
                LastHitFromUia = true;
                LastStatus = bestIsSurfaceComposer
                    ? $"surface-composer(n={count},score={bestScore})"
                    : $"composer-hit(n={count},score={bestScore})";
                return true;
            }

            if (bestCard != null) try { Marshal.FinalReleaseComObject(bestCard); } catch { }
            if (bestInput != null) try { Marshal.FinalReleaseComObject(bestInput); } catch { }
            LastStatus = $"no-match(n={count},best={bestScore})";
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

    private readonly struct AncestorInfo
    {
        public Win32Native.RECT CardRect { get; init; }
        public IUIAutomationElement? CardElem { get; init; }
        public bool IsSurfaceComposer { get; init; }
        public bool InsideAntigravityDoc { get; init; }
        public bool InsideExternalWebDoc { get; init; }
    }

    private AncestorInfo InspectAncestors(
        IUIAutomationElement elem,
        Win32Native.RECT inner,
        Win32Native.RECT winRect,
        double dpiScale,
        bool keepCardElem)
    {
        var bestRect = inner;
        IUIAutomationElement? bestCard = null;
        bool isSurfaceComposer = false;
        bool insideAgyDoc = false;
        bool insideExtDoc = false;

        if (_walker == null)
        {
            return new AncestorInfo { CardRect = inner };
        }

        IUIAutomationElement? cur = elem;
        bool curOwned = false;
        try
        {
            for (int up = 1; up <= 10; up++)
            {
                var parent = _walker.GetParentElement(cur);
                if (curOwned && cur != bestCard)
                {
                    try { Marshal.FinalReleaseComObject(cur); } catch { }
                }
                if (parent == null) break;
                cur = parent;
                curOwned = true;

                int ct = 0;
                string cls = "";
                string docName = "";
                try { ct = cur.CurrentControlType; } catch { }
                try { cls = cur.CurrentClassName ?? ""; } catch { }

                if (ct == UIA_DocumentControlTypeId)
                {
                    try { docName = cur.CurrentName ?? ""; } catch { }
                    if (docName.Contains("Antigravity", StringComparison.OrdinalIgnoreCase))
                        insideAgyDoc = true;
                    else if (!string.IsNullOrWhiteSpace(docName))
                        insideExtDoc = true;
                    break;
                }
                if (ct == UIA_WindowControlTypeId) break;

                // Priority 1: Antigravity's exact outer composer card ("surface-composer")
                if (!isSurfaceComposer && up <= 5 && cls.Contains("surface-composer", StringComparison.OrdinalIgnoreCase))
                {
                    if (TryReadPlausibleRect(cur, winRect, dpiScale, maxHeightDip: 560, out var pr))
                    {
                        if (bestCard != null && bestCard != cur)
                            try { Marshal.FinalReleaseComObject(bestCard); } catch { }
                        bestRect = pr;
                        bestCard = keepCardElem ? cur : null;
                        isSurfaceComposer = true;
                    }
                    continue;
                }

                // Priority 2: fallback close card expansion (only when no surface-composer has been found yet)
                if (!isSurfaceComposer && up <= 4)
                {
                    if (TryReadPlausibleRect(cur, winRect, dpiScale, maxHeightDip: 520, out var pr))
                    {
                        double dpw = pr.Width / dpiScale;
                        double dph = pr.Height / dpiScale;
                        if (pr.Width >= inner.Width && dpw <= inner.Width / dpiScale + 120
                            && pr.Height >= inner.Height && dph <= inner.Height / dpiScale + 130)
                        {
                            if (bestCard != null && bestCard != cur)
                                try { Marshal.FinalReleaseComObject(bestCard); } catch { }
                            bestRect = pr;
                            bestCard = keepCardElem ? cur : null;
                        }
                    }
                }
            }
        }
        catch { }
        finally
        {
            if (curOwned && cur != null && cur != bestCard)
                try { Marshal.FinalReleaseComObject(cur); } catch { }
        }

        return new AncestorInfo
        {
            CardRect = bestRect,
            CardElem = bestCard,
            IsSurfaceComposer = isSurfaceComposer,
            InsideAntigravityDoc = insideAgyDoc,
            InsideExternalWebDoc = insideExtDoc,
        };
    }

    private static bool TryReadPlausibleRect(
        IUIAutomationElement elem,
        Win32Native.RECT winRect,
        double dpiScale,
        double maxHeightDip,
        out Win32Native.RECT rect)
    {
        rect = default;
        try
        {
            var r = elem.CurrentBoundingRectangle;
            int w = r.right - r.left;
            int h = r.bottom - r.top;
            double dw = w / dpiScale;
            double dh = h / dpiScale;
            if (dw < 220 || dw > 1500 || dh < 18 || dh > maxHeightDip) return false;
            if (r.left < winRect.Left - 8 || r.right > winRect.Right + 8) return false;
            if (r.top < winRect.Top + 80 || r.bottom > winRect.Bottom + 8) return false;
            rect = new Win32Native.RECT { Left = r.left, Top = r.top, Right = r.right, Bottom = r.bottom };
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static int ScoreCandidate(
        string name,
        int controlType,
        Win32Native.RECT innerRect,
        AncestorInfo anc,
        Win32Native.RECT winRect,
        double dpiScale)
    {
        var r = anc.CardRect;
        double distBottom = (winRect.Bottom - r.Bottom) / dpiScale;
        double dw = r.Width / dpiScale;
        double dh = r.Height / dpiScale;

        int score = 20;

        // Strongest signal: wrapped inside Antigravity's native "surface-composer" card
        if (anc.IsSurfaceComposer) score += 260;

        // Disqualify inputs inside embedded browser webviews (e.g., external web tabs)
        if (anc.InsideExternalWebDoc && !anc.IsSurfaceComposer) score -= 240;
        if (anc.InsideAntigravityDoc) score += 60;

        if (controlType == UIA_ComboBoxControlTypeId) score += 35;

        if (name.Contains("Message input", StringComparison.OrdinalIgnoreCase)
            || name.Contains("消息输入框", StringComparison.OrdinalIgnoreCase)
            || name.Contains("Ask anything", StringComparison.OrdinalIgnoreCase)
            || name.Contains("输入", StringComparison.OrdinalIgnoreCase))
        {
            score += 95;
        }

        if (distBottom >= 6 && distBottom <= 200) score += 35;
        else if (distBottom > 200 && distBottom <= (winRect.Height / dpiScale) * 0.60) score += 15;
        else score -= 30;

        if (dw >= 360 && dw <= 1350) score += 25;
        if (dh >= 24 && dh <= 480) score += 15;

        return score;
    }

    public void Dispose()
    {
        InvalidateCache();
        if (_inputCond != null) { try { Marshal.FinalReleaseComObject(_inputCond); } catch { } _inputCond = null; }
        if (_walker != null) { try { Marshal.FinalReleaseComObject(_walker); } catch { } _walker = null; }
        if (_uia != null) { try { Marshal.FinalReleaseComObject(_uia); } catch { } _uia = null; }
    }
}
