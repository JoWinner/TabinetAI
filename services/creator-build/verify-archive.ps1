$ErrorActionPreference = 'Stop'
$inputRoot = 'C:\TabinetCreatorInput'
$outputRoot = 'C:\TabinetCreatorResult'
try {
    $probe = Get-Content -LiteralPath "$inputRoot\probe.json" -Raw -Encoding UTF8 | ConvertFrom-Json
    $archive = "$inputRoot\package.zip"
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $probe.digest) { throw 'Archive digest mismatch' }
    $application = Join-Path $env:TEMP 'verified-app'
    Expand-Archive -LiteralPath $archive -DestinationPath $application
    $env:TABINETAI_MANAGED_INSTANCE = '1'
    $results = @()
    foreach ($case in $probe.cases) {
        $env:TABINET_PROFILE = Join-Path $env:TEMP ([guid]::NewGuid())
        $env:TABINETAI_BOOT_PROBE_FILE = Join-Path $env:TEMP ([guid]::NewGuid())
        $env:TABINETAI_BOOT_PROBE_NONCE = $case.nonce
        [Environment]::SetEnvironmentVariable($case.env, $case.input, 'Process')
        $p = Start-Process -FilePath "$application\TabinetAI.exe" -WorkingDirectory $application -PassThru -Wait
        if ($p.ExitCode -ne 0) { throw 'Candidate boot failed' }
        $results += [IO.File]::ReadAllText($env:TABINETAI_BOOT_PROBE_FILE)
        [Environment]::SetEnvironmentVariable($case.env, $null, 'Process')
    }
    $status = @{stage='complete'; results=$results}
} catch {
    $status = @{stage='failed'}
}
$status | ConvertTo-Json -Compress | Set-Content -LiteralPath "$outputRoot\verify.tmp" -Encoding ascii
Move-Item -LiteralPath "$outputRoot\verify.tmp" -Destination "$outputRoot\status.json"
