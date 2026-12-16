@echo off
rem 启动 Spring 后端：以 server/.env 为单一事实来源注入环境变量
for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0..\server\.env") do set "%%a=%%b"
cd /d "%~dp0"
call mvn -B -q --no-daemon spring-boot:run
