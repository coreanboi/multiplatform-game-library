# Run from the parent of the unpacked extension folder. No administrator rights required.
[CmdletBinding()]
param([switch]$Install, [switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$taskName = 'Multiplatform Game Library - Check for updates'
if ($Uninstall) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    return
}
$target = Join-Path $PSScriptRoot 'extension'
$current = Get-Content -LiteralPath (Join-Path $target 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($current.name -ne 'Multiplatform Game Library') { throw 'Incorrect extension folder' }
if ($Install) {
    if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) { throw 'Already installed. Use -Uninstall before moving this script.' }
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoProfile -NonInteractive -File "' + $PSCommandPath + '"')
    $trigger = New-ScheduledTaskTrigger -Daily -At '12:00'
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -TaskName $taskName -Trigger $trigger -Action $action -Settings $settings -Description 'Check GitHub daily and update the unpacked Edge game library in place.'
    return
}
function Get-ProjectFile([string]$Name) {
    $uri = "https://api.github.com/repositories/1508231565/contents/downloads/${Name}?ref=main"
    $item = Invoke-RestMethod -Uri $uri -TimeoutSec 40 -Headers @{ Accept='application/vnd.github+json' }
    if ($item.encoding -ne 'base64' -or $item.name -ne $Name) { throw 'Unexpected GitHub response' }
    return ,([Convert]::FromBase64String($item.content))
}
$release = [Text.Encoding]::UTF8.GetString((Get-ProjectFile 'latest.json')) | ConvertFrom-Json
if ($release.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid version' }
if ([version]$release.version -le [version]$current.version) { Write-Output 'Already up to date'; return }
$work = Join-Path $PSScriptRoot ('.mgl-' + [guid]::NewGuid().ToString())
$zip = Join-Path $work 'update.zip'
$stage = Join-Path $work 'extension'
$previous = Join-Path $work 'previous'
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $name = "Multiplatform-Game-Library-$($release.version)-Edge.zip"
    [IO.File]::WriteAllBytes($zip,(Get-ProjectFile $name))
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $release.sha256) { throw 'Checksum mismatch' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
        foreach ($entry in $archive.Entries) {
            if ($entry.FullName -cnotmatch '^extension/[a-z0-9_-]+\.(js|css|html|json|png)$') { throw 'Unexpected package path' }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $stage $entry.Name))
        }
    } finally { $archive.Dispose() }
    $next = Get-Content -LiteralPath (Join-Path $stage 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($next.name -ne $current.name -or $next.version -ne $release.version -or $next.manifest_version -ne 3) { throw 'Invalid manifest' }
    foreach ($field in @('permissions','host_permissions','optional_permissions','optional_host_permissions')) {
        foreach ($permission in $next.$field) {
            if ($permission -notin $current.$field) { throw 'New permissions require a manual update' }
        }
    }
    foreach ($file in Get-ChildItem -LiteralPath $target -Force) {
        if ($file.Name -eq '_metadata' -and $file.PSIsContainer) { continue }
        if ($file.PSIsContainer -or !(Test-Path -LiteralPath (Join-Path $stage $file.Name))) { throw 'Folder contains additional files. Update manually.' }
    }
    [IO.Directory]::Move($target,$previous)
    try { [IO.Directory]::Move($stage,$target) }
    catch { [IO.Directory]::Move($previous,$target); throw }
    Write-Output "Installed $($next.version). Reload the extension or restart Edge."
} finally {
    if (!(Test-Path -LiteralPath $previous) -or (Test-Path -LiteralPath $target)) {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
