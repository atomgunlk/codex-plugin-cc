import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { makeTempDir } from "./helpers.mjs";
import { ensureBrokerSession, loadBrokerSession } from "../plugins/codex/scripts/lib/broker-lifecycle.mjs";

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("ensureBrokerSession stops a broker that does not become ready in time", async () => {
  const dir = makeTempDir();
  const pidPath = path.join(dir, "pid");
  const scriptPath = path.join(dir, "broker.mjs");
  fs.writeFileSync(
    scriptPath,
    `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(pidPath)}, String(process.pid)); setInterval(() => {}, 1000);`
  );

  assert.equal(await ensureBrokerSession(dir, { scriptPath, timeoutMs: 1500 }), null);

  const pid = Number(fs.readFileSync(pidPath, "utf8"));
  for (let i = 0; i < 50 && isRunning(pid); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const leaked = isRunning(pid);
  if (leaked) {
    process.kill(pid);
  }
  assert.equal(leaked, false);
  assert.equal(loadBrokerSession(dir), null);
});

test("ensureBrokerSession stops waiting when the broker exits", async () => {
  const dir = makeTempDir();
  const scriptPath = path.join(dir, "broker.mjs");
  fs.writeFileSync(scriptPath, "process.exit(1);");

  const start = Date.now();
  assert.equal(await ensureBrokerSession(dir, { scriptPath, timeoutMs: 20000 }), null);
  assert.ok(Date.now() - start < 10000);
});
