# Best Day Plugin for Antigravity

<p align="left">
  <strong>简体中文</strong> · <a href="#english">English</a>
</p>

> **100% 纯本地运行 · 零网络请求 · 未勾选待办模型不可见**  
> **100% Local-Only · Zero Telemetry · Unselected Tasks Never Leave Your Panel**

---

## 简体中文

**Best Day for Antigravity** 是专为 macOS 原生任务管理软件 **Best Day** 打造的轻量级、隐私优先 AI Agent 联动插件。安装后在对话界面右侧提供常驻联动面板，支持**一键将模型长回复智能提炼为结构化备忘**，也能**按需勾选特定待办交由 Agent 自动规划执行并回写进度**。

### 核心功能

1. **✨ 模型回复一键智能收纳进备忘**
   - 在对话右侧的 **Best Day** 面板顶部，选择存入列表（收件箱 / 今天 / 今晚 / 随时）及可选归属项目，点击 **「智能整理上一条回复 → 存入备忘」**。
   - Agent 自动剔除寒暄与冗余过渡，提炼出 `精炼标题 + 高信噪比 Markdown 备忘 + 可执行子步骤 (Checklist)`，原子写入 Best Day。
   - 支持 Best Day 客户端实时热刷新，且写入前自动记录快照，随时可在客户端内按 `⌘Z` 撤销。
2. **🚀 勾选待办交由 Agent 安排工作**
   - 在右侧面板本地切换查看 **今天 / 收件箱 / 计划 / 全部** 待办（含今日聚焦标识、项目归属、截止日期与子清单）。
   - 勾选需要 AI 协助的 1～N 条待办，可选择：
     - **📎 挂载到输入框**：作为上下文胶囊（Context Pill）附加到你的下一条消息；
     - **🚀 让 Agent 安排工作**：立即结合当前代码库/工作区拆解执行步骤并落地推进。
3. **🔄 子步骤与产出自动回写**
   - Agent 每完成某条导入待办下的阶段性子步骤，可调用 `bestday_update_progress` 自动勾选对应的 `Checklist` 子项，并在原备忘末尾追加执行记录与文件路径（绝不覆盖原有备忘，主待办保留给用户最终验收）。
4. **🌐 中英双语自适应界面**
   - 面板内置中英文切换按钮（`中文 / EN`），自动适配 Antigravity 浅色与深色主题。

### 隐私与安全架构

- **纯本地离线运行**：MCP 服务仅通过本地 `stdio` 读写 `~/Library/Application Support/BestDay/store.json`，无任何外部网络请求、无第三方依赖包、无任何统计遥测。
- **未勾选待办对 AI 完全隔离**：面板列表读取采用 MCP Apps `visibility: ["app"]` 本地专属通道，模型侧不存在任何“读取全部待办”的工具，且内置规则严禁模型直接读取 `store.json` 文件——**只有你亲手打钩发送的条目才会进入对话上下文**。
- **零后台监控 & 非破坏性操作**：不包含任何后台静默监听聊天日志或剪贴板的脚本，且不暴露任何删除待办的接口。

### 安装方式

#### 环境要求
- macOS 14.0+（已安装 **Best Day** 客户端）
- Node.js 18+
- Google Antigravity

#### 方式一：下载 Release 压缩包一键安装（推荐）
1. 前往本仓库的 **Releases** 页面下载最新的 `best-day-plugin-v1.0.0.zip` 并解压；
2. 打开终端进入解压目录，执行：
   ```bash
   bash install.sh
   ```
   （或直接将解压出的 `best-day` 文件夹复制到 `~/.gemini/config/plugins/best-day`）。

#### 方式二：从源码克隆安装
```bash
git clone https://github.com/s2kzne/best-day-antigravity-plugin.git
cd best-day-antigravity-plugin
bash install.sh
```

> **卸载插件**：运行 `bash uninstall.sh`，或在 Antigravity 的 **Customizations → Plugins** 页面随时一键停用/卸载。

### 快速上手

1. 安装后无需重启 Antigravity，在任意对话窗口点击右侧副面板顶部的 **`+`** 按钮 → 选择 **Best Day**（或直接对 Agent 说：`打开 Best Day 侧边面板`）。
2. **存备忘**：模型给出方案后，点击面板顶部的 **「✨ 智能整理上一条回复 → 存入备忘」**。
3. **派任务**：在面板列表中勾选待办，点击底部的 **「🚀 让 Agent 安排工作」**。

### 目录结构

```text
.
├── install.sh                       # 一键安装脚本 -> ~/.gemini/config/plugins/best-day
├── uninstall.sh                     # 一键卸载脚本
├── scripts/package.sh               # 构建可复现的 Release 发行压缩包
└── best-day/                        # Antigravity 标准插件包
    ├── plugin.json                  # 插件元信息与启动推荐词
    ├── mcp_config.json              # 本地 MCP 服务配置
    ├── assets/logo.svg              # 插件图标
    ├── bin/server.mjs               # 零依赖纯本地 MCP 服务
    ├── ui/app.html                  # 单文件双语联动小面板 (SEP-1865 MCP App)
    ├── rules/AGENTS.md              # 最小权限与隐私保护准则
    └── skills/bestday/SKILL.md      # 备忘智能提炼与待办编排工作流
```

---

<a id="english"></a>

## English

**Best Day for Antigravity** is a lightweight, privacy-first Antigravity plugin built for the native macOS task manager **Best Day**. It adds a companion side panel right next to your Agent chat so you can **distill long model replies into structured Best Day memos in one click** and **selectively import to-dos for the Agent to plan, execute, and update**.

### Key Features

1. **✨ One-Click Smart Memo Capture**
   - Pick a destination (`Inbox`, `Today`, `This Evening`, or `Anytime`) and an optional Project right from the **Best Day** side panel, then click **"Summarize Last Reply → Best Day"**.
   - The Agent strips conversational filler and extracts a **concise title + structured Markdown notes + actionable checklist items**, writing them atomically to Best Day with instant live reload and full `⌘Z` Undo support.
2. **🚀 Selective To-Do Import & Agent Work Planning**
   - Browse your **Today / Inbox / Upcoming / All** tasks locally inside the side panel (complete with Daily Focus badges, project tags, deadlines, and expandable notes/checklists).
   - Tick only the specific tasks you want help with and choose:
     - **📎 Attach Context**: attaches the selected tasks as a Context Pill on your next message;
     - **🚀 Plan & Run with Agent**: dispatches the selected tasks so the Agent creates a step-by-step execution plan against your workspace.
3. **🔄 Non-Destructive Progress Sync**
   - As the Agent completes subtasks on a delegated to-do, `bestday_update_progress` checks off finished `Checklist` items and appends output summaries/file paths to the memo without overwriting your original notes (leaving the main to-do open for your final sign-off).
4. **🌐 Bilingual & Theme-Adaptive UI**
   - Built-in `中文 / EN` language switch and automatic synchronization with Antigravity Light and Dark themes.

### Privacy & Security By Design

- **100% Local & Offline**: Communicates exclusively over local `stdio` with `~/Library/Application Support/BestDay/store.json`. Zero external network calls, zero third-party npm dependencies, zero telemetry.
- **Strict Task Isolation**: Task browsing uses MCP Apps `visibility: ["app"]` tools that render strictly inside the local UI frame. The LLM has **no tool to list your private tasks**, and bundled rules forbid direct shell/file reads of `store.json` — **only the tasks you explicitly check and send are ever shared with the model**.
- **No Background Snooping & Non-Destructive**: No background transcript hooks, no clipboard monitoring, and no task-deletion tools exposed.

### Installation

#### Requirements
- macOS 14.0+ (with **Best Day** installed)
- Node.js 18+
- Google Antigravity

#### Option 1: Install from Release Archive (Recommended)
1. Download `best-day-plugin-v1.0.0.zip` from the **Releases** page and extract it.
2. Run the installer in Terminal:
   ```bash
   bash install.sh
   ```
   *(Or manually copy the `best-day` folder into `~/.gemini/config/plugins/best-day`.)*

#### Option 2: Install from Source
```bash
git clone https://github.com/s2kzne/best-day-antigravity-plugin.git
cd best-day-antigravity-plugin
bash install.sh
```

> **Uninstall**: Run `bash uninstall.sh`, or toggle/remove the plugin anytime from **Customizations → Plugins** inside Antigravity.

### Quick Start

1. Open any conversation in Antigravity and click the **`+`** button at the top of the right-hand side pane → select **Best Day** (or ask the Agent: `Open the Best Day panel`).
2. **Capture a Reply**: Click **"✨ Summarize Last Reply → Best Day"** at the top of the panel.
3. **Plan Work**: Check one or more to-dos in the list and click **"🚀 Plan & Run with Agent"**.

---

## License

Released under the [MIT License](./LICENSE).
