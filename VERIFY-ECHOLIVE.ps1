<#
  Runs every automated check and prints a summary: typecheck, lint, unit tests, build and the
  end-to-end workflow (real Electron app, isolated temp data folder, generated test audio).
  -SkipE2E : skip the end-to-end test.
  -Packaged: also run the end-to-end workflow against dist\win-unpacked\EchoLive.exe.
  Never touches your music or your EchoLive data folder.
#>
param(
  [switch]$SkipE2E,
  [switch]$Packaged
)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot

$results = New-Object System.Collections.Generic.List[object]
function Invoke-Check($name, [scriptblock]$block) {
  Write-Host ""
  Write-Host "=== $name ===" -ForegroundColor Cyan
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  & $block
  $code = $LASTEXITCODE
  $sw.Stop()
  $script:results.Add([pscustomobject]@{ Check = $name; Result = $(if ($code -eq 0) { 'PASS' } else { "FAIL ($code)" }); Seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1) })
}

if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules\electron'))) {
  Invoke-Check 'npm ci' { npm ci }
}
Invoke-Check 'Typecheck' { npm run typecheck }
Invoke-Check 'Lint' { npm run lint }
Invoke-Check 'Unit tests' { npm run test }
Invoke-Check 'Build' { npm run build }
if (-not $SkipE2E) {
  Invoke-Check 'E2E workflow (dev build)' { npx playwright test }
  if ($Packaged) {
    $exe = Join-Path $PSScriptRoot 'dist\win-unpacked\EchoLive.exe'
    if (Test-Path -LiteralPath $exe) {
      $env:ECHOLIVE_E2E_EXE = $exe
      Invoke-Check 'E2E workflow (packaged app)' { npx playwright test }
      Remove-Item Env:ECHOLIVE_E2E_EXE
    } else {
      $results.Add([pscustomobject]@{ Check = 'E2E workflow (packaged app)'; Result = 'SKIPPED (no dist\win-unpacked)'; Seconds = 0 })
    }
  }
}

Write-Host ""
Write-Host "=== Summary ===" -ForegroundColor Cyan
$results | Format-Table -AutoSize | Out-String | Write-Host
$failed = @($results | Where-Object { $_.Result -like 'FAIL*' }).Count
if ($failed -gt 0) { Write-Host "$failed check(s) failed." -ForegroundColor Red; exit 1 }
Write-Host "All checks passed." -ForegroundColor Green
exit 0
