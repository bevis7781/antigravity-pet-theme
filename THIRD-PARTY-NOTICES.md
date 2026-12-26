# Third-Party Notices

This project (`mist-lake-owl`) is original software licensed under the [MIT License](LICENSE).
When built from source or distributed as a compiled release bundle, it uses the following third-party open-source packages and SDKs:

| Package | License | Usage |
| :--- | :--- | :--- |
| `@modelcontextprotocol/sdk` | MIT | Official Model Context Protocol server SDK for the optional side-pane timeline panel. |
| `@modelcontextprotocol/ext-apps` | MIT | Official MCP Apps client bridge for host theme synchronization and app-only tool calls. |
| `zod` | MIT | Runtime schema validation dependency used by MCP SDK. |
| `esbuild` | MIT | Build-time bundler (devDependency only; not redistributed). |
| `Interop.UIAutomationClient` | MIT | Windows COM UI Automation 3.0 interop bindings (read-only bounding rectangle lookup). |
| `Microsoft.Web.WebView2` | Microsoft WebView2 SDK License (BSD-style redistribution terms) | Transparent WebView2CompositionControl host for 60fps WebGL rendering on Windows. |
| `Microsoft.Windows.SDK.NET` / `WinRT.Runtime` | MIT / Microsoft .NET Library License | Windows 10 SDK .NET projection used by `WebView2CompositionControl`. |

## Assets & Character Attribution Note

1. **Mist Lake Watercolor Assets (MIT)**
   - The watercolor landscapes and bird cutouts under `plugins/mist-lake-owl/assets/home-*.webp` and `plugins/mist-lake-owl/assets/companion/*.webp` were newly created for this project and post-processed via [scripts/cutout-watercolor.py](scripts/cutout-watercolor.py). They are covered by the repository's MIT License.

2. **Gemini-chan / Gemini 娘 Fan Derivative Pack (Excluded from MIT Commercial Sublicensing)**
   - Character design credit: Bilibili creator **ZipZipPipe** (<https://space.bilibili.com/4168597>), shared openly for community re-creation in [`BV1bARXBYEZz`](https://www.bilibili.com/video/BV1bARXBYEZz/).
   - The chibi sprite sheets (`plugins/mist-lake-owl/assets/pets/gemini-chan/*.webp`), 48fps transparent WebM animation clips (`plugins/mist-lake-owl/assets/pets/gemini-chan/clips/*.webm`), and Starlight Home wallpapers (`plugins/mist-lake-owl/assets/gemini-chan/home-*.webp`) are AI-generated unofficial non-commercial fan derivative assets (not the creator's original drawings). They are **not** sublicensed under MIT for commercial redistribution or sponsored promotion. See [plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md](plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md) for full details and takedown contact.
   - `Gemini` is a registered trademark of Google LLC; this community fan pack is unaffiliated with Google.
