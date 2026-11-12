param(
    [Parameter(Mandatory)] [string] $ReleaseId,
    [Parameter(Mandatory)] [ValidatePattern('^[a-f0-9]{40}$')] [string] $Commit,
    [string] $InstalledApp
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if ($InstalledApp) {
    $exe = (Resolve-Path -LiteralPath $InstalledApp).Path
    $profile = Join-Path $env:APPDATA 'TabinetAI'
} else {
    $exe = Join-Path $repo 'node_modules\electron\dist\electron.exe'
    $profile = Join-Path $env:APPDATA 'TabinetAI Development'
}
$pilot = Join-Path $profile 'creator-pilot'
Push-Location -LiteralPath $repo
try {
    & node (Join-Path $PSScriptRoot 'seed.cjs') $pilot $Commit $ReleaseId
    if ($LASTEXITCODE -ne 0) { throw 'The pinned build seed could not be prepared.' }
    if (!$InstalledApp) {
        if (!(Test-Path -LiteralPath $exe -PathType Leaf)) {
            & npm.cmd ci --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw 'Could not install the development dependencies.' }
        }
        & npm.cmd run build:app
        if ($LASTEXITCODE -ne 0) { throw 'Could not build the development app.' }
    }
    $env:TABINETAI_CREATOR_OFFICIAL_CHECKOUT = $repo
    $env:TABINET_PROFILE = $profile
    $arguments = @{ FilePath = $exe; WorkingDirectory = $repo }
    if (!$InstalledApp) { $arguments.ArgumentList = @('.') }
    Start-Process @arguments
} finally {
    Pop-Location
}
