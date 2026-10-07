#!/bin/sh
# KolaPass — démarrage du serveur (Linux / macOS). Node.js 20 ou plus requis.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js est introuvable : installez-le (https://nodejs.org, version LTS)."; exit 1; }
if [ -z "$SETUP_CODE" ]; then
  printf "Code d'installation (premier démarrage seulement, Entrée pour un code automatique) : "
  read -r SETUP_CODE
  export SETUP_CODE
fi
echo "Billetterie : http://localhost:${PORT:-3000}    Personnel : http://localhost:${PORT:-3000}/pro"
exec node server/index.mjs --production
