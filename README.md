<div align="center">

# Mist Lake · Antigravity Pet & Theme

**English** | [简体中文](README.zh-CN.md)

**A zero-injection animated composer pet + hand-painted watercolor Light & Dark theme plugin for Google Antigravity.**

[![License: MIT](https://img.shields.io/badge/License-MIT-2f667a?style=flat-square)](LICENSE)
[![Antigravity](https://img.shields.io/badge/Antigravity-Theme%20%2B%20Hooks%20%2B%20Sidecar-336951?style=flat-square)](#how-it-works)
[![Zero Injection](https://img.shields.io/badge/Zero%20CDP-Zero%20Injection-336951?style=flat-square)](#compliance--privacy)
[![Overlay](https://img.shields.io/badge/Windows%2010%2F11-60fps%20WebGL-536373?style=flat-square)](#quick-start)

<sub><b>Platform support:</b> Windows 10/11 (Full 60fps Composer Pet + Themes + MCP Panel) · macOS / Linux (Watercolor Themes + MCP Panel)</sub>

<br />

<img src="docs/images/companion-demo.gif" width="90%" alt="Live 60fps watercolor titmouse and moonlit owl patrolling along the Antigravity composer top rim" />
<br />
<sub><i>Live output from the real 60fps WebGL overlay engine rendered over a synthetic Antigravity composer UI (no real session data).</i></sub>

</div>

<br />

> ⭐ If you enjoy having a calm watercolor companion perched on your Antigravity composer, consider giving this repo a Star!

## What you get in 5 seconds

| Feature | What it does |
| :--- | :--- |
| 🐦 **Day & Night Composer Pet** | **Daytime Forest Titmouse** / **Nighttime Moonlit Owl** auto-follows Antigravity's Light/Dark mode, hops along the top edge of the composer at 60fps, and reacts live to Agent turns (`thinking` / `working` / `done` / `error`). |
| 🎨 **Watercolor Dual Themes** | Eye-friendly warm paper Light (`#f4f2ec`) and soft lake charcoal Dark (`#171b1f`) with hand-painted wallpapers and 18-token Prism syntax highlighting (**WCAG AA** verified). |
| 🪶 **Zero Distraction** | Starts and stops automatically via official Antigravity Sidecar. **100% click-through**, gently fades to 14% only when your cursor nears the bird (±68px), and hides instantly when switching apps. |
| 🛡️ **100% Compliant & Local** | Official plugin primitives only (`themes`, `hooks.json`, `sidecar.json`, optional MCP App). **Zero CDP**, **zero `app.asar` patching**, **zero text reading**, **zero telemetry**. |

---

## Watercolor Themes · Day × Night

<p align="center">
  <img src="plugins/mist-lake-owl/assets/home-light.webp" width="49%" alt="Mist Lake Daytime Watercolor Theme" />
  <img src="plugins/mist-lake-owl/assets/home-dark.webp" width="49%" alt="Moonlit Mist Lake Nighttime Watercolor Theme" />
  <br />
  <sub><b>Mist Lake (Light)</b> · Body contrast 12.66:1 &nbsp;|&nbsp; <b>Moonlit Mist Lake (Dark)</b> · Body contrast 13.95:1</sub>
</p>

- **Three-layer wallpapers**: watercolor landscape on Home (clean lower negative space for Antigravity's native scrim), subtle mist SVG in Chat, and a calm horizontal backing on the reading column.
- **Optional timeline panel**: keep the sidebar closed by default; open **`澄湖伙伴`** from the `+` menu only when you want a full step-by-step tool timeline (MCP App).

---

## Quick Start

### Option 1 · One-Sentence Install via Antigravity Agent (Recommended)

No `.NET SDK`, no `git clone`, no manual compilation required — our [GitHub Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) ship a self-contained Windows x64 archive built transparently by GitHub Actions.

Just paste this sentence into **Antigravity**:

```text
Install the Mist Lake plugin from https://github.com/bevis7781/antigravity-pet-theme/releases/latest: download mist-lake-owl-win-x64.zip on Windows (or mist-lake-owl-theme-only.zip on macOS/Linux), extract it directly into ~/.gemini/config/plugins/mist-lake-owl/ so plugin.json sits at ~/.gemini/config/plugins/mist-lake-owl/plugin.json, and let me know when it's ready to enable in Plugins.
```

Then in **Antigravity**:
1. Open **Plugins → Installed → 澄湖青岚 · Mist Lake** and click **Apply**.
2. On Windows 10/11, the watercolor bird automatically perches on your composer rim via the official Sidecar.
3. Right-click the **crescent tray icon** in the Windows system tray to toggle visibility, roaming patrol, Day/Night lock, UIA lock, or reset position.

### Option 2 · Manual Download (Zero Build Tools)

1. Download from [Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest):
   - **Windows 10/11 (Full — Themes + 60fps Pet)**: `mist-lake-owl-win-x64.zip` *(self-contained; no .NET Runtime needed)*
   - **macOS / Linux (Themes + MCP Panel)**: `mist-lake-owl-theme-only.zip`
2. Extract all files into `~/.gemini/config/plugins/mist-lake-owl/` (make sure `plugin.json` is directly inside that folder), then apply the theme in **Plugins**.

<details>
<summary><b>Option 3 · Build from Source (Developers)</b></summary>

**Requirements**: Node.js 22+ · Windows 10/11 + .NET 10 SDK (only for compiling the native Windows overlay).

```bash
git clone https://github.com/bevis7781/antigravity-pet-theme.git
cd antigravity-pet-theme

npm install
npm run build          # Bundles MCP server, 60fps WebGL overlay, and .NET 10 host
npm run check          # Verifies WCAG AA contrast, SVG safety, and theme schema
npm run install:local  # Lock-free hot-sync to ~/.gemini/config/plugins/mist-lake-owl/
```

</details>

### Controls & Customization

| Action | How |
| :--- | :--- |
| **Fine-tune vertical / horizontal perch** | Hold **`Alt` + Left Drag** on the bird (auto-saved locally) |
| **Toggle show/hide or roaming patrol** | Right-click the system tray icon (`Show companion` / `Roam along composer`) |
| **Upgrade to custom 60fps WebM clips** | `node scripts/import-webm.mjs ./clip.mp4 night thinking --fps=60 && npm run build && npm run install:local` |

Supported hot-swap WebM slots: `day` / `night` × `idle` / `thinking` / `working` / `completed` / `error`.

---

## How It Works

```text
Google Antigravity (Official Plugin API — Zero Patch, Zero CDP)
├── themes/{light,dark}.json + assets/*       → Native watercolor themes, syntax tokens & wallpapers
├── hooks.json → companion/hook-reporter.mjs  → Official Lifecycle Hooks atomically write PLUGIN_DATA/state.json
├── sidecars/overlay_host/                    → .NET 10 + WebView2CompositionControl transparent runway
│     ├── COM UIA 3.0 (CUIAutomation8Class)   → Read-only composer bounding rectangle (cached <1ms)
│     └── WebGL 44×34 Mesh + WebM Dual-Slot   → 60fps skeletal hopping, blinking, particles & live pill
└── mcp_config.json → companion/server.mjs    → Optional aux_pane timeline panel (MCP App)
```

---

## Compliance & Privacy

- **Independent community project**: Not affiliated with, endorsed by, or sponsored by Google or the Antigravity team.
- **Zero client modification**: Never patches Antigravity binaries or `app.asar`, never enables or connects to CDP debugging ports, and never injects JS/DLLs into the Antigravity process.
- **Read-only geometry, never reads text**: Windows UI Automation queries only `ControlType`, `Name`, and `BoundingRectangle` to align with the composer rim — it **never invokes `ValuePattern` or reads prompts, chat content, source code, or credentials**.
- **100% local & zero telemetry**: No analytics, no outbound network calls; state and settings stay inside local `PLUGIN_DATA`.

---

## Acknowledgments

Inspired by Google Antigravity's official customization stack (Themes, Lifecycle Hooks, Sidecars, MCP Apps) and community explorations around desktop companions and non-intrusive composer overlays (such as `agy-ambient`, `antigravity-pet`, and `antigravity-themes`). All source code and visual assets in this repository were written and created independently from scratch.

## License

Released under the [MIT License](LICENSE). See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for SDK and dependency attributions.
