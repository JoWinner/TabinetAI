$ErrorActionPreference = 'Stop'
$inputFolder = 'C:\TabinetCreatorInput'
$outputFolder = 'C:\TabinetCreatorResult'
$seedArchive = 'C:\TabinetCreatorSeed\seed.tar'
$work = Join-Path $env:TEMP ('tabinet-build-' + [guid]::NewGuid())
$started = Get-Date
$failure = 'sandbox-packaging-failed'
try {
    '{"stage":"preparing-inputs"}' | Set-Content -LiteralPath "$outputFolder\status.json" -Encoding ascii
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
    $env:TABINET_OFFICIAL_COMMIT = $job.officialCommit
    & "$work\seed\node\node.exe" "$inputFolder\sandbox-guest.cjs" $work
    if ($LASTEXITCODE -eq 2) { $failure = 'acceptance-check-failed' }
    if ($LASTEXITCODE -ne 0) { throw 'Packaging worker exited unsuccessfully.' }
} catch {
    # Code Integrity records NT device paths. Match this job's unique directory.
    $jobPath = $work.Substring(2) + '\'
    $blocked = Get-WinEvent -FilterHashtable @{
        LogName = 'Microsoft-Windows-CodeIntegrity/Operational'; Id = 3077; StartTime = $started
    } -ErrorAction SilentlyContinue | Where-Object {
        $_.ToXml().IndexOf($jobPath, [StringComparison]::OrdinalIgnoreCase) -ge 0
    } | Select-Object -First 1
    if ($blocked) {
        $failure = 'sandbox-app-control-blocked'
        $xml = [xml]$blocked.ToXml()
        $image = $xml.Event.EventData.Data | Where-Object Name -eq 'FileName' | Select-Object -First 1
        switch ([IO.Path]::GetFileName([string]$image.'#text').ToLowerInvariant()) {
            'esbuild.exe' { $failure = 'sandbox-blocked-esbuild' }
            'app-builder.exe' { $failure = 'sandbox-blocked-app-builder' }
            'tabinetai.exe' { $failure = 'sandbox-blocked-electron' }
        }
    }
    $temporary = Join-Path $outputFolder 'wrapper-status.tmp'
    @{stage='failed'; reason=$failure} | ConvertTo-Json -Compress | Set-Content -LiteralPath $temporary -Encoding ascii
    Move-Item -LiteralPath $temporary -Destination (Join-Path $outputFolder 'status.json') -Force
    exit 1
}
