@echo off
REM Ticket Nde Biso - demarrage du serveur sous Windows (Node.js 20 ou plus requis).
REM Fonctionne depuis le paquet "TicketNdeBiso-serveur" (pret a lancer) comme depuis le code source
REM (zip "Source code" ou git clone) : dans ce cas, l'application est compilee au premier lancement.
setlocal
cd /d "%~dp0"
if not exist "server\index.mjs" if exist "..\server\index.mjs" cd ..
if not exist "server\index.mjs" goto :introuvable

where node >nul 2>nul
if errorlevel 1 goto :sansnode

if exist "dist\index.html" goto :lancer
echo Premier lancement depuis le code source : installation et compilation de l'application web.
echo Cela prend quelques minutes et demande une connexion Internet, une seule fois.
echo.
call npm install --no-audit --no-fund
if errorlevel 1 goto :echec
call npm run build
if errorlevel 1 goto :echec
if not exist "dist\index.html" goto :echec

:lancer
if "%SETUP_CODE%"=="" set /p SETUP_CODE=Code d installation - premier demarrage seulement, Entree pour un code automatique : 
echo.
echo Billetterie : http://localhost:3000     Personnel : http://localhost:3000/pro
echo Depuis un telephone du meme Wi-Fi : http://ADRESSE-IP-DU-PC:3000  - commande ipconfig
echo Laissez cette fenetre ouverte. Ctrl+C pour arreter.
echo.
node server\index.mjs --production
pause
exit /b 0

:introuvable
echo Fichiers du serveur introuvables a cote de ce script.
echo Telechargez "TicketNdeBiso-serveur-vX.Y.Z.zip" dans les Releases GitHub, decompressez-le,
echo puis lancez demarrer-windows.bat depuis le dossier decompresse.
pause
exit /b 1

:sansnode
echo Node.js est introuvable. Installez-le depuis https://nodejs.org - version LTS - puis relancez ce fichier.
pause
exit /b 1

:echec
echo.
echo La compilation a echoue. Verifiez la connexion Internet, ou utilisez plutot le paquet
echo "TicketNdeBiso-serveur-vX.Y.Z.zip" des Releases GitHub, deja compile.
pause
exit /b 1
