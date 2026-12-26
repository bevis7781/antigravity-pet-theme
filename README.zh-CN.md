<div align="center">

# 澄湖青岚 & 星穹 Gemini 娘 · Antigravity 多主题与可换宠插件

[English](README.md) | **简体中文**

**零注入的 Google Antigravity 可扩展桌宠 + 双模式护眼主题插件：托盘一键自由切换「水彩小山雀/猫头鹰」或 60fps 跑步/慢走/坐着发呆的「Gemini 娘 · 幼体」。**

[![License: MIT](https://img.shields.io/badge/代码协议-MIT-2f667a?style=flat-square)](LICENSE)
[![Antigravity](https://img.shields.io/badge/Antigravity-双套日夜主题%20%2B%20可扩展宠物包-505bb5?style=flat-square)](#工作原理)
[![Zero Injection](https://img.shields.io/badge/Zero%20CDP-零注入零魔改-336951?style=flat-square)](#合规与隐私边界)
[![Overlay](https://img.shields.io/badge/Windows%2010%2F11-60fps%20WebGL%20%2B%20精灵帧-536373?style=flat-square)](#快速安装)

<sub><b>平台支持：</b>Windows 10/11（完整 60fps 可换宠浮窗 + 两套日夜双主题 + MCP 面板）· macOS / Linux（两套日夜双主题 + MCP 面板）</sub>

<br />

<img src="docs/images/gemini-chan-demo.gif" width="90%" alt="60fps Gemini 娘幼体在 Antigravity 输入框上沿坐着发呆、跑步巡游与欢呼撒星演示" />
<br />
<sub><i><b>Gemini 娘 · 幼体宠物包</b> — 坐输入框顶边悬空晃脚发呆、悠闲慢走、干活元气小跑带四角星尾迹、完成原地欢呼撒星。</i></sub>

<br />

<img src="docs/images/companion-demo.gif" width="90%" alt="60fps 透明水彩小山雀与静夜猫头鹰在 Antigravity 输入框上沿蹦跳巡游演示" />
<br />
<sub><i><b>澄湖水彩小鸟宠物包</b> — 白昼山雀与暗夜猫头鹰沿输入框顶边蹦跳巡游（真实引擎驱动录制，合成输入框界面，零真实会话数据）。</i></sub>

</div>

<br />

> ⭐ 如果这套可自由切换的 60fps 输入框伴侣（Gemini 娘幼体 / 澄湖水彩小鸟）让你的 Antigravity 用起来更舒心，欢迎点一个 Star 支持一下！

## 5 秒看懂核心能力

| 特性 | 说明 |
| :--- | :--- |
| ✨ **自由换宠（Pet Pack）** | 系统托盘一键切换或**跟随当前主题自动联动**：**Gemini 娘 · 幼体**（**48fps 透明 WebM** 坐姿发呆/慢走/奔跑/托腮思考循环 + 四角星尾迹 + 精灵帧即时降级）与 **澄湖水彩小鸟**（白昼山雀/暗夜猫头鹰）。 |
| 🎨 **两套护眼日夜双模式主题** | **星穹双子 · Gemini 娘**（月白星雾 `#f5f4fa` / 深空靛蓝 `#151624` + 成体侧构图主页壁纸）与 **澄湖青岚 · Mist Lake**（温润云纸 / 深夜湖炭），均全量通过 **WCAG AA** 校验。 |
| 🪶 **多行自适应 & 零闪回自愈** | 精准锁定原生 `surface-composer` 输入卡片，随多行输入实时平滑抬升；**100% 点击穿透**、切窗零闪猫头鹰、光标靠近淡隐至 14%，并在锁屏/休眠/切屏后自动重建表面。 |
| 🛡️ **100% 官方合规、纯本地** | 仅使用官方插件能力（`themes`、`hooks.json`、`sidecar.json`、可选 MCP App）。**零 CDP、零修改 `app.asar`、零读取输入文本、零联网遥测**。 |

---

## 内置双模式主题 · 白昼 × 暗夜

<p align="center">
  <img src="plugins/mist-lake-owl/assets/gemini-chan/home-light.webp" width="49%" alt="星穹双子 Gemini 娘白昼主题" />
  <img src="plugins/mist-lake-owl/assets/gemini-chan/home-dark.webp" width="49%" alt="星穹双子 Gemini 娘暗夜主题" />
  <br />
  <sub><b>星穹双子 · Gemini 娘（白天）</b> · 正文对比度 14.06:1 &nbsp;|&nbsp; <b>星穹双子 · Gemini 娘（夜晚）</b> · 正文对比度 14.75:1</sub>
</p>

<p align="center">
  <img src="plugins/mist-lake-owl/assets/home-light.webp" width="49%" alt="澄湖青岚白昼水彩主题" />
  <img src="plugins/mist-lake-owl/assets/home-dark.webp" width="49%" alt="月影星湖暗夜水彩主题" />
  <br />
  <sub><b>澄湖青岚（白天）</b> · 正文对比度 12.66:1 &nbsp;|&nbsp; <b>月影星湖（夜晚）</b> · 正文对比度 13.95:1</sub>
</p>

- **三层壁纸分工**：主页采用柔和留白的成体星穹露台 / 手绘湖景适配官方渐变遮罩；对话底图采用极淡微雾星芒 SVG；阅读列铺设护眼衬底。
- **可选完整步骤面板**：平时完全不占侧边栏；需要复盘单轮工具调用与明细耗时时，可在对话 `+` 菜单按需打开 **`澄湖伙伴`**（MCP App）。

---

## 快速安装

### 方式一 · 一句话发给 Antigravity 自动安装（最推荐，零编译环境）

无需安装 `.NET SDK`、无需 `git clone`、无需手动找插件目录——[GitHub Releases](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) 提供由 GitHub Actions 公开源码自动构建的**零依赖自包含压缩包**。

直接把下面这句话复制发给你的 **Antigravity**：

```text
请帮我安装 Mist Lake & Gemini 娘插件：从 https://github.com/bevis7781/antigravity-pet-theme/releases/latest 下载最新版本（Windows 下载 mist-lake-owl-win-x64.zip，macOS/Linux 下载 mist-lake-owl-theme-only.zip），直接解压到 ~/.gemini/config/plugins/mist-lake-owl/ 并确保 plugin.json 就在该目录根部，完成后提醒我去 Plugins 里点击 Apply 启用。
```

安装完成后在 **Antigravity** 中：
1. 打开 **Plugins → Installed → Mist Lake & Gemini 娘**，按喜好点击应用 **`星穹双子 · Gemini 娘`** 或 **`澄湖青岚 · Mist Lake`**；
2. Windows 10/11 下，宠物将随官方 Sidecar 自动出现在输入框上沿，并**根据当前主题自动联动切换**（星穹主题 → Gemini 娘幼体；澄湖主题 → 水彩山雀/猫头鹰）；
3. 右键 Windows 右下角系统托盘的**青月图标**，随时在 **「切换宠物（Pet Pack）」** 中自由切换宠物，或开关显隐、巡游、明暗锁定、刷新画面与重置偏移。

### 方式二 · 手动下载压缩包（免编译）

1. 前往 [Releases 页面](https://github.com/bevis7781/antigravity-pet-theme/releases/latest) 下载：
   - **Windows 10/11 完整版（两套双模式主题 + 60fps 可换宠）**：`mist-lake-owl-win-x64.zip` *（自包含运行库，免装 .NET）*
   - **macOS / Linux 纯主题版（两套双模式主题 + MCP 面板）**：`mist-lake-owl-theme-only.zip`
2. 解压到 `~/.gemini/config/plugins/mist-lake-owl/`（确保 `plugin.json` 直接在该文件夹内），再到 **Plugins** 中启用。

<details>
<summary><b>方式三 · 从源码自行编译（开发者）</b></summary>

**环境要求**：Node.js 22+ · Windows 10/11 + .NET 10 SDK（仅编译 Windows 60fps 透明浮窗时需要）。

```bash
git clone https://github.com/bevis7781/antigravity-pet-theme.git
cd antigravity-pet-theme

npm install
npm run build          # 打包 MCP Server、轻量 overlay.html 并编译 .NET 10 浮窗
npm run check          # 校验 WCAG AA 对比度、SVG 安全白名单与全部 Pet Pack 素材
npm run doctor         # 一键全量体检（零注入红线、打包新鲜度、署名卫生与实机浮窗状态）
npm run tweak          # 本地可视化调参台（按 F5 呼出实时滑块并一键写回 pet.json）
npm run install:local  # 无锁热同步到 ~/.gemini/config/plugins/mist-lake-owl/
```

</details>

### 常用控制与进阶玩法

| 操作 | 方式 |
| :--- | :--- |
| **自由切换宠物** | 右键青月托盘图标 → **「切换宠物（Pet Pack）」**（跟随当前主题自动切换 / Gemini 娘幼体 / 澄湖小鸟） |
| **微调停靠位置** | 按住 **`Alt` + 鼠标左键** 拖动宠物，松手自动本地保存偏移 |
| **显示/隐藏或开关巡游** | 右键青月托盘图标，直接勾选对应选项（支持一键「刷新/重载宠物画面」） |
| **导入 60fps WebM 动作包** | `node scripts/import-webm.mjs ./run.mp4 run --pet=gemini-chan --fps=60`（水彩鸟用 `night thinking`） |

---

## 工作原理

```text
Google Antigravity（100% 官方插件机制 — 零补丁、零 CDP）
├── themes/{light,dark,gemini-chan-light,gemini-chan-dark}.json → 两套日夜护眼主题与三层壁纸
├── hooks.json → companion/hook-reporter.mjs                    → 官方 Lifecycle Hooks 原子写入 state.json
├── sidecars/overlay_host/                                      → .NET 10 + WebView2CompositionControl + D3DImage 自愈
│     ├── WebView2 虚拟主机（https://pet-assets.local/）        → 零体积限制动态加载任意 Pet Pack（assets/pets/*/pet.json）
│     ├── COM UIA 3.0 + 3 点中位数边栏取色                      → 只读输入框外框、自动感知明暗与主题色系
│     └── 双渲染引擎（WebGL 2.5D + 60fps 精灵帧）               → 水彩鸟与人形幼体跑/走/坐发呆 + WebM 升级槽
└── mcp_config.json → companion/server.mjs                      → 可选右侧 aux_pane 完整时间线面板（MCP App）
```

---

## 合规与隐私边界

- **独立开源项目**：与 Google 或 Antigravity 官方团队无任何隶属、赞助或背书关系。
- **零侵入、零魔改客户端**：绝不修改 Antigravity 可执行文件或 `app.asar`，绝不启用或连接 CDP 调试端口，绝不向客户端进程注入任何 JS 或 DLL。
- **只读几何外框、绝不读内容**：Windows UI Automation 仅查询 `ControlType`、`Name` 与 `BoundingRectangle` 来对齐输入框顶边，**绝不调用 `ValuePattern`，绝不读取输入框文字、聊天记录、代码文件或账号凭据**。
- **纯本地、零遥测**：无任何联网请求或统计上报，所有运行状态与偏好均保存在本地 `PLUGIN_DATA`。

---

## 致谢与角色美术说明

- **Gemini 娘角色设计致谢**：角色设计源自 B 站 UP 主 **[ZipZipPipe](https://space.bilibili.com/4168597)**（作者于视频 [`BV1bARXBYEZz`](https://www.bilibili.com/video/BV1bARXBYEZz/) 简介中开放分享并允许再创作）。本仓库中的 Gemini 娘幼体动画帧与成体星穹主页壁纸为基于参考图生成的非官方非商业同人衍生美术，详见 [NOTICE.md](plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md)。
- **平台与社区启发**：感谢 Google Antigravity 开放的 Theme / Lifecycle Hooks / Sidecar / MCP Apps 定制体系，以及社区在桌面伴侣与零侵入浮窗方向上的启发（`agy-ambient`、`antigravity-pet`、`antigravity-themes`）。本仓库全部程序代码与澄湖水彩原创素材均为独立编写与制作。

## 开源协议

- **代码、.NET 10 浮窗引擎、多宠物包框架与澄湖原创素材**：基于 [MIT License](LICENSE) 开源。
- **Gemini 娘同人衍生美术（`assets/pets/gemini-chan/*.webp`、`assets/pets/gemini-chan/clips/*.webm` 与 `assets/gemini-chan/home-*.webp`）**：不纳入 MIT 商用转授范围，仅随本免费开源插件作署名非商业同人展示，详见 [NOTICE.md](plugins/mist-lake-owl/assets/pets/gemini-chan/NOTICE.md) 与 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
