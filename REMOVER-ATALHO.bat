@echo off
rem Remove so o que o CRIAR-ATALHO.bat criou para esta pasta.
chcp 65001 >nul
cd /d "%~dp0"
node scripts\atalho.mjs remover
pause
