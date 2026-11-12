$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveFile = [IO.Compression.ZipFile]::OpenRead($env:TABINETAI_EXTRACT_ARCHIVE)
try {
    foreach ($entry in $archiveFile.Entries) {
        $name = $entry.FullName.Replace('\', '/')
        if ($name.StartsWith('./')) { $name = $name.Substring(2) }
        if ($name -eq '' -or $name -eq '.') { continue }
        $segments = $name.TrimEnd('/').Split('/')
        foreach ($segment in $segments) {
            if ($segment -match '^(?:\.{1,2}|CON|PRN|AUX|NUL|COM[0-9\u00B9\u00B2\u00B3]|LPT[0-9\u00B9\u00B2\u00B3])(?:\.|$)' -or
                $segment -match '[\x00-\x1f:"<>|?*]' -or $segment -match '[. ]$' -or $segment -eq '') {
                throw 'The package contains an invalid Windows path.'
            }
        }
        $target = Join-Path $env:TABINETAI_EXTRACT_DESTINATION ($segments -join '\')
        if ($name.EndsWith('/')) {
            [void][IO.Directory]::CreateDirectory($target)
        } else {
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $false)
        }
    }
} finally {
    $archiveFile.Dispose()
}
