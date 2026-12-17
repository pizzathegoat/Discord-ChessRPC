$ErrorActionPreference = 'Stop'

$startupDirectory = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupDirectory 'Chess.com Discord RPC.lnk'
$projectRoot = Split-Path -Parent $PSScriptRoot
$trayAppPath = Join-Path $projectRoot 'tools\ChessRpcTray.exe'
if (-not (Test-Path -LiteralPath $trayAppPath)) {
    & (Join-Path $PSScriptRoot 'build-tray.ps1')
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $trayAppPath
$shortcut.Arguments = ''
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = 'Starts the Chess.com Discord RPC tray app and bridge at sign-in.'
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Output "Startup shortcut installed at $shortcutPath"
