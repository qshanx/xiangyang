@echo off
chcp 65001 >nul
title 向阳学力 - 重启开发服务
echo ============================================
echo  向阳学力 — 重启开发服务
echo ============================================
echo.

echo [步骤 1/3] 停止当前服务...
call %~dp0stop-dev.bat

echo.
echo [步骤 2/3] 等待 3 秒...
timeout /t 3 /nobreak >nul

echo [步骤 3/3] 启动服务...
call %~dp0start-dev.bat
