@echo off
rem Cria o icone INTEGREX.IA na area de trabalho e os nomes integrex e ia no Win + R, so para este usuario.
chcp 65001 >nul
cd /d "%~dp0"
node scripts\atalho.mjs criar
pause
