@echo off
rem Abre o INTEGREX.IA numa janela propria. Se ja estiver aberto, traz a janela.
chcp 65001 >nul
cd /d "%~dp0"
node scripts\abrir.mjs
if errorlevel 1 pause
