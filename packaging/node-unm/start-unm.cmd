@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set PORT=3000
set APP=%~dp0node_modules\@unblockneteasemusic\server\precompiled\app.js

if not exist "%APP%" (
  echo [UNM] 未安装依赖，正在安装...
  call npm install @unblockneteasemusic/server@0.29.0 --registry=https://registry.npmmirror.com --no-audit --no-fund
)

netstat -ano | findstr /R ":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo [UNM] 端口 %PORT% 已在监听，无需重复启动
  exit /b 0
)

echo [UNM] 启动网易云解锁服务 http://127.0.0.1:%PORT%
start "" /b node "%APP%" -p %PORT%
exit /b 0