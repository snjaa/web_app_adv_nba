@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js олдсонгүй. https://nodejs.org/ сайтаас Node.js 22.13+ суулгана уу.
  pause
  exit /b 1
)
echo COURTSIDE IQ http://localhost:3000
start "" "http://localhost:3000"
node server.js
if errorlevel 1 (
  echo 3000 порт эзлэгдсэн байж болно. Өмнөх server процессоо зогсооно уу.
  pause
)
