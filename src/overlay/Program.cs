using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;

namespace MistLakeOverlay;

internal sealed class OverlayConfig
{
    public bool Visible { get; set; } = true;
    public bool PatrolEnabled { get; set; } = true;
    public bool UseUiaTracking { get; set; } = true;
    public string ThemeOverride { get; set; } = "auto"; // "auto" | "light" | "dark"
    public double OffsetX { get; set; } = 0;
    public double OffsetY { get; set; } = 0;
}

public sealed class OverlayApp : System.Windows.Application
{
    private readonly string _htmlPath;
    private readonly string _stateFile;
    private readonly string _configFile;
    private readonly string _diagFile;
    private readonly int _parentPid;

    private Window? _win;
    private WebView2CompositionControl? _webView;
    private IntPtr _selfHwnd;
    private IntPtr _lastAgyHwnd;
    private Forms.NotifyIcon? _tray;
    private Forms.ToolStripMenuItem? _menuVisible;
    private Forms.ToolStripMenuItem? _menuPatrol;

    private readonly UiaComposerTracker _uia = new();
    private OverlayConfig _cfg = new();

    private DispatcherTimer? _trackTimer;
    private DispatcherTimer? _stateTimer;
    private DispatcherTimer? _watchdogTimer;

    private bool _webReady;
    private string _webError = "";
    private bool _isHiddenByGate = true;
    private bool _isDragging;
    private Win32Native.POINT _dragStartCursor;
    private double _dragStartOffX, _dragStartOffY;
    private bool _wasClickThrough = true;
    private double _lastCursorNormX = -1;
    private double _lastCursorNormY = -1;
    private string _lastEffectiveTheme = "light";
    private double _lastTrackDipW = 480;
    private DateTime _lastStateWriteUtc = DateTime.MinValue;
    private string _lastStateJson = "";
    private long _lastThemeSampleMs;
    private long _lastDiagWriteMs;
    private long _lastCursorPushMs;
    private int _missingAgyTicks;
    private Win32Native.RECT _lastOverlayRect;
    private Win32Native.RECT _lastComposerRect;

    public OverlayApp(string htmlPath, string dataDir, int parentPid)
    {
        _htmlPath = htmlPath;
        _stateFile = Path.Combine(dataDir, "state.json");
        _configFile = Path.Combine(dataDir, "overlay-config.json");
        _diagFile = Path.Combine(dataDir, "overlay-diag.json");
        _parentPid = parentPid;
        LoadConfig();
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
            ShowActivated = false,
        };

        _webView = new WebView2CompositionControl
        {
            DefaultBackgroundColor = System.Drawing.Color.Transparent,
        };
        _win.Content = _webView;
        _win.SourceInitialized += OnWindowSourceInitialized;
        _win.Show();
        if (_selfHwnd != IntPtr.Zero)
            Win32Native.ShowWindow(_selfHwnd, Win32Native.SW_HIDE);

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

    private async Task InitWebViewAsync()
    {
        try
        {
            string userDataDir = Path.Combine(Path.GetDirectoryName(_configFile)!, "webview2-cache");
            Directory.CreateDirectory(userDataDir);
            var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
            await _webView!.EnsureCoreWebView2Async(env);

            var s = _webView.CoreWebView2.Settings;
            s.AreDefaultContextMenusEnabled = false;
            s.AreDevToolsEnabled = false;
            s.IsStatusBarEnabled = false;
            s.IsZoomControlEnabled = false;

            _webView.CoreWebView2.NavigationCompleted += (_, args) =>
            {
                _webReady = args.IsSuccess;
                if (!args.IsSuccess) _webError = $"nav-fail:{args.WebErrorStatus}";
                PushHostMessage();
                WriteDiag(force: true);
            };

            string html = File.ReadAllText(_htmlPath);
            _webView.NavigateToString(html);
        }
        catch (Exception ex)
        {
            _webError = ex.ToString();
            WriteDiag(force: true);
        }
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
        // so the watercolor titmouse / owl can hop & patrol smoothly left-and-right at 60fps!
        const double dipH = 114;
        double dipW;
        int physX, physY;

        if (hasComposer)
        {
            dipW = Math.Clamp(composerRect.Width / dpi, 240, 1180);
            physX = composerRect.Left;
            // Rest bird's foot baseline (y=93% of 88px bird canvas) squarely onto the composer card's top border!
            physY = composerRect.Top - (int)((dipH - 22) * dpi);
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

        if (_isHiddenByGate)
        {
            Win32Native.ShowWindow(_selfHwnd, Win32Native.SW_SHOWNOACTIVATE);
            _isHiddenByGate = false;
        }

        Win32Native.PositionJustAbove(_selfHwnd, targetHwnd, physX, physY, physW, physH);

        if (_cfg.ThemeOverride == "auto" && nowMs - _lastThemeSampleMs >= 1500)
        {
            _lastThemeSampleMs = nowMs;
            var isDark = Win32Native.SampleTargetIsDark(winRect, dpi);
            if (isDark.HasValue)
            {
                string nextTheme = isDark.Value ? "dark" : "light";
                if (nextTheme != _lastEffectiveTheme)
                {
                    _lastEffectiveTheme = nextTheme;
                    PushHostMessage();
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
        if (!_isHiddenByGate && _selfHwnd != IntPtr.Zero)
        {
            Win32Native.ShowWindow(_selfHwnd, Win32Native.SW_HIDE);
            _isHiddenByGate = true;
        }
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
                    _lastStateJson = File.ReadAllText(_stateFile);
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
        var payload = new
        {
            theme = _lastEffectiveTheme,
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
                uiaActive = _uia.LastHitFromUia,
                uiaStatus = _uia.LastStatus,
                theme = _lastEffectiveTheme,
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
        if (_tray != null)
        {
            _tray.Text = _cfg.Visible
                ? "澄湖伙伴：已显示（双击隐藏 · Alt+拖动微调）"
                : "澄湖伙伴：已隐藏（双击恢复显示）";
        }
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

        var itemThemeAuto = new Forms.ToolStripMenuItem("明暗：跟随 Antigravity（自动）", null, (_, _) => SetThemeOverride("auto"));
        var itemThemeDay = new Forms.ToolStripMenuItem("明暗：锁定白天 · 小山雀", null, (_, _) => SetThemeOverride("light"));
        var itemThemeNight = new Forms.ToolStripMenuItem("明暗：锁定夜晚 · 猫头鹰", null, (_, _) => SetThemeOverride("dark"));
        var itemResetPos = new Forms.ToolStripMenuItem("重置 Alt 拖拽偏移", null, (_, _) =>
        {
            _cfg.OffsetX = 0;
            _cfg.OffsetY = 0;
            SaveConfig();
        });
        var itemQuit = new Forms.ToolStripMenuItem("退出浮窗", null, (_, _) => ExitCleanly());

        menu.Items.Add(_menuVisible);
        menu.Items.Add(_menuPatrol);
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add(itemThemeAuto);
        menu.Items.Add(itemThemeDay);
        menu.Items.Add(itemThemeNight);
        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add(itemUia);
        menu.Items.Add(itemResetPos);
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
        _trackTimer?.Stop();
        _stateTimer?.Stop();
        _watchdogTimer?.Stop();
        if (_tray != null) { _tray.Visible = false; _tray.Dispose(); _tray = null; }
        _uia.Dispose();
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
