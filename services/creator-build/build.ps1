$ErrorActionPreference = 'Stop'
$inputFolder = 'C:\TabinetCreatorInput'
$outputFolder = 'C:\TabinetCreatorResult'
$seedArchive = 'C:\TabinetCreatorSeed\seed.tar'
$work = Join-Path $env:TEMP ('tabinet-build-' + [guid]::NewGuid())
try {
    $job = Get-Content -LiteralPath (Join-Path $inputFolder 'job.json') -Raw | ConvertFrom-Json
    $source = Join-Path $inputFolder 'source.tar'
    if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $job.sourceDigest -or
        (Get-FileHash -LiteralPath $seedArchive -Algorithm SHA256).Hash -ne $job.seedDigest) {
        throw 'Build input digest mismatch.'
    }
    New-Item -ItemType Directory -Path "$work\source", "$work\seed" | Out-Null
    & tar.exe -xf $source -C "$work\source"
    if ($LASTEXITCODE -ne 0) { throw 'Source extraction failed.' }
    & tar.exe -xf $seedArchive -C "$work\seed"
    if ($LASTEXITCODE -ne 0) { throw 'Seed extraction failed.' }
    $env:Path = "$work\seed\node;$env:SystemRoot\System32;$env:SystemRoot"
    $env:ELECTRON_CACHE = "$work\seed\electron-cache"
    $env:ELECTRON_BUILDER_CACHE = "$work\seed\builder-cache"
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    & "$work\seed\node\node.exe" "$inputFolder\sandbox-guest.cjs" $work
    if ($LASTEXITCODE -ne 0) { throw 'Packaging worker exited unsuccessfully.' }
} catch {
    $status = Join-Path $outputFolder 'status.json'
    $stage = $null
    try { $stage = (Get-Content -LiteralPath $status -Raw | ConvertFrom-Json).stage } catch {}
    if ($stage -ne 'failed' -and $stage -ne 'complete') {
        $temporary = Join-Path $outputFolder 'wrapper-status.tmp'
        '{"stage":"failed","reason":"sandbox-packaging-failed"}' | Set-Content -LiteralPath $temporary -Encoding ascii
        Move-Item -LiteralPath $temporary -Destination $status -Force
    }
    exit 1
}
