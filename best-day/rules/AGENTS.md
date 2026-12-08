# Best Day 隐私安全与交互规范

当 `best-day` 插件启用时，遵守以下最小权限准则：

- **禁止后台窥探私人待办**：不得通过 `read_file`、`run_command` 或任何脚本直接读取 `~/Library/Application Support/BestDay/store.json`。用户的所有私人待办仅在本地 Best Day 右侧面板内渲染，只有用户主动勾选并发送的条目才允许进入对话上下文。
- **打开面板**：当用户想要浏览/勾选待办或打开 Best Day 入口时，调用 `best-day_bestday` MCP 服务下的 `bestday_panel` 工具。
- **收纳回复进备忘**：当用户要求把讨论结论或上一条回复记入备忘/待办时，先提炼出精炼标题、干净的纯文本要点（`notes`，**严禁包含 `###`、`**`、反引号 `` ` ``、`- ` 等 Markdown 符号**）及可选可执行子步骤（`checklist`），再调用 `bestday_save_memo` 写入。
