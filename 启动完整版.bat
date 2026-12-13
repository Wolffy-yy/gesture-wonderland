@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "NODE=C:\Users\Hasee\.workbuddy\binaries\node\versions\22.22.2\node.exe"
if not exist "%NODE%" set "NODE=node"
if not exist "dist\index.html" (
  echo 正在构建，请稍候...
  "%NODE%" "node_modules\vite\bin\vite.js" build
  if errorlevel 1 (
    echo 构建失败，请把本窗口截图发给开发者。
    pause
    exit /b 1
  )
)
"%NODE%" "scripts\local-server.mjs"
pause
