@echo off
setlocal
pushd "%~dp0.."
if errorlevel 1 exit /b 1
bash scripts/local-staging.sh status
set "staging_status=%ERRORLEVEL%"
popd
exit /b %staging_status%
