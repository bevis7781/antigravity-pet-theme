using System.Runtime.InteropServices;

namespace MistLakeOverlay;

internal static class Win32Native
{
    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_TRANSPARENT = 0x00000020;
    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int WS_EX_LAYERED = 0x00080000;
    public const int WS_EX_NOACTIVATE = 0x08000000;

    public const int SW_HIDE = 0;
    public const int SW_SHOWNOACTIVATE = 4;

    public const uint SWP_NOSIZE = 0x0001;
    public const uint SWP_NOMOVE = 0x0002;
    public const uint SWP_NOACTIVATE = 0x0010;
    public const uint SWP_SHOWWINDOW = 0x0040;
    public const uint SWP_HIDEWINDOW = 0x0080;

    public static readonly IntPtr HWND_TOP = IntPtr.Zero;
    public static readonly IntPtr HWND_TOPMOST = new(-1);
    public static readonly IntPtr HWND_NOTOPMOST = new(-2);
    public const uint GW_HWNDPREV = 3;
    public const uint GW_OWNER = 4;

    public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    public const int VK_MENU = 0x12; // Alt key

    public const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
        public int Width => Right - Left;
        public int Height => Bottom - Top;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT
    {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT lpPoint);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
    [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);

    [DllImport("gdi32.dll")] public static extern uint GetPixel(IntPtr hdc, int nXPos, int nYPos);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

    [DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr hObject);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    public static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, System.Text.StringBuilder lpExeName, ref uint lpdwSize);

    public static bool GetVisualWindowRect(IntPtr hwnd, out RECT rect)
    {
        if (DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, out rect, Marshal.SizeOf<RECT>()) == 0
            && rect.Width > 0 && rect.Height > 0)
        {
            return true;
        }
        return GetWindowRect(hwnd, out rect);
    }

    public static string GetProcessBaseNameLower(uint pid)
    {
        if (pid <= 4) return string.Empty;
        var h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (h == IntPtr.Zero) return string.Empty;
        try
        {
            var sb = new System.Text.StringBuilder(512);
            uint len = (uint)sb.Capacity;
            if (!QueryFullProcessImageName(h, 0, sb, ref len)) return string.Empty;
            var full = sb.ToString();
            int idx = full.LastIndexOfAny(['\\', '/']);
            return (idx >= 0 ? full[(idx + 1)..] : full).ToLowerInvariant();
        }
        finally
        {
            CloseHandle(h);
        }
    }

    public static bool IsPlausibleMainWindow(IntPtr hwnd, IntPtr selfHwnd)
    {
        if (hwnd == IntPtr.Zero || hwnd == selfHwnd) return false;
        if (!IsWindowVisible(hwnd) || IsIconic(hwnd)) return false;
        long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
        if ((ex & WS_EX_TOOLWINDOW) != 0) return false;
        if (GetWindow(hwnd, GW_OWNER) != IntPtr.Zero) return false;
        if (!GetVisualWindowRect(hwnd, out var r)) return false;
        return r.Width >= 360 && r.Height >= 260;
    }

    public static double GetWindowDpiScale(IntPtr hwnd)
    {
        uint dpi = GetDpiForWindow(hwnd);
        if (dpi < 72 || dpi > 480) dpi = 96;
        return dpi / 96.0;
    }

    public static void SetClickThrough(IntPtr hwnd, bool clickThrough)
    {
        long ex = GetWindowLongPtr(hwnd, GWL_EXSTYLE).ToInt64();
        ex |= WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        if (clickThrough) ex |= WS_EX_TRANSPARENT;
        else ex &= ~WS_EX_TRANSPARENT;
        SetWindowLongPtr(hwnd, GWL_EXSTYLE, new IntPtr(ex));
    }

    /// <summary>
    /// Places overlay above the active foreground Antigravity window using HWND_TOPMOST
    /// (paired with strict foreground gating so it hides immediately whenever AGY loses focus,
    /// plus click-through + cursor proximity fade to 14% so it never blocks menus or typing).
    /// </summary>
    public static void PositionJustAbove(IntPtr overlayHwnd, IntPtr targetHwnd, int x, int y, int w, int h)
    {
        SetWindowPos(overlayHwnd, HWND_TOPMOST, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }

    public readonly record struct TargetThemeSample(bool IsDark, string ThemeFamily);

    /// <summary>
    /// Samples 3 safe window-chrome margin pixels (left gutter & top header) and takes the median RGB
    /// to reliably infer both Light/Dark mode and ThemeFamily ("gemini-chan" vs "mist-lake")
    /// without ever hitting sidebar buttons or breaking when the sidebar is collapsed.
    /// Zero file access, zero config reading, zero text reading.
    /// </summary>
    public static TargetThemeSample? SampleTargetTheme(RECT winRect, double dpiScale)
    {
        IntPtr hdc = GetDC(IntPtr.Zero);
        if (hdc == IntPtr.Zero) return null;
        try
        {
            (int dx, int dy)[] offsets =
            [
                ((int)(10 * dpiScale), (int)(48 * dpiScale)),
                ((int)(10 * dpiScale), (int)(220 * dpiScale)),
                ((int)(420 * dpiScale), (int)(48 * dpiScale)),
            ];
            int[] rs = new int[3];
            int[] gs = new int[3];
            int[] bs = new int[3];
            int count = 0;
            foreach (var (dx, dy) in offsets)
            {
                int sx = winRect.Left + dx;
                int sy = winRect.Top + dy;
                if (sx <= winRect.Left || sx >= winRect.Right || sy <= winRect.Top || sy >= winRect.Bottom)
                    continue;
                uint pixel = GetPixel(hdc, sx, sy);
                if (pixel == 0xFFFFFFFF) continue;
                rs[count] = (int)(pixel & 0xFF);
                gs[count] = (int)((pixel >> 8) & 0xFF);
                bs[count] = (int)((pixel >> 16) & 0xFF);
                count++;
            }
            if (count == 0) return null;
            Array.Sort(rs, 0, count);
            Array.Sort(gs, 0, count);
            Array.Sort(bs, 0, count);
            int r = rs[count / 2];
            int g = gs[count / 2];
            int b = bs[count / 2];
            double lum = 0.299 * r + 0.587 * g + 0.114 * b;
            bool isDark = lum < 128.0;
            // Gemini-chan Starlight chrome has a distinct blue-violet/lavender bias:
            // Light chrome RGB(229,226,242): B-R=+13, B-G=+16
            // Dark chrome  RGB(17,18,34):    B-R=+17, B-G=+16
            // Mist Lake chrome is warm cream (R>B) or cool teal-slate (B-G<=4).
            bool isAstralIndigo = (b - g >= 6) && (b - r >= 6);
            string family = isAstralIndigo ? "gemini-chan" : "mist-lake";
            return new TargetThemeSample(isDark, family);
        }
        finally
        {
            ReleaseDC(IntPtr.Zero, hdc);
        }
    }
}
