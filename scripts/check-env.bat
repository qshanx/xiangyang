@echo off
chcp 65001 >nul
title 向阳学力 - 环境检查
echo ============================================
echo  向阳学力 — 开发环境检查
echo ============================================
echo.

setlocal enabledelayedexpansion
set PASS=0
set FAIL=0

:check_node
echo [1/8] Node.js .........................
node --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
  for /f "tokens=*" %%i in ('node --version') do set NODE_VER=%%i
  echo   %NODE_VER%  ✅
  set /a PASS+=1
) else (
  echo   未安装 ❌
  set /a FAIL+=1
)

:check_npm
echo [2/8] npm .............................
npm --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
  for /f "tokens=*" %%i in ('npm --version') do set NPM_VER=%%i
  echo   v%NPM_VER%  ✅
  set /a PASS+=1
) else (
  echo   未安装 ❌
  set /a FAIL+=1
)

:check_pg
echo [3/8] PostgreSQL ......................
psql --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
  for /f "tokens=*" %%i in ('psql --version') do echo   %%i ✅
  set /a PASS+=1
) else (
  echo   未检测到 psql CLI ✅（可接受）
  set /a PASS+=1
)

:check_redis
echo [4/8] Redis ...........................
redis-cli --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
  for /f "tokens=*" %%i in ('redis-cli --version') do echo   %%i ✅
  set /a PASS+=1
) else (
  echo   未安装 ✅（使用本地文件缓存）
  set /a PASS+=1
)

:check_prisma
echo [5/8] Prisma ..........................
cd /d %~dp0..\backend
npx prisma --version >nul 2>&1
if %ERRORLEVEL% equ 0 (
  for /f "tokens=*" %%i in ('npx prisma --version 2^>nul ^| find "prisma"') do echo   %%i ✅
  set /a PASS+=1
) else (
  echo   未安装 ❌
  set /a FAIL+=1
)

:check_backend_build
echo [6/8] 后端编译 ........................
cd /d %~dp0..\backend
if exist dist\main.js (
  dir /b dist\main.js >nul 2>&1
  echo   存在 ✅
  set /a PASS+=1
) else (
  echo   不存在（需先 npm run build）⚠️
  set /a FAIL+=1
)

:check_frontend_build
echo [7/8] 前端编译 ........................
cd /d %~dp0..\frontend
if exist dist\index.html (
  echo   存在 ✅
  set /a PASS+=1
) else (
  echo   不存在（需先 npm run build）⚠️
  set /a FAIL+=1
)

:check_env
echo [8/8] 环境变量 ........................
cd /d %~dp0..\backend
if exist .env (
  findstr "DATABASE_URL" .env >nul
  if !ERRORLEVEL! equ 0 (echo   .env 存在 ✅) else (echo   .env 不完整 ⚠️)
  set /a PASS+=1
) else (
  echo   .env 缺失 ❌
  set /a FAIL+=1
)

echo.
echo ============================================
echo  结果: %PASS% 通过, %FAIL% 失败
echo ============================================
if %FAIL% gtr 0 (
  echo   ⚠️ 有 %FAIL% 项未通过，请修复后重试
) else (
  echo   ✅ 环境检查全部通过
)

echo.
echo 按任意键退出...
pause >nul
