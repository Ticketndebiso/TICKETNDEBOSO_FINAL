@echo off
REM KolaPass - demarrage du serveur sous Windows (Node.js 20 ou plus requis).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez-le depuis https://nodejs.org ^(version LTS^), puis relancez ce fichier.
  pause
  exit /b 1
)
if "%SETUP_CODE%"=="" set /p SETUP_CODE=Code d installation (premier demarrage seulement, Entree pour un code automatique) : 
echo.
echo Billetterie : http://localhost:3000     Personnel : http://localhost:3000/pro
echo Depuis un telephone du meme Wi-Fi : http://ADRESSE-IP-DU-PC:3000  (commande ipconfig)
echo Laissez cette fenetre ouverte. Ctrl+C pour arreter.
echo.
node server\index.mjs --production
pause
