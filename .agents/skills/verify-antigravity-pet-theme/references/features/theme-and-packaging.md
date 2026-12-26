# 打包、主题与零注入合规红线 — 行为级验证清单

> 本页只写外部可观测行为与实测方法，不抄内部源码实现。改动主题配色、壁纸、构建脚本、CI 发布或合规声明时同步更新。

## 1. 模块包含的核心能力
- **双套日夜护眼主题**：单插件同时注册 `澄湖青岚 · Mist Lake` 与 `星穹双子 · Gemini 娘` 两套 Light/Dark 配对预设，全项通过 WCAG AA 对比度与 SVG 安全白名单。
- **双形态无报错打包**：`build:theme-only` 产出跨平台轻量包，`build:release` 产出 Windows 自包含零 `.NET` 依赖完整包，且 100% 严守零 CDP、零 `app.asar` 魔改、零读文本红线。

## 2. 用户到达路径
- 入口路径：Antigravity **Plugins → Installed → Mist Lake & Gemini 娘 → Themes → Apply**；构建入口 `npm run build` / `npm run build:theme-only` / `npm run build:release` / `npm run doctor`。
- 前置条件：Node.js 22+；构建 Windows 浮窗另需 .NET 10 SDK。

## 3. 驱动与取证方式
- 启动/体检：`npm run doctor`（或离线 `npm run doctor -- --ci`）。
- 核心链路实测命令：
  1. `npm run build:theme-only && npm run check`
  2. `npm run build && npm run check`
  3. `npm run doctor`
- 合格证据：`doctor` 输出 `0 FAIL`（含 `redline`、`theme+packs`、`packaging`、`attribution`、`hygiene` 全绿），`companion/overlay.html` ≤ 100 KiB。

## 4. 常见“假通过”暗坑（重点防呆）
- **暗坑一（`overlay.html` 隐性膨胀）**：若把新宠物包贴图 base64 内联进 `overlay.html`，会导致体积突破 WebView2 限制或启动变慢；必须走虚拟主机按需加载并由 `doctor` 卡死 `<= 100 KiB`。
- **暗坑二（构建陈旧与字节码泄露）**：改完源码没重跑 `npm run build` 或 Python 切图残留 `scripts/__pycache__/*.pyc`（含本机绝对路径），`npm run check` 仍会绿灯，必须依赖 `doctor` 的新鲜度与 `git ls-files` 扫描拦截。
- **暗坑三（署名与许可混用）**：`gemini-chan` 美术不得出现 Pixiv 链接，也不得丢失 `NOTICE.md` 的非 MIT 商用转授边界。
