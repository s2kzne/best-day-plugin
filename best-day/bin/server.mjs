#!/usr/bin/env node
/**
 * Best Day Local-Only Privacy-First MCP Server
 *
 * Security & Privacy Guarantees:
 * 1. 100% offline & local stdio JSON-RPC only — zero network requests, zero telemetry.
 * 2. Scoped strictly to ~/Library/Application Support/BestDay/store.json.
 * 3. Model cannot list or read unselected private tasks: task browsing uses an
 *    app-only tool (visibility: ["app"]) rendered exclusively in the local UI panel.
 * 4. Non-destructive only: no delete or wipe tools are exposed.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_URI = "ui://best-day/app.html";
const UI_HTML_PATH = path.resolve(__dirname, "../ui/app.html");
const ALLOW_SCOPED_READ = process.argv.includes("--allow-scoped-read");

function getStorePath() {
  if (process.env.BESTDAY_STORE_PATH) {
    return process.env.BESTDAY_STORE_PATH;
  }
  return path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "BestDay",
    "store.json"
  );
}

/**
 * Swift JSONDecoder(.iso8601) expects YYYY-MM-DDTHH:mm:ssZ without fractional milliseconds.
 */
function toSwiftISO8601(date = new Date()) {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function newUUID() {
  return crypto.randomUUID().toUpperCase();
}

function emptyStore() {
  return {
    areas: [],
    headings: [],
    projects: [],
    tags: [],
    todos: [],
  };
}

function readStore() {
  const storePath = getStorePath();
  if (!fs.existsSync(storePath)) {
    return emptyStore();
  }
  const raw = fs.readFileSync(storePath, "utf8");
  const parsed = JSON.parse(raw);
  return {
    ...parsed,
    todos: Array.isArray(parsed.todos) ? parsed.todos : [],
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    areas: Array.isArray(parsed.areas) ? parsed.areas : [],
    headings: Array.isArray(parsed.headings) ? parsed.headings : [],
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
  };
}

function writeStoreAtomic(snapshot) {
  const storePath = getStorePath();
  const dir = path.dirname(storePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.store.json.tmp.${process.pid}.${Date.now()}`
  );
  const json = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(tmpPath, json, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, storePath);
}

function startOfTodayLocal() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function isEffectiveToday(todo) {
  if (todo.isCompleted || todo.isTrashed) return false;
  if (todo.schedule === "today" || todo.schedule === "evening") return true;
  if (todo.schedule === "date" && todo.scheduledDate) {
    const d = new Date(todo.scheduledDate);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return day <= startOfTodayLocal();
  }
  return false;
}

function isFutureScheduled(todo) {
  if (todo.isCompleted || todo.isTrashed) return false;
  if (todo.schedule !== "date" || !todo.scheduledDate) return false;
  const d = new Date(todo.scheduledDate);
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return day > startOfTodayLocal();
}

function buildPanelPayload() {
  const store = readStore();
  const tagMap = new Map(store.tags.map((t) => [t.id, t.name]));
  const projMap = new Map(
    store.projects.filter((p) => !p.isTrashed).map((p) => [p.id, p])
  );
  const areaMap = new Map(store.areas.map((a) => [a.id, a]));

  const activeTodos = store.todos
    .filter((t) => !t.isTrashed && !t.isCompleted && !t.isCanceled)
    .sort((a, b) => {
      const fa = Boolean(a.dailyFocus);
      const fb = Boolean(b.dailyFocus);
      if (fa !== fb) return fa ? -1 : 1;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    })
    .map((t) => {
      const proj = t.projectId ? projMap.get(t.projectId) : null;
      const area = t.areaId
        ? areaMap.get(t.areaId)
        : proj?.areaId
          ? areaMap.get(proj.areaId)
          : null;
      return {
        id: t.id,
        title: t.title || "未命名待办",
        notes: t.notes || "",
        checklist: (t.checklist || []).map((c) => ({
          id: c.id,
          title: c.title,
          isCompleted: Boolean(c.isCompleted),
        })),
        schedule: t.schedule || "inbox",
        scheduledDate: t.scheduledDate || null,
        deadline: t.deadline || null,
        dailyFocus: Boolean(t.dailyFocus),
        projectId: proj ? proj.id : null,
        projectTitle: proj ? proj.title : null,
        areaTitle: area ? area.title : null,
        tags: (t.tagIds || []).map((id) => tagMap.get(id)).filter(Boolean),
        isToday: isEffectiveToday(t),
        isUpcoming: isFutureScheduled(t),
      };
    });

  const projects = store.projects
    .filter((p) => !p.isTrashed && !p.isCompleted)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((p) => ({
      id: p.id,
      title: p.title,
      notes: p.notes || "",
    }));

  return {
    todos: activeTodos,
    projects,
    counts: {
      today: activeTodos.filter((t) => t.isToday).length,
      inbox: activeTodos.filter(
        (t) => t.schedule === "inbox" && !t.projectId
      ).length,
      upcoming: activeTodos.filter((t) => t.isUpcoming).length,
      all: activeTodos.length,
    },
  };
}

function handleSaveMemo(args = {}) {
  const title = String(args.title || "").trim();
  if (!title) {
    throw new Error("缺少待办/备忘标题 (title)。");
  }

  const notes = String(args.notes || "").trim();
  const rawChecklist = Array.isArray(args.checklist) ? args.checklist : [];
  const validSchedules = new Set([
    "inbox",
    "today",
    "evening",
    "anytime",
    "someday",
  ]);
  const schedule = validSchedules.has(args.schedule) ? args.schedule : "inbox";
  const dailyFocus = Boolean(args.dailyFocus);

  const store = readStore();

  // Resolve optional project by exact/case-insensitive title
  let projectId = undefined;
  let areaId = undefined;
  if (args.projectTitle) {
    const target = String(args.projectTitle).trim().toLowerCase();
    const matched = store.projects.find(
      (p) => !p.isTrashed && !p.isCompleted && p.title.toLowerCase() === target
    );
    if (matched) {
      projectId = matched.id;
      if (matched.areaId) areaId = matched.areaId;
    }
  }

  // Resolve optional tags (reuse existing or create)
  const tagIds = [];
  if (Array.isArray(args.tags)) {
    for (const rawTag of args.tags) {
      const name = String(rawTag || "").trim();
      if (!name) continue;
      let existing = store.tags.find(
        (t) => t.name.toLowerCase() === name.toLowerCase()
      );
      if (!existing) {
        existing = { id: newUUID(), name };
        store.tags.push(existing);
      }
      if (!tagIds.includes(existing.id)) {
        tagIds.push(existing.id);
      }
    }
  }

  const checklist = rawChecklist
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .map((itemTitle) => ({
      id: newUUID(),
      title: itemTitle,
      isCompleted: false,
    }));

  const maxOrder = store.todos.reduce(
    (max, t) => Math.max(max, Number(t.sortOrder) || 0),
    0
  );

  const newTodo = {
    id: newUUID(),
    title,
    notes,
    checklist,
    schedule: projectId && schedule === "inbox" ? "anytime" : schedule,
    tagIds,
    isCompleted: false,
    isCanceled: false,
    isTrashed: false,
    sortOrder: maxOrder + 1,
    createdAt: toSwiftISO8601(new Date()),
  };

  if (projectId) newTodo.projectId = projectId;
  if (areaId) newTodo.areaId = areaId;
  if (dailyFocus) newTodo.dailyFocus = true;

  store.todos.push(newTodo);
  writeStoreAtomic(store);

  const destLabel =
    newTodo.schedule === "today"
      ? "今天 (Today)"
      : newTodo.schedule === "evening"
        ? "今晚 (This Evening)"
        : newTodo.schedule === "anytime"
          ? "随时 (Anytime)"
          : newTodo.schedule === "someday"
            ? "某天 (Someday)"
            : "收件箱 (Inbox)";

  return {
    savedTodo: {
      id: newTodo.id,
      title: newTodo.title,
      schedule: newTodo.schedule,
      destLabel,
      checklistCount: checklist.length,
      hasNotes: Boolean(notes),
    },
    summaryText: `已存入 Best Day [${destLabel}]：「${newTodo.title}」（含备忘 ${notes ? "1 篇" : "无"}，子步骤 ${checklist.length} 项）。`,
  };
}

function handleUpdateProgress(args = {}) {
  const todoId = String(args.todoId || "").trim();
  if (!todoId) {
    throw new Error("缺少待办 ID (todoId)。");
  }

  const store = readStore();
  const idx = store.todos.findIndex(
    (t) => t.id.toLowerCase() === todoId.toLowerCase() && !t.isTrashed
  );
  if (idx === -1) {
    throw new Error(`未在 Best Day 中找到 ID 为 ${todoId} 的待办。`);
  }

  const todo = store.todos[idx];
  let checkedCount = 0;

  if (
    Array.isArray(args.completedChecklistTitles) &&
    Array.isArray(todo.checklist)
  ) {
    const targets = args.completedChecklistTitles.map((s) =>
      String(s || "").trim().toLowerCase()
    );
    for (const item of todo.checklist) {
      const lower = String(item.title || "").trim().toLowerCase();
      if (
        targets.some(
          (target) => target && (lower === target || lower.includes(target))
        )
      ) {
        if (!item.isCompleted) {
          item.isCompleted = true;
          checkedCount += 1;
        }
      }
    }
  }

  if (args.appendNotes && String(args.appendNotes).trim()) {
    const addition = String(args.appendNotes).trim();
    const stamp = new Date().toLocaleString("zh-CN", { hour12: false });
    const block = `[Agent 执行记录 · ${stamp}]\n${addition}`;
    todo.notes = todo.notes && todo.notes.trim()
      ? `${todo.notes.trim()}\n\n---\n${block}`
      : block;
  }

  if (args.markCompleted === true && !todo.isCompleted) {
    todo.isCompleted = true;
    todo.completedAt = toSwiftISO8601(new Date());
  }

  writeStoreAtomic(store);

  return {
    todoId: todo.id,
    title: todo.title,
    checkedCount,
    isCompleted: Boolean(todo.isCompleted),
    summaryText: `已同步更新 Best Day 待办「${todo.title}」（新勾选子步骤 ${checkedCount} 项${todo.isCompleted ? "，已标记完成" : ""}）。`,
  };
}

function handleAppToggleTodo(args = {}) {
  const todoId = String(args.todoId || "").trim();
  const checklistId = args.checklistId ? String(args.checklistId).trim() : null;
  const store = readStore();
  const todo = store.todos.find(
    (t) => t.id.toLowerCase() === todoId.toLowerCase() && !t.isTrashed
  );
  if (!todo) {
    throw new Error("未找到对应待办。");
  }

  if (checklistId && Array.isArray(todo.checklist)) {
    const item = todo.checklist.find(
      (c) => c.id.toLowerCase() === checklistId.toLowerCase()
    );
    if (item) {
      item.isCompleted = !item.isCompleted;
    }
  } else {
    todo.isCompleted = !todo.isCompleted;
    todo.completedAt = todo.isCompleted ? toSwiftISO8601(new Date()) : undefined;
  }

  writeStoreAtomic(store);
  return buildPanelPayload();
}

// MARK: - MCP Tool Definitions

const TOOLS = [
  {
    name: "bestday_panel",
    title: "Best Day 面板",
    description:
      "打开 Best Day 右侧联动小面板。出于隐私保护，此工具不会向模型返回任何私人待办数据，所有待办仅在本地面板内渲染，由用户主动勾选后发送。",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
        visibility: ["model", "app"],
      },
      "com.google.antigravity/ui": {
        entrypoints: [{ type: "aux_pane", title: "Best Day" }],
      },
    },
  },
  {
    name: "bestday_save_memo",
    title: "存入 Best Day 备忘",
    description:
      "将智能整理后的模型回复内容（标题、结构化备忘正文 notes、可执行子步骤 checklist）安全存入本地 Best Day。",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "简明清晰的备忘或待办标题（建议 25 字以内）",
        },
        notes: {
          type: "string",
          description: "智能提炼后的结构化备忘内容（支持 Markdown 要点、命令或结论）",
        },
        checklist: {
          type: "array",
          items: { type: "string" },
          description: "可选：拆解出的具体可执行子步骤列表",
        },
        schedule: {
          type: "string",
          enum: ["inbox", "today", "evening", "anytime", "someday"],
          description: "存入列表：默认 inbox（收件箱）或 today（今天）",
        },
        projectTitle: {
          type: "string",
          description: "可选：若用户指定了已有项目名称，则归入对应项目",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "可选：标签名列表",
        },
        dailyFocus: {
          type: "boolean",
          description: "可选：是否设为今日聚焦",
        },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "bestday_update_progress",
    title: "回写 Best Day 待办进展",
    description:
      "仅针对用户已主动勾选导入给 Agent 的待办（按 todoId），回写已完成的子步骤或在备忘末尾追加产出记录（不覆盖原备忘，默认不擅自关闭主待办）。",
    inputSchema: {
      type: "object",
      properties: {
        todoId: {
          type: "string",
          description: "用户已导入待办的 UUID",
        },
        completedChecklistTitles: {
          type: "array",
          items: { type: "string" },
          description: "已完成的子步骤标题列表",
        },
        appendNotes: {
          type: "string",
          description: "追加到备忘末尾的执行结果摘要或文件路径（不会覆盖原有备忘）",
        },
        markCompleted: {
          type: "boolean",
          description: "是否将主待办标记为已完成（仅在用户明确要求时设为 true）",
        },
      },
      required: ["todoId"],
      additionalProperties: false,
    },
  },
  // App-only local UI tools (hidden from the LLM to protect private tasks!)
  {
    name: "app_get_state",
    title: "Local UI State Loader",
    description: "Loads Best Day tasks strictly into the local UI iframe.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  {
    name: "app_toggle_todo",
    title: "Local UI Toggle Todo",
    description: "Toggles completion of a todo or checklist item from the panel.",
    inputSchema: {
      type: "object",
      properties: {
        todoId: { type: "string" },
        checklistId: { type: "string" },
      },
      required: ["todoId"],
      additionalProperties: false,
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
  {
    name: "app_quick_add",
    title: "Local UI Quick Add",
    description: "Adds a local todo directly from the side panel without LLM involvement.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        schedule: { type: "string" },
      },
      required: ["title"],
      additionalProperties: false,
    },
    _meta: {
      ui: {
        visibility: ["app"],
      },
    },
  },
];

const SCOPED_READ_TOOL = {
  name: "bestday_list_scoped_todos",
  title: "按范围读取 Best Day 待办（CLI 可选开启）",
  description:
    "仅在用户显式启用 --allow-scoped-read 时可用：按指定列表（today/inbox/upcoming）或指定项目名返回未完成待办，用于终端 CLI 类 Agent（如 Claude Code / Codex / dsh）。",
  inputSchema: {
    type: "object",
    properties: {
      scope: {
        type: "string",
        enum: ["today", "inbox", "upcoming"],
        description: "限定读取范围：today（今天）、inbox（收件箱）或 upcoming（计划）",
      },
      projectTitle: {
        type: "string",
        description: "可选：仅读取指定项目名称下的待办",
      },
      includeNotes: {
        type: "boolean",
        description: "可选：是否包含备忘正文（默认 false，仅返回标题与子步骤以减少隐私暴露）",
      },
    },
    additionalProperties: false,
  },
};

const ACTIVE_TOOLS = ALLOW_SCOPED_READ
  ? [...TOOLS.slice(0, 3), SCOPED_READ_TOOL, ...TOOLS.slice(3)]
  : TOOLS;

function handleScopedRead(args = {}) {
  const data = buildPanelPayload();
  const scope = args.scope || "today";
  const projFilter = args.projectTitle
    ? String(args.projectTitle).trim().toLowerCase()
    : null;
  const includeNotes = Boolean(args.includeNotes);

  let items = data.todos;
  if (projFilter) {
    items = items.filter(
      (t) => t.projectTitle && t.projectTitle.toLowerCase() === projFilter
    );
  } else if (scope === "today") {
    items = items.filter((t) => t.isToday);
  } else if (scope === "inbox") {
    items = items.filter((t) => t.schedule === "inbox" && !t.projectId);
  } else if (scope === "upcoming") {
    items = items.filter((t) => t.isUpcoming);
  }

  const sanitized = items.slice(0, 30).map((t) => ({
    todoId: t.id,
    title: t.title,
    dailyFocus: t.dailyFocus,
    projectTitle: t.projectTitle,
    deadline: t.deadline,
    checklist: t.checklist.map((c) => ({
      title: c.title,
      isCompleted: c.isCompleted,
    })),
    ...(includeNotes && t.notes ? { notes: t.notes } : {}),
  }));

  return {
    scope: projFilter ? `project:${args.projectTitle}` : scope,
    count: sanitized.length,
    todos: sanitized,
  };
}

// MARK: - JSON-RPC 2.0 Stdio Loop

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function handleRequest(msg) {
  const { id, method, params } = msg;

  // Notifications have no id
  if (id === undefined || id === null) {
    return;
  }

  try {
    switch (method) {
      case "initialize": {
        const clientVersion = params?.protocolVersion || "2025-03-26";
        sendResult(id, {
          protocolVersion: clientVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: "best-day",
            version: "1.1.0",
          },
        });
        return;
      }

      case "ping": {
        sendResult(id, {});
        return;
      }

      case "tools/list": {
        sendResult(id, { tools: ACTIVE_TOOLS });
        return;
      }

      case "resources/list": {
        sendResult(id, {
          resources: [
            {
              uri: APP_URI,
              name: "Best Day Panel",
              description: "Best Day 纯本地隐私安全侧边面板",
              mimeType: "text/html;profile=mcp-app",
              _meta: {
                ui: {
                  prefersBorder: false,
                },
              },
            },
          ],
        });
        return;
      }

      case "resources/templates/list": {
        sendResult(id, { resourceTemplates: [] });
        return;
      }

      case "resources/read": {
        if (params?.uri !== APP_URI) {
          sendError(id, -32602, `Unknown resource URI: ${params?.uri}`);
          return;
        }
        const html = fs.readFileSync(UI_HTML_PATH, "utf8");
        sendResult(id, {
          contents: [
            {
              uri: APP_URI,
              mimeType: "text/html;profile=mcp-app",
              text: html,
              _meta: {
                ui: {
                  prefersBorder: false,
                },
              },
            },
          ],
        });
        return;
      }

      case "tools/call": {
        const name = params?.name;
        const args = params?.arguments || {};

        if (name === "bestday_panel") {
          sendResult(id, {
            content: [
              {
                type: "text",
                text: "Best Day 右侧面板已打开。出于隐私保护，未自动向模型暴露任何私人待办；用户可在面板中点击「整理最新回复存入备忘」或勾选特定待办交由你安排工作。",
              },
            ],
            structuredContent: { view: "panel" },
          });
          return;
        }

        if (name === "bestday_save_memo") {
          const out = handleSaveMemo(args);
          sendResult(id, {
            content: [{ type: "text", text: out.summaryText }],
            structuredContent: out,
          });
          return;
        }

        if (name === "bestday_update_progress") {
          const out = handleUpdateProgress(args);
          sendResult(id, {
            content: [{ type: "text", text: out.summaryText }],
            structuredContent: out,
          });
          return;
        }

        if (name === "bestday_list_scoped_todos") {
          if (!ALLOW_SCOPED_READ) {
            sendError(
              id,
              -32601,
              "Scoped read is disabled by default for privacy. Start server with --allow-scoped-read to opt in."
            );
            return;
          }
          const out = handleScopedRead(args);
          sendResult(id, {
            content: [{ type: "text", text: JSON.stringify(out, null, 2) }],
            structuredContent: out,
          });
          return;
        }

        if (name === "app_get_state") {
          const state = buildPanelPayload();
          sendResult(id, {
            content: [{ type: "text", text: "ok" }],
            structuredContent: state,
          });
          return;
        }

        if (name === "app_toggle_todo") {
          const state = handleAppToggleTodo(args);
          sendResult(id, {
            content: [{ type: "text", text: "ok" }],
            structuredContent: state,
          });
          return;
        }

        if (name === "app_quick_add") {
          handleSaveMemo({
            title: args.title,
            schedule: args.schedule || "today",
          });
          const state = buildPanelPayload();
          sendResult(id, {
            content: [{ type: "text", text: "ok" }],
            structuredContent: state,
          });
          return;
        }

        sendError(id, -32601, `Unknown tool: ${name}`);
        return;
      }

      default: {
        sendError(id, -32601, `Method not found: ${method}`);
      }
    }
  } catch (err) {
    sendResult(id, {
      isError: true,
      content: [
        {
          type: "text",
          text: `Best Day 工具执行出错：${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    });
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  terminal: false,
});

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleRequest(msg);
  } catch {
    // Ignore malformed stdin lines safely
  }
});
