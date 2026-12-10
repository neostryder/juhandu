# Installs the local Juhandu into %LOCALAPPDATA%\Juhandu: the app (src, web, package.json), start.ps1, and a data folder.
# Nothing runs from the repo. Run it again after changing the code; it only mirrors the app folder and records the commit in VERSION.
# The data folder (data\live) is created on the first run, seeded once from the repo's data\live when that exists, and never overwritten afterwards.
#   pwsh -NoProfile -File install\install.ps1
#   pwsh -NoProfile -File $env:LOCALAPPDATA/Juhandu/start.ps1 [-Port <port>] [-PublicHost <name>] [-TypedActs]
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$dest = Join-Path $env:LOCALAPPDATA 'Juhandu'
$app = Join-Path $dest 'app'
$commit = (git -C $repo rev-parse --short HEAD 2>$null)
if (-not $commit) { $commit = 'unversioned' }
if (git -C $repo status --porcelain -- src web package.json install 2>$null) { $commit += '+dirty' }

function Get-LauncherSettings($launcher) {
    # The installed script can contain local commands, so only known literals are read from it.
    $ast = [System.Management.Automation.Language.Parser]::ParseFile($launcher, [ref]$null, [ref]$null)
    $settings = [ordered]@{ environment = [ordered]@{} }
    $port = $ast.ParamBlock.Parameters | Where-Object { $_.Name.VariablePath.UserPath -eq 'Port' } | Select-Object -First 1
    if ($port.DefaultValue -is [System.Management.Automation.Language.ConstantExpressionAst]) {
        $value = $port.DefaultValue.Value
        if ($value -is [int] -and $value -ge 1 -and $value -le 65535) { $settings.port = $value }
    }
    $variables = 'JUHANDU_TYPED_URLS', 'JUHANDU_TYPED_LANE_MODEL', 'JUHANDU_TYPED_MODEL', 'JUHANDU_JUDGE', 'JUHANDU_JUDGE_SHADOW',
        'JUHANDU_EMBED_URL', 'JUHANDU_EMBED_MODEL', 'JUHANDU_EMBED_TAG', 'JUHANDU_EMBED_LOCAL'
    $envNames = $variables | ForEach-Object { "env:$_" }
    foreach ($assignment in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.AssignmentStatementAst] }, $true)) {
        $name = $assignment.Left.VariablePath.UserPath
        $value = $assignment.Right.Expression
        if ($name -in $envNames -and $value -is [System.Management.Automation.Language.StringConstantExpressionAst]) {
            $settings.environment[$name.Substring(4)] = $value.Value
        }
        if ($name -eq 'laya' -and $assignment.Right -is [System.Management.Automation.Language.PipelineAst]) {
            $parts = $assignment.Right.PipelineElements[0].CommandElements
            if ($parts.Count -eq 3 -and $parts[0].Value -eq 'Join-Path' -and $parts[2] -is [System.Management.Automation.Language.StringConstantExpressionAst]) {
                $base = switch ($parts[1].VariablePath.UserPath) {
                    'HOME' { $HOME }
                    'PSScriptRoot' { Split-Path $launcher -Parent }
                }
                if (-not $base) { continue }
                $path = Join-Path $base $parts[2].Value
                if (Test-Path -LiteralPath $path -PathType Leaf) { $settings.typedConfig = $path }
            }
        }
    }
    return $settings
}

$live = Join-Path $dest 'data/live'
$launcher = Join-Path $dest 'start.ps1'
$settingsFile = Join-Path $live 'launch-settings.json'
$upgrade = $null
if ((Test-Path -LiteralPath $launcher) -and -not (Test-Path -LiteralPath $settingsFile)) {
    $upgrade = Get-LauncherSettings $launcher
}

New-Item -ItemType Directory -Force $app | Out-Null
foreach ($dir in 'src', 'web') {
    robocopy (Join-Path $repo $dir) (Join-Path $app $dir) /MIR /XJ /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy $dir failed with exit code $LASTEXITCODE" }
}
Copy-Item -LiteralPath (Join-Path $repo 'package.json') -Destination $app -Force
if (-not (Test-Path $live)) {
    $seed = Join-Path $repo 'data\live'
    if (Test-Path $seed) {
        New-Item -ItemType Directory -Force (Join-Path $dest 'data') | Out-Null
        Copy-Item -LiteralPath $seed -Destination (Join-Path $dest 'data') -Recurse -Force
        "Seeded $live from the repo's data\live."
    }
    else { New-Item -ItemType Directory -Force $live | Out-Null }
}
if ($upgrade -and -not (Test-Path -LiteralPath $settingsFile)) {
    $migrationFile = "$settingsFile.$([guid]::NewGuid()).tmp"
    try {
        $upgrade | ConvertTo-Json | Set-Content -LiteralPath $migrationFile
        [IO.File]::Move($migrationFile, $settingsFile)
    } finally {
        Remove-Item -LiteralPath $migrationFile -ErrorAction SilentlyContinue
    }
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'start.ps1') -Destination $dest -Force
Set-Content -LiteralPath (Join-Path $dest 'VERSION') -Value $commit
$global:LASTEXITCODE = 0
"Installed $commit to $dest"
