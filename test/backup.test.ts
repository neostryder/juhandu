import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..");

const bash = process.platform === "win32" ? join(process.env["ProgramFiles"] ?? "C:/Program Files", "Git/bin/bash.exe") : "bash";

test("backup restore publishes only a checked database to a new path", { skip: process.platform === "win32" && !existsSync(bash) }, (t) => {
  const folder = mkdtempSync(join(tmpdir(), "juhandu-restore-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const bin = join(folder, "bin");
  mkdirSync(bin);
  const curl = join(bin, "curl");
  writeFileSync(curl, `#!/usr/bin/env bash
cat >/dev/null
case "$*" in
  *list-type=*) printf '<Key>juhandu/fixture.sqlite.gz</Key>'; exit 0 ;;
esac
while [ "$1" != -o ]; do shift; done
cp "$ARCHIVE" "$2"
if [ -n "$CREATE_DEST" ]; then printf 'existing database' > "$CREATE_DEST"; fi
`, { mode: 0o755 });
  const original = join(folder, "original.sqlite");
  const db = new DatabaseSync(original);
  db.exec("CREATE TABLE fixture (value TEXT); INSERT INTO fixture VALUES ('restored')");
  db.close();
  const archive = join(folder, "archive.gz");
  const good = gzipSync(readFileSync(original));
  const out = join(folder, "new copy.sqlite");
  const run = (dest: string, create = "") => {
    const result = spawnSync(bash, ["--noprofile", "--norc", "-c", 'export PATH="$(cygpath -u "$FIXTURE_BIN" 2>/dev/null || printf "%s" "$FIXTURE_BIN"):$PATH"; exec bash scripts/backup-to-r2.sh restore "$1"', "restore", dest], {
      cwd: ROOT, encoding: "utf8", windowsHide: true,
      env: {
        ...process.env, BASH_ENV: "", FIXTURE_BIN: bin, TMPDIR: folder, ARCHIVE: archive, CREATE_DEST: create, JUHANDU_BACKUP_ENV: join(folder, "missing.env"),
        JUHANDU_BACKUP_ENCRYPT: "on", JUHANDU_BACKUP_PASSPHRASE: "", JUHANDU_R2_ACCOUNT_ID: "fixture", JUHANDU_R2_ACCESS_KEY_ID: "fixture", JUHANDU_R2_SECRET_ACCESS_KEY: "fixture",
      },
    });
    assert.ifError(result.error);
    return result;
  };
  const originalBytes = readFileSync(original);
  writeFileSync(archive, good.subarray(0, -8));
  assert.match(run(out).stderr, /backup is damaged/);
  assert.equal(existsSync(out), false);

  writeFileSync(archive, gzipSync(Buffer.concat([originalBytes.subarray(0, 100), Buffer.alloc(originalBytes.length - 100)])));
  assert.match(run(out).stderr, /failed its integrity check/);
  assert.equal(existsSync(out), false);
  assert.match(run(original).stderr, /destination already exists/);
  assert.deepEqual(readFileSync(original), originalBytes);

  writeFileSync(archive, good);
  assert.match(run(out, out).stderr, /destination already exists/);
  assert.equal(readFileSync(out, "utf8"), "existing database");
  rmSync(out);
  const result = run(out);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readFileSync(out), originalBytes);
  assert.ok(!readdirSync(folder).some((name) => name.includes(".restore.")));
});
