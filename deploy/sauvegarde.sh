#!/bin/sh
# Copie de sécurité du stockage fichier Ticket Nde Biso vers un autre dossier/disque.
# Usage : ./sauvegarde.sh /chemin/vers/dossier-de-sauvegarde   (à mettre dans cron, ex. toutes les heures)
#
# Le stockage fichier est fait de deux fichiers : kolapass.json (photographie) et kolapass.journal
# (modifications des dernières minutes). Le journal est copié EN PREMIER, puis la photographie : si le
# serveur replie le journal entre les deux copies, la photographie copiée le contient déjà (le rejeu d'un
# journal déjà replié ne change rien).
# Pour restaurer : serveur arrêté, remettez les DEUX fichiers d'une même copie dans data/, puis redémarrez.
set -eu
DATA="$(dirname "$0")/data"
DEST="${1:?Indiquez le dossier de destination}"
[ -f "$DATA/kolapass.json" ] || { echo "Fichier introuvable : $DATA/kolapass.json" >&2; exit 1; }
OUT="$DEST/kolapass-$(date +%Y%m%d-%H%M)"
mkdir -p "$OUT"
chmod 700 "$OUT"
if [ -f "$DATA/kolapass.journal" ]; then cp "$DATA/kolapass.journal" "$OUT/kolapass.journal"; else : > "$OUT/kolapass.journal"; fi
cp "$DATA/kolapass.json" "$OUT/kolapass.json"
chmod 600 "$OUT"/*
# On garde 30 jours
find "$DEST" -maxdepth 1 -name 'kolapass-*' -mtime +30 -exec rm -rf {} +
echo "Sauvegarde OK -> $OUT"
