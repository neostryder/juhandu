# Copies one local layout into %LOCALAPPDATA%\Juhandu. The general way to run Juhandu is `pnpm start` from a clone, as the README describes.
# Installs the local Juhandu into %LOCALAPPDATA%\Juhandu: the app (src, web, package.json), start.ps1, and a data folder.
# Nothing runs from the repo. Run it again after changing the code; it only mirrors the app folder and records the commit in VERSION.
# The data folder (data\live) is created on the first run, seeded once from the repo's data\live when that exists, and never overwritten afterwards.
#   pwsh -NoProfile -File install\install.ps1
#   pwsh -NoProfile -File $env:LOCALAPPDATA\Juhandu\start.ps1 [-Port 8792] [-PublicHost <name>] [-TypedActs]
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $env:LOCALAPPDATA 'Juhandu'
$app = Join-Path $dest 'app'
$commit = (git -C $repo rev-parse --short HEAD 2>$null)
if (-not $commit) { $commit = 'unversioned' }
if (git -C $repo status --porcelain -- src web package.json install 2>$null) { $commit += '+dirty' }

New-Item -ItemType Directory -Force $app | Out-Null
foreach ($dir in 'src', 'web') {
    robocopy (Join-Path $repo $dir) (Join-Path $app $dir) /MIR /XJ /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy $dir failed with exit code $LASTEXITCODE" }
}
Copy-Item -LiteralPath (Join-Path $repo 'package.json') -Destination $app -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'start.ps1') -Destination $dest -Force

$live = Join-Path $dest 'data\live'
if (-not (Test-Path $live)) {
    $seed = Join-Path $repo 'data\live'
    if (Test-Path $seed) {
        New-Item -ItemType Directory -Force (Join-Path $dest 'data') | Out-Null
        Copy-Item -LiteralPath $seed -Destination (Join-Path $dest 'data') -Recurse -Force
        "Seeded $live from the repo's data\live."
    }
    else { New-Item -ItemType Directory -Force $live | Out-Null }
}
Set-Content -LiteralPath (Join-Path $dest 'VERSION') -Value $commit
$global:LASTEXITCODE = 0
"Installed $commit to $dest"
