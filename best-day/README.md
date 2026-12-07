# Best Day Plugin for AI Agents

<p align="left">
  <strong>简体中文</strong> · <a href="#english">English</a>
</p>

> **100% 纯本地运行 · 零网络请求 · 未勾选待办模型不可见**  
> **支持 Antigravity · Claude (Code / Desktop) · Codex · DeepSeek Harness (dsh)**  
> **100% Local-Only · Zero Telemetry · Multi-Harness MCP & Skills Plugin**

---

## 简体中文

**Best Day Plugin** 是专为 macOS 原生任务管理软件 **Best Day** 打造的轻量级、隐私优先 AI Agent 插件。底层采用零依赖标准 **MCP (`stdio`) + MCP Apps (`SEP-1865`) + Agent Skills**，一套核心即可同时支持 **Google Antigravity、Claude Code / Desktop、OpenAI Codex CLI 与 DeepSeek Harness (`dsh`)**。

### 主流 Agent Harness 支持矩阵

| Agent Harness | 支持能力 | 安装命令 / 接入方式 |
| :--- | :--- | :--- |
| **Google Antigravity** | 完整支持：右侧常驻可视化面板 + 一键整理回复 + 勾选待办排程 + 进度回写 | `bash install.sh --target antigravity` |
| **Claude Code / Desktop** | 原生 `.claude-plugin` 插件 + `.mcp.json` + MCP Apps 面板（Desktop）+ Skill | `bash install.sh --target claude` |
| **OpenAI Codex CLI** | MCP `stdio` 服务 + `SKILL.md` + 终端隐私待办选择器 (`pick.mjs`) | `bash install.sh --target codex` |
| **DeepSeek Harness (`dsh`)** | `@deepseek-ai/dsh-mcp-client` (`cordis.patch.yml`) + `~/.dsh/skills` + 选择器 | `bash install.sh --target dsh` |
| **全部安装** | 一键安装全部受支持框架的本地核心与技能 | `bash install.sh --target all` |

### 核心功能

1. **✨ 模型回复一键智能收纳进备忘 (`bestday_save_memo`)**
   - 在 GUI 客户端（Antigravity / Claude Desktop）右侧面板点击 **「✨ 智能整理上一条回复 → 存入备忘」**，或在 CLI 工具（Claude Code / Codex / dsh）中直接说“把刚才的方案记入 Best Day 备忘”。
   - Agent 自动提炼 `精炼标题 + 结构化 Markdown 备忘 + 可执行子步骤 (Checklist)`，原子写入 Best Day，客户端实时热刷新并支持 `⌘Z` 撤销。
2. **🚀 勾选待办交由 Agent 安排工作**
   - **GUI 客户端（Antigravity）**：在右侧面板本地浏览「今天 / 收件箱 / 计划 / 全部」，勾选特定待办后点 **「📎 挂载到输入框」** 或 **「🚀 让 Agent 安排工作」**。
   - **CLI 客户端（Claude Code / Codex / dsh）**：运行本地隐私选择器：
     ```bash
     node ~/.local/share/best-day-plugin/best-day/bin/pick.mjs today
     ```
     在终端输入序号（如 `1,3`），只将选中的待办复制到剪贴板粘贴给 Agent——**未选中的私人待办全程不接触模型**。（如确实需要在 CLI 中由模型直接按范围查询今日/单项目待办，可在启动参数中手动显式开启 `--allow-scoped-read`。）
3. **🔄 非破坏性进度回写 (`bestday_update_progress`)**
   - Agent 完成子步骤后可自动勾选对应 `Checklist` 子项并在原备忘末尾追加执行摘要与产出文件路径，绝不覆盖原有备忘，主待办留给用户最终验收。
4. **🌐 中英双语自适应**
   - 右侧面板支持 `中文 / EN` 一键切换，自动适配深浅色主题。

### 隐私与安全架构

- **100% 纯本地离线**：仅通过本地 `stdio` 读写 `~/Library/Application Support/BestDay/store.json`，零外部网络请求、零第三方 npm 依赖、零遥测。
- **未勾选待办默认完全隔离**：面板读取走 `visibility: ["app"]` 专属通道；默认不向模型暴露任何批量读取私人待办的工具，且内置规则禁止 Agent 直接用终端或读文件工具查看 `store.json`。
- **零后台监控 & 非破坏性**：无任何后台抓取聊天记录或剪贴板的 Hook，不暴露删除接口。

### 安装方式

#### 环境要求
- macOS 14.0+（已安装 **Best Day**）
- Node.js 18+

#### 方式一：下载 Release 压缩包安装（推荐）
1. 前往 **Releases** 页面下载最新 `best-day-plugin-v1.1.0.zip` 并解压；
2. 进入解压目录，按你使用的 Agent 框架执行对应命令：
   ```bash
   # Antigravity（默认）
   bash install.sh

   # Claude Code / Desktop
   bash install.sh --target claude

   # OpenAI Codex CLI
   bash install.sh --target codex

   # DeepSeek Harness (dsh)
   bash install.sh --target dsh
   ```

#### 方式二：从源码克隆安装
```bash
git clone https://github.com/s2kzne/best-day-antigravity-plugin.git
cd best-day-antigravity-plugin
bash install.sh --target all
```

> **各框架配置模板**：详见仓库中的 `harnesses/dsh/cordis.patch.yml.example`、`harnesses/codex/config.toml.example`、`harnesses/claude-desktop/claude_desktop_config.json.example` 以及根目录的 `.claude-plugin/plugin.json` + `.mcp.json`。

---

<a id="english"></a>

## English

**Best Day Plugin** is a lightweight, privacy-first AI agent plugin built for the native macOS task manager **Best Day**. Built on zero-dependency standard **MCP (`stdio`) + MCP Apps (`SEP-1865`) + Agent Skills**, a single local core works seamlessly across **Google Antigravity, Claude Code / Desktop, OpenAI Codex CLI, and DeepSeek Harness (`dsh`)**.

### Supported Agent Harnesses

| Agent Harness | Capabilities | Install Command |
| :--- | :--- | :--- |
| **Google Antigravity** | Full native plugin: right-hand side panel + 1-click reply capture + selective task dispatch + progress sync | `bash install.sh --target antigravity` |
| **Claude Code / Desktop** | Native `.claude-plugin` manifest + `.mcp.json` + MCP Apps UI (Desktop) + Skill | `bash install.sh --target claude` |
| **OpenAI Codex CLI** | Local MCP `stdio` server + `SKILL.md` + local CLI task picker (`pick.mjs`) | `bash install.sh --target codex` |
| **DeepSeek Harness (`dsh`)** | `@deepseek-ai/dsh-mcp-client` (`cordis.patch.yml`) + `~/.dsh/skills` + local picker | `bash install.sh --target dsh` |
| **Install All** | Installs shared local core and skills for all supported harnesses | `bash install.sh --target all` |

### Key Features

1. **✨ Smart Reply-to-Memo Capture (`bestday_save_memo`)**
   - Distills long model replies into a concise title, structured Markdown notes, and actionable verb-first checklist items saved directly into Best Day (`Inbox`, `Today`, `This Evening`, `Anytime`, or a chosen Project) with instant hot-reload and `⌘Z` Undo support.
2. **🚀 Selective To-Do Import & Agent Work Planning**
   - **GUI harnesses (Antigravity)**: Browse lists locally in the side panel, tick only the tasks you want help with, and click **Attach Context** or **Plan & Run with Agent**.
   - **CLI harnesses (Claude Code / Codex / dsh)**: Run the local privacy-safe terminal picker:
     ```bash
     node ~/.local/share/best-day-plugin/best-day/bin/pick.mjs today
     ```
     Select item numbers (e.g. `1,3`) to copy **only** those selected tasks to your clipboard. *(Optional: pass `--allow-scoped-read` to `server.mjs` if you prefer opt-in scoped list queries directly from CLI harnesses.)*
3. **🔄 Non-Destructive Progress Sync (`bestday_update_progress`)**
   - Checks off finished checklist items and appends execution summaries/file paths to the memo without overwriting your original notes.
4. **🌐 Bilingual & Theme-Adaptive UI**
   - Built-in `中文 / EN` toggle and automatic Light/Dark theme sync.

### Privacy & Security By Design

- **100% Local & Offline**: Reads/writes `~/Library/Application Support/BestDay/store.json` strictly over local `stdio`. Zero external network calls, zero third-party npm packages, zero telemetry.
- **Unselected Tasks Stay Invisible**: Side-panel browsing uses MCP Apps `visibility: ["app"]` tools. No bulk task-dump tool is enabled by default, and bundled rules forbid direct shell/file reads of `store.json`.
- **No Background Snooping & Non-Destructive**: No background transcript hooks, no clipboard monitoring, and no task-deletion tools.

### Installation

1. Download and extract `best-day-plugin-v1.1.0.zip` from **Releases** (or clone this repo):
   ```bash
   git clone https://github.com/s2kzne/best-day-antigravity-plugin.git
   cd best-day-antigravity-plugin
   ```
2. Run the installer for your harness:
   ```bash
   bash install.sh --target antigravity   # Google Antigravity (default)
   bash install.sh --target claude        # Claude Code / Desktop
   bash install.sh --target codex         # OpenAI Codex CLI
   bash install.sh --target dsh           # DeepSeek Harness (dsh)
   ```

> **Uninstall**: `bash uninstall.sh --target <antigravity|claude|codex|dsh|all>`

---

## License

Released under the [MIT License](./LICENSE).
