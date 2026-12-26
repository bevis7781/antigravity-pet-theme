# 功能验证地图索引（antigravity-pet-theme）

按模块拆分的行为级验证清单。全量回归或发版前按以下顺序扫荡：

1. [打包、主题与零注入合规红线](./theme-and-packaging.md) — 守住 WCAG 对比度、SVG 安全白名单、零 CDP/零注入红线、自包含压缩包与署名边界。
2. [UIA 输入框自适应追踪](./composer-uia-tracking.md) — 验证 `surface-composer` 外框精准锁死、多行输入实时跟随上升、屏蔽内嵌网页文本框。
3. [多宠物包、防闪切换与表面自愈](./pet-packs-and-overlay.md) — 验证虚拟主机按需加载、日夜/主题自动切换、零闪现猫头鹰、60fps 手感与锁屏/休眠表面自愈。
4. [Hooks 原子状态与可选 MCP 面板](./hooks-and-mcp-panel.md) — 验证生命周期钩子写入 `state.json` 零 `.tmp` 锁残留及 `澄湖伙伴` 侧边栏面板。
