@echo off
title ProSmart - Launch Console
setlocal

echo ==========================================
echo [1/3] Demarrage du Backend Node (Port 5000)...
powershell -Command "Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
start "ProSmart-Backend" /D backend cmd /c "npm run dev"
ping 127.0.0.1 -n 4 > nul

echo ==========================================
echo [2/3] Demarrage de l'AI Service Python (Port 8001)...
powershell -Command "Get-NetTCPConnection -LocalPort 8001 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
start "ProSmart-AI" /D ai_service cmd /c "uvicorn main:app --host 0.0.0.0 --port 8001 --reload"
ping 127.0.0.1 -n 3 > nul

echo ==========================================
echo [3/3] Demarrage du Frontend React (Port 3004)...
powershell -Command "Get-NetTCPConnection -LocalPort 3004 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
start "ProSmart-Frontend" /D frontend cmd /c "npm run dev"

echo ==========================================
echo [ OK ] PROSMART LANCE !
echo Frontend  : http://localhost:3004
echo Backend   : http://localhost:5000
echo AI Service: http://localhost:8001
echo ==========================================
ping 127.0.0.1 -n 4 > nul
start "" "http://localhost:3004"
exit /b 0