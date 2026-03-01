@echo off
chcp 65001 >nul
echo Starting Chat App (Spring Boot)...
echo.
set MAVEN_HOME=C:\tools\apache-maven-3.9.6
set PATH=%MAVEN_HOME%\bin;%PATH%
cd /d "%~dp0"
mvn spring-boot:run
pause
