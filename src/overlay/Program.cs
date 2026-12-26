using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace MistLakeOverlay;

internal sealed class OverlayConfig
{
    public bool Visible { get; set; } = true;
    public bool PatrolEnabled { get; set; } = true;
    public bool UseUiaTracking { get; set; } = true;
    public string ThemeOverride { get; set; } = "auto"; // "auto" | "light" | "dark"
    public string PetId { get; set; } = "auto";         // "auto" | "mist-lake-birds" | "gemini-chan" | ...
    public string LastThemeFamily { get; set; } = "mist-lake";
    public string LastEffectiveTheme { get; set; } = "light";
    public double OffsetX { get; set; } = 0;
    public double OffsetY { get; set; } = 0;
}

internal sealed record PetPackMeta(
    string Id,
    string DisplayName,
    string ThemeFamily,
    double WindowHeight,
    double FootOffsetPx
);

public sealed class OverlayApp : System.Windows.Application
{
    private readonly string _htmlPath;
    private readonly string _pluginRoot;
    private readonly string _stateFile;
    private readonly string _configFile;
    private readonly string _diagFile;
    private readonly int _parentPid;

    private Window? _win;
    private WebView2CompositionControl? _webView;
    private CoreWebView2Environment? _webEnv;
    private IntPtr _selfHwnd;
    private IntPtr _lastAgyHwnd;
    private Forms.NotifyIcon? _tray;
    private Forms.ToolStripMenuItem? _menuVisible;
    private Forms.ToolStripMenuItem? _menuPatrol;
    private readonly Dictionary<string, Forms.ToolStripMenuItem> _petMenuItems = new();
    private readonly List<PetPackMeta> _petPacks = new();

    private readonly UiaComposerTracker _uia = new();
    private OverlayConfig _cfg = new();

    private DispatcherTimer? _trackTimer;
    private DispatcherTimer? _stateTimer;
    private DispatcherTimer? _watchdogTimer;

    private bool _webReady;
    private string _webError = "";
    private bool _isHiddenByGate;
    private bool _recoveringWebView;
    private bool _pendingSurfaceRecovery;
    private string _pendingRecoveryReason = "";
    private int _recoveryCount;
    private string _lastRecoveryReason = "";
    private long _hiddenSinceMs;
    private long _surfaceUnhealthySinceMs;
    private long _lastRecoveryMs;
    private bool _lastD3dFrontBuffer = true;
    private bool _lastD3dBackBuffer;
    private int _lastD3dW;
    private int _lastD3dH;
    private long _lastD3dFpsCount = -1;
    private long _lastD3dFpsAdvanceMs;
    private int _consecutiveAutoRecoveries;
    private bool _isDragging;
    private Win32Native.POINT _dragStartCursor;
    private double _dragStartOffX, _dragStartOffY;
    private bool _wasClickThrough = true;
    private double _lastCursorNormX = -1;
    private double _lastCursorNormY = -1;
    private string _lastEffectiveTheme = "light";
    private string _lastThemeFamily = "mist-lake";
    private string _lastActivePetId = "mist-lake-birds";
    private double _lastTrackDipW = 480;
    private DateTime _lastStateWriteUtc = DateTime.MinValue;
    private string _lastStateJson = "";
    private long _lastThemeSampleMs;
    private long _unhideGraceUntilMs;
    private string _pendingSampleTheme = "";
    private string _pendingSampleFamily = "";
    private int _pendingSampleStreak;
    private long _lastDiagWriteMs;
    private long _lastCursorPushMs;
    private int _missingAgyTicks;
    private Win32Native.RECT _lastOverlayRect;
    private Win32Native.RECT _lastComposerRect;

    public OverlayApp(string htmlPath, string dataDir, int parentPid)
    {
        _htmlPath = htmlPath;
        _pluginRoot = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(htmlPath)!, ".."));
        _stateFile = Path.Combine(dataDir, "state.json");
        _configFile = Path.Combine(dataDir, "overlay-config.json");
        _diagFile = Path.Combine(dataDir, "overlay-diag.json");
        _parentPid = parentPid;
        LoadConfig();
        if (!string.IsNullOrWhiteSpace(_cfg.LastThemeFamily))
            _lastThemeFamily = _cfg.LastThemeFamily;
        if (_cfg.ThemeOverride is "light" or "dark")
            _lastEffectiveTheme = _cfg.ThemeOverride;
        else if (_cfg.LastEffectiveTheme is "light" or "dark")
            _lastEffectiveTheme = _cfg.LastEffectiveTheme;
        DiscoverPetPacks();
        _lastActivePetId = ResolveActivePet().Id;
    }

    private void DiscoverPetPacks()
    {
        _petPacks.Clear();
        string petsDir = Path.Combine(_pluginRoot, "assets", "pets");
        if (Directory.Exists(petsDir))
        {
            foreach (var dir in Directory.GetDirectories(petsDir).OrderBy(d => d, StringComparer.OrdinalIgnoreCase))
            {
                string manifest = Path.Combine(dir, "pet.json");
                if (!File.Exists(manifest)) continue;
                try
                {
                    using var doc = JsonDocument.Parse(File.ReadAllText(manifest));
                    var root = doc.RootElement;
                    string id = root.TryGetProperty("id", out var pid) && pid.GetString() is { Length: > 0 } sId
                        ? sId : Path.GetFileName(dir);
                    string name = root.TryGetProperty("displayName", out var dn) && dn.GetString() is { Length: > 0 } sDn
                        ? sDn : id;
                    string family = root.TryGetProperty("themeFamily", out var tf) && tf.GetString() is { Length: > 0 } sTf
                        ? sTf : "mist-lake";
                    double wh = root.TryGetProperty("windowHeight", out var whEl) && whEl.TryGetDouble(out double dWh) ? dWh : 114;
                    double fo = root.TryGetProperty("footOffsetPx", out var foEl) && foEl.TryGetDouble(out double dFo) ? dFo : 22;
                    _petPacks.Add(new PetPackMeta(id, name, family, wh, fo));
                }
                catch { }
            }
        }
        if (_petPacks.Count == 0)
        {
            _petPacks.Add(new PetPackMeta("mist-lake-birds", "澄湖山雀 / 静夜猫头鹰（水彩）", "mist-lake", 114, 22));
        }
    }

    private PetPackMeta ResolveActivePet()
    {
        if (!string.Equals(_cfg.PetId, "auto", StringComparison.OrdinalIgnoreCase))
        {
            var exact = _petPacks.FirstOrDefault(p => string.Equals(p.Id, _cfg.PetId, StringComparison.OrdinalIgnoreCase));
            if (exact != null) return exact;
        }
        var byFamily = _petPacks.FirstOrDefault(p => string.Equals(p.ThemeFamily, _lastThemeFamily, StringComparison.OrdinalIgnoreCase));
        return byFamily ?? _petPacks[0];
    }

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        ShutdownMode = ShutdownMode.OnExplicitShutdown;

        _win = new Window
        {
            Title = "MistLakeOverlay",
            WindowStyle = WindowStyle.None,
            AllowsTransparency = true,
            Background = System.Windows.Media.Brushes.Transparent,
            ShowInTaskbar = false,
            Topmost = true,
            ResizeMode = ResizeMode.NoResize,
            Width = 480,
            Height = 114,
            Left = 0,
            Top = 0,
            Opacity = 0, // Keep visually invisible (never SW_HIDE!) until WebView2CompositionControl finishes binding its D3DImage capture surface
            ShowActivated = false,
        };

        _webView = new WebView2CompositionControl
        {
            DefaultBackgroundColor = System.Drawing.Color.Transparent,
        };
        _win.Content = _webView;
        _win.SourceInitialized += OnWindowSourceInitialized;
        _win.Show();
        _isHiddenByGate = false;

        SystemEvents.SessionSwitch += OnSessionSwitch;
        SystemEvents.PowerModeChanged += OnPowerModeChanged;
        SystemEvents.DisplaySettingsChanged += OnDisplaySettingsChanged;

        InitTrayIcon();
        _ = InitWebViewAsync();

        _trackTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(33) };
        _trackTimer.Tick += (_, _) => TickTrackAndZOrder();
        _trackTimer.Start();

        _stateTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(350) };
        _stateTimer.Tick += (_, _) => TickSyncStateAndTheme();
        _stateTimer.Start();

        _watchdogTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        _watchdogTimer.Tick += (_, _) => TickWatchdog();
        _watchdogTimer.Start();
    }

    private void OnWindowSourceInitialized(object? sender, EventArgs e)
    {
        _selfHwnd = new WindowInteropHelper(_win!).Handle;
        Win32Native.SetClickThrough(_selfHwnd, true);
        _wasClickThrough = true;
    }

    private async Task InitWebViewAsync(bool forceFreshEnv = false)
    {
        try
        {
            if (_webView == null) return;
            if (forceFreshEnv || _webEnv == null)
            {
                string userDataDir = Path.Combine(Path.GetDirectoryName(_configFile)!, "webview2-cache");
                Directory.CreateDirectory(userDataDir);
                _webEnv = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            }
            await _webView.EnsureCoreWebView2Async(_webEnv);

            var core = _webView.CoreWebView2;
            var s = core.Settings;
            s.AreDefaultContextMenusEnabled = false;
            s.AreDevToolsEnabled = false;
            s.IsStatusBarEnabled = false;
            s.IsZoomControlEnabled = false;

            core.ProcessFailed += (_, args) =>
            {
                MarkPendingRecovery($"process-failed:{args.ProcessFailedKind}", forceFreshEnv: true);
            };

            core.WebMessageReceived += (_, args) =>
            {
                try
                {
                    var raw = args.TryGetWebMessageAsString();
                    if (raw != null && raw.Contains("webgl-lost", StringComparison.OrdinalIgnoreCase))
                    {
                        MarkPendingRecovery("webgl-context-lost");
                    }
                }
                catch { }
            };

            core.NavigationCompleted += (_, args) =>
            {
                _webReady = args.IsSuccess;
                _webError = args.IsSuccess ? "" : $"nav-fail:{args.WebErrorStatus}";
                _surfaceUnhealthySinceMs = 0;
                _lastD3dFpsCount = -1;
                _lastD3dFpsAdvanceMs = Environment.TickCount64;
                PushHostMessage();
                WriteDiag(force: true);
            };

            core.SetVirtualHostNameToFolderMapping(
                "pet-assets.local",
                _pluginRoot,
                CoreWebView2HostResourceAccessKind.Allow);
            var bootPet = ResolveActivePet();
            string bootUrl = $"https://pet-assets.local/companion/overlay.html?pet={Uri.EscapeDataString(bootPet.Id)}&theme={Uri.EscapeDataString(_lastEffectiveTheme)}&family={Uri.EscapeDataString(_lastThemeFamily)}";
            core.Navigate(bootUrl);
        }
        catch (Exception ex)
        {
            _webError = ex.ToString();
            WriteDiag(force: true);
        }
    }

    private void OnSessionSwitch(object? sender, SessionSwitchEventArgs e)
    {
        if (e.Reason is SessionSwitchReason.SessionUnlock or SessionSwitchReason.ConsoleConnect or SessionSwitchReason.RemoteConnect)
        {
            Dispatcher.BeginInvoke(() => MarkPendingRecovery($"session-{e.Reason}"));
        }
    }

    private void OnPowerModeChanged(object? sender, PowerModeChangedEventArgs e)
    {
        if (e.Mode == PowerModes.Resume)
        {
            Dispatcher.BeginInvoke(() => MarkPendingRecovery("power-resume"));
        }
    }

    private void OnDisplaySettingsChanged(object? sender, EventArgs e)
    {
        Dispatcher.BeginInvoke(() => MarkPendingRecovery("display-changed"));
    }

    private void MarkPendingRecovery(string reason, bool forceFreshEnv = false)
    {
        if (forceFreshEnv) _webEnv = null;
        _pendingSurfaceRecovery = true;
        _pendingRecoveryReason = reason;
    }

    private async Task RecoverWebViewAsync(string reason)
    {
        if (_recoveringWebView || _win == null) return;
        _recoveringWebView = true;
        _pendingSurfaceRecovery = false;
        _webReady = false;
        _surfaceUnhealthySinceMs = 0;
        _lastD3dFpsCount = -1;
        _lastD3dFpsAdvanceMs = Environment.TickCount64;
        _lastRecoveryMs = Environment.TickCount64;
        _recoveryCount++;
        _lastRecoveryReason = reason;
        if (reason == "tray-reload") _consecutiveAutoRecoveries = 0;
        WriteDiag(force: true);

        try
        {
            var old = _webView;
            _win.Content = null;
            _webView = null;
            try { old?.Dispose(); } catch { }

            await Task.Delay(120);
            if (_win == null) return;

            _webView = new WebView2CompositionControl
            {
                DefaultBackgroundColor = System.Drawing.Color.Transparent,
            };
            _win.Content = _webView;
            _win.UpdateLayout();

            bool freshEnv = reason.StartsWith("process-failed", StringComparison.OrdinalIgnoreCase);
            await InitWebViewAsync(forceFreshEnv: freshEnv);
        }
        catch (Exception ex)
        {
            _webError = $"recover:{reason}:{ex.Message}";
            WriteDiag(force: true);
        }
        finally
        {
            _recoveringWebView = false;
            WriteDiag(force: true);
        }
    }

    private bool ProbeD3dSurface(out bool frontBufferAvailable, out bool backBufferSet, out int pxW, out int pxH, out long fpsCount)
    {
        frontBufferAvailable = true;
        backBufferSet = true;
        pxW = 0;
        pxH = 0;
        fpsCount = -1;
        if (_webView == null) return false;
        try
        {
            var f = typeof(WebView2CompositionControl).GetField("_d3dImage", BindingFlags.Instance | BindingFlags.NonPublic);
            var raw = f?.GetValue(_webView);
            if (raw is D3DImage d3d)
            {
                frontBufferAvailable = d3d.IsFrontBufferAvailable;
                pxW = d3d.PixelWidth;
                pxH = d3d.PixelHeight;
                var t = raw.GetType();
                var bf = t.GetField("_backBufferSet", BindingFlags.Instance | BindingFlags.NonPublic);
                if (bf?.GetValue(raw) is bool bVal) backBufferSet = bVal;
                var ff = t.GetField("_fpsCount", BindingFlags.Instance | BindingFlags.NonPublic);
                if (ff?.GetValue(raw) is long fVal) fpsCount = fVal;
                return true;
            }
        }
        catch { }
        return false;
    }

    private void TickTrackAndZOrder()
    {
        if (_win == null || _selfHwnd == IntPtr.Zero) return;

        if (!_cfg.Visible)
        {
            HideOverlay();
            WriteDiag();
            return;
        }

        // Wait for initial WebView2CompositionControl surface warm-up while keeping window visually transparent (Opacity=0)
        // instead of SW_HIDE, preventing Windows.Graphics.Capture from binding a dead 0x0 surface during cold boot.
        if (!_webReady && !_recoveringWebView && _recoveryCount == 0 && _win.Opacity == 0)
        {
            WriteDiag();
            return;
        }

        IntPtr fg = Win32Native.GetForegroundWindow();
        if (fg == IntPtr.Zero) { HideOverlay(); WriteDiag(); return; }

        Win32Native.GetWindowThreadProcessId(fg, out uint fgPid);
        bool fgIsSelfProc = fgPid == (uint)Environment.ProcessId;
        bool fgIsAgy = Win32Native.GetProcessBaseNameLower(fgPid) == "antigravity.exe"
                       && Win32Native.IsPlausibleMainWindow(fg, _selfHwnd);

        IntPtr targetHwnd = IntPtr.Zero;
        if (fgIsAgy)
        {
            targetHwnd = fg;
            _lastAgyHwnd = fg;
        }
        else if (fgIsSelfProc && _lastAgyHwnd != IntPtr.Zero && Win32Native.IsPlausibleMainWindow(_lastAgyHwnd, _selfHwnd))
        {
            targetHwnd = _lastAgyHwnd;
        }
        else
        {
            if (_isDragging) FinishDrag();
            HideOverlay();
            WriteDiag();
            return;
        }

        if (!Win32Native.GetVisualWindowRect(targetHwnd, out var winRect))
        {
            HideOverlay();
            WriteDiag();
            return;
        }

        double dpi = Win32Native.GetWindowDpiScale(targetHwnd);
        _uia.Enabled = _cfg.UseUiaTracking;
        bool hasComposer = _uia.TryGetComposerRect(targetHwnd, winRect, dpi, out var composerRect);
        _lastComposerRect = hasComposer ? composerRect : default;

        // Full-width transparent runway resting directly along the top rim of the composer card
        // Height adapts dynamically to the active Pet Pack (114px birds, 130px humanoid chibi)
        var activePet = ResolveActivePet();
        if (activePet.Id != _lastActivePetId)
        {
            _lastActivePetId = activePet.Id;
            PushHostMessage();
        }
        double dipH = activePet.WindowHeight;
        double footOffset = activePet.FootOffsetPx;
        double dipW;
        int physX, physY;

        if (hasComposer)
        {
            dipW = Math.Clamp(composerRect.Width / dpi, 240, 1340);
            physX = composerRect.Left;
            physY = composerRect.Top - (int)((dipH - footOffset) * dpi);
        }
        else
        {
            dipW = Math.Clamp((winRect.Width / dpi) * 0.48, 260, 680);
            physX = winRect.Left + (int)((winRect.Width - dipW * dpi) * 0.52);
            physY = winRect.Bottom - (int)((dipH + 88) * dpi);
        }

        physX += (int)(_cfg.OffsetX * dpi);
        physY += (int)(_cfg.OffsetY * dpi);
        int physW = (int)(dipW * dpi);
        int physH = (int)(dipH * dpi);

        physX = Math.Clamp(physX, winRect.Left + 6, Math.Max(winRect.Left + 6, winRect.Right - physW - 6));
        physY = Math.Clamp(physY, winRect.Top + 36, Math.Max(winRect.Top + 36, winRect.Bottom - physH - 6));
        _lastOverlayRect = new Win32Native.RECT { Left = physX, Top = physY, Right = physX + physW, Bottom = physY + physH };

        bool altDown = (Win32Native.GetAsyncKeyState(Win32Native.VK_MENU) & 0x8000) != 0;
        bool leftBtnDown = (Win32Native.GetAsyncKeyState(0x01) & 0x8000) != 0;
        Win32Native.GetCursorPos(out var cur);

        bool cursorInTrack = cur.X >= physX - 18 && cur.X <= physX + physW + 18
                          && cur.Y >= physY - 18 && cur.Y <= physY + physH + 18;
        double cursorNormX = cursorInTrack ? (cur.X - physX) / Math.Max(1.0, physW) : -1;
        double cursorNormY = cursorInTrack ? (cur.Y - physY) / Math.Max(1.0, physH) : -1;

        if (altDown && cursorInTrack && leftBtnDown && !_isDragging)
        {
            _isDragging = true;
            _dragStartCursor = cur;
            _dragStartOffX = _cfg.OffsetX;
            _dragStartOffY = _cfg.OffsetY;
        }
        else if (_isDragging)
        {
            if (!leftBtnDown) FinishDrag();
            else
            {
                _cfg.OffsetX = _dragStartOffX + (cur.X - _dragStartCursor.X) / dpi;
                _cfg.OffsetY = _dragStartOffY + (cur.Y - _dragStartCursor.Y) / dpi;
            }
        }

        bool wantClickThrough = !(altDown && cursorInTrack);
        if (wantClickThrough != _wasClickThrough)
        {
            Win32Native.SetClickThrough(_selfHwnd, wantClickThrough);
            _wasClickThrough = wantClickThrough;
        }

        long nowMs = Environment.TickCount64;
        bool trackResized = Math.Abs(dipW - _lastTrackDipW) > 4;
        bool cursorChanged = Math.Abs(cursorNormX - _lastCursorNormX) > 0.015 || Math.Abs(cursorNormY - _lastCursorNormY) > 0.03;
        if (trackResized || (cursorChanged && nowMs - _lastCursorPushMs >= 50))
        {
            _lastTrackDipW = dipW;
            _lastCursorNormX = cursorNormX;
            _lastCursorNormY = cursorNormY;
            _lastCursorPushMs = nowMs;
            PushHostMessage();
        }

        double dipX = physX / dpi;
        double dipY = physY / dpi;
        if (Math.Abs(_win.Left - dipX) > 0.5) _win.Left = dipX;
        if (Math.Abs(_win.Top - dipY) > 0.5) _win.Top = dipY;
        if (Math.Abs(_win.Width - dipW) > 0.5) _win.Width = dipW;
        if (Math.Abs(_win.Height - dipH) > 0.5) _win.Height = dipH;
        if (!_win.Topmost) _win.Topmost = true;

        if (_win.Opacity < 0.99) _win.Opacity = 1.0;

        if (_isHiddenByGate)
        {
            _hiddenSinceMs = 0;
            _lastD3dFpsAdvanceMs = nowMs;
            _surfaceUnhealthySinceMs = 0;
            _consecutiveAutoRecoveries = 0;
            // Wait 450ms after un-hiding before sampling chrome pixels so Windows DWM focus-switch
            // transitions never mis-read an outgoing dark window and flash the wrong pet!
            _unhideGraceUntilMs = nowMs + 450;
            _pendingSampleStreak = 0;
            Win32Native.ShowWindow(_selfHwnd, Win32Native.SW_SHOWNOACTIVATE);
            _isHiddenByGate = false;
            PushHostMessage();
        }

        Win32Native.PositionJustAbove(_selfHwnd, targetHwnd, physX, physY, physW, physH);

        // Self-healing surface monitor: detect lost D3DImage / frozen Windows.Graphics.Capture session and recover automatically
        if (ProbeD3dSurface(out bool d3dFront, out bool d3dBack, out int d3dW, out int d3dH, out long d3dFps))
        {
            _lastD3dFrontBuffer = d3dFront;
            _lastD3dBackBuffer = d3dBack;
            _lastD3dW = d3dW;
            _lastD3dH = d3dH;
            if (d3dFps >= 0 && d3dFps != _lastD3dFpsCount)
            {
                _lastD3dFpsCount = d3dFps;
                _lastD3dFpsAdvanceMs = nowMs;
                _consecutiveAutoRecoveries = 0;
            }
            if (_webReady && !_recoveringWebView && _consecutiveAutoRecoveries < 3)
            {
                bool bufferBad = !d3dFront || !d3dBack || d3dW <= 0 || d3dH <= 0;
                bool captureStalled = d3dFps >= 0 && _lastD3dFpsAdvanceMs > 0 && (nowMs - _lastD3dFpsAdvanceMs >= 4500);
                if (bufferBad || captureStalled)
                {
                    if (_surfaceUnhealthySinceMs == 0) _surfaceUnhealthySinceMs = nowMs;
                    else if (nowMs - _surfaceUnhealthySinceMs >= 2500 && nowMs - _lastRecoveryMs >= 15_000)
                    {
                        _consecutiveAutoRecoveries++;
                        MarkPendingRecovery(bufferBad
                            ? $"d3d-lost(front={d3dFront},back={d3dBack},size={d3dW}x{d3dH})"
                            : $"d3d-stalled(fps={d3dFps})");
                    }
                }
                else
                {
                    _surfaceUnhealthySinceMs = 0;
                }
            }
        }

        if (_pendingSurfaceRecovery && !_recoveringWebView && nowMs - _lastRecoveryMs >= 3000)
        {
            _ = RecoverWebViewAsync(string.IsNullOrEmpty(_pendingRecoveryReason) ? "pending-recovery" : _pendingRecoveryReason);
        }

        if (nowMs >= _unhideGraceUntilMs && nowMs - _lastThemeSampleMs >= 1000)
        {
            _lastThemeSampleMs = nowMs;
            var sample = Win32Native.SampleTargetTheme(winRect, dpi);
            if (sample.HasValue)
            {
                string sampledTheme = _cfg.ThemeOverride == "auto"
                    ? (sample.Value.IsDark ? "dark" : "light")
                    : _cfg.ThemeOverride;
                string sampledFamily = sample.Value.ThemeFamily;

                if (sampledTheme == _lastEffectiveTheme && sampledFamily == _lastThemeFamily)
                {
                    _pendingSampleStreak = 0;
                }
                else
                {
                    // Require 2 consecutive matching samples (~1s apart) so transient popups or
                    // window-switch animations can never briefly swap pets/themes!
                    if (sampledTheme == _pendingSampleTheme && sampledFamily == _pendingSampleFamily)
                        _pendingSampleStreak++;
                    else
                    {
                        _pendingSampleTheme = sampledTheme;
                        _pendingSampleFamily = sampledFamily;
                        _pendingSampleStreak = 1;
                    }

                    if (_pendingSampleStreak >= 2)
                    {
                        _pendingSampleStreak = 0;
                        _lastEffectiveTheme = sampledTheme;
                        _lastThemeFamily = sampledFamily;
                        _cfg.LastEffectiveTheme = sampledTheme;
                        _cfg.LastThemeFamily = sampledFamily;
                        SaveConfig();
                        UpdateTrayStatusText();
                        PushHostMessage();
                    }
                }
            }
        }

        WriteDiag();
    }

    private void FinishDrag()
    {
        _isDragging = false;
        SaveConfig();
    }

    private void HideOverlay()
    {
        if (_win != null && _win.Opacity > 0) _win.Opacity = 0;
        if (!_isHiddenByGate && _selfHwnd != IntPtr.Zero)
        {
            Win32Native.ShowWindow(_selfHwnd, Win32Native.SW_HIDE);
            _isHiddenByGate = true;
            _hiddenSinceMs = Environment.TickCount64;
        }
    }

    private static string ReadAllTextShared(string path)
    {
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        using var sr = new StreamReader(fs);
        return sr.ReadToEnd();
    }

    private void TickSyncStateAndTheme()
    {
        string wantedTheme = _cfg.ThemeOverride == "auto" ? _lastEffectiveTheme : _cfg.ThemeOverride;
        bool changed = wantedTheme != _lastEffectiveTheme;
        if (changed) _lastEffectiveTheme = wantedTheme;

        try
        {
            if (File.Exists(_stateFile))
            {
                var wt = File.GetLastWriteTimeUtc(_stateFile);
                if (wt != _lastStateWriteUtc)
                {
                    _lastStateWriteUtc = wt;
                    _lastStateJson = ReadAllTextShared(_stateFile);
                    changed = true;
                }
            }
        }
        catch { }

        if (changed) PushHostMessage();
    }

    private void PushHostMessage()
    {
        if (!_webReady || _webView?.CoreWebView2 == null) return;
        object? parsedState = null;
        if (!string.IsNullOrWhiteSpace(_lastStateJson))
        {
            try { parsedState = JsonSerializer.Deserialize<JsonElement>(_lastStateJson); } catch { }
        }
        var activePet = ResolveActivePet();
        var payload = new
        {
            theme = _lastEffectiveTheme,
            themeFamily = _lastThemeFamily,
            petId = activePet.Id,
            patrol = _cfg.PatrolEnabled,
            trackWidth = _lastTrackDipW,
            cursorX = _lastCursorNormX,
            cursorY = _lastCursorNormY,
            altDragging = _isDragging,
            uiaActive = _uia.LastHitFromUia,
            state = parsedState,
        };
        try
        {
            _webView.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
        }
        catch { }
    }

    private void WriteDiag(bool force = false)
    {
        long now = Environment.TickCount64;
        if (!force && now - _lastDiagWriteMs < 1500) return;
        _lastDiagWriteMs = now;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_diagFile)!);
            Win32Native.RECT actualRect = default;
            if (_selfHwnd != IntPtr.Zero) Win32Native.GetWindowRect(_selfHwnd, out actualRect);
            var diag = new
            {
                updatedAt = DateTime.Now.ToString("HH:mm:ss"),
                visible = !_isHiddenByGate,
                winVisible = _selfHwnd != IntPtr.Zero && Win32Native.IsWindowVisible(_selfHwnd),
                cfgVisible = _cfg.Visible,
                patrol = _cfg.PatrolEnabled,
                webReady = _webReady,
                webError = _webError,
                d3dFrontBuffer = _lastD3dFrontBuffer,
                d3dBackBuffer = _lastD3dBackBuffer,
                d3dSize = $"{_lastD3dW}x{_lastD3dH}",
                d3dFpsCount = _lastD3dFpsCount,
                recoveryCount = _recoveryCount,
                lastRecoveryReason = _lastRecoveryReason,
                uiaActive = _uia.LastHitFromUia,
                uiaStatus = _uia.LastStatus,
                theme = _lastEffectiveTheme,
                themeFamily = _lastThemeFamily,
                petId = ResolveActivePet().Id,
                petConfig = _cfg.PetId,
                composerRect = $"{_lastComposerRect.Left},{_lastComposerRect.Top} {_lastComposerRect.Width}x{_lastComposerRect.Height}",
                overlayRect = $"{_lastOverlayRect.Left},{_lastOverlayRect.Top} {_lastOverlayRect.Width}x{_lastOverlayRect.Height}",
                actualWinRect = $"{actualRect.Left},{actualRect.Top} {actualRect.Width}x{actualRect.Height}",
            };
            File.WriteAllText(_diagFile, JsonSerializer.Serialize(diag, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch { }
    }

    private void TickWatchdog()
    {
        if (_parentPid > 0)
        {
            try
            {
                var p = Process.GetProcessById(_parentPid);
                if (p.HasExited) { ExitCleanly(); return; }
            }
            catch
            {
                ExitCleanly();
                return;
            }
        }

        bool agyAlive = Process.GetProcessesByName("Antigravity").Length > 0;
        if (agyAlive) _missingAgyTicks = 0;
        else if (++_missingAgyTicks >= 3) ExitCleanly();
    }

    private void UpdateTrayStatusText()
    {
        if (_menuVisible != null) _menuVisible.Checked = _cfg.Visible;
        if (_menuPatrol != null) _menuPatrol.Checked = _cfg.PatrolEnabled;
        foreach (var kv in _petMenuItems)
        {
            kv.Value.Checked = string.Equals(_cfg.PetId, kv.Key, StringComparison.OrdinalIgnoreCase);
        }
        if (_tray != null)
        {
            var active = ResolveActivePet();
            string shortPet = active.Id == "gemini-chan" ? "Gemini 娘" : "澄湖小鸟";
            string text = _cfg.Visible
                ? $"Antigravity 宠物({shortPet})：已显示 · Alt+拖动微调"
                : $"Antigravity 宠物({shortPet})：已隐藏 · 双击恢复";
            _tray.Text = text.Length <= 63 ? text : text[..63];
        }
    }

    private void SetPetId(string petId)
    {
        _cfg.PetId = petId;
        SaveConfig();
        UpdateTrayStatusText();
        PushHostMessage();
        WriteDiag(force: true);
    }

    private void SetVisible(bool v)
    {
        _cfg.Visible = v;
        SaveConfig();
        UpdateTrayStatusText();
        if (!v) HideOverlay();
    }

    private void InitTrayIcon()
    {
        var menu = new Forms.ContextMenuStrip();
        _menuVisible = new Forms.ToolStripMenuItem("显示澄湖伙伴（输入框浮窗）")
        {
            Checked = _cfg.Visible,
            CheckOnClick = true,
        };
        _menuVisible.Click += (_, _) => SetVisible(_menuVisible.Checked);

        _menuPatrol = new Forms.ToolStripMenuItem("允许沿输入框上沿跑来跑去")
        {
            Checked = _cfg.PatrolEnabled,
            CheckOnClick = true,
        };
        _menuPatrol.Click += (_, _) =>
        {
            _cfg.PatrolEnabled = _menuPatrol.Checked;
            SaveConfig();
            UpdateTrayStatusText();
            PushHostMessage();
        };

        var itemUia = new Forms.ToolStripMenuItem("启用 UIA 精准锁输入框")
        {
            Checked = _cfg.UseUiaTracking,
            CheckOnClick = true,
        };
        itemUia.CheckedChanged += (_, _) =>
        {
            _cfg.UseUiaTracking = itemUia.Checked;
            _uia.Enabled = itemUia.Checked;
            _uia.InvalidateCache();
            SaveConfig();
        };

        var petSubMenu = new Forms.ToolStripMenuItem("切换宠物（Pet Pack）");
        _petMenuItems.Clear();
        var itemPetAuto = new Forms.ToolStripMenuItem("跟随当前主题自动切换", null, (_, _) => SetPetId("auto"));
        _petMenuItems["auto"] = itemPetAuto;
        petSubMenu.DropDownItems.Add(itemPetAuto);
        petSubMenu.DropDownItems.Add(new Forms.ToolStripSeparator());
        foreach (var pack in _petPacks)
        {
            var capturedId = pack.Id;
            var itemPack = new Forms.ToolStripMenuItem(pack.DisplayName, null, (_, _) => SetPetId(capturedId));
            _petMenuItems[capturedId] = itemPack;
            petSubMenu.DropDownItems.Add(itemPack);
        }

        var itemThemeAuto = new Forms.ToolStripMenuItem("明暗：跟随 Antigravity（自动）", null, (_, _) => SetThemeOverride("auto"));
        var itemThemeDay = new Forms.ToolStripMenuItem("明暗：锁定白天模式", null, (_, _) => SetThemeOverride("light"));
        var itemThemeNight = new Forms.ToolStripMenuItem("明暗：锁定夜晚模式", null, (_, _) => SetThemeOverride("dark"));
        var itemResetPos = new Forms.ToolStripMenuItem("重置 Alt 拖拽偏移", null, (_, _) =>
        {
            _cfg.OffsetX = 0;
            _cfg.OffsetY = 0;
            SaveConfig();
        });
        var itemReload = new Forms.ToolStripMenuItem("刷新/重载宠物画面", null, (_, _) => _ = RecoverWebViewAsync("tray-reload"));
        var itemQuit = new Forms.ToolStripMenuItem("退出浮窗", null, (_, _) => ExitCleanly());

        menu.Items.Add(_menuVisible);
        menu.Items.Add(_menuPatrol);
        menu.Items.Add(petSubMenu);
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add(itemThemeAuto);
        menu.Items.Add(itemThemeDay);
        menu.Items.Add(itemThemeNight);
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add(itemUia);
        menu.Items.Add(itemResetPos);
        menu.Items.Add(itemReload);
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add(itemQuit);

        _tray = new Forms.NotifyIcon
        {
            Icon = CreateMinimalTrayIcon(),
            ContextMenuStrip = menu,
            Visible = true,
        };
        UpdateTrayStatusText();
        _tray.DoubleClick += (_, _) => SetVisible(!_cfg.Visible);
    }

    private void SetThemeOverride(string mode)
    {
        _cfg.ThemeOverride = mode;
        if (mode != "auto") _lastEffectiveTheme = mode;
        SaveConfig();
        PushHostMessage();
    }

    private static System.Drawing.Icon CreateMinimalTrayIcon()
    {
        using var bmp = new System.Drawing.Bitmap(32, 32);
        using var g = System.Drawing.Graphics.FromImage(bmp);
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        using var bg = new System.Drawing.SolidBrush(System.Drawing.Color.FromArgb(255, 47, 102, 122));
        using var moon = new System.Drawing.SolidBrush(System.Drawing.Color.FromArgb(255, 223, 192, 130));
        g.FillEllipse(bg, 2, 2, 28, 28);
        g.FillEllipse(moon, 9, 8, 12, 12);
        using var cut = new System.Drawing.SolidBrush(System.Drawing.Color.FromArgb(255, 47, 102, 122));
        g.FillEllipse(cut, 13, 6, 11, 11);
        return System.Drawing.Icon.FromHandle(bmp.GetHicon());
    }

    private void LoadConfig()
    {
        try
        {
            if (File.Exists(_configFile))
            {
                var c = JsonSerializer.Deserialize<OverlayConfig>(File.ReadAllText(_configFile));
                if (c != null) _cfg = c;
            }
        }
        catch { }
    }

    private void SaveConfig()
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_configFile)!);
            File.WriteAllText(_configFile, JsonSerializer.Serialize(_cfg, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch { }
    }

    private void ExitCleanly()
    {
        SystemEvents.SessionSwitch -= OnSessionSwitch;
        SystemEvents.PowerModeChanged -= OnPowerModeChanged;
        SystemEvents.DisplaySettingsChanged -= OnDisplaySettingsChanged;
        _trackTimer?.Stop();
        _stateTimer?.Stop();
        _watchdogTimer?.Stop();
        if (_tray != null) { _tray.Visible = false; _tray.Dispose(); _tray = null; }
        _uia.Dispose();
        try { _webView?.Dispose(); } catch { }
        try { _win?.Close(); } catch { }
        Shutdown();
    }

    [STAThread]
    public static void Main(string[] args)
    {
        using var mutex = new Mutex(true, "Local\\MistLakeOwlOverlaySingleInstance", out bool isNew);
        if (!isNew) return;

        string ReadArg(string prefix, string fallback)
        {
            foreach (var a in args)
                if (a.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    return a[prefix.Length..].Trim('"');
            return fallback;
        }

        string baseDir = AppContext.BaseDirectory;
        string defaultHtml = Path.GetFullPath(Path.Combine(baseDir, "..", "..", "companion", "overlay.html"));
        string defaultData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
            ".gemini", "config", "plugin-data", "mist-lake-owl");

        string htmlPath = ReadArg("--html=", defaultHtml);
        string dataDir = ReadArg("--data-dir=", defaultData);
        int.TryParse(ReadArg("--parent-pid=", "0"), out int parentPid);

        if (!File.Exists(htmlPath)) return;

        var app = new OverlayApp(htmlPath, dataDir, parentPid);
        app.Run();
    }
}
