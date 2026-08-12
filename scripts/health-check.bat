@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
title 向阳学力 - 健康检查

set "PROJECT_DIR=%~dp0.."
set "ALL_PASS=1"
set "LOGIN_FILE=%TEMP%\xiangyang-login-%RANDOM%.json"

echo ============================================
echo  向阳学力 — 全链路健康检查
echo ============================================
echo.

call :check_port 5173 "前端 Vite"
call :check_port 3001 "后端 Nest"
call :check_port 3090 "OCR 服务"
call :check_http "http://localhost:5173/" "前端首页"
call :check_http "http://localhost:3001/api/health" "后端 Health"
call :check_http "http://localhost:3090/health" "OCR Health"

curl -s -X POST http://localhost:3001/api/auth/login -H "Content-Type: application/json" -d "{\"username\":\"admin\",\"password\":\"123456wa\"}" > "%LOGIN_FILE%"
for /f "delims=" %%i in ('node -e "try{const r=require(process.argv[1]);console.log(r.code||'')}catch(e){console.log('')}" "%LOGIN_FILE%"') do set "LOGIN_CODE=%%i"
for /f "delims=" %%i in ('node -e "try{const r=require(process.argv[1]);console.log(r.data?.accessToken||'')}catch(e){console.log('')}" "%LOGIN_FILE%"') do set "ACCESS_TOKEN=%%i"
if "!LOGIN_CODE!"=="201" (
  echo [JWT 登录] ✅ code=201
) else (
  echo [JWT 登录] ❌ code=!LOGIN_CODE!
  set "ALL_PASS=0"
)

if defined ACCESS_TOKEN (
  for /f "delims=" %%i in ('curl -s -o NUL -w "%%{http_code}" "http://localhost:3001/api/courses-admin?pageSize=1" -H "Authorization: Bearer !ACCESS_TOKEN!"') do set "COURSE_HTTP=%%i"
) else (
  set "COURSE_HTTP="
)
if "!COURSE_HTTP!"=="200" (
  echo [课程列表] ✅ HTTP 200
) else (
  echo [课程列表] ❌ HTTP !COURSE_HTTP!
  set "ALL_PASS=0"
)

pushd "%PROJECT_DIR%\backend"
node -r dotenv/config -e "const{PrismaClient}=require('@prisma/client');(async()=>{const p=new PrismaClient();try{await p.$queryRawUnsafe('SELECT 1');process.exitCode=0}catch(e){process.exitCode=1}finally{await p.$disconnect()}})()" >nul 2>&1
if errorlevel 1 (echo [数据库连接] ❌ & set "ALL_PASS=0") else echo [数据库连接] ✅

call node_modules\.bin\prisma.cmd validate >nul 2>&1
if errorlevel 1 (echo [Prisma Schema] ❌ & set "ALL_PASS=0") else echo [Prisma Schema] ✅

call node_modules\.bin\tsc.cmd --noEmit >nul 2>&1
if errorlevel 1 (echo [后端 TypeScript] ❌ & set "ALL_PASS=0") else echo [后端 TypeScript] ✅
popd

pushd "%PROJECT_DIR%\frontend"
call node_modules\.bin\vue-tsc.cmd --noEmit >nul 2>&1
if errorlevel 1 (echo [前端 vue-tsc] ❌ & set "ALL_PASS=0") else echo [前端 vue-tsc] ✅
popd

del "%LOGIN_FILE%" >nul 2>&1
echo.
echo ============================================
if "%ALL_PASS%"=="1" (
  echo  ✅ 全链路通过，可以开始开发
  set "EXIT_CODE=0"
) else (
  echo  ❌ 存在未通过项，请修复后重试
  set "EXIT_CODE=1"
)
echo ============================================
if not defined CI pause
endlocal & exit /b %EXIT_CODE%

:check_port
netstat -ano | findstr ":%~1 " | findstr LISTENING >nul
if errorlevel 1 (echo [%~2] ❌ 端口 %~1 未监听 & set "ALL_PASS=0") else echo [%~2] ✅ 端口 %~1
exit /b

:check_http
set "HTTP_CODE="
for /f "delims=" %%i in ('curl -s -o NUL -w "%%{http_code}" "%~1"') do set "HTTP_CODE=%%i"
if "!HTTP_CODE!"=="200" (echo [%~2] ✅ HTTP 200) else (echo [%~2] ❌ HTTP !HTTP_CODE! & set "ALL_PASS=0")
exit /b
