@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
title 向阳学力 - 启动开发服务

set "PROJECT_DIR=%~dp0.."

echo ============================================
echo  向阳学力 — 启动开发服务
echo ============================================

node --version >nul 2>&1 || (echo ❌ Node.js 未安装 & exit /b 1)
if not exist "%PROJECT_DIR%\backend\node_modules" (echo ❌ 后端依赖未安装 & exit /b 1)
if not exist "%PROJECT_DIR%\frontend\node_modules" (echo ❌ 前端依赖未安装 & exit /b 1)
if not exist "%PROJECT_DIR%\ocr-service\node_modules" (echo ❌ OCR 依赖未安装 & exit /b 1)
if not exist "%PROJECT_DIR%\backend\.env" (echo ❌ 缺少 backend\.env & exit /b 1)

call "%~dp0stop-dev.bat" --no-pause
set "START_FAILED=0"

start "xiangyang-backend" /D "%PROJECT_DIR%\backend" cmd /c "npm run start:dev"
start "xiangyang-frontend" /D "%PROJECT_DIR%\frontend" cmd /c "npm run dev -- --host 0.0.0.0"
start "xiangyang-ocr" /D "%PROJECT_DIR%\ocr-service" cmd /c "npm run start:dev"

echo 服务启动中...
timeout /t 8 /nobreak >nul
call :check_http "http://localhost:3001/api/health" "后端"
call :check_http "http://localhost:5173/" "前端"
call :check_http "http://localhost:3090/health" "OCR"

if not defined CI pause
endlocal & exit /b %START_FAILED%

:check_http
curl -fsS "%~1" >nul 2>&1
if errorlevel 1 (echo   ❌ %~2 未就绪 & set "START_FAILED=1") else echo   ✅ %~2 已就绪: %~1
exit /b
