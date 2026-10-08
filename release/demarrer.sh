#!/bin/sh
# Ticket Nde Biso — démarrage du serveur (Linux / macOS). Node.js 20 ou plus requis.
# Fonctionne depuis le paquet « TicketNdeBiso-serveur » comme depuis le code source (compilation au 1er lancement).
cd "$(dirname "$0")" || exit 1
[ -f server/index.mjs ] || { [ -f ../server/index.mjs ] && cd ..; }
[ -f server/index.mjs ] || { echo "Fichiers du serveur introuvables : utilisez le paquet TicketNdeBiso-serveur-vX.Y.Z.zip des Releases."; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Node.js est introuvable : installez-le (https://nodejs.org, version LTS)."; exit 1; }
if [ ! -f dist/index.html ]; then
  echo "Premier lancement depuis le code source : installation et compilation (quelques minutes, une seule fois)."
  npm install --no-audit --no-fund && npm run build || { echo "La compilation a échoué : utilisez plutôt le paquet TicketNdeBiso-serveur-vX.Y.Z.zip des Releases."; exit 1; }
fi
if [ -z "$SETUP_CODE" ]; then
  printf "Code d'installation (premier démarrage seulement, Entrée pour un code automatique) : "
  read -r SETUP_CODE
  export SETUP_CODE
fi
echo "Billetterie : http://localhost:${PORT:-3000}    Personnel : http://localhost:${PORT:-3000}/pro"
exec node server/index.mjs --production
