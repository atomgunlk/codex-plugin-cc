import test from "node:test";
import assert from "node:assert/strict";

import { comparablePath } from "../plugins/codex/scripts/lib/codex.mjs";

test("comparablePath matches verbatim and normal Windows paths", () => {
  assert.equal(
    comparablePath("\\\\?\\C:\\Users\\Me\\a.jsonl", "win32"),
    comparablePath("c:\\Users\\me\\a.jsonl", "win32")
  );
  assert.equal(
    comparablePath("\\\\?\\UNC\\nas\\share\\a.jsonl", "win32"),
    comparablePath("\\\\nas\\share\\a.jsonl", "win32")
  );
  assert.equal(comparablePath("/Users/Me/a.jsonl", "darwin"), "/Users/Me/a.jsonl");
});
