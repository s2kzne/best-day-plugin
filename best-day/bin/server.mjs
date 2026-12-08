#!/usr/bin/env node
/**
 * Best Day Local-Only Privacy-First MCP Server (v1.2.0)
 *
 * Security & Privacy Guarantees:
 * 1. 100% offline & local stdio JSON-RPC only — zero network requests, zero telemetry.
 * 2. Scoped strictly to ~/Library/Application Support/BestDay/store.json.
 * 3. Model cannot list or read unselected private tasks by default: task browsing uses
 *    app-only tools (visibility: ["app"]) rendered exclusively in the local UI panel.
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

/**
 * Strips Markdown formatting symbols (###, **, __, ~~, backticks, bullets, hr)
 * so Best Day's plain-text notes stay clean and readable.
 */
function toPlainText(raw, singleLine = false) {
  if (!raw) return "";
  let s = String(raw).replace(/\r\n/g, "\n");
  // Remove fenced code block markers
  s = s.replace(/```[a-zA-Z0-9_-]*\n?/g, "");
  // Convert markdown links [label](url) -> label (url) or label
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) =>
    url.startsWith("http") ? `${label} (${url})` : label
  );
  // Strip heading prefixes (### Title -> Title)
  s = s.replace(/^[ \t]*#{1,6}[ \t]+/gm, "");
  // Strip blockquote prefixes (> text -> text)
  s = s.replace(/^[ \t]*>[ \t]?/gm, "");
  // Strip horizontal rules (---, ***, ___)
  s = s.replace(/^[ \t]*([-*_]){3,}[ \t]*$/gm, "");
  // Strip unordered bullet prefixes (- item, * item, + item -> item)
  s = s.replace(/^([ \t]*)[-*+][ \t]+/gm, "$1");
  // Strip bold / italic / strikethrough wrappers
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "$1");
  s = s.replace(/__([^_\n]+)__/g, "$1");
  s = s.replace(/~~([^~\n]+)~~/g, "$1");
  s = s.replace(/(^|[^\w])\*([^*\n]+)\*(?=[^\w]|$)/g, "$1$2");
  // Strip inline code backticks
  s = s.replace(/`([^`\n]+)`/g, "$1");
  // Collapse excess blank lines
  s = s.replace(/\n{3,}/g, "\n\n").trim();
  if (singleLine) {
    s = s.replace(/\s*\n+\s*/g, " ").trim();
  }
  return s;
}

function formatLocalYMD(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Parses "YYYY-MM-DD" or ISO string into Swift-compatible ISO8601 date string.
 */
function parseDateInput(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (ymd) {
    const dt = new Date(
      Number(ymd[1]),
      Number(ymd[2]) - 1,
      Number(ymd[3]),
      0,
      0,
      0,
      0
    );
    return Number.isNaN(dt.getTime()) ? null : toSwiftISO8601(dt);
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : toSwiftISO8601(dt);
}

/**
 * Encodes recurrence into Swift Codable enum format for TodoRecurrenceRule:
 *   "daily" -> { "daily": {} }
 *   "afterCompletion:3" or { afterCompletionDays: 3 } -> { "afterCompletion": { "days": 3 } }
 */
function encodeRecurrence(ruleStr, afterDays) {
  if (Number.isInteger(afterDays) && afterDays >= 1) {
    return { afterCompletion: { days: afterDays } };
  }
  if (!ruleStr) return null;
  const s = String(ruleStr).trim().toLowerCase();
  if (["daily", "weekly", "biweekly", "monthly", "yearly"].includes(s)) {
    return { [s]: {} };
  }
  const m = /^aftercompletion[:\s]+(\d+)$/.exec(s);
  if (m) {
    return { afterCompletion: { days: Math.max(1, Number(m[1])) } };
  }
  return null;
}

function describeRecurrence(rec) {
  if (!rec || typeof rec !== "object") return null;
  if ("daily" in rec) return "daily";
  if ("weekly" in rec) return "weekly";
  if ("biweekly" in rec) return "biweekly";
  if ("monthly" in rec) return "monthly";
  if ("yearly" in rec) return "yearly";
  if (rec.afterCompletion && typeof rec.afterCompletion.days === "number") {
    return `afterCompletion:${rec.afterCompletion.days}`;
  }
  return null;
}

/**
 * Computes next occurrence date matching BestDayCore TodoRecurrenceRule.nextDate().
 */
function computeNextRecurrenceDate(rec, baseDateISO) {
  const today = startOfTodayLocal();
  const base = baseDateISO ? new Date(baseDateISO) : today;
  const baseStart = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const anchor = baseStart > today ? baseStart : today;

  const next = new Date(anchor.getTime());
  if ("daily" in rec) {
    next.setDate(next.getDate() + 1);
  } else if ("weekly" in rec) {
    next.setDate(next.getDate() + 7);
  } else if ("biweekly" in rec) {
    next.setDate(next.getDate() + 14);
  } else if ("monthly" in rec) {
    next.setMonth(next.getMonth() + 1);
  } else if ("yearly" in rec) {
    next.setFullYear(next.getFullYear() + 1);
  } else if (rec.afterCompletion && typeof rec.afterCompletion.days === "number") {
    const d = new Date(today.getTime());
    d.setDate(d.getDate() + Math.max(1, rec.afterCompletion.days));
    return d;
  } else {
    return null;
  }
  return next;
}

function spawnNextRecurrenceIfNeeded(store, todo) {
  if (!todo.recurrence) return null;
  const nextDate = computeNextRecurrenceDate(todo.recurrence, todo.scheduledDate);
  if (!nextDate) return null;

  const maxOrder = store.todos.reduce(
    (max, t) => Math.max(max, Number(t.sortOrder) || 0),
    0
  );

  const nextTodo = {
    id: newUUID(),
    title: todo.title,
    notes: todo.notes || "",
    checklist: (todo.checklist || []).map((c) => ({
      id: newUUID(),
      title: c.title,
      isCompleted: false,
    })),
    schedule: "date",
    scheduledDate: toSwiftISO8601(nextDate),
    tagIds: Array.isArray(todo.tagIds) ? [...todo.tagIds] : [],
    isCompleted: false,
    isCanceled: false,
    isTrashed: false,
    recurrence: todo.recurrence,
    sortOrder: maxOrder + 1,
    createdAt: toSwiftISO8601(new Date()),
  };
  if (todo.areaId) nextTodo.areaId = todo.areaId;
  if (todo.projectId) nextTodo.projectId = todo.projectId;
  if (todo.headingId) nextTodo.headingId = todo.headingId;

  store.todos.push(nextTodo);
  return nextTodo;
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

function resolveTagIds(store, rawTags) {
  const tagIds = [];
  if (!Array.isArray(rawTags)) return tagIds;
  for (const rawTag of rawTags) {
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
  return tagIds;
}

function mapTodoForPanel(t, tagMap, projMap, areaMap) {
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
    recurrence: describeRecurrence(t.recurrence),
    dailyFocus: Boolean(t.dailyFocus),
    isCompleted: Boolean(t.isCompleted),
    completedAt: t.completedAt || null,
    projectId: proj ? proj.id : null,
    projectTitle: proj ? proj.title : null,
    areaTitle: area ? area.title : null,
    tags: (t.tagIds || []).map((id) => tagMap.get(id)).filter(Boolean),
    isToday: isEffectiveToday(t),
    isUpcoming: isFutureScheduled(t),
    isIdea: !t.isCompleted && t.schedule === "someday",
  };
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
    .map((t) => mapTodoForPanel(t, tagMap, projMap, areaMap));

  // Recent 14 days completed items for local Logbook view (for selective report polishing)
  const twoWeeksAgo = new Date(startOfTodayLocal().getTime() - 14 * 86400 * 1000);
  const logbookTodos = store.todos
    .filter((t) => {
      if (t.isTrashed || !t.isCompleted || t.isCanceled) return false;
      if (!t.completedAt) return true;
      return new Date(t.completedAt) >= twoWeeksAgo;
    })
    .sort(
      (a, b) =>
        new Date(b.completedAt || b.createdAt).getTime() -
        new Date(a.completedAt || a.createdAt).getTime()
    )
    .slice(0, 60)
    .map((t) => mapTodoForPanel(t, tagMap, projMap, areaMap));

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
    logbook: logbookTodos,
    projects,
    counts: {
      today: activeTodos.filter((t) => t.isToday).length,
      inbox: activeTodos.filter((t) => t.schedule === "inbox" && !t.projectId).length,
      ideas: activeTodos.filter((t) => t.isIdea).length,
      upcoming: activeTodos.filter((t) => t.isUpcoming).length,
      logbook: logbookTodos.length,
    },
  };
}

function handleSaveMemo(args = {}) {
  const title = toPlainText(args.title || "", true);
  if (!title) {
    throw new Error("缺少待办/备忘标题 (title)。");
  }

  const notes = toPlainText(args.notes || "");
  const rawChecklist = Array.isArray(args.checklist) ? args.checklist : [];
  const validSchedules = new Set([
    "inbox",
    "today",
    "evening",
    "anytime",
    "someday",
    "date",
  ]);
  const scheduledDateISO = parseDateInput(args.scheduledDate);
  const deadlineISO = parseDateInput(args.deadline);
  const recurrenceObj = encodeRecurrence(args.recurrence, args.afterCompletionDays);

  let schedule = validSchedules.has(args.schedule) ? args.schedule : "inbox";
  if (scheduledDateISO) {
    schedule = "date";
  }

  const dailyFocus = Boolean(args.dailyFocus);
  const store = readStore();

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

  const tagIds = resolveTagIds(store, args.tags);
  const checklist = rawChecklist
    .map((item) => toPlainText(item || "", true))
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

  if (scheduledDateISO) newTodo.scheduledDate = scheduledDateISO;
  if (deadlineISO) newTodo.deadline = deadlineISO;
  if (recurrenceObj) newTodo.recurrence = recurrenceObj;
  if (projectId) newTodo.projectId = projectId;
  if (areaId) newTodo.areaId = areaId;
  if (dailyFocus) newTodo.dailyFocus = true;

  store.todos.push(newTodo);
  writeStoreAtomic(store);

  const destMap = {
    today: "今天 (Today)",
    evening: "今晚 (Evening)",
    anytime: "随时 (Anytime)",
    someday: "灵感 (Ideas)",
    date: `计划 (${scheduledDateISO ? formatLocalYMD(scheduledDateISO) : "Upcoming"})`,
    inbox: "收件箱 (Inbox)",
  };
  const destLabel = destMap[newTodo.schedule] || newTodo.schedule;

  return {
    savedTodo: {
      id: newTodo.id,
      title: newTodo.title,
      schedule: newTodo.schedule,
      destLabel,
      checklistCount: checklist.length,
      hasNotes: Boolean(notes),
      deadline: deadlineISO || null,
      recurrence: describeRecurrence(recurrenceObj),
    },
    summaryText: `已存入 Best Day [${destLabel}]：「${newTodo.title}」（备忘：${notes ? "已整理" : "无"}，子步骤 ${checklist.length} 项${deadlineISO ? `，DDL ${formatLocalYMD(deadlineISO)}` : ""}${recurrenceObj ? `，重复 ${describeRecurrence(recurrenceObj)}` : ""}）。`,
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
  let addedSubCount = 0;

  // Optional in-place refinement (for SmartCapture OCR/Voice draft cleanup when explicitly requested)
  if (args.refineTitle && toPlainText(args.refineTitle, true)) {
    todo.title = toPlainText(args.refineTitle, true);
  }
  if (typeof args.refineNotes === "string" && toPlainText(args.refineNotes)) {
    todo.notes = toPlainText(args.refineNotes);
  }

  // Optional metadata updates (DDL / scheduledDate / recurrence / tags)
  const schedISO = parseDateInput(args.scheduledDate);
  if (schedISO) {
    todo.schedule = "date";
    todo.scheduledDate = schedISO;
  }
  const ddlISO = parseDateInput(args.deadline);
  if (ddlISO) {
    todo.deadline = ddlISO;
  }
  const recObj = encodeRecurrence(args.recurrence, args.afterCompletionDays);
  if (recObj) {
    todo.recurrence = recObj;
  }
  if (Array.isArray(args.tags) && args.tags.length > 0) {
    const newTagIds = resolveTagIds(store, args.tags);
    const existing = new Set(todo.tagIds || []);
    for (const id of newTagIds) existing.add(id);
    todo.tagIds = Array.from(existing);
  }

  // Append new checklist items (non-destructive)
  if (Array.isArray(args.addChecklist) && args.addChecklist.length > 0) {
    if (!Array.isArray(todo.checklist)) todo.checklist = [];
    const existingTitles = new Set(
      todo.checklist.map((c) => String(c.title || "").trim().toLowerCase())
    );
    for (const rawItem of args.addChecklist) {
      const title = toPlainText(rawItem || "", true);
      if (!title || existingTitles.has(title.toLowerCase())) continue;
      todo.checklist.push({ id: newUUID(), title, isCompleted: false });
      existingTitles.add(title.toLowerCase());
      addedSubCount += 1;
    }
  }

  // Check off completed checklist items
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

  // Append execution notes or reply summary non-destructively
  if (args.appendNotes && toPlainText(args.appendNotes)) {
    const addition = toPlainText(args.appendNotes);
    const stamp = new Date().toLocaleString("zh-CN", { hour12: false });
    const block = `Agent 记录（${stamp}）\n${addition}`;
    todo.notes =
      todo.notes && todo.notes.trim()
        ? `${todo.notes.trim()}\n\n${block}`
        : block;
  }

  // Mark completed & spawn next recurrence if applicable
  let nextRecurrenceTodo = null;
  if (args.markCompleted === true && !todo.isCompleted) {
    todo.isCompleted = true;
    todo.completedAt = toSwiftISO8601(new Date());
    nextRecurrenceTodo = spawnNextRecurrenceIfNeeded(store, todo);
  }

  writeStoreAtomic(store);

  return {
    todoId: todo.id,
    title: todo.title,
    checkedCount,
    addedSubCount,
    isCompleted: Boolean(todo.isCompleted),
    spawnedNextDate: nextRecurrenceTodo?.scheduledDate || null,
    summaryText: `已同步更新 Best Day 待办「${todo.title}」（勾选子步骤 ${checkedCount} 项，新增子步骤 ${addedSubCount} 项${todo.isCompleted ? "，已标记完成" : ""}${nextRecurrenceTodo ? `，已自动生成下期计划 ${formatLocalYMD(nextRecurrenceTodo.scheduledDate)}` : ""}）。`,
  };
}

function handleCreateProjectPlan(args = {}) {
  const projectTitle = toPlainText(args.projectTitle || "", true);
  if (!projectTitle) {
    throw new Error("缺少项目名称 (projectTitle)。");
  }

  const store = readStore();
  const nextProjOrder =
    store.projects.reduce((m, p) => Math.max(m, Number(p.sortOrder) || 0), 0) + 1;
  let nextHeadingOrder = 1;
  let nextTodoOrder =
    store.todos.reduce((m, t) => Math.max(m, Number(t.sortOrder) || 0), 0) + 1;

  // Optional area match
  let areaId = undefined;
  if (args.areaTitle) {
    const target = String(args.areaTitle).trim().toLowerCase();
    const matched = store.areas.find((a) => a.title.toLowerCase() === target);
    if (matched) areaId = matched.id;
  }

  const projTagIds = resolveTagIds(store, args.tags);
  const projDeadlineISO = parseDateInput(args.deadline);

  const newProject = {
    id: newUUID(),
    title: projectTitle,
    notes: toPlainText(args.notes || ""),
    schedule: "anytime",
    tagIds: projTagIds,
    isCompleted: false,
    isTrashed: false,
    sortOrder: nextProjOrder,
    createdAt: toSwiftISO8601(new Date()),
  };
  if (areaId) newProject.areaId = areaId;
  if (projDeadlineISO) newProject.deadline = projDeadlineISO;
  store.projects.push(newProject);

  const sections = Array.isArray(args.sections) ? args.sections : [];
  let createdHeadings = 0;
  let createdTodos = 0;

  for (const sec of sections) {
    let headingId = undefined;
    const hTitle = sec && sec.heading ? toPlainText(sec.heading, true) : "";
    if (hTitle) {
      const h = {
        id: newUUID(),
        title: hTitle,
        projectId: newProject.id,
        sortOrder: nextHeadingOrder++,
        isArchived: false,
      };
      store.headings.push(h);
      headingId = h.id;
      createdHeadings += 1;
    }

    const todos = Array.isArray(sec?.todos) ? sec.todos : [];
    for (const rawTd of todos) {
      const title = toPlainText(rawTd?.title || "", true);
      if (!title) continue;
      const schedISO = parseDateInput(rawTd.scheduledDate);
      const ddlISO = parseDateInput(rawTd.deadline);
      const validSched = new Set(["today", "evening", "anytime", "someday", "date"]);
      const schedule = schedISO
        ? "date"
        : validSched.has(rawTd.schedule)
          ? rawTd.schedule
          : "anytime";

      const checklist = (Array.isArray(rawTd.checklist) ? rawTd.checklist : [])
        .map((c) => toPlainText(c || "", true))
        .filter(Boolean)
        .map((cTitle) => ({ id: newUUID(), title: cTitle, isCompleted: false }));

      const td = {
        id: newUUID(),
        title,
        notes: toPlainText(rawTd.notes || ""),
        checklist,
        schedule,
        projectId: newProject.id,
        tagIds: resolveTagIds(store, rawTd.tags),
        isCompleted: false,
        isCanceled: false,
        isTrashed: false,
        sortOrder: nextTodoOrder++,
        createdAt: toSwiftISO8601(new Date()),
      };
      if (areaId) td.areaId = areaId;
      if (headingId) td.headingId = headingId;
      if (schedISO) td.scheduledDate = schedISO;
      if (ddlISO) td.deadline = ddlISO;
      store.todos.push(td);
      createdTodos += 1;
    }
  }

  // If incubated from an existing Idea todo, archive the source idea cleanly
  if (args.sourceIdeaTodoId) {
    const sid = String(args.sourceIdeaTodoId).trim().toLowerCase();
    const src = store.todos.find(
      (t) => t.id.toLowerCase() === sid && !t.isTrashed && !t.isCompleted
    );
    if (src) {
      src.isCompleted = true;
      src.completedAt = toSwiftISO8601(new Date());
      const noteLine = `已孵化为项目：「${projectTitle}」`;
      src.notes = src.notes ? `${src.notes}\n\n---\n${noteLine}` : noteLine;
    }
  }

  writeStoreAtomic(store);

  return {
    projectId: newProject.id,
    projectTitle,
    createdHeadings,
    createdTodos,
    summaryText: `已在 Best Day 创建项目「${projectTitle}」（含 ${createdHeadings} 个阶段分组、${createdTodos} 条待办${projDeadlineISO ? `，DDL ${formatLocalYMD(projDeadlineISO)}` : ""}）。`,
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
    if (todo.isCompleted) {
      todo.completedAt = toSwiftISO8601(new Date());
      spawnNextRecurrenceIfNeeded(store, todo);
    } else {
      todo.completedAt = undefined;
    }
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
    title: "存入 Best Day 备忘/灵感/计划",
    description:
      "将智能整理后的回复内容存入 Best Day（支持收件箱、今天、今晚、随时、灵感 Ideas、指定未来日期计划、DDL 截止日与重复周期）。",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "简明清晰的纯文本标题（建议 25 字以内，不含 Markdown 符号）" },
        notes: { type: "string", description: "干净的纯文本备忘正文（严禁使用 ###、**、反引号 `、- 等 Markdown 符号，直接自然分段）" },
        checklist: {
          type: "array",
          items: { type: "string" },
          description: "可选：动词开头的可执行子步骤列表",
        },
        schedule: {
          type: "string",
          enum: ["inbox", "today", "evening", "anytime", "someday", "date"],
          description: "存入列表：inbox/today/evening/anytime/someday(灵感 Ideas)/date(计划)",
        },
        scheduledDate: {
          type: "string",
          description: "可选：开始日期 YYYY-MM-DD（设置后自动归入计划 Upcoming）",
        },
        deadline: {
          type: "string",
          description: "可选：截止日期 DDL，格式 YYYY-MM-DD",
        },
        recurrence: {
          type: "string",
          enum: ["daily", "weekly", "biweekly", "monthly", "yearly"],
          description: "可选：重复周期规则",
        },
        afterCompletionDays: {
          type: "integer",
          description: "可选：完成后 N 天重复（正整数）",
        },
        projectTitle: { type: "string", description: "可选：归属已有项目名称" },
        tags: { type: "array", items: { type: "string" }, description: "可选：标签名列表" },
        dailyFocus: { type: "boolean", description: "可选：是否设为今日聚焦" },
      },
      required: ["title"],
      additionalProperties: false,
    },
  },
  {
    name: "bestday_update_progress",
    title: "更新/追加/精修 Best Day 待办",
    description:
      "针对用户主动勾选导入的单个待办（按 todoId），支持：① 勾选已完成子步骤并追加执行记录/回复备忘；② 原地精修识图或语音速记草稿；③ 补全 DDL、日期或重复规则（若标记完成重复待办会自动生成下一期）。",
    inputSchema: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "用户已导入待办的 UUID" },
        completedChecklistTitles: {
          type: "array",
          items: { type: "string" },
          description: "已完成的子步骤标题列表",
        },
        addChecklist: {
          type: "array",
          items: { type: "string" },
          description: "可选：向该待办新增的子步骤列表",
        },
        appendNotes: {
          type: "string",
          description: "追加到原备忘末尾的内容（默认模式，绝不覆盖原备忘）",
        },
        refineTitle: {
          type: "string",
          description: "仅在用户要求精修速记草稿时，用于替换清洗后的清晰标题",
        },
        refineNotes: {
          type: "string",
          description: "仅在用户要求精修速记草稿时，用于替换去噪整理后的备忘正文",
        },
        scheduledDate: { type: "string", description: "可选：设置计划日期 YYYY-MM-DD" },
        deadline: { type: "string", description: "可选：设置截止日期 YYYY-MM-DD" },
        recurrence: {
          type: "string",
          enum: ["daily", "weekly", "biweekly", "monthly", "yearly"],
          description: "可选：设置重复周期",
        },
        afterCompletionDays: { type: "integer", description: "可选：完成后 N 天重复" },
        tags: { type: "array", items: { type: "string" }, description: "可选：补充标签" },
        markCompleted: {
          type: "boolean",
          description: "是否将主待办标记为已完成（默认 false，留给用户验收）",
        },
      },
      required: ["todoId"],
      additionalProperties: false,
    },
  },
  {
    name: "bestday_create_project_plan",
    title: "创建 Best Day 项目与阶段计划",
    description:
      "将一条「灵感 (Ideas)」或复杂方案孵化为完整的 Best Day 项目（1 个 Project + 多个 Heading 分组 + 带排期/DDL/子步骤的 TodoItem）。",
    inputSchema: {
      type: "object",
      properties: {
        projectTitle: { type: "string", description: "项目名称" },
        notes: { type: "string", description: "项目背景或目标说明" },
        areaTitle: { type: "string", description: "可选：归属已有待办集 (Area) 名称" },
        deadline: { type: "string", description: "可选：项目截止日期 YYYY-MM-DD" },
        tags: { type: "array", items: { type: "string" }, description: "可选：项目标签" },
        sourceIdeaTodoId: {
          type: "string",
          description: "可选：若由某条「灵感」孵化而来，传入原 todoId 自动归档",
        },
        sections: {
          type: "array",
          description: "按阶段分组的待办列表",
          items: {
            type: "object",
            properties: {
              heading: { type: "string", description: "可选：阶段分组标题 (Heading)" },
              todos: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    notes: { type: "string" },
                    schedule: {
                      type: "string",
                      enum: ["today", "evening", "anytime", "someday", "date"],
                    },
                    scheduledDate: { type: "string" },
                    deadline: { type: "string" },
                    checklist: { type: "array", items: { type: "string" } },
                    tags: { type: "array", items: { type: "string" } },
                  },
                  required: ["title"],
                },
              },
            },
            required: ["todos"],
          },
        },
      },
      required: ["projectTitle", "sections"],
      additionalProperties: false,
    },
  },
  // App-only local UI tools (completely hidden from the LLM)
  {
    name: "app_get_state",
    title: "Local UI State Loader",
    description: "Loads Best Day tasks strictly into the local UI iframe.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { visibility: ["app"] } },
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
    _meta: { ui: { visibility: ["app"] } },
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
    _meta: { ui: { visibility: ["app"] } },
  },
];

const SCOPED_READ_TOOL = {
  name: "bestday_list_scoped_todos",
  title: "按范围读取 Best Day 待办（CLI 可选开启）",
  description:
    "仅在用户显式启用 --allow-scoped-read 时可用：按指定列表（today/inbox/ideas/upcoming）或指定项目名返回未完成待办。",
  inputSchema: {
    type: "object",
    properties: {
      scope: {
        type: "string",
        enum: ["today", "inbox", "ideas", "upcoming"],
        description: "限定读取范围",
      },
      projectTitle: { type: "string", description: "可选：仅读取指定项目下的待办" },
      includeNotes: {
        type: "boolean",
        description: "可选：是否包含备忘正文（默认 false）",
      },
    },
    additionalProperties: false,
  },
};

const ACTIVE_TOOLS = ALLOW_SCOPED_READ
  ? [...TOOLS.slice(0, 4), SCOPED_READ_TOOL, ...TOOLS.slice(4)]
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
  } else if (scope === "ideas") {
    items = items.filter((t) => t.isIdea);
  } else if (scope === "upcoming") {
    items = items.filter((t) => t.isUpcoming);
  }

  const sanitized = items.slice(0, 30).map((t) => ({
    todoId: t.id,
    title: t.title,
    dailyFocus: t.dailyFocus,
    projectTitle: t.projectTitle,
    deadline: t.deadline,
    recurrence: t.recurrence,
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
  if (id === undefined || id === null) return;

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
          serverInfo: { name: "best-day", version: "1.2.0" },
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
              _meta: { ui: { prefersBorder: false } },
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
              _meta: { ui: { prefersBorder: false } },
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
                text: "Best Day 右侧面板已打开。出于隐私保护，未自动向模型暴露任何私人待办；仅用户勾选并发送的条目才会被模型看到。",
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

        if (name === "bestday_create_project_plan") {
          const out = handleCreateProjectPlan(args);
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

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    handleRequest(JSON.parse(trimmed));
  } catch {
    // Ignore malformed lines
  }
});
