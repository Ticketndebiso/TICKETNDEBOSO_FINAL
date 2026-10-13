@echo off
REM Redemarre le service Apache de XAMPP (appele par win-acme apres un renouvellement de certificat).
net stop Apache2.4
net start Apache2.4
