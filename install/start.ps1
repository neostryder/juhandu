# Starts the installed Juhandu. install.ps1 copies this file next to the app folder.
# Pass -PublicHost with the name a reverse proxy serves. Acting requires typed in JUHANDU_JUDGE and -TypedActs or JUHANDU_TYPED_ACTS=1.
# JUHANDU_TYPED_CONFIG can name a JSON file with a servers list. A server's url supplies its base address.
param(
  [int]$Port = 8787,
  [string]$PublicHost = "",
  [switch]$TypedActs
)

$app = Join-Path $PSScriptRoot "app"
$env:JUHANDU_DATA = Join-Path $PSScriptRoot "data/live"
$settingsFile = Join-Path $env:JUHANDU_DATA "launch-settings.json"
$settings = $null
if (Test-Path -LiteralPath $settingsFile) {
  try { $settings = Get-Content -LiteralPath $settingsFile -Raw -ErrorAction Stop | ConvertFrom-Json -AsHashtable -ErrorAction Stop }
  catch { throw "The saved launcher settings could not be read." }
}
if (-not $PSBoundParameters.ContainsKey("Port") -and $settings.port) { $Port = $settings.port }

$typedConfig = $env:JUHANDU_TYPED_CONFIG
if (-not $typedConfig -and -not $env:JUHANDU_TYPED_URLS -and $settings.typedConfig -and (Test-Path -LiteralPath $settings.typedConfig)) {
  $typedConfig = $settings.typedConfig
}
if ($typedConfig) {
  try {
    $urls = @((Get-Content -LiteralPath $typedConfig -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop).servers | ForEach-Object { $_.url } | Where-Object { $_ })
  } catch { throw "The typed-decision server configuration could not be read." }
  if ($urls.Count -gt 0) { $env:JUHANDU_TYPED_URLS = ($urls -join ",") }
}
foreach ($name in "JUHANDU_TYPED_URLS", "JUHANDU_TYPED_LANE_MODEL", "JUHANDU_TYPED_MODEL", "JUHANDU_JUDGE", "JUHANDU_JUDGE_SHADOW") {
  if (-not [Environment]::GetEnvironmentVariable($name) -and $settings.environment -and $settings.environment[$name]) {
    [Environment]::SetEnvironmentVariable($name, $settings.environment[$name])
  }
}
if ($env:JUHANDU_TYPED_URLS -and -not $env:JUHANDU_JUDGE_SHADOW) { $env:JUHANDU_JUDGE_SHADOW = "typed" }

$env:JUHANDU_PORT = "$Port"
if ($PSBoundParameters.ContainsKey("TypedActs")) { $env:JUHANDU_TYPED_ACTS = if ($TypedActs) { "1" } else { "0" } }
if ($PublicHost) { $env:JUHANDU_PUBLIC_HOST = $PublicHost } else { Remove-Item Env:JUHANDU_PUBLIC_HOST -ErrorAction SilentlyContinue }

Set-Location $app
node src/main.ts
