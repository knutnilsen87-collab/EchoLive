<#
  Builds the Windows installer dist\EchoLive-Setup-<version>.exe (per-user NSIS, x64).
  The installer is NOT digitally signed unless you configure signing yourself; this script reports the real status.
  -SkipVerify : skip typecheck/lint/tests before packaging.
  -OutDir     : output folder (default: dist). Packaging deletes and rewrites <OutDir>\win-unpacked, so the
                script refuses to run while an EchoLive started from that folder is open.
#>
param([switch]$SkipVerify, [string]$OutDir = 'dist')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-Npm([string[]]$npmArgs) {
  & npm @npmArgs
  if ($LASTEXITCODE -ne 0) { throw "npm $($npmArgs -join ' ') failed ($LASTEXITCODE)" }
}

if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules\electron'))) { Invoke-Npm @('ci') }
if (-not $SkipVerify) {
  Invoke-Npm @('run', 'typecheck')
  Invoke-Npm @('run', 'lint')
  Invoke-Npm @('run', 'test')
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'resources\icon.ico'))) { Invoke-Npm @('run', 'icon') }
$outAbs = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot $OutDir))
$unpacked = Join-Path $outAbs 'win-unpacked'
$running = Get-Process -Name EchoLive -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($unpacked, [StringComparison]::OrdinalIgnoreCase) }
if ($running) {
  throw "EchoLive is running from $unpacked (PID $($running.Id -join ', ')). Close it first, or build elsewhere with -OutDir dist-new. Nothing was changed."
}
Invoke-Npm @('run', 'build')
& npx electron-builder --win nsis "-c.directories.output=$OutDir"
if ($LASTEXITCODE -ne 0) { throw "electron-builder failed ($LASTEXITCODE)" }

$version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw | ConvertFrom-Json).version
$setup = Join-Path $outAbs "EchoLive-Setup-$version.exe"
if (-not (Test-Path -LiteralPath $setup)) { throw "Installer not found: $setup" }
$sig = Get-AuthenticodeSignature -LiteralPath $setup
$hash = Get-FileHash -LiteralPath $setup -Algorithm SHA256
$sizeMb = [math]::Round((Get-Item -LiteralPath $setup).Length / 1MB, 1)
Write-Host ""
Write-Host "Installer : $setup" -ForegroundColor Green
Write-Host "Size      : $sizeMb MB"
Write-Host "SHA-256   : $($hash.Hash)"
Write-Host "Signature : $($sig.Status)$(if ($sig.Status -ne 'Valid') { ' (unsigned - Windows SmartScreen may warn on first run)' })"
