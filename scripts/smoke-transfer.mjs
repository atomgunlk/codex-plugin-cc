#!/usr/bin/env node
// Checks /codex:transfer against the installed Codex CLI. It needs no login and uses a temporary home.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const COMPANION = fileURLToPath(new URL("../plugins/codex/scripts/codex-companion.mjs", import.meta.url));
const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "codex-smoke-")));
const home = path.join(root, "home");
const repo = path.join(root, "repo");
const codexHome = path.join(home, ".codex");
for (const dir of [repo, codexHome]) {
  fs.mkdirSync(dir, { recursive: true });
}

function appendMessage(file, content) {
  const entry = {
    type: "user",
    uuid: `${Date.now()}-${Math.random()}`,
    sessionId: "smoke",
    timestamp: new Date().toISOString(),
    cwd: repo,
    message: { role: "user", content }
  };
  fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
}

async function transfer(source, configDir, { live = false } = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: codexHome };
  delete env.CLAUDE_CONFIG_DIR;
  delete env.CLAUDE_PLUGIN_DATA;
  if (configDir) {
    env.CLAUDE_CONFIG_DIR = configDir;
  }
  const child = spawn(process.execPath, [COMPANION, "transfer", "--source", source, "--json"], { cwd: repo, env });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const writer = live ? setInterval(() => appendMessage(source, "still writing"), 500) : null;
  const code = await new Promise((resolve) => child.on("close", resolve));
  clearInterval(writer);
  assert.equal(code, 0, `${stderr}\n${stdout}`);
  return JSON.parse(stdout).threadId;
}

for (const [label, configDir] of [
  ["default", null],
  ["CLAUDE_CONFIG_DIR", path.join(root, "claude-work")]
]) {
  const projectDir = path.join(configDir ?? path.join(home, ".claude"), "projects", "-repo");
  const source = path.join(projectDir, `${label}.jsonl`);
  fs.mkdirSync(projectDir, { recursive: true });
  appendMessage(source, `hello from ${label}`);

  const threadId = await transfer(source, configDir);
  assert.ok(threadId);
  assert.equal(await transfer(source, configDir), threadId);
  assert.ok(await transfer(source, configDir, { live: true }));
  assert.ok(fs.existsSync(source), "the transfer must not delete the original session");
  process.stdout.write(`ok ${label}: ${threadId}\n`);
}
