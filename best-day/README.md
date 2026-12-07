# Best Day Plugin for AI Agents

<p align="left">
  <strong>简体中文</strong> · <a href="#english">English</a>
</p>

> **100% 纯本地运行 · 零网络请求 · 未勾选待办模型不可见**  
> **支持 Antigravity · Claude (Code / Desktop) · Codex · DeepSeek Harness (dsh)**  
> **100% Local-Only · Zero Telemetry · Multi-Harness MCP & Skills Plugin**

---

## 简体中文

**Best Day Plugin** 是专为跨端任务管理软件 **Best Day（macOS / iOS）** 打造的极简、隐私优先 AI Agent 插件。底层采用零依赖标准 **MCP (`stdio`) + MCP Apps (`SEP-1865`) + Agent Skills**，一套核心同时支持 **Google Antigravity、Claude Code / Desktop、OpenAI Codex CLI 与 DeepSeek Harness (`dsh`)**。

### 主流 Agent Harness 支持矩阵

| Agent Harness | 支持能力 | 安装命令 |
| :--- | :--- | :--- |
| **Google Antigravity** | 完整支持：右侧双语可视化面板 + 回复整理/追加 + 灵感孵化 + 草稿精修 + 周报润色 | `bash install.sh --target antigravity` |
| **Claude Code / Desktop** | 原生 `.claude-plugin` 插件 + `.mcp.json` + MCP Apps 面板（Desktop）+ Skill | `bash install.sh --target claude` |
| **OpenAI Codex CLI** | MCP `stdio` 服务 + `SKILL.md` + 终端隐私待办选择器 (`pick.mjs`) | `bash install.sh --target codex` |
| **DeepSeek Harness (`dsh`)** | `@deepseek-ai/dsh-mcp-client` (`cordis.patch.yml`) + `~/.dsh/skills` + 选择器 | `bash install.sh --target dsh` |
| **全部安装** | 一键安装全部受支持框架的本地核心与技能 | `bash install.sh --target all` |

### 核心互动功能（v1.2.0）

1. **✨ 模型回复智能收纳 / 追加到已有待办**
   - 未勾选待办时：一键将回复提炼为 `标题 + Markdown 备忘 + 子步骤 + DDL / 重复周期`，存入 **收件箱 / 今天 / 今晚 / 💡 灵感 / 随时 / 计划**。
   - 勾选了某条待办时：顶部按钮自动切换为 **「➕ 追加到所选待办」**，连续讨论同一任务不再产生碎片待办。
2. **🌱 灵感孵化为完整项目 (`bestday_create_project_plan`)**
   - 在 **💡 灵感 (Ideas)** Tab 勾选一条构想，点 **「🌱 孵化项目」**，Agent 自动生成完整的 `Project + 阶段 Heading + 带排期和子步骤的 TodoItem` 并归档原灵感。
3. **🪄 识图 / 语音速记草稿原地精修**
   - 勾选在 Best Day 里随手截屏（OCR）或语音速记进收件箱的草稿，点 **「🪄 精修草稿」**，Agent 去噪纠错、提取子步骤与 DDL 并原地更新。
4. **🚀 勾选待办排程执行 + 重复规则防断链**
   - 支持 **今天 / 收件箱 / 灵感 / 计划 / 日志** 5 大视图与纯本地即时搜索。
   - Agent 完成子步骤后自动勾选并追加产出记录；完成重复周期任务（`daily / weekly / biweekly / monthly / yearly / afterCompletion`）时自动生成下一期计划，配合 `BestDayCore` iCloud 同步实时更新至 iPhone 端与小组件。
5. **📊 日志勾选润色日报 / 周报**
   - 切到 **📗 日志** Tab，仅勾选你想写进汇报的工作完成项（私人事项不勾选、模型不可见），一键润色为结构化日报/周报。

### 隐私与安全架构

- **100% 纯本地离线**：仅通过本地 `stdio` 读写 `~/Library/Application Support/BestDay/store.json`，零外部网络请求、零第三方 npm 依赖、零遥测。
- **未勾选待办完全隔离**：面板浏览走 `visibility: ["app"]` 专属通道；默认不向模型暴露任何批量读取待办工具，且内置规则严禁 Agent 直接读取 `store.json`。
- **零后台监控 & 非破坏性**：无后台抓取聊天日志或剪贴板的 Hook，不暴露删除接口；Mac 端热刷新自动压入撤销栈，随时可按 `⌘Z` 撤销。

### 安装方式

1. 从 **Releases** 页面下载 `best-day-plugin-v1.2.0.zip` 解压（或克隆源码）：
   ```bash
   git clone https://github.com/s2kzne/best-day-plugin.git
   cd best-day-plugin
   ```
2. 按你的 Agent 框架执行对应安装命令：
   ```bash
   bash install.sh --target antigravity   # Antigravity（默认）
   bash install.sh --target claude        # Claude Code / Desktop
   bash install.sh --target codex         # OpenAI Codex CLI
   bash install.sh --target dsh           # DeepSeek Harness (dsh)
   ```
3. 终端类框架隐私导入待办：
   ```bash
   node ~/.local/share/best-day-plugin/best-day/bin/pick.mjs today   # 支持 today | inbox | ideas | all
   ```

---

<a id="english"></a>

## English

**Best Day Plugin** is a minimalist, privacy-first AI agent plugin for **Best Day (macOS / iOS)**. Built on zero-dependency standard **MCP (`stdio`) + MCP Apps (`SEP-1865`) + Agent Skills**, a single local core works across **Google Antigravity, Claude Code / Desktop, OpenAI Codex CLI, and DeepSeek Harness (`dsh`)**.

### Supported Agent Harnesses

| Agent Harness | Capabilities | Install Command |
| :--- | :--- | :--- |
| **Google Antigravity** | Native plugin + bilingual side panel + reply capture/append + idea incubation + draft refinement + report polish | `bash install.sh --target antigravity` |
| **Claude Code / Desktop** | Native `.claude-plugin` manifest + `.mcp.json` + MCP Apps UI (Desktop) + Skill | `bash install.sh --target claude` |
| **OpenAI Codex CLI** | Local MCP `stdio` server + `SKILL.md` + local CLI task picker (`pick.mjs`) | `bash install.sh --target codex` |
| **DeepSeek Harness (`dsh`)** | `@deepseek-ai/dsh-mcp-client` (`cordis.patch.yml`) + `~/.dsh/skills` + local picker | `bash install.sh --target dsh` |

### Key Interactive Features (v1.2.0)

1. **✨ Smart Reply Capture & Append-to-Existing**: Save distilled Markdown notes, checklists, deadlines (`DDL`), and recurrence rules to `Inbox / Today / Evening / Ideas / Anytime / Upcoming` — or automatically switch to **Append** when an existing to-do is selected.
2. **🌱 Idea → Project Plan Incubation (`bestday_create_project_plan`)**: Select a rough item in **💡 Ideas** and incubate it into a full `Project + Headings + scheduled To-Dos & Checklists`, archiving the source idea cleanly.
3. **🪄 In-Place OCR / Voice Draft Refinement**: Select messy screenshot OCR or voice dictation drafts captured via Best Day and clean them up in place (`refineTitle` / `refineNotes` / `addChecklist`).
4. **🚀 Selective Work Planning & Recurrence Continuity**: 5 local views (`Today / Inbox / Ideas / Upcoming / Logbook`) with instant local search. Completing recurring tasks automatically spawns the next occurrence matching `BestDayCore`, syncing seamlessly to `BestDay-iOS` when iCloud sync is enabled.
5. **📊 Selective Logbook Report Polishing**: Pick only the work items you want to share from **📗 Logbook** and polish them into a structured daily/weekly report while private personal items stay invisible to the model.

### Installation

```bash
git clone https://github.com/s2kzne/best-day-plugin.git
cd best-day-plugin
bash install.sh --target antigravity   # or claude | codex | dsh | all
```

> **Uninstall**: `bash uninstall.sh --target <antigravity|claude|codex|dsh|all>`

---

## License

Released under the [MIT License](./LICENSE).
