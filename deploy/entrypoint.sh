#!/bin/sh
# Prépare le dossier de données puis lance le serveur sans les droits administrateur.
chown -R node:node /data 2>/dev/null || true
exec su-exec node "$@"
