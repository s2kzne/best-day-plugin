---
name: bestday
description: 智能整理对话回复存入 Best Day 备忘/灵感，原地精修识图语音草稿，将灵感孵化为项目计划，或根据用户勾选导入的待办安排工作、回写进度与润色日报周报。
---

# Best Day 备忘整理与待办工作编排指南 (v1.2.0)

本技能配合 `best-day` 纯本地 MCP 服务运行，严格遵守**最小权限与用户隐私优先**原则。

## 一、 隐私与安全红线

1. **禁止越权读取私人待办文件**：严禁通过 `read_file` 或 `run_command` 直接读取 `~/Library/Application Support/BestDay/store.json` 全量数据。模型只能处理**用户主动勾选并发送过来的特定条目**。
2. **非破坏性默认策略**：日常回写进展时使用 `appendNotes`（绝不覆盖原有备忘），且默认保持 `markCompleted: false`（留给用户最终验收）；仅当用户明确点击「精修草稿」时才使用 `refineTitle` / `refineNotes` 原地清洗 OCR 或语音速记草稿。

---

## 二、 4 大高频互动场景

1. **回复整理存入 / 追加备忘（`bestday_save_memo` / `bestday_update_progress`）**
   - **纯文本格式要求**：Best Day 备忘为纯文本渲染，写入 `title`、`notes`、`checklist` 时**严禁使用 `###`、`**`、`__`、反引号 `` ` ``、`- `、`---` 等 Markdown 语法符号**，直接用自然换行、空格缩进与数字编号（`1. `、`2. `）排版。
   - 提炼高信噪比 `title`（8～22 字）、清晰纯文本 `notes`、动词开头的 `checklist`。
   - 若内容包含具体排期、截止日期（DDL）或周期规律，一并写入 `scheduledDate`、`deadline`（`YYYY-MM-DD`）或 `recurrence`（`daily`/`weekly`/`biweekly`/`monthly`/`yearly`）。
   - 头脑风暴类构想可存入 `schedule: "someday"`（即 **💡 灵感 Ideas**）；连续讨论同一任务时，直接调用 `bestday_update_progress(todoId, appendNotes)` 追加到原待办。
2. **识图 / 语音速记草稿原地精修（`bestday_update_progress`）**
   - 收到用户导入的粗糙 OCR 截屏或语音转写草稿时，纠错去噪、提炼清晰标题与要点，拆出 `addChecklist` 与隐含 DDL，通过 `refineTitle` / `refineNotes` 原地升级。
3. **灵感孵化为项目计划（`bestday_create_project_plan`）**
   - 收到用户从「💡 灵感」导入的条目时，按阶段拆解为 `1 个 Project + 多个 Heading 分组 + 带排期与 Checklist 的 TodoItem`，并传入 `sourceIdeaTodoId` 自动归档原灵感。
4. **导入待办排程执行 & 日志润色周报**
   - 按 `今日聚焦 > 近期 DDL > 普通待办` 排定执行步骤（`update_steps`）；若含「等待回复/跟进」标签可主动起草跟进文案；每完成子项用 `bestday_update_progress` 勾选并追加产出记录。
   - 若用户从「📗 日志」勾选已完成项，提炼核心产出与推进结果，输出结构化工作日报/周报。
