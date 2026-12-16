@echo off
rem Load env from this folder's .env (single source of truth), then run Spring Boot in foreground
for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0.env") do set "%%a=%%b"
cd /d "%~dp0"
call mvn -B -q spring-boot:run
