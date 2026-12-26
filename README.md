<div align="center">

# Mist Lake & Gemini-chan · Antigravity Pet & Themes

**English** | [简体中文](README.zh-CN.md)

**A zero-injection extensible composer pet + dual theme plugin for Google Antigravity — switch freely between watercolor birds and a 60fps running/walking/daydreaming chibi Gemini-chan.**

[![License: MIT](https://img.shields.io/badge/Code%20License-MIT-2f667a?style=flat-square)](LICENSE)
[![Antigravity](https://img.shields.io/badge/Antigravity-2%20Dual%20Themes%20%2B%20Pet%20Packs-505bb5?style=flat-square)](#how-it-works)
[![Zero Injection](https://img.shields.io/badge/Zero%20CDP-Zero%20Injection-336951?style=flat-square)](#compliance--privacy)
[![Overlay](https://img.shields.io/badge/Windows%2010%2F11-60fps%20WebGL%20%2B%20Sprites-536373?style=flat-square)](#quick-start)

<sub><b>Platform support:</b> Windows 10/11 (Full 60fps Switchable Composer Pets + 2 Dual Themes + MCP Panel) · macOS / Linux (2 Dual Themes + MCP Panel)</sub>

<br />

<img src="docs/images/gemini-chan-demo.gif" width="90%" alt="Live 60fps chibi Gemini-chan sitting, walking, running, and celebrating on the Antigravity composer top rim" />
<br />
<sub><i><b>Gemini-chan Chibi Pack</b> — sits dangling her feet on the composer rim, strolls, dashes with 4-point star trails, and cheers on task completion.</i></sub>

<br />

<img src="docs/images/companion-demo.gif" width="90%" alt="Live 60fps watercolor titmouse and moonlit owl patrolling along the Antigravity composer top rim" />
<br />
<sub><i><b>Mist Lake Watercolor Pack</b> — daytime titmouse and nighttime moonlit owl hopping along the composer rim (rendered live on a synthetic composer UI; zero real session data).</i></sub>

</div>

<br />

> ⭐ If you enjoy having a switchable 60fps companion (chibi Gemini-chan or watercolor birds) perched on your Antigravity composer, consider giving this repo a Star!

## What you get in 5 seconds

| Feature | What it does |
| :--- | :--- |
| ✨ **Switchable Pet Packs** | Switch anytime from the system tray (or **auto-follow your active theme**): **Chibi Gemini-chan** (**48fps transparent WebM** loops for sitting daydream, walking, running & thinking with 4-point stars + instant sprite fallback) or **Mist Lake Birds** (Daytime Titmouse / Nighttime Owl). |
| 🎨 **Two Dual-Mode Themes** | **Mist Lake** (warm paper `#f4f2ec` / lake charcoal `#171b1f`) and **Starlight Gemini-chan** (moonlit mist `#f5f4fa` / astral indigo `#151624`) — both 18-token Prism highlighted and **WCAG AA** verified. |
| 🪶 **Adaptive Perch & Self-Healing** | Locks onto Antigravity's native `surface-composer` card and smoothly rises with multi-line input growth; **100% click-through**, zero wrong-pet flash on window switch, fades to 14% near cursor, and auto-recovers after Windows sleep or display changes. |
| 🛡️ **100% Compliant & Local** | Official plugin primitives only (`themes`, `hooks.json`, `sidecar.json`, optional MCP App). **Zero CDP**, **zero `app.asar` patching**, **zero text reading**, **zero telemetry**. |

---

## Included Themes · Day × Night

<p align="center">
  <img src="plugins/mist-lake-owl/assets/gemini-chan/home-light.webp" width="49%" alt="Starlight Gemini-chan Daytime Theme" />
  <img src="plugins/mist-lake-owl/assets/gemini-chan/home-dark.webp" width="49%" alt="Starlight Gemini-chan Nighttime Theme" />
  <br />
  <sub><b>星穹双子 · Gemini 娘 (Light)</b> · Body contrast 14.06:1 &nbsp;|&nbsp; <b>星穹双子 · Gemini 娘 (Dark)</b> · Body contrast 14.75:1</sub>
</p>

<p align="center">
  <img src="plugins/mist-lake-owl/assets/home-light.webp" width="49%" alt="Mist Lake Daytime Watercolor Theme" />
  <img src="plugins/mist-lake-owl/assets/home-dark.webp" width="49%" alt="Moonlit Mist Lake Nighttime Watercolor Theme" />
  <br />
  <sub><b>Mist Lake (Light)</b> · Body contrast 12.66:1 &nbsp;|&nbsp; <b>Moonlit Mist Lake (Dark)</b> · Body contrast 13.95:1</sub>
</p>

- **Three-layer wallpapers**: Home illustrations with generous negative space for Antigravity's native scrim (Adult Gemini-chan observatory + Mist Lake watercolor), subtle ambient SVGs in Chat, and a calm backing on the reading column.
- **Optional timeline panel**: keep the sidebar closed by default; open **`澄湖伙伴`** from the `+` menu only when you want a full step-by-step tool timeline (MCP App).

---

## Quick Start

### Option 1 · One-Sentence Install via Antigravity Agent (Recommended)

No `.NET SDK`, no `git clone`, no manual compilation required — our [GitHub Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) ship a self-contained Windows x64 archive built transparently by GitHub Actions.

Just paste this sentence into **Antigravity**:

```text
Install the Mist Lake & Gemini-chan plugin from https://github.com/bevis7781/antigravity-pet-theme/releases/latest: download mist-lake-owl-win-x64.zip on Windows (or mist-lake-owl-theme-only.zip on macOS/Linux), extract it directly into ~/.gemini/config/plugins/mist-lake-owl/ so plugin.json sits at ~/.gemini/config/plugins/mist-lake-owl/plugin.json, and let me know when it's ready to enable in Plugins.
```

Then in **Antigravity**:
1. Open **Plugins → Installed → Mist Lake & Gemini 娘** and click **Apply** on either **`星穹双子 · Gemini 娘`** or **`澄湖青岚 · Mist Lake`**.
2. On Windows 10/11, the composer pet starts automatically via the official Sidecar and **auto-switches to match your active theme** (Gemini-chan Chibi ↔ Mist Lake Birds).
3. Right-click the **crescent tray icon** in the Windows system tray to switch pets manually (`Switch Pet`), toggle show/hide or roaming patrol, lock Light/Dark mode, reload surface, or reset position.

### Option 2 · Manual Download (Zero Build Tools)

1. Download from [Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest):
   - **Windows 10/11 (Full — Both Dual Themes + 60fps Switchable Pets)**: `mist-lake-owl-win-x64.zip` *(self-contained; no .NET Runtime needed)*
   - **macOS / Linux (Both Dual Themes + MCP Panel)**: `mist-lake-owl-theme-only.zip`
2. Extract all files into `~/.gemini/config/plugins/mist-lake-owl/` (make sure `plugin.json` is directly inside that folder), then apply either theme in **Plugins**.

<details>
<summary><b>Option 3 · Build from Source (Developers)</b></summary>

**Requirements**: Node.js 22+ · Windows 10/11 + .NET 10 SDK (only for compiling the native Windows overlay).

```bash
git clone https://github.com/bevis7781/antigravity-pet-theme.git
cd antigravity-pet-theme

npm install
npm run build          # Bundles MCP server, lightweight overlay.html, and .NET 10 host
npm run check          # Verifies WCAG AA contrast, SVG safety, and all Pet Pack assets
npm run doctor         # Full zero-injection redline, packaging freshness & live overlay health gate
npm run tweak          # Local visual workbench (press F5 for live sliders & write-back to pet.json)
npm run install:local  # Lock-free hot-sync to ~/.gemini/config/plugins/mist-lake-owl/
```

</details>

### Controls & Customization

| Action | How |
| :--- | :--- |
| **Switch pets freely** | Right-click the tray icon → **`Switch Pet (Pet Pack)`** (`Auto-follow theme` / `Gemini-chan Chibi` / `Mist Lake Birds`) |
| **Fine-tune perch position** | Hold **`Alt` + Left Drag** on the pet (auto-saved locally) |
| **Toggle show/hide or roaming** | Right-click the system tray icon (`Show companion` / `Roam along composer`) |
| **Import 60fps WebM clips** | `node scripts/import-webm.mjs ./run.mp4 run --pet=gemini-chan --fps=60` (or `night thinking` for birds) |

---

## How It Works

```text
Google Antigravity (Official Plugin API — Zero Patch, Zero CDP)
├── themes/{light,dark,gemini-chan-light,gemini-chan-dark}.json → Two dual-mode themes & 3-layer wallpapers
├── hooks.json → companion/hook-reporter.mjs                    → Lifecycle Hooks atomically write PLUGIN_DATA/state.json
├── sidecars/overlay_host/                                      → .NET 10 + WebView2CompositionControl + D3DImage self-healing
│     ├── WebView2 VirtualHost (https://pet-assets.local/)      → Zero-limit local Pet Pack loader (assets/pets/*/pet.json)
│     ├── COM UIA 3.0 + 3-Point Median Chrome Sampler           → Read-only composer rect & auto theme/mode detection
│     └── Dual Render Engines (WebGL 2.5D + 60fps Sprites)      → Watercolor birds & chibi run/walk/sit-daydream + WebM slots
└── mcp_config.json → companion/server.mjs                      → Optional aux_pane timeline panel (MCP App)
```

---

## Compliance & Privacy

- **Independent community project**: Not affiliated with, endorsed by, or sponsored by Google or the Antigravity team.
- **Zero client modification**: Never patches Antigravity binaries or `app.asar`, never enables or connects to CDP debugging ports, and never injects JS/DLLs into the Antigravity process.
- **Read-only geometry, never reads text**: Windows UI Automation queries only `ControlType`, `Name`, and `BoundingRectangle` to align with the composer rim — it **never invokes `ValuePattern` or reads prompts, chat content, source code, or credentials**.
- **100% local & zero telemetry**: No analytics, no outbound network calls; state and settings stay inside local `PLUGIN_DATA`.

---

## Acknowledgments & Artwork Attribution

- **Gemini-chan Character Design**: Credit to Bilibili creator **[ZipZipPipe](https://space.bilibili.com/4168597)** (openly shared for community re-creation in [`BV1bARXBYEZz`](https://www.bilibili.com/video/BV1bARXBYEZz/)). All Gemini-chan chibi sprites and Starlight wallpapers in this repository are AI-generated unofficial non-commercial fan derivatives; see [plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md](plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md).
- **Platform & Community**: Inspired by Google Antigravity's official customization stack (Themes, Lifecycle Hooks, Sidecars, MCP Apps) and community explorations (`agy-ambient`, `antigravity-pet`, `antigravity-themes`). All source code and original Mist Lake assets were written and created independently from scratch.

## License

- **Source code, `.NET 10` overlay engine, Pet Pack framework, and original Mist Lake assets**: Released under the [MIT License](LICENSE).
- **Gemini-chan fan derivative artwork (`assets/pets/gemini-chan/*.webp`, `assets/pets/gemini-chan/clips/*.webm`, `assets/gemini-chan/home-*.webp`)**: Excluded from MIT commercial sublicensing; for personal & non-commercial community use with credit to ZipZipPipe. See [NOTICE.md](plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
