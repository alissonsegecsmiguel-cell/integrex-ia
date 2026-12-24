@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scripts\conferir-motores.mjs %*
echo.
echo Confira o resultado acima. Se faltou login, abra o programa oficial e entre pelo seu plano.
pause
