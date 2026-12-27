@echo off
chcp 65001 >nul
title VOLLEYBALL LIVE - Local OBS Bridge
cd /d "%~dp0"
echo Starting VOLLEYBALL LIVE OBS Local Bridge...
node src/server.js
pause
