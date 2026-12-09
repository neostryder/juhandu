# Starts the copy that install.ps1 placed beside this script. This file assumes one local layout, and the README's `pnpm start` does not.
# Starts the installed Juhandu. install.ps1 copies this file next to the app folder.
# Pass -PublicHost with the name a reverse proxy serves, and -TypedActs once typed-decision answers should count.
# JUHANDU_TYPED_CONFIG, when set, is a JSON file with a servers list. Each server url is joined into JUHANDU_TYPED_URLS, and those servers shadow until -TypedActs is passed.
# JUHANDU_TYPED_LANE_MODEL, when already set in the environment, names a model for each decision kind. A placeholder template is adapter-{lane}.
param(
  [int]$Port = 8787,
  [string]$PublicHost = "",
  [switch]$TypedActs
)

$app = Join-Path $PSScriptRoot "app"
$typedConfig = $env:JUHANDU_TYPED_CONFIG
if ($typedConfig) {
  if (-not (Test-Path -LiteralPath $typedConfig)) { throw "JUHANDU_TYPED_CONFIG names $typedConfig, and that file is not there." }
  $urls = @((Get-Content -LiteralPath $typedConfig -Raw | ConvertFrom-Json).servers | ForEach-Object { $_.url } | Where-Object { $_ })
  if ($urls.Count -gt 0) {
    $env:JUHANDU_TYPED_URLS = ($urls -join ",")
    if (-not $env:JUHANDU_JUDGE_SHADOW) { $env:JUHANDU_JUDGE_SHADOW = "typed" }
  }
}

$env:JUHANDU_DATA = Join-Path $PSScriptRoot "data/live"
$env:JUHANDU_PORT = "$Port"
if ($TypedActs) { $env:JUHANDU_TYPED_ACTS = "1" } else { Remove-Item Env:JUHANDU_TYPED_ACTS -ErrorAction SilentlyContinue }
if ($PublicHost) { $env:JUHANDU_PUBLIC_HOST = $PublicHost } else { Remove-Item Env:JUHANDU_PUBLIC_HOST -ErrorAction SilentlyContinue }

Set-Location $app
node src/main.ts
