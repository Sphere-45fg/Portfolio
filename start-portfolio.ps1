<#
.SYNOPSIS
  Starts Asiimwe Jordan Reign's Hardened Full-Stack Python + SQLite Portfolio Server on Windows.
.DESCRIPTION
  Verifies Python 3, launches backend/server.py on http://127.0.0.1:8000, polls /api/health
  cleanly until listening, opens the browser once ready, and cleans up gracefully on exit.
#>

param(
  [int]$Port = 8000,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$env:PORTFOLIO_PORT = "$Port"
$url = "http://127.0.0.1:$Port"
$healthUrl = "$url/api/health"

$pyCmd = $null
if (Get-Command python -ErrorAction SilentlyContinue) {
  $pyCmd = "python"
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
  $pyCmd = "py"
} else {
  Write-Error "Python 3 was not found in PATH. Install Python 3 from https://www.python.org/downloads/"
  exit 1
}

Write-Host "Starting Asiimwe Jordan Reign Full-Stack Portfolio (Python + SQLite) on $url ..." -ForegroundColor Cyan

$pyArgs = if ($pyCmd -eq "py") { @("-3", "backend\server.py") } else { @("backend\server.py") }
$proc = Start-Process -FilePath $pyCmd -ArgumentList $pyArgs -NoNewWindow -PassThru

try {
  if (-not $NoBrowser) {
    $ready = $false
    for ($i = 0; $i -lt 32; $i++) {
      if ($proc.HasExited) { break }
      try {
        $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        if ($resp.StatusCode -eq 200) {
          $ready = $true
          break
        }
      } catch {
        Start-Sleep -Milliseconds 250
      }
    }
    if ($ready) {
      Start-Process $url
    } else {
      Write-Warning "Server did not respond to $healthUrl within 8 seconds; check output above."
    }
  }
  $proc.WaitForExit()
} finally {
  if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
}
