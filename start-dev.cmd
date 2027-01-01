@echo off
setlocal

echo Stopping previous myGame development services...

taskkill /FI "WINDOWTITLE eq myGame - Rust - monster-service*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq myGame - Rust - battle-service*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq myGame - Rust - inbox-service*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq myGame - Rust - research-service*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq myGame - Node.js - backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq myGame - React - frontend*" /T /F >nul 2>&1

timeout /t 1 /nobreak >nul

powershell -NoProfile -Command "$serviceExes = @([IO.Path]::GetFullPath('%~dp0services\target\debug\monster-service.exe'), [IO.Path]::GetFullPath('%~dp0services\target\debug\battle-service.exe'), [IO.Path]::GetFullPath('%~dp0services\target\debug\inbox-service.exe'), [IO.Path]::GetFullPath('%~dp0services\target\debug\research-service.exe')); Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $serviceExes -contains [IO.Path]::GetFullPath($_.ExecutablePath) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

timeout /t 1 /nobreak >nul

rem If another application owns a dev port, report it instead of terminating it.
powershell -NoProfile -Command "$ports = @(8080, 8081, 8082, 8083, 8084, 5173); $busy = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $ports -contains $_.LocalPort }); if ($busy.Count -gt 0) { foreach ($item in $busy) { Write-Host ('Port {0} is in use by PID {1}; process left running.' -f $item.LocalPort, $item.OwningProcess) }; exit 1 }"
if errorlevel 1 exit /b 1

echo Starting myGame development services...

start "myGame - Rust - research-service" /D "%~dp0services" cmd /k "title myGame - Rust - research-service && cargo run -p research-service"
start "myGame - Node.js - backend" /D "%~dp0game-server" cmd /k "title myGame - Node.js - backend && npm run dev"
start "myGame - Rust - battle-service" /D "%~dp0services" cmd /k "title myGame - Rust - battle-service && cargo run -p battle-service"
start "myGame - Rust - inbox-service" /D "%~dp0services" cmd /k "title myGame - Rust - inbox-service && cargo run -p inbox-service"
start "myGame - React - frontend" /D "%~dp0frontend" cmd /k "title myGame - React - frontend && npm run dev"

echo Waiting for game-server before starting monster-service...
powershell -NoProfile -Command "$ready = $false; for ($attempt = 0; $attempt -lt 30; $attempt++) { try { $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8080/health' -TimeoutSec 1 -ErrorAction Stop; if ($response.StatusCode -eq 200) { $ready = $true; break } } catch {}; Start-Sleep -Seconds 1 }; if (-not $ready) { exit 1 }"
if errorlevel 1 echo game-server is not ready yet; monster-service will retry automatically.
start "myGame - Rust - monster-service" /D "%~dp0services" cmd /k "title myGame - Rust - monster-service && cargo run -p monster-service"

endlocal
