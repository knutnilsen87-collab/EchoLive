<#
  Starts EchoLive from the repository.
  Default: installs dependencies if missing, builds if sources are newer than the build, then starts the app.
  -Dev       : start the hot-reload development server (bound to 127.0.0.1).
  -Packaged  : start dist\win-unpacked\EchoLive.exe if it exists.
  Compatible with Windows PowerShell 5.1 and PowerShell 7. Changes no system settings.
#>
param(
  [switch]$Dev,
  [switch]$Packaged
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Write-Step($msg) { Write-Host "[EchoLive] $msg" -ForegroundColor Cyan }

if ($Packaged) {
  $exe = Join-Path $PSScriptRoot 'dist\win-unpacked\EchoLive.exe'
  if (-not (Test-Path -LiteralPath $exe)) { throw "Packaged app not found. Run BUILD-ECHOLIVE.ps1 first." }
  Write-Step "Starting packaged app"
  Start-Process -FilePath $exe
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js was not found. Install Node.js 22.13 or newer from https://nodejs.org and try again."
}
$nodeVersion = (& node --version).TrimStart('v')
if ([version]$nodeVersion -lt [version]'22.13.0') { throw "Node.js $nodeVersion is too old. EchoLive needs 22.13 or newer." }

if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules\electron'))) {
  Write-Step "Installing dependencies (first run)"
  & npm ci
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed ($LASTEXITCODE)" }
}

if ($Dev) {
  Write-Step "Starting development server (http://127.0.0.1)"
  & npm run dev
  exit $LASTEXITCODE
}

$mainOut = Join-Path $PSScriptRoot 'out\main\index.js'
$needsBuild = -not (Test-Path -LiteralPath $mainOut)
if (-not $needsBuild) {
  $built = (Get-Item -LiteralPath $mainOut).LastWriteTimeUtc
  $newer = Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Recurse -File |
    Where-Object { $_.LastWriteTimeUtc -gt $built } | Select-Object -First 1
  if ($newer) { $needsBuild = $true }
}
if ($needsBuild) {
  Write-Step "Building"
  & npm run build
  if ($LASTEXITCODE -ne 0) { throw "Build failed ($LASTEXITCODE)" }
}

Write-Step "Starting EchoLive"
$electron = Join-Path $PSScriptRoot 'node_modules\.bin\electron.cmd'
& $electron $PSScriptRoot
exit $LASTEXITCODE
