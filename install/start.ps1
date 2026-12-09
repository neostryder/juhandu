# Starts the copy that install.ps1 placed beside this script. This file assumes one local layout, and the README's `pnpm start` does not.
# Starts the installed Juhandu with this machine's own wiring. install.ps1 copies this file next to the app folder.
# Typed-decision servers come from ~/.augur/laya.json, each lane asks its own adapter, and the typed servers only shadow until they are calibrated.
# Use -PublicHost behind a reverse proxy (the public name the proxy serves) and -TypedActs once the typed servers have earned a say.
param(
  [int]$Port = 8792,
  [string]$PublicHost = "",
  [switch]$TypedActs
)

$app = Join-Path $PSScriptRoot "app"
$laya = Join-Path $HOME ".augur/laya.json"
if (-not (Test-Path $laya)) { throw "No $laya, so there are no typed-decision servers to point at." }
$urls = (Get-Content $laya -Raw | ConvertFrom-Json).servers | ForEach-Object { $_.url }

$env:JUHANDU_DATA = Join-Path $PSScriptRoot "data/live"
$env:JUHANDU_PORT = "$Port"
$env:JUHANDU_TYPED_URLS = ($urls -join ",")
$env:JUHANDU_TYPED_LANE_MODEL = "laya:juhandu_{lane}"
$env:JUHANDU_JUDGE_SHADOW = "typed"
if ($TypedActs) { $env:JUHANDU_TYPED_ACTS = "1" } else { Remove-Item Env:JUHANDU_TYPED_ACTS -ErrorAction SilentlyContinue }
if ($PublicHost) { $env:JUHANDU_PUBLIC_HOST = $PublicHost } else { Remove-Item Env:JUHANDU_PUBLIC_HOST -ErrorAction SilentlyContinue }
if (-not $env:JUHANDU_EMBED_URL) {
  $env:JUHANDU_EMBED_URL = "http://127.0.0.1:8181/v1"
  $env:JUHANDU_EMBED_MODEL = "nomic-embed-text-v1.5"
  $env:JUHANDU_EMBED_TAG = "nomic-embed-text-v1.5-q8_0"
}

Set-Location $app
node src/main.ts
