# Local Practice launcher for Windows (the counterpart of app/Sources/ServerProcess.swift on macOS).
# Starts the practice server with no visible window, waits until it answers, shows the site in its
# own Chrome app-mode window, and exits when that window closes. The server watches this script's
# process id (PRACTICE_PARENT_PID) and stops itself a moment after this script exits, so this
# script never kills the server.
#
# Exit codes: 0 normal, 1 unexpected error, 2 something is missing, 3 port 5180 is taken,
# 4 the server did not start, 5 no browser found.
#
# Written for Windows PowerShell 5.1: ASCII only, no && / || / ternary / ?? operators.

param(
    [string]$RepoRoot,
    [string[]]$BrowserArgs,
    [switch]$NoDialog
)

$ErrorActionPreference = 'Stop'

$Port = 5180
$AppUrl = 'http://127.0.0.1:5180/'
$HealthUrl = 'http://127.0.0.1:5180/api/health'
$StartTimeoutSeconds = 30

function Show-Failure([string]$Text) {
    if ($NoDialog) {
        [Console]::Error.WriteLine($Text)
    } else {
        Add-Type -AssemblyName System.Windows.Forms
        [void][System.Windows.Forms.MessageBox]::Show($Text, 'Local Practice', 'OK', 'Error')
    }
}

function Stop-With([int]$Code, [string]$Text) {
    Show-Failure $Text
    exit $Code
}

# The HTTP status code of GET /api/health, or 0 when nothing answered within 1 second.
# Any HTTP answer counts (404 and 500 too): it means something is listening on the port.
function Get-HealthStatus {
    $request = [System.Net.HttpWebRequest]::Create($HealthUrl)
    $request.Method = 'GET'
    $request.Timeout = 1000
    $request.ReadWriteTimeout = 1000
    $request.Proxy = $null
    $request.KeepAlive = $false
    $response = $null
    try {
        $response = $request.GetResponse()
        return [int]$response.StatusCode
    } catch [System.Net.WebException] {
        $failed = $_.Exception.Response
        if ($failed -ne $null) {
            $code = [int]$failed.StatusCode
            $failed.Close()
            return $code
        }
        return 0
    } catch {
        return 0
    } finally {
        if ($response -ne $null) { $response.Close() }
    }
}

# The last $Count non-empty lines of a file that another process may still have open.
function Get-LogTail([string]$Path, [int]$Count) {
    try {
        $stream = [System.IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite')
        try {
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
            $text = $reader.ReadToEnd()
        } finally {
            $stream.Dispose()
        }
    } catch {
        return ''
    }
    $lines = @($text -split "`r?`n" | Where-Object { $_.Trim().Length -gt 0 })
    if ($lines.Count -gt $Count) { $lines = $lines[($lines.Count - $Count)..($lines.Count - 1)] }
    return ($lines -join "`n")
}

# One command-line argument, quoted for CreateProcess when it contains whitespace.
function ConvertTo-ArgumentText([string]$Argument) {
    if ($Argument -match '\s') { return '"' + $Argument + '"' }
    return $Argument
}

function Start-LocalPractice {
    # 1. Paths. Every path that may contain a space goes through ProcessStartInfo properties or
    #    environment variables, never pasted unquoted into a command string.
    if ([string]::IsNullOrEmpty($RepoRoot)) { $RepoRoot = Join-Path $PSScriptRoot '..\..' }
    $RepoRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine((Get-Location).ProviderPath, $RepoRoot))
    $serverDir = Join-Path $RepoRoot 'server'
    $webDir = Join-Path $RepoRoot 'web\dist'

    $dataDir = Join-Path $env:LOCALAPPDATA 'Local Practice'
    $logFile = Join-Path $dataDir 'server.log'
    $profileDir = Join-Path $dataDir 'browser'
    [void](New-Item -ItemType Directory -Force -Path $dataDir)

    # 2. Preconditions.
    $nodeCommand = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($nodeCommand -eq $null) {
        Stop-With 2 ("Local Practice needs Node.js, and 'node' was not found.`n`nInstall Node 24 (https://nodejs.org), open a new window so it is on PATH, then open Local Practice again.")
    }
    if (-not (Test-Path -LiteralPath (Join-Path $serverDir 'node_modules\tsx'))) {
        Stop-With 2 ("The server's packages are not installed (missing server\node_modules\tsx in $RepoRoot).`n`nRun 'pnpm install' in that folder, then open Local Practice again.")
    }
    if (-not (Test-Path -LiteralPath (Join-Path $webDir 'index.html'))) {
        Stop-With 2 ("The web app has not been built (missing web\dist\index.html in $RepoRoot).`n`nRun 'pnpm app:win' in that folder, then open Local Practice again.")
    }

    # 3. Port check.
    if ((Get-HealthStatus) -ne 0) {
        Stop-With 3 ("Port $Port is already in use. Local Practice is probably already open, or 'pnpm dev' is running and using that port.`n`nClose the other one first, then open Local Practice again.")
    }

    # 4. Start the server: a hidden cmd.exe that runs node and sends stdout and stderr to the log.
    #    cmd opens the log file itself, so its handle outlives this script and the server's last
    #    lines (its shutdown message) still reach the file after this script has exited.
    [System.IO.File]::WriteAllText($logFile, '')
    $serverStart = New-Object System.Diagnostics.ProcessStartInfo
    $serverStart.FileName = $env:ComSpec
    $serverStart.Arguments = '/d /s /c ""%LP_NODE%" --import tsx src/index.ts <nul 1>"%LP_LOG%" 2>&1"'
    $serverStart.WorkingDirectory = $serverDir
    $serverStart.UseShellExecute = $false
    $serverStart.CreateNoWindow = $true
    $serverStart.EnvironmentVariables['LP_NODE'] = $nodeCommand.Source
    $serverStart.EnvironmentVariables['LP_LOG'] = $logFile
    $serverStart.EnvironmentVariables['PRACTICE_PORT'] = [string]$Port
    $serverStart.EnvironmentVariables['PRACTICE_WEB_DIR'] = $webDir
    $serverStart.EnvironmentVariables['PRACTICE_PARENT_PID'] = [string]$PID
    $server = [System.Diagnostics.Process]::Start($serverStart)

    # 5. Wait for the server (a cold start after a reboot can take many times the warm 1 second).
    $deadline = [DateTime]::UtcNow.AddSeconds($StartTimeoutSeconds)
    $healthy = $false
    while ([DateTime]::UtcNow -lt $deadline) {
        if ($server.HasExited) { break }
        if ((Get-HealthStatus) -eq 200) {
            if (-not $server.HasExited) { $healthy = $true }
            break
        }
        Start-Sleep -Milliseconds 200
    }
    if (-not $healthy) {
        $tail = Get-LogTail $logFile 15
        $reason = if ($server.HasExited) { 'The server stopped right after starting.' } else { "The server did not answer within $StartTimeoutSeconds seconds." }
        Stop-With 4 ("Local Practice could not start its server. $reason`n`nLast lines of the server log:`n$tail`n`nFull log: $logFile`n`nFix the problem shown above, then open Local Practice again.")
    }

    # 6. The browser: Chrome in app mode (no tabs, no address bar), with its own profile folder.
    $candidates = New-Object System.Collections.ArrayList
    $chromeTail = 'Google\Chrome\Application\chrome.exe'
    $edgeTail = 'Microsoft\Edge\Application\msedge.exe'
    $programFiles86 = ${env:ProgramFiles(x86)}
    if ($env:ProgramFiles) { [void]$candidates.Add((Join-Path $env:ProgramFiles $chromeTail)) }
    if ($programFiles86) { [void]$candidates.Add((Join-Path $programFiles86 $chromeTail)) }
    if ($env:LOCALAPPDATA) { [void]$candidates.Add((Join-Path $env:LOCALAPPDATA $chromeTail)) }
    if ($programFiles86) { [void]$candidates.Add((Join-Path $programFiles86 $edgeTail)) }
    if ($env:ProgramFiles) { [void]$candidates.Add((Join-Path $env:ProgramFiles $edgeTail)) }
    $browserPath = $null
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { $browserPath = $candidate; break }
    }
    if ($browserPath -eq $null) {
        Stop-With 5 ("Local Practice shows itself in Google Chrome, and Chrome was not found.`n`nInstall Chrome (https://www.google.com/chrome), then open Local Practice again.")
    }

    $browserArgumentList = @(
        "--app=$AppUrl",
        "--user-data-dir=$profileDir",
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-mode'
    )
    if ($BrowserArgs) { $browserArgumentList += $BrowserArgs }
    $browserStart = New-Object System.Diagnostics.ProcessStartInfo
    $browserStart.FileName = $browserPath
    $browserStart.Arguments = (($browserArgumentList | ForEach-Object { ConvertTo-ArgumentText $_ }) -join ' ')
    $browserStart.UseShellExecute = $false
    $browser = [System.Diagnostics.Process]::Start($browserStart)
    $browser.WaitForExit()

    # 7. The window is closed. The server stops by itself within a second or two.
    exit 0
}

try {
    Start-LocalPractice
} catch {
    Stop-With 1 ("Local Practice hit an unexpected error: $($_.Exception.Message)`n`nOpen Local Practice again; if it keeps happening, check the server log in $env:LOCALAPPDATA\Local Practice\server.log.")
}
