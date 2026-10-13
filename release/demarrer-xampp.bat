@echo off
REM Ticket Nde Biso avec XAMPP (base MariaDB de XAMPP + Node.js 22).
REM   demarrer-xampp.bat            -> test en local  (deploy\xampp\local.env, cree tout seul)
REM   demarrer-xampp.bat en-ligne   -> en ligne       (deploy\xampp\en-ligne.env, a remplir avant)
REM Guide : docs\DEPLOIEMENT-XAMPP.md
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if not exist "server\index.mjs" goto :introuvable

where node >nul 2>nul
if errorlevel 1 goto :sansnode

set MODE=local
if /i "%~1"=="en-ligne" set MODE=en-ligne

node deploy\xampp\preparer.mjs %MODE%
if errorlevel 1 goto :stop

if not exist "dist\index.html" goto :sansdist

if "%MODE%"=="local" (
  echo Billetterie : http://localhost:3000     Personnel : http://localhost:3000/pro
  echo Depuis un telephone du meme Wi-Fi : http://ADRESSE-IP-DU-PC:3000  - commande ipconfig
) else (
  echo Serveur en ecoute sur 127.0.0.1:3000 ; le public passe par Apache en HTTPS.
)
echo Laissez cette fenetre ouverte. Ctrl+C pour arreter.
echo.
node --env-file=deploy\xampp\%MODE%.env server\index.mjs --production
echo.
echo Le serveur s'est arrete. Lisez les messages ci-dessus.
goto :stop

:sansdist
echo Application web non compilee (dossier dist absent).
echo Utilisez le paquet "TicketNdeBiso-serveur-vX.Y.Z.zip" des Releases GitHub.
goto :stop

:introuvable
echo Fichiers du serveur introuvables a cote de ce script.
echo Decompressez "TicketNdeBiso-serveur-vX.Y.Z.zip" et lancez demarrer-xampp.bat depuis ce dossier.
goto :stop

:sansnode
echo Node.js est introuvable. XAMPP ne le contient pas : installez Node.js 22 LTS
echo depuis https://nodejs.org (bouton LTS), puis relancez ce fichier.

:stop
pause
exit /b 1
