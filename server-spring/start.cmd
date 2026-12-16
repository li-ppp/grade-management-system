@echo off
rem Load env from this folder's .env (single source of truth), then run Spring Boot via Maven Wrapper (no Maven install required)
for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0.env") do set "%%a=%%b"
cd /d "%~dp0"
call mvnw.cmd -B -q spring-boot:run
