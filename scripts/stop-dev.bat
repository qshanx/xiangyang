@echo off
chcp 65001 >nul
setlocal EnableExtensions
title 向阳学力 - 停止开发服务

echo 停止向阳学力开发服务...
node -e "const{execSync}=require('child_process');const ns=execSync('netstat -ano',{encoding:'utf8'});const ports={5173:'前端',3001:'后端',3090:'OCR'};for(const [port,name] of Object.entries(ports)){const line=ns.split(/\r?\n/).find(v=>v.includes(':'+port+' ')&&v.includes('LISTENING'));if(!line){console.log('  '+name+' 端口 '+port+' 未监听');continue}const pid=line.trim().split(/\s+/).pop();try{execSync('taskkill /F /PID '+pid,{stdio:'ignore'});console.log('  '+name+' PID='+pid+' 已停止')}catch{console.log('  '+name+' PID='+pid+' 停止失败')}}"

if /I not "%~1"=="--no-pause" if not defined CI pause
endlocal
