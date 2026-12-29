@echo off
rem Starts EchoLive. Execution policy is bypassed for this one process only; no system setting is changed.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0START-ECHOLIVE.ps1" %*
if errorlevel 1 pause
