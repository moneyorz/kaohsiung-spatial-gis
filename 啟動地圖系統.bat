@echo off
chcp 65001 >nul
title 高雄市空間分析地圖系統

cd /d "%~dp0"

echo ==================================================
echo   高雄市空間分析地圖系統 (Kaohsiung Spatial GIS)
echo ==================================================
echo.

where node >nul 2>&1
if %errorlevel% neq 0 (
  echo [錯誤] 偵測不到 Node.js！
  echo 請先前往 https://nodejs.org/ 下載並安裝 LTS 版本，
  echo 安裝完成後重新雙擊本檔案即可。
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [首次啟動] 正在自動安裝專案套件，請稍候約 20 秒...
  echo.
  call npm install
  if %errorlevel% neq 0 (
    echo.
    echo [錯誤] 套件安裝失敗，請確認電腦已連線網路後再試一次。
    pause
    exit /b 1
  )
  echo.
  echo [完成] 套件安裝完畢！
)

echo.
echo [啟動中] 正在開啟地圖伺服器並自動啟動瀏覽器...
echo [提示] 使用期間請保持此視窗開啟；不用時直接關閉視窗即可停止。
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:5173/"
call npm run dev

pause
