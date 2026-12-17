# Builds the web app and puts a "Local Practice" shortcut on the Desktop (pnpm app:win).
# The shortcut runs app\windows\launch.ps1 from this checkout, so re-run this if you move the repo.
# Run from any directory. -ShortcutDir is only for tests; it defaults to the Desktop.
#
# Written for Windows PowerShell 5.1: ASCII only, no && / || / ternary / ?? operators.

param(
    [string]$ShortcutDir
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrEmpty($ShortcutDir)) {
    $ShortcutDir = [Environment]::GetFolderPath('Desktop')
}

# 1. The repo root, from this script's own location (app\windows\install.ps1).
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
$launcher = Join-Path $repoRoot 'app\windows\launch.ps1'

# 2. Build the web app (the server serves web\dist).
if ($null -eq (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    [Console]::Error.WriteLine("pnpm was not found on PATH. Install Node 24 and run 'corepack enable pnpm', open a new window, then run 'pnpm app:win' again.")
    exit 1
}
Push-Location -LiteralPath $repoRoot
try {
    & pnpm --filter ./web build
    $buildExit = $LASTEXITCODE
} finally {
    Pop-Location
}
if ($buildExit -ne 0) {
    [Console]::Error.WriteLine("The web app build failed (pnpm exited with code $buildExit). Fix the errors above, then run 'pnpm app:win' again.")
    exit $buildExit
}

# 3. The shortcut: windows PowerShell running the launcher, minimized so no console flashes in front.
[void](New-Item -ItemType Directory -Force -Path $ShortcutDir)
$shortcutPath = Join-Path (Resolve-Path -LiteralPath $ShortcutDir).ProviderPath 'Local Practice.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = '%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $launcher + '"'
$shortcut.WorkingDirectory = $repoRoot
$shortcut.WindowStyle = 7
$shortcut.Description = 'Local Practice'
$shortcut.Save()

# 4. Done.
Write-Output "Installed: $shortcutPath"
