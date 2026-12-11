import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

test("the Windows launcher keeps the old port and model settings across reinstalls", { skip: process.platform !== "win32" }, (t) => {
  const folder = mkdtempSync(join(tmpdir(), "juhandu-install-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const repo = join(folder, "repo");
  const local = join(folder, "local");
  const dest = join(local, "Juhandu");
  for (const dir of ["src", "web", "install"]) mkdirSync(join(repo, dir), { recursive: true });
  for (const file of ["install/install.ps1", "install/start.ps1", "package.json"]) copyFileSync(join(ROOT, file), join(repo, file));
  const env = { ...process.env, LOCALAPPDATA: local };
  const run = (file: string) => {
    const result = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-File", file], { cwd: repo, env, encoding: "utf8", windowsHide: true });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    return result.stdout.trim();
  };
  const install = resolve(repo, "install/install.ps1");
  const inspect = join(folder, "inspect.ps1");
  writeFileSync(inspect, `
$ErrorActionPreference = 'Stop'
Get-ChildItem Env:JUHANDU_* | Remove-Item
function node {
    [ordered]@{
        port = $env:JUHANDU_PORT
        urls = $env:JUHANDU_TYPED_URLS
        lane = $env:JUHANDU_TYPED_LANE_MODEL
        shadow = $env:JUHANDU_JUDGE_SHADOW
        acts = $env:JUHANDU_TYPED_ACTS
    } | ConvertTo-Json -Compress
}
$start = Join-Path $env:LOCALAPPDATA 'Juhandu/start.ps1'
& $start
$env:JUHANDU_TYPED_URLS = 'http://typed.example.test/Override'
$env:JUHANDU_TYPED_LANE_MODEL = 'other-{lane}'
$env:JUHANDU_TYPED_ACTS = '1'
& $start -Port 9000
`);
  run(install);
  const defaults = JSON.parse(run(inspect).split("\n")[0]!);
  assert.equal(defaults.port, "8787");
  assert.equal(defaults.urls, null);

  writeFileSync(join(dest, "servers.json"), JSON.stringify({ servers: [{ url: "http://typed.example.test/First" }, { url: "http://typed.example.test/Second" }] }));
  writeFileSync(join(dest, "start.ps1"), `
param([int]$Port = 8792)
throw 'The installer must read the old launcher without running it.'
$laya = Join-Path $PSScriptRoot "servers.json"
$env:JUHANDU_TYPED_LANE_MODEL = "adapter-{lane}"
$env:JUHANDU_JUDGE_SHADOW = "typed"
$env:JUHANDU_EMBED_URL = "http://127.0.0.1:8181/v1"
$env:JUHANDU_EMBED_MODEL = "fixture-embedding"
$env:JUHANDU_EMBED_TAG = "fixture-tag"
`);
  run(install);
  run(install);
  const migrated = JSON.parse(readFileSync(join(dest, "data/live/launch-settings.json"), "utf8"));
  assert.equal(migrated.environment.JUHANDU_EMBED_URL, "http://127.0.0.1:8181/v1");
  assert.equal(migrated.environment.JUHANDU_EMBED_MODEL, "fixture-embedding");
  assert.equal(migrated.environment.JUHANDU_EMBED_TAG, "fixture-tag");
  const [previous, explicit] = run(inspect).split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(previous, { port: "8792", urls: "http://typed.example.test/First,http://typed.example.test/Second", lane: "adapter-{lane}", shadow: "typed", acts: null });
  assert.deepEqual(explicit, { port: "9000", urls: "http://typed.example.test/Override", lane: "other-{lane}", shadow: "typed", acts: "1" });
});
