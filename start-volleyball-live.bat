@echo off
chcp 65001 >nul
title VOLLEYBALL LIVE - Web & OBS Bridge
cd /d "%~dp0"
echo Starting VOLLEYBALL LIVE Web Server + OBS Local Bridge...
node bridge/src/server.js
pause
