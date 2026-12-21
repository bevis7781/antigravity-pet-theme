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

## Assets Note

The bundled watercolor illustrations under `plugins/mist-lake-owl/assets/` were newly generated for this project's "Mist Lake / Moonlit Owl" visual system and post-processed via [scripts/cutout-watercolor.py](scripts/cutout-watercolor.py) with alpha color decontamination. No artwork or source code was copied from other theme or pet repositories.
