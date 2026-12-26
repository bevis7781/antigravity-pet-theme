# UIA 输入框自适应追踪 — 行为级验证清单

> 本页只写外部可观测行为与实测方法，不抄内部源码实现。改动 UIA 扫描评分、窗口定位或快捷键拖拽逻辑时同步更新。

## 1. 模块包含的核心能力
- **精准锁定原生 `surface-composer` 外框**：实时跟随 Antigravity 对话框的水平宽度与垂直位置；输入多行文字或附加图片使输入框增高时，宠物自动沿圆角顶边平滑上升，删行后平滑回落。
- **隔离内嵌浏览器网页文本框**：即使窗口内同时打开了带 `ProseMirror`/`Edit` 输入框的内嵌浏览器页（如创作者中心），也不会被外部网页文本框抢占焦点或缩成窄跑道。

## 2. 用户到达路径
- 入口路径：Antigravity 主窗口前台激活时自动触发；托盘右键可开关 `启用 UIA 精准锁输入框` 与 `重置 Alt 拖拽偏移`，按住 `Alt` + 左键拖动可微调偏移。
- 前置条件：Windows 10/11，Antigravity 主窗口处于前台非最小化状态。

## 3. 驱动与取证方式
- 启动/体检：`npm run doctor` 查看 `overlay-diag.json` 中的 `uiaStatus`、`composerRect`、`actualWinRect`。
- 核心链路实测步骤：
  1. 切回 Antigravity 窗口，读取 `overlay-diag.json`，确认 `uiaActive: true`、`uiaStatus` 为 `cached-surface-composer` 或 `surface-composer(...)`，且 `composerRect` 宽度与主对话框一致（通常 ≥ 700px）。
  2. 在输入框连续敲 4–6 次回车拉高输入框，观察宠物是否同步上移且 `composerRect.Top` 数值同步变小。
  3. 同时打开内嵌 Browser 面板中的任意网页输入框，确认 `composerRect` 不跳变到窄网页框。
- 合格证据：单行/多行状态下的实屏截图 + `overlay-diag.json` 坐标对照。

## 4. 常见“假通过”暗坑（重点防呆）
- **暗坑一（`uiaActive: true` 但锁错元素）**：旧版缓存曾把内嵌网页 `428×101` 框当成对话框并报告 `cached-hit`，导致 `uiaActive` 为真但视觉错位且跑道只剩 200px 引发宠物狂撞墙；必须核对 `uiaStatus` 含 `surface-composer` 且 `composerRect` 宽度正常。
- **暗坑二（旧 `OffsetX/OffsetY` 干扰）**：此前错位时手动拖出的偏移会持久化在 `overlay-config.json`，修复定位后须检查偏移是否为 `0, 0`。
