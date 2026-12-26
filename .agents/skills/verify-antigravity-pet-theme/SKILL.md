---
name: verify-antigravity-pet-theme
description: >-
  工作区专属自验闭环技能：一键体检打包完整性、零注入合规红线、WCAG 主题校验、宠物包清单、
  UIA 输入框精准追踪、WebView2 D3DImage 渲染自愈与视觉调参工作台验真。
---

# verify-antigravity-pet-theme — 工作区自验闭环

凡修改主题配色、壁纸、宠物精灵、UIA 追踪、.NET 浮窗宿主、Hooks、MCP 面板或打包发布脚本，必须在交付前按本技能跑完体检并留真实证据。

> **维护纪律**：凡改动任一核心模块的交互、路径或验收边界，须在**同一次任务中**同步更新 `references/features/` 下对应的功能地图页。

## 1. 一键确定性体检（必跑）

```bash
npm run doctor          # 完整本地体检（合规红线 + 主题/宠物包 + 构建新鲜度 + 本地同步 + 运行态诊断）
npm run doctor -- --ci  # 离线/CI 模式（跳过本机进程与 PLUGIN_DATA 运行态检查）
```

任一项 `[FAIL]` 均须查清根因修复后再重跑，禁止带着红灯或假通过交付。

## 2. 隔离验证防打架规则

- **禁止**在调参、录制或回归测试时覆盖用户正在运行的 Antigravity 主窗口焦点，也不要直接修改用户 `~/.gemini/antigravity/plugin_data/mist-lake-owl/overlay-config.json` 的个人偏好（除明确修复错位偏移外）。
- **视觉与动效隔离验证**：使用本地隔离调参台（零污染线上进程，端口隔离）：
  ```bash
  npm run tweak -- --port=0
  ```
  在独立无头/本地浏览器中按 `F5` 呼出调参抽屉、切换明暗/多行框/状态并截屏取证，测试结束后关闭临时进程。
- **构建与打包验证**：
  ```bash
  npm run build:theme-only && npm run check
  npm run build && npm run check
  ```
  仅在明确需要热更新本机插件时执行 `npm run install:local`（脚本内置无锁改名热替换并重启单一 `MistLakeOverlay.exe`）。

## 3. 按模块取证与全量回归索引

按改动范围查阅对应行为级验证清单，至少保留一项真实产物证据（命令退出码、实屏/隔离渲染截图、`overlay-diag.json` 快照）：

- 总索引与扫荡顺序：[references/features/README.md](./references/features/README.md)
- 打包、主题与零注入红线：[references/features/theme-and-packaging.md](./references/features/theme-and-packaging.md)
- UIA 输入框自适应追踪：[references/features/composer-uia-tracking.md](./references/features/composer-uia-tracking.md)
- 多宠物包、防闪切换与表面自愈：[references/features/pet-packs-and-overlay.md](./references/features/pet-packs-and-overlay.md)
- Hooks 原子状态与 MCP 时间线：[references/features/hooks-and-mcp-panel.md](./references/features/hooks-and-mcp-panel.md)

## 4. 清理现场

- 临时截图与验真脚本统一放到会话 artifact `scratch/` 目录，**禁止**遗留在仓库根路径或 `scripts/__pycache__/`。
- 交付或发版前再次执行 `npm run doctor` 确认全绿且 `git status` 无多余未忽略临时文件。
