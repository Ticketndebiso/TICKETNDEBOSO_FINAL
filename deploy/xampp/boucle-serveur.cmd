@echo off
REM Ticket Nde Biso - serveur en ligne (XAMPP), relance automatique s'il s'arrete.
REM Lance par la tache planifiee "TicketNdeBiso" (installer-tache-windows.ps1). Journal : data\serveur.log
cd /d "%~dp0..\.."
if not exist data mkdir data
:boucle
node --env-file=deploy\xampp\en-ligne.env server\index.mjs --production >> data\serveur.log 2>&1
echo %date% %time% serveur arrete, redemarrage dans 10 s >> data\serveur.log
ping -n 11 127.0.0.1 >nul
goto boucle
