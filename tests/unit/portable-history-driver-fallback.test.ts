import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "portable-history-driver-"));
process.env.DATA_DIR = root;
process.env.DISABLE_SQLITE_AUTO_BACKUP = "true";
const { stripPortableHistory } = await import("../../src/lib/db/backup.ts");

test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test("portable history stripping preserves configuration using the available driver", async () => {
  const file = path.join(root, "copy.sqlite");
  const seed = new DatabaseSync(file);
  seed.exec(
    "CREATE TABLE usage_history(id INTEGER); INSERT INTO usage_history VALUES (1);" +
      "CREATE TABLE call_logs(id INTEGER); INSERT INTO call_logs VALUES (2);" +
      "CREATE TABLE configuration(value TEXT); INSERT INTO configuration VALUES ('preserved');"
  );
  seed.close();
  await stripPortableHistory(file);
  const result = new DatabaseSync(file);
  try {
    assert.equal(result.prepare("SELECT count(*) AS n FROM usage_history").get()?.n, 0);
    assert.equal(result.prepare("SELECT count(*) AS n FROM call_logs").get()?.n, 0);
    assert.equal(result.prepare("SELECT value FROM configuration").get()?.value, "preserved");
  } finally {
    result.close();
  }
});

test("portable history stripping does not create a missing database", async () => {
  const file = path.join(root, "missing.sqlite");
  await assert.rejects(stripPortableHistory(file), /No supported SQLite driver/);
  assert.equal(fs.existsSync(file), false);
});
