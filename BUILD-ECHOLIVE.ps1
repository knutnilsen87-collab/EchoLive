<#
  Builds the Windows installer dist\EchoLive-Setup-<version>.exe (per-user NSIS, x64).
  The installer is NOT digitally signed unless you configure signing yourself; this script reports the real status.
  -SkipVerify : skip typecheck/lint/tests before packaging.
#>
param([switch]$SkipVerify)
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
Invoke-Npm @('run', 'dist')

$version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw | ConvertFrom-Json).version
$setup = Join-Path $PSScriptRoot "dist\EchoLive-Setup-$version.exe"
if (-not (Test-Path -LiteralPath $setup)) { throw "Installer not found: $setup" }
$sig = Get-AuthenticodeSignature -LiteralPath $setup
$hash = Get-FileHash -LiteralPath $setup -Algorithm SHA256
$sizeMb = [math]::Round((Get-Item -LiteralPath $setup).Length / 1MB, 1)
Write-Host ""
Write-Host "Installer : $setup" -ForegroundColor Green
Write-Host "Size      : $sizeMb MB"
Write-Host "SHA-256   : $($hash.Hash)"
Write-Host "Signature : $($sig.Status)$(if ($sig.Status -ne 'Valid') { ' (unsigned - Windows SmartScreen may warn on first run)' })"
