$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$serverPath = Join-Path $projectRoot 'server.js'
$stdoutPath = Join-Path $projectRoot 'server.log'
$stderrPath = Join-Path $projectRoot 'server-error.log'

$existingServer = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($serverPath) } |
    Select-Object -First 1

if ($existingServer) {
    return
}

$nodeCommand = Get-Command node.exe -ErrorAction Stop
Start-Process -FilePath $nodeCommand.Source `
    -ArgumentList @('--max-old-space-size=128', '--optimize-for-size', "`"$serverPath`"") `
    -WorkingDirectory $projectRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutPath `
    -RedirectStandardError $stderrPath
