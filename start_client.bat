@echo off
chcp 65001 >nul
echo Opening Chat App in browser...
start http://localhost:8080
echo.
echo Make sure the server is running first! (start_server.bat)
pause
