# Ticket Nde Biso — démarrage automatique du serveur avec Windows (mode en ligne, XAMPP).
# À lancer UNE fois, dans PowerShell ouvert « en tant qu'administrateur » :
#   powershell -ExecutionPolicy Bypass -File deploy\xampp\installer-tache-windows.ps1
# Crée la tâche planifiée « TicketNdeBiso » : démarre au démarrage du PC (même sans session ouverte),
# relance le serveur s'il s'arrête (après 10 s), journal dans data\serveur.log.
# Mise à jour : Stop-ScheduledTask TicketNdeBiso ; taskkill /f /im node.exe ; remplacez les fichiers ; Start-ScheduledTask TicketNdeBiso
# Pour la retirer :  Unregister-ScheduledTask -TaskName TicketNdeBiso -Confirm:$false
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$envFile = Join-Path $root 'deploy\xampp\en-ligne.env'
if (-not (Test-Path $envFile)) { throw "Fichier $envFile absent : remplissez-le d'abord (guide XAMPP, étape 6)." }
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { throw 'Node.js introuvable : installez Node.js 22 LTS (https://nodejs.org).' }
New-Item -ItemType Directory -Force -Path (Join-Path $root 'data') | Out-Null

# boucle-serveur.cmd relance le serveur 10 s après un arrêt (MariaDB pas encore prête au démarrage du PC, panne…).
$loop = Join-Path $root 'deploy\xampp\boucle-serveur.cmd'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$loop`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName 'TicketNdeBiso' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName 'TicketNdeBiso'
Start-Sleep -Seconds 5
try {
  $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 10
  Write-Host "Serveur démarré : $($r.Content)" -ForegroundColor Green
} catch {
  Write-Host "Le serveur ne répond pas encore : lisez $root\data\serveur.log" -ForegroundColor Yellow
}
Write-Host 'Tâche « TicketNdeBiso » installée : le serveur démarrera avec Windows.'
