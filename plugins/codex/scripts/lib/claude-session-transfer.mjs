import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { resolveCodexHome } from "./codex.mjs";
import { ensureAbsolutePath } from "./fs.mjs";

export const TRANSCRIPT_PATH_ENV = "CODEX_COMPANION_TRANSCRIPT_PATH";
const CLAUDE_CONFIG_DIR_ENV = "CLAUDE_CONFIG_DIR";
const DEFAULT_PROJECTS_DIR = path.join(os.homedir(), ".claude", "projects");

function claudeProjectsDirs() {
  const configDir = process.env[CLAUDE_CONFIG_DIR_ENV];
  return configDir ? [path.join(path.resolve(configDir), "projects"), DEFAULT_PROJECTS_DIR] : [DEFAULT_PROJECTS_DIR];
}

function isInsideDir(dir, target) {
  let root;
  try {
    root = fs.realpathSync(dir);
  } catch {
    return false;
  }
  const relative = path.relative(root, target);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function resolveUserPath(cwd, value) {
  if (value === "~") {
    return os.homedir();
  }
  if (/^~[\\/]/.test(String(value))) {
    return path.join(os.homedir(), String(value).slice(2));
  }
  return ensureAbsolutePath(cwd, value);
}

export function resolveClaudeSessionPath(cwd, options = {}) {
  const requestedPath = options.source || process.env[TRANSCRIPT_PATH_ENV];
  if (!requestedPath) {
    throw new Error("Could not identify the current Claude transcript. Retry with --source <path-to-claude-jsonl>.");
  }

  const sourcePath = resolveUserPath(cwd, requestedPath);
  if (path.extname(sourcePath) !== ".jsonl") {
    throw new Error(`Claude session source must be a JSONL file: ${sourcePath}`);
  }

  let source;
  try {
    source = fs.realpathSync(sourcePath);
  } catch {
    throw new Error(`Claude session file not found: ${sourcePath}`);
  }
  const allowedDirs = claudeProjectsDirs();
  if (!allowedDirs.some((dir) => isInsideDir(dir, source))) {
    throw new Error(`Claude sessions can be transferred only from ${allowedDirs.join(" or ")}: ${source}`);
  }
  return source;
}

// Codex imports only from $HOME/.claude/projects and ignores CLAUDE_CONFIG_DIR.
// Link .claude in a temporary home to the config directory, so Codex reads the original file.
export async function withClaudeImportHome(sourcePath, importSession) {
  if (isInsideDir(DEFAULT_PROJECTS_DIR, sourcePath)) {
    return importSession(process.env);
  }

  const importHome = fs.mkdtempSync(path.join(os.tmpdir(), "codex-claude-home-"));
  const claudeLink = path.join(importHome, ".claude");
  try {
    fs.symlinkSync(path.resolve(process.env[CLAUDE_CONFIG_DIR_ENV]), claudeLink, "junction");
    return await importSession({
      ...process.env,
      HOME: importHome,
      USERPROFILE: importHome,
      CODEX_HOME: resolveCodexHome()
    });
  } finally {
    // Remove the link by itself first, so cleanup can never reach the real config directory.
    if (fs.lstatSync(claudeLink, { throwIfNoEntry: false })) {
      fs.unlinkSync(claudeLink);
    }
    fs.rmSync(importHome, { recursive: true, force: true });
  }
}
