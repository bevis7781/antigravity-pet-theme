<div align="center">

# 澄湖青岚 · Antigravity 水彩主题与输入框宠物插件

[English](README.md) | **简体中文**

**零注入的 Google Antigravity 桌面宠物 + 手绘水彩日夜主题插件：小山雀与猫头鹰直接站在输入框上沿蹦跳巡游并实时同步 Agent 进度。**

[![License: MIT](https://img.shields.io/badge/License-MIT-2f667a?style=flat-square)](LICENSE)
[![Antigravity](https://img.shields.io/badge/Antigravity-Theme%20%2B%20Hooks%20%2B%20Sidecar-336951?style=flat-square)](#工作原理)
[![Zero Injection](https://img.shields.io/badge/Zero%20CDP-零注入零魔改-336951?style=flat-square)](#合规与隐私边界)
[![Overlay](https://img.shields.io/badge/Windows%2010%2F11-60fps%20WebGL-536373?style=flat-square)](#快速安装)

<sub><b>平台支持：</b>Windows 10/11（完整 60fps 输入框宠物 + 双主题 + MCP 面板）· macOS / Linux（手绘双主题 + MCP 面板）</sub>

<br />

<img src="docs/images/companion-demo.gif" width="90%" alt="60fps 透明水彩小山雀与静夜猫头鹰在 Antigravity 输入框上沿蹦跳巡游演示" />
<br />
<sub><i>由本插件真实 60fps WebGL 透明渲染引擎驱动录制，底图为合成 Antigravity 输入框界面（不含任何真实会话数据）。</i></sub>

</div>

<br />

> ⭐ 如果这只安静又灵动的水彩小鸟让你的 Antigravity 用起来更舒心，欢迎点一个 Star 支持一下！

## 5 秒看懂核心能力

| 特性 | 说明 |
| :--- | :--- |
| 🐦 **日夜双生输入框宠物** | **白天 · 林间小山雀** / **夜晚 · 静夜猫头鹰**自动跟随 Antigravity 明暗主题切换，60fps 沿输入框上沿抛物线跳步巡游，实时同步官方 Hooks 状态（思考 / 执行 / 完成 / 异常）。 |
| 🎨 **护眼手绘水彩双模式主题** | 白天温润云纸（`#f4f2ec`）+ 夜晚柔和湖炭（`#171b1f`），配套手绘水彩壁纸与 18 项低饱和自然代码高亮（全量通过 **WCAG AA** 对比度校验）。 |
| 🪶 **随启随停、零打扰体验** | 通过官方 Sidecar 随 Antigravity 自动启停，无需手动开面板。**100% 鼠标点击穿透**，仅在光标靠近小鸟本体 ±68px 时轻柔淡隐至 14%，切去其他应用或最小化秒隐。 |
| 🛡️ **100% 官方合规、纯本地** | 仅使用官方插件能力（`themes`、`hooks.json`、`sidecar.json`、可选 MCP App）。**零 CDP、零修改 `app.asar`、零读取输入文本、零联网遥测**。 |

---

## 手绘水彩主题 · 白昼 × 暗夜

<p align="center">
  <img src="plugins/mist-lake-owl/assets/home-light.webp" width="49%" alt="澄湖青岚白昼水彩主题" />
  <img src="plugins/mist-lake-owl/assets/home-dark.webp" width="49%" alt="月影星湖暗夜水彩主题" />
  <br />
  <sub><b>澄湖青岚（白天）</b> · 正文对比度 12.66:1 &nbsp;|&nbsp; <b>月影星湖（夜晚）</b> · 正文对比度 13.95:1</sub>
</p>

- **三层壁纸分工**：主页采用下半区自然留白的手绘湖景适配官方渐变遮罩；对话底图采用极淡微雾 SVG；阅读列铺设护眼衬底。
- **可选完整步骤面板**：平时完全不占侧边栏；需要复盘单轮工具调用与明细耗时时，可在对话 `+` 菜单按需打开 **`澄湖伙伴`**（MCP App）。

---

## 快速安装

### 方式一 · 一句话发给 Antigravity 自动安装（最推荐，零编译环境）

无需安装 `.NET SDK`、无需 `git clone`、无需手动找插件目录——[GitHub Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) 提供由 GitHub Actions 公开源码自动构建的**零依赖自包含压缩包**。

直接把下面这句话复制发给你的 **Antigravity**：

```text
请帮我安装 Mist Lake 插件：从 https://github.com/bevis7781/antigravity-pet-theme/releases/latest 下载最新版本（Windows 下载 mist-lake-owl-win-x64.zip，macOS/Linux 下载 mist-lake-owl-theme-only.zip），直接解压到 ~/.gemini/config/plugins/mist-lake-owl/ 并确保 plugin.json 就在该目录根部，完成后提醒我去 Plugins 里点击 Apply 启用。
```

安装完成后在 **Antigravity** 中：
1. 打开 **Plugins → Installed → 澄湖青岚 · Mist Lake**，点击 **Apply** 应用主题；
2. Windows 10/11 下，水彩小鸟将随官方 Sidecar 自动出现在输入框上沿；
3. 右键 Windows 右下角系统托盘的**青月图标**，随时勾选开关显隐、是否允许沿输入框跑来跑去、手动锁定日/夜形态、UIA 锁框或重置偏移。

### 方式二 · 手动下载压缩包（免编译）

1. 前往 [Releases 页面](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) 下载：
   - **Windows 10/11 完整版（水彩主题 + 60fps 宠物）**：`mist-lake-owl-win-x64.zip` *（自包含运行库，免装 .NET）*
   - **macOS / Linux 纯主题版（水彩主题 + MCP 面板）**：`mist-lake-owl-theme-only.zip`
2. 解压到 `~/.gemini/config/plugins/mist-lake-owl/`（确保 `plugin.json` 直接在该文件夹内），再到 **Plugins** 中启用。

<details>
<summary><b>方式三 · 从源码自行编译（开发者）</b></summary>

**环境要求**：Node.js 22+ · Windows 10/11 + .NET 10 SDK（仅编译 Windows 60fps 透明浮窗时需要）。

```bash
git clone https://github.com/bevis7781/antigravity-pet-theme.git
cd antigravity-pet-theme

npm install
npm run build          # 打包 MCP Server、60fps WebGL 透明引擎并编译 .NET 10 浮窗
npm run check          # 校验 WCAG AA 对比度、保留名冲突与 SVG 安全白名单
npm run install:local  # 无锁热同步到 ~/.gemini/config/plugins/mist-lake-owl/
```

</details>

### 常用控制与进阶玩法

| 操作 | 方式 |
| :--- | :--- |
| **微调停靠位置** | 按住 **`Alt` + 鼠标左键** 拖动小鸟，松手自动本地保存偏移 |
| **显示/隐藏或开关巡游** | 右键右下角青月托盘图标，直接勾选对应选项 |
| **升级 60fps 电影级 WebM 动作包** | `node scripts/import-webm.mjs ./clip.mp4 night thinking --fps=60 && npm run build && npm run install:local` |

支持热插拔替换槽位：`day` / `night` × `idle` / `thinking` / `working` / `completed` / `error`。

---

## 工作原理

```text
Google Antigravity（100% 官方插件机制 — 零补丁、零 CDP）
├── themes/{light,dark}.json + assets/*       → 原生双模式水彩配色、语法高亮与三层壁纸
├── hooks.json → companion/hook-reporter.mjs  → 官方 Lifecycle Hooks 原子写入 PLUGIN_DATA/state.json
├── sidecars/overlay_host/                    → .NET 10 + WebView2CompositionControl 透明跑道浮窗
│     ├── COM UIA 3.0 (CUIAutomation8Class)   → 只读输入框几何矩形外框（限频缓存 <1ms）
│     └── WebGL 44×34 柔性网格 + WebM 双槽    → 60fps 抛物线跳步、眨眼、光尘与实时状态胶囊
└── mcp_config.json → companion/server.mjs    → 可选右侧 aux_pane 完整时间线面板（MCP App）
```

---

## 合规与隐私边界

- **独立开源项目**：与 Google 或 Antigravity 官方团队无任何隶属、赞助或背书关系。
- **零侵入、零魔改客户端**：绝不修改 Antigravity 可执行文件或 `app.asar`，绝不启用或连接 CDP 调试端口，绝不向客户端进程注入任何 JS 或 DLL。
- **只读几何外框、绝不读内容**：Windows UI Automation 仅查询 `ControlType`、`Name` 与 `BoundingRectangle` 来对齐输入框顶边，**绝不调用 `ValuePattern`，绝不读取输入框文字、聊天记录、代码文件或账号凭据**。
- **纯本地、零遥测**：无任何联网请求或统计上报，所有运行状态与偏好均保存在本地 `PLUGIN_DATA`。

---

## 灵感致谢

感谢 Google Antigravity 开放的 Theme / Lifecycle Hooks / Sidecar / MCP Apps 定制体系，同时感谢社区在桌面伴侣与零侵入浮窗方向上的启发（如 `agy-ambient`、`antigravity-pet`、`antigravity-themes`）。本仓库全部源码与水彩美术资源均为独立编写与原创制作，未拷贝上述项目的代码或素材。

## 开源协议

基于 [MIT License](LICENSE) 开源。第三方 SDK 与依赖归属见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
