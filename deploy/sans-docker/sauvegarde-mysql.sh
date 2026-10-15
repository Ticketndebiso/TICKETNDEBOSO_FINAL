#!/bin/sh
# Sauvegarde SQL complète de VOTRE base MySQL (en plus du module Sauvegardes de l'application).
# Installation (chaque nuit à 3 h, 30 jours gardés) :
#   sudo install -m 750 sauvegarde-mysql.sh /usr/local/bin/tnb-sauvegarde-mysql
#   echo '0 3 * * * root /usr/local/bin/tnb-sauvegarde-mysql' | sudo tee /etc/cron.d/ticketndebiso
# Identifiants lus dans /etc/ticketndebiso/mysql-sauvegarde.cnf (chmod 600) :
#   [client]
#   user=tnb
#   password=MOT_DE_PASSE
#   host=127.0.0.1
set -eu
CNF="${TNB_MYSQL_CNF:-/etc/ticketndebiso/mysql-sauvegarde.cnf}"
DB="${TNB_DB:-ticketndebiso}"
DEST="${TNB_SQL_BACKUP_DIR:-/var/backups/ticketndebiso}"
KEEP_DAYS="${TNB_KEEP_DAYS:-30}"
mkdir -p "$DEST"
chmod 700 "$DEST"
f="$DEST/ticketndebiso-$(date +%Y%m%d-%H%M).sql.gz"
# Vidage dans un fichier, puis compression : un échec de mysqldump n'est jamais masqué par gzip (2.9.0).
if ! mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --routines --no-tablespaces "$DB" > "$f.sql.tmp"; then
  rm -f "$f.sql.tmp"; echo "ÉCHEC de la sauvegarde MySQL ($(date))" >&2; exit 1
fi
gzip -c "$f.sql.tmp" > "$f.tmp" && rm -f "$f.sql.tmp"
mv "$f.tmp" "$f"
find "$DEST" -name 'ticketndebiso-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "Sauvegarde MySQL : $f ($(du -h "$f" | cut -f1))"
