import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function ensureAbsolutePath(cwd, maybePath) {
  return path.isAbsolute(maybePath) ? maybePath : path.resolve(cwd, maybePath);
}

export function createTempDir(prefix = "codex-plugin-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJsonFile(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function safeReadFile(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
}

export function isProbablyText(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  for (const value of sample) {
    if (value === 0) {
      return false;
    }
  }
  return true;
}

// Claude Code on Windows can leave a hook's stdin open, so stop at the first complete JSON value.
export async function readHookInput(timeoutMs = 2000) {
  const { stdin } = process;
  let raw = "";
  stdin.setEncoding("utf8");
  try {
    return await new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        try {
          resolve(raw.trim() ? JSON.parse(raw) : {});
        } catch (error) {
          reject(error);
        }
      };
      const timer = setTimeout(finish, timeoutMs);
      stdin.on("data", (chunk) => {
        raw += chunk;
        try {
          resolve(JSON.parse(raw));
          clearTimeout(timer);
        } catch {
          // The JSON is not complete yet.
        }
      });
      stdin.on("end", finish);
      stdin.on("error", finish);
    });
  } finally {
    stdin.destroy();
  }
}

export function readStdinIfPiped() {
  if (process.stdin.isTTY) {
    return "";
  }
  return fs.readFileSync(0, "utf8");
}
