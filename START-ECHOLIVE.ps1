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

# Node.js is only needed to install, build or develop. An ordinary start goes straight to the app.
function Assert-Node {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js was not found. Install Node.js 22.13 or newer from https://nodejs.org and try again."
  }
  $nodeVersion = (& node --version).TrimStart('v')
  if ([version]$nodeVersion -lt [version]'22.13.0') { throw "Node.js $nodeVersion is too old. EchoLive needs 22.13 or newer." }
}

$exe = Join-Path $PSScriptRoot 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path -LiteralPath $exe)) {
  Assert-Node
  Write-Step "Installing dependencies (first run)"
  & npm ci
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed ($LASTEXITCODE)" }
  if (-not (Test-Path -LiteralPath $exe)) { & node (Join-Path $PSScriptRoot 'node_modules\electron\install.js') }
}

if ($Dev) {
  Assert-Node
  Write-Step "Starting development server (http://127.0.0.1)"
  & npm run dev
  exit $LASTEXITCODE
}

# index.html is the last file a build writes, so a build that was interrupted is noticed and run again.
$lastOut = Join-Path $PSScriptRoot 'out\renderer\index.html'
$needsBuild = -not (Test-Path -LiteralPath $lastOut)
if (-not $needsBuild) {
  $built = (Get-Item -LiteralPath $lastOut).LastWriteTimeUtc
  $newer = Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Recurse -File |
    Where-Object { $_.LastWriteTimeUtc -gt $built } | Select-Object -First 1
  if ($newer) { $needsBuild = $true }
}
if ($needsBuild) {
  Assert-Node
  Write-Step "The code has changed. Building once; the next start skips this."
  & node (Join-Path $PSScriptRoot 'node_modules\electron-vite\bin\electron-vite.js') build
  if ($LASTEXITCODE -ne 0) { throw "Build failed ($LASTEXITCODE)" }
}

Write-Step "Starting EchoLive"
Start-Process -FilePath $exe -ArgumentList "`"$PSScriptRoot`"" -WorkingDirectory $PSScriptRoot
exit 0
