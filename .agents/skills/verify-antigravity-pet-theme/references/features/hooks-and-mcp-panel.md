# Hooks 原子状态与可选 MCP 面板 — 行为级验证清单

> 本页只写外部可观测行为与实测方法，不抄内部源码实现。改动 `hooks.json`、`hook-reporter.mjs`、`server-entry.js` 或 `app-client.js` 时同步更新。

## 1. 模块包含的核心能力
- **零阻塞生命周期状态同步**：官方 `hooks.json` 触发 `hook-reporter.mjs` 将每轮思考/工具/完成/异常状态原子写入 `PLUGIN_DATA/state.json`，且绝不残留 `.tmp` 锁文件，失败时 fail-open 绝不阻塞对话。
- **按需打开的 MCP 时间线面板**：平时不占侧边栏宽度；从对话 `+` 菜单打开 `澄湖伙伴` 时展示实时步骤耗时与明细。

## 2. 用户到达路径
- 入口路径：任意对话工具调用自动触发 Hooks；可选面板入口为对话菜单 **`澄湖伙伴`**（`mcp_config.json`）。
- 前置条件：插件已同步至 `~/.gemini/config/plugins/mist-lake-owl/`。

## 3. 驱动与取证方式
- 启动/体检：`npm run doctor` 检查 `hooks`、`locks` 两项通过。
- 核心链路实测步骤：
  1. 触发任意一次工具调用后，检查 `PLUGIN_DATA/state.json` 的 `updatedAt` 更新且为合法 JSON。
  2. 检查 `PLUGIN_DATA/` 目录下 `state.json.*.tmp` 孤儿文件数量 ≤ 2（正常应为 0）。
  3. 离线模拟注入一条 Antigravity protojson Hook 到 `hook-reporter.mjs`（用临时 `PLUGIN_DATA` 隔离目录），验证标准输出返回 `{"decision":"allow"}`、状态写入 `working` 且退出码为 `0`：
     ```powershell
     $env:PLUGIN_DATA = "$env:TEMP\agy-hook-smoke"
     '{"hookEventName":"PreToolUse","toolCall":{"id":"t1","name":"edit_file","args":{"Path":"demo.js"}}}' | node plugins/mist-lake-owl/companion/hook-reporter.mjs
     ```
- 合格证据：`doctor` 中 `(locks)` 与 `(hooks)` 均为 `[PASS]`，离线隔离注入回执 `{"decision":"allow"}`、`state.json` 的 `phase === "working"` 且退出码 `0`。

## 4. 常见“假通过”暗坑（重点防呆）
- **暗坑一（Windows 共享读锁冲突堆 `.tmp` 文件）**：浮窗端若用默认独占模式读 `state.json`，会导致 `hook-reporter.mjs` 的 `renameSync` 间歇失败并遗留几十个 `.tmp` 文件；必须同时检查 `Program.cs` 共享读锁与 `PLUGIN_DATA` 孤儿文件数。
- **暗坑二（工具高频切换引发宠物鬼畜）**：连续工具调用在 `thinking ↔ working` 间秒级抖动时，状态虽然准确写入，但前端若不防抖会导致宠物反复重置冲刺；需结合浮窗表现一并验证。
