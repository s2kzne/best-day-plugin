#!/usr/bin/env node
/**
 * Best Day Local Privacy-Safe CLI Picker (for Claude Code, Codex, dsh, etc.)
 *
 * Lets you browse your local Best Day tasks in the terminal, select ONLY the
 * specific items you want an AI agent to work on, and copies a clean formatted
 * prompt to your macOS clipboard (pbcopy) — zero unselected tasks ever reach the LLM.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawnSync } from "node:child_process";

const storePath =
  process.env.BESTDAY_STORE_PATH ||
  path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "BestDay",
    "store.json"
  );

if (!fs.existsSync(storePath)) {
  console.error(`Best Day store not found at: ${storePath}`);
  process.exit(1);
}

const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
const projMap = new Map(
  (store.projects || []).filter((p) => !p.isTrashed).map((p) => [p.id, p.title])
);

const filterArg = (process.argv[2] || "today").toLowerCase();
const todayStart = new Date();
todayStart.setHours(0, 0, 0, 0);

function isToday(t) {
  if (t.schedule === "today" || t.schedule === "evening") return true;
  if (t.schedule === "date" && t.scheduledDate) {
    const d = new Date(t.scheduledDate);
    d.setHours(0, 0, 0, 0);
    return d <= todayStart;
  }
  return false;
}

const openTodos = (store.todos || [])
  .filter((t) => !t.isTrashed && !t.isCompleted && !t.isCanceled)
  .filter((t) => {
    if (filterArg === "all") return true;
    if (filterArg === "inbox") return t.schedule === "inbox" && !t.projectId;
    if (filterArg === "ideas" || filterArg === "someday") return t.schedule === "someday";
    return isToday(t);
  })
  .sort((a, b) => {
    const fa = Boolean(a.dailyFocus);
    const fb = Boolean(b.dailyFocus);
    if (fa !== fb) return fa ? -1 : 1;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });

if (openTodos.length === 0) {
  console.log(`No open to-dos found in "${filterArg}". Try: node pick.mjs all`);
  process.exit(0);
}

console.log(`\nBest Day Local Picker [${filterArg}] — Unselected tasks stay 100% private\n`);
openTodos.forEach((t, i) => {
  const star = t.dailyFocus ? "★ " : "  ";
  const proj = t.projectId && projMap.get(t.projectId) ? ` [${projMap.get(t.projectId)}]` : "";
  const sub = Array.isArray(t.checklist) && t.checklist.length > 0 ? ` (${t.checklist.length} sub)` : "";
  console.log(`  ${String(i + 1).padStart(2, " ")}. ${star}${t.title}${proj}${sub}`);
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question(
  "\nEnter item numbers to share (e.g. 1,3) or press Enter to cancel: ",
  (answer) => {
    rl.close();
    const indices = answer
      .split(/[,\s]+/)
      .map((s) => Number.parseInt(s.trim(), 10) - 1)
      .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < openTodos.length);

    const unique = Array.from(new Set(indices));
    if (unique.length === 0) {
      console.log("Canceled. Nothing copied.");
      return;
    }

    const blocks = unique.map((idx, pos) => {
      const t = openTodos[idx];
      const lines = [`${pos + 1}. **${t.title}** (todoId: \`${t.id}\`)`];
      if (t.projectId && projMap.get(t.projectId)) {
        lines.push(`   - Project: ${projMap.get(t.projectId)}`);
      }
      if (t.dailyFocus) lines.push(`   - Priority: Daily Focus`);
      if (t.deadline) lines.push(`   - Deadline: ${t.deadline.slice(0, 10)}`);
      if (t.notes && t.notes.trim()) {
        lines.push(`   - Notes: ${t.notes.trim().replace(/\n/g, "\n     ")}`);
      }
      if (Array.isArray(t.checklist) && t.checklist.length > 0) {
        lines.push(`   - Checklist:`);
        for (const c of t.checklist) {
          lines.push(`     - [${c.isCompleted ? "x" : " "}] ${c.title}`);
        }
      }
      return lines.join("\n");
    });

    const output =
      "I imported the following selected to-dos from Best Day. Please plan the execution steps and update subtask progress via bestday_update_progress:\n\n" +
      blocks.join("\n\n");

    const copied = spawnSync("pbcopy", [], { input: output, encoding: "utf8" });
    if (copied.status === 0) {
      console.log(`\n✓ Copied ${unique.length} selected task(s) to clipboard! Paste into Claude Code, Codex, or dsh.`);
    } else {
      console.log("\n--- Copy below ---\n" + output);
    }
  }
);
