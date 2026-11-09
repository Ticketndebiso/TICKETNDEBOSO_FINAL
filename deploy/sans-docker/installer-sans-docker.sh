#!/usr/bin/env bash
# =============================================================================================
#  TICKET NDE BISO — installation SANS Docker sur Ubuntu 22.04 / 24.04 (route C)
#  Node.js 22 + votre base MySQL + Caddy (HTTPS automatique) + service systemd + sauvegardes.
#
#  Installation :   sudo bash installer-sans-docker.sh
#  Mise à jour :    sudo bash installer-sans-docker.sh --mise-a-jour
#  Le paquet TicketNdeBiso-serveur-vX.zip posé dans le même dossier que ce script est utilisé en priorité
#  (aucun accès à GitHub nécessaire) ; sinon la dernière version publiée est téléchargée.
#  (relançable sans risque : ce qui existe déjà est conservé)
# =============================================================================================
set -euo pipefail

REPO="kams77/KolaPos"
APP_DIR=/opt/ticketndebiso/app
DATA_DIR=/var/lib/ticketndebiso
ETC_DIR=/etc/ticketndebiso
ENV_FILE=$ETC_DIR/ticketndebiso.env
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

bleu() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
avert(){ printf '\033[1;33m⚠ %s\033[0m\n' "$*"; }
stop() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
demander() { # demander "Question" "valeur par défaut" -> REPONSE
  local q="$1" def="${2:-}"; local r
  if [ -n "$def" ]; then read -r -p "$q [$def] : " r; REPONSE="${r:-$def}"; else read -r -p "$q : " r; REPONSE="$r"; fi
}

# ---------------------------------------------------------------------------------------------
# Messagerie (SMS et e-mail) : obligatoire en exploitation, sinon VERIFICATION=off écrit clairement.
# Sans elle, le serveur refuserait de démarrer (APP_ENV=production) ; avec VERIFICATION=off il démarre,
# mais aucun code de vérification (SMS), lien e-mail ni invitation (reversements, clôtures) n'est envoyé : à compléter vite.
# ---------------------------------------------------------------------------------------------
demander_messagerie() {
  echo
  echo "SMS (codes OTP de vérification, invitations) — compte Africa's Talking. Laissez vide pour compléter plus tard :"
  demander "AT_USERNAME" ""; AT_USER="$REPONSE"; AT_KEY=""
  if [ -n "$AT_USER" ]; then read -r -s -p "AT_API_KEY (ne s'affiche pas) : " AT_KEY; echo; fi
  echo "E-mail (service financier, organisateurs) — serveur SMTP de votre messagerie. Laissez vide pour plus tard :"
  demander "SMTP_HOST (ex. smtp.gmail.com)" ""; SMTP_H="$REPONSE"; SMTP_U=""; SMTP_P=""; MAIL_F=""
  if [ -n "$SMTP_H" ]; then
    demander "SMTP_USER" ""; SMTP_U="$REPONSE"
    read -r -s -p "SMTP_PASSWORD (ne s'affiche pas) : " SMTP_P; echo
    demander "Adresse d'expédition (MAIL_FROM)" "Ticket Nde Biso <no-reply@$DOMAINE>"; MAIL_F="$REPONSE"
  fi
  SMS_PROV=africastalking
  if [ -n "$AT_USER" ] && [ -n "$AT_KEY" ] && [ -n "$SMTP_H" ]; then VERIF=on
  else
    VERIF=off
    avert "SMS ou e-mail incomplets : VERIFICATION=off écrit dans la configuration. Le site démarre, mais AUCUN SMS ni e-mail ne part."
    avert "Complétez AT_USERNAME, AT_API_KEY, SMTP_HOST, SMTP_USER, SMTP_PASSWORD, MAIL_FROM puis mettez VERIFICATION=on avant d'ouvrir au public."
  fi
}
bloc_messagerie() {
  cat <<EOM

# ► SMS ET E-MAIL (obligatoires en exploitation ; VERIFICATION=off = rien n'est envoyé, à corriger avant l'ouverture)
VERIFICATION=$VERIF
SMS_PROVIDER=$SMS_PROV
AT_USERNAME=$AT_USER
AT_API_KEY=$AT_KEY
AT_SENDER_ID=
SMTP_HOST=$SMTP_H
SMTP_PORT=587
SMTP_SECURE=starttls
SMTP_USER=$SMTP_U
SMTP_PASSWORD=$SMTP_P
MAIL_FROM=$MAIL_F
EOM
}
secret() { openssl rand -hex "${1:-24}"; }

[ "$(id -u)" -eq 0 ] || stop "Lancez ce script avec sudo."
. /etc/os-release 2>/dev/null || true
[ "${ID:-}" = "ubuntu" ] || avert "Système testé : Ubuntu 22.04/24.04 (détecté : ${PRETTY_NAME:-inconnu}). On continue."

# ---------------------------------------------------------------------------------------------
# Téléchargement de la dernière version publiée (paquet serveur prêt à lancer)
# ---------------------------------------------------------------------------------------------
telecharger_version() {
  local tmp url
  tmp="$(mktemp -d)"
  # 1) paquet indiqué (TNB_ZIP) ; 2) paquet posé à côté du script (aucun accès Internet requis) ; 3) GitHub
  if [ -z "${TNB_ZIP:-}" ]; then
    TNB_ZIP="$(ls -1 "$HERE"/TicketNdeBiso-serveur-v*.zip "$HERE"/../TicketNdeBiso-serveur-v*.zip "$PWD"/TicketNdeBiso-serveur-v*.zip 2>/dev/null | sort -V | tail -1 || true)"
  fi
  if [ -n "${TNB_ZIP:-}" ]; then
    [ -f "$TNB_ZIP" ] || stop "Paquet introuvable : $TNB_ZIP"
    echo "Paquet local : $TNB_ZIP"
    cp "$TNB_ZIP" "$tmp/tnb.zip"
  else
    url="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | grep -o '"browser_download_url": *"[^"]*serveur[^"]*\.zip"' | head -1 | sed 's/.*"\(https[^"]*\)"/\1/')"
    [ -n "$url" ] || stop "Paquet serveur introuvable. Copiez TicketNdeBiso-serveur-vX.zip à côté de ce script (ou : sudo TNB_ZIP=/chemin/paquet.zip bash $0)"
    echo "Téléchargement : $url"
    curl -fL --retry 3 -o "$tmp/tnb.zip" "$url"
  fi
  unzip -q "$tmp/tnb.zip" -d "$tmp/x"
  local src; src="$(find "$tmp/x" -mindepth 1 -maxdepth 1 -type d | head -1)"
  [ -f "$src/server/index.mjs" ] && [ -f "$src/dist/index.html" ] || stop "Paquet invalide (server/ ou dist/ manquant)."
  NOUVELLE_VERSION_DIR="$src"
}

attendre_sante() {
  for _ in $(seq 1 60); do
    curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

# ---------------------------------------------------------------------------------------------
# MISE À JOUR
# ---------------------------------------------------------------------------------------------
# Clé de chiffrement des données (v2.2) : ajoutée à la configuration si elle manque. Jamais remplacée.
ajouter_cle() {
  [ -f "$ENV_FILE" ] || return 0
  if ! grep -q '^TNB_DATA_KEY=..' "$ENV_FILE"; then
    printf '\n# Clé de chiffrement des données (billets, 2FA, sauvegardes) — À RECOPIER EN LIEU SÛR, À PART.\n# Sans elle, les sauvegardes chiffrées sont irrécupérables. Ne la changez jamais.\nTNB_DATA_KEY=%s\n' "$(openssl rand -hex 32)" >> "$ENV_FILE"
    ok "Clé de chiffrement TNB_DATA_KEY ajoutée à $ENV_FILE — recopiez-la en lieu sûr : $(grep '^TNB_DATA_KEY=' "$ENV_FILE" | cut -d= -f2-)"
  fi
  grep -q '^REQUIRE_2FA=' "$ENV_FILE" || echo 'REQUIRE_2FA=true' >> "$ENV_FILE"
  # v2.2.2 : obligatoires en exploitation (le serveur refuse de démarrer sans eux).
  grep -q '^TRUST_PROXY=' "$ENV_FILE" || echo 'TRUST_PROXY=true' >> "$ENV_FILE"
  grep -q '^REQUIRE_2FA=true' "$ENV_FILE" || avert "REQUIRE_2FA n'est pas à true dans $ENV_FILE : le serveur refusera de démarrer (double authentification obligatoire)."
}

if [ "${1:-}" = "--mise-a-jour" ]; then
  [ -d "$APP_DIR" ] || stop "Ticket Nde Biso n'est pas installé ici ($APP_DIR)."
  bleu "Sauvegarde de sécurité avant mise à jour"
  if [ -x /usr/local/bin/tnb-sauvegarde-mysql ]; then /usr/local/bin/tnb-sauvegarde-mysql || avert "Sauvegarde MySQL impossible (on continue)."; fi
  bleu "Téléchargement de la nouvelle version"
  telecharger_version
  ANCIEN="$APP_DIR.precedent"
  rm -rf "$ANCIEN"
  cp -a "$APP_DIR" "$ANCIEN"
  systemctl stop ticketndebiso
  rm -rf "$APP_DIR"
  cp -a "$NOUVELLE_VERSION_DIR" "$APP_DIR"
  chown -R root:tnb "$APP_DIR"; chmod -R o-rwx "$APP_DIR"
  ajouter_cle
  systemctl start ticketndebiso
  if attendre_sante; then
    ok "Mise à jour terminée : $(cat "$APP_DIR/package.json" | grep -o '"version": *"[^"]*"' | head -1)"
    echo "Ancienne version gardée dans $ANCIEN (retour arrière : sudo systemctl stop ticketndebiso && sudo rm -rf $APP_DIR && sudo mv $ANCIEN $APP_DIR && sudo systemctl start ticketndebiso)"
  else
    avert "La nouvelle version ne répond pas : retour à la version précédente."
    systemctl stop ticketndebiso || true
    rm -rf "$APP_DIR"; mv "$ANCIEN" "$APP_DIR"
    systemctl start ticketndebiso
    stop "Mise à jour annulée. Journal : journalctl -u ticketndebiso -n 100"
  fi
  exit 0
fi

# ---------------------------------------------------------------------------------------------
# INSTALLATION
# ---------------------------------------------------------------------------------------------
cat <<'EOF'

  ════════════════════════════════════════════════════════════
     TICKET NDE BISO — installation sans Docker (route C)
  ════════════════════════════════════════════════════════════
  Il vous faut : un nom de domaine qui pointe déjà vers ce serveur
  (enregistrement DNS « A »), et vos accès FlexPay si vous vendez en ligne.

EOF

demander "Nom de domaine du site (ex. billets.mondomaine.cd)"; DOMAINE="$REPONSE"
[[ "$DOMAINE" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || stop "Nom de domaine invalide : $DOMAINE"
demander "E-mail (certificat HTTPS, alertes Let's Encrypt)"; EMAIL="$REPONSE"

echo
echo "Votre base de données MySQL :"
echo "  1. L'installer sur CE serveur (recommandé si vous n'en avez pas)"
echo "  2. J'ai déjà une base MySQL (autre serveur ou base managée de mon hébergeur)"
demander "Choix" "1"; CHOIX_BASE="$REPONSE"

if [ "$CHOIX_BASE" = "2" ]; then
  demander "Hôte MySQL (nom ou IP)"; DB_HOST="$REPONSE"
  demander "Port" "3306"; DB_PORT="$REPONSE"
  demander "Nom de la base" "ticketndebiso"; DB_NAME="$REPONSE"
  demander "Utilisateur" "tnb"; DB_USER="$REPONSE"
  read -r -s -p "Mot de passe de l'utilisateur MySQL : " DB_PASS; echo
  demander "Connexion chiffrée SSL ? (o/n — « o » pour une base distante ou managée)" "o"
  [[ "$REPONSE" =~ ^[oOyY] ]] && DB_SSL=true || DB_SSL=
else
  DB_HOST=127.0.0.1; DB_PORT=3306; DB_NAME=ticketndebiso; DB_USER=tnb; DB_PASS="$(secret 24)"; DB_SSL=
fi

echo
echo "Paiement en ligne FlexPay (Mobile Money + cartes). Laissez vide si vous n'avez pas encore le contrat :"
echo "le site fonctionnera avec la vente au guichet ; vous ajouterez les clés plus tard dans $ENV_FILE."
demander "FLEXPAY_MERCHANT (code marchand)" ""; FP_MERCHANT="$REPONSE"
if [ -n "$FP_MERCHANT" ]; then
  read -r -s -p "FLEXPAY_TOKEN (clé d'API, ne s'affiche pas) : " FP_TOKEN; echo
  PAYMENT_PROVIDER=flexpay
else
  FP_TOKEN=; PAYMENT_PROVIDER=off
fi

SETUP_CODE="$(secret 9)"

# ----- Paquets système -----
bleu "Paquets système et pare-feu"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl ca-certificates gnupg unzip openssl ufw debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
ok "Pare-feu actif : SSH, HTTP, HTTPS uniquement"

# ----- Node.js 22 -----
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  bleu "Installation de Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
ok "Node.js $(node -v)"

# ----- MySQL -----
if [ "$CHOIX_BASE" != "2" ]; then
  bleu "Installation de MySQL et création de votre base"
  apt-get install -y -q mysql-server
  systemctl enable --now mysql
  mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
  ok "Base « $DB_NAME » et utilisateur « $DB_USER » créés (MySQL n'écoute que sur ce serveur)"
else
  apt-get install -y -q mysql-client || apt-get install -y -q default-mysql-client || true
fi

# Test de connexion à la base
SSL_OPT=""; [ -n "$DB_SSL" ] && SSL_OPT="--ssl-mode=VERIFY_IDENTITY"
if command -v mysql >/dev/null; then
  if MYSQL_PWD="$DB_PASS" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" $SSL_OPT -e "SELECT 1" "$DB_NAME" >/dev/null 2>&1 \
     || { [ -n "$DB_SSL" ] && MYSQL_PWD="$DB_PASS" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --ssl-mode=REQUIRED -e "SELECT 1" "$DB_NAME" >/dev/null 2>&1 && avert "Certificat de la base non vérifiable : déposez le ca.pem de l'hébergeur dans $ETC_DIR/ca.pem et mettez MYSQL_SSL_CA=$ETC_DIR/ca.pem."; }; then
    ok "Connexion à la base réussie"
  else
    stop "Connexion à la base impossible ($DB_USER@$DB_HOST:$DB_PORT/$DB_NAME). Vérifiez l'adresse, le mot de passe, et que la base autorise l'IP de ce serveur."
  fi
fi

# ----- Utilisateur système, dossiers, application -----
bleu "Installation de l'application"
id tnb >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin tnb
install -d -m 750 -o tnb -g tnb "$DATA_DIR" "$DATA_DIR/sauvegardes"
install -d -m 750 -o root -g tnb "$ETC_DIR"
mkdir -p "$(dirname "$APP_DIR")"
telecharger_version
rm -rf "$APP_DIR"; cp -a "$NOUVELLE_VERSION_DIR" "$APP_DIR"
chown -R root:tnb "$APP_DIR"; chmod -R o-rwx "$APP_DIR"
ok "Application installée dans $APP_DIR"

# ----- Configuration -----
urlencode() { local LC_ALL=C s="$1" o="" c i; for ((i = 0; i < ${#s}; i++)); do c="${s:i:1}"; case "$c" in [a-zA-Z0-9.~_-]) o+="$c" ;; *) o+="$(printf '%%%02X' "'$c")" ;; esac; done; printf '%s' "$o"; }
if [ -f "$ENV_FILE" ]; then
  avert "$ENV_FILE existe déjà : conservé tel quel (supprimez-le pour le régénérer)."
  SETUP_CODE="$(grep '^SETUP_CODE=' "$ENV_FILE" | cut -d= -f2-)"
  ajouter_cle
else
  demander_messagerie
  cat > "$ENV_FILE" <<EOF
# Généré par installer-sans-docker.sh le $(date '+%d/%m/%Y %H:%M') — modifiable, puis : sudo systemctl restart ticketndebiso
APP_ENV=production
NODE_ENV=production
PORT=3000
SETUP_CODE=$SETUP_CODE
PUBLIC_URL=https://$DOMAINE
COOKIE_SECURE=true
TRUST_PROXY=true
MYSQL_URL=mysql://$(urlencode "$DB_USER"):$(urlencode "$DB_PASS")@$DB_HOST:$DB_PORT/$DB_NAME
MYSQL_SSL=$DB_SSL
MYSQL_SSL_CA=
DATA_DIR=$DATA_DIR
BACKUP_DIR=$DATA_DIR/sauvegardes
BACKUP_MIRROR_DIR=
# ► PAIEMENT EN LIGNE : FLEXPAY — C'EST ICI QUE SE METTENT LES APIs DE PAIEMENT
# Adresse de retour à déclarer chez FlexPay : https://$DOMAINE/api/payments/flexpay/callback
PAYMENT_PROVIDER=$PAYMENT_PROVIDER
FLEXPAY_ENV=live
FLEXPAY_MERCHANT=$FP_MERCHANT
FLEXPAY_TOKEN=$FP_TOKEN
FLEXPAY_API_URL=
FLEXPAY_CHECK_URL=
EOF
  bloc_messagerie >> "$ENV_FILE"
  ajouter_cle
  chown root:tnb "$ENV_FILE"; chmod 640 "$ENV_FILE"
  ok "Configuration écrite : $ENV_FILE (lisible seulement par root et le service)"
fi

# ----- Sauvegarde SQL nocturne -----
cat > "$ETC_DIR/mysql-sauvegarde.cnf" <<EOF
[client]
user=$DB_USER
password=$DB_PASS
host=$DB_HOST
port=$DB_PORT
EOF
[ -n "$DB_SSL" ] && echo "ssl-mode=REQUIRED" >> "$ETC_DIR/mysql-sauvegarde.cnf"
chmod 600 "$ETC_DIR/mysql-sauvegarde.cnf"
install -m 750 "$APP_DIR/deploy/sans-docker/sauvegarde-mysql.sh" /usr/local/bin/tnb-sauvegarde-mysql 2>/dev/null || install -m 750 "$HERE/sauvegarde-mysql.sh" /usr/local/bin/tnb-sauvegarde-mysql
echo '0 3 * * * root /usr/local/bin/tnb-sauvegarde-mysql >> /var/log/tnb-sauvegarde.log 2>&1' > /etc/cron.d/ticketndebiso
ok "Sauvegarde SQL chaque nuit à 3 h dans /var/backups/ticketndebiso (30 jours)"

# ----- Service systemd -----
bleu "Démarrage du service"
SRC_SVC="$APP_DIR/deploy/sans-docker/ticketndebiso.service"; [ -f "$SRC_SVC" ] || SRC_SVC="$HERE/ticketndebiso.service"
cp "$SRC_SVC" /etc/systemd/system/ticketndebiso.service
systemctl daemon-reload
systemctl enable ticketndebiso >/dev/null
systemctl restart ticketndebiso
attendre_sante || { journalctl -u ticketndebiso -n 40 --no-pager; stop "Le serveur ne démarre pas (voir le journal ci-dessus)."; }
ok "Ticket Nde Biso tourne (service ticketndebiso)"

# ----- Caddy (HTTPS) -----
bleu "HTTPS avec Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -y -q caddy
fi
SRC_CADDY="$APP_DIR/deploy/sans-docker/Caddyfile"; [ -f "$SRC_CADDY" ] || SRC_CADDY="$HERE/Caddyfile"
sed -e "s/billets\.mondomaine\.cd/$DOMAINE/g" -e "s/admin@mondomaine\.cd/$EMAIL/g" "$SRC_CADDY" > /etc/caddy/Caddyfile
install -d -o caddy -g caddy /var/log/caddy
systemctl enable caddy >/dev/null; systemctl reload caddy 2>/dev/null || systemctl restart caddy
ok "Caddy configuré pour https://$DOMAINE"

echo -n "Vérification HTTPS (obtention du certificat, jusqu'à 1 minute)… "
for _ in $(seq 1 30); do curl -fsS "https://$DOMAINE/api/health" >/dev/null 2>&1 && { echo "OK"; HTTPS_OK=1; break; }; sleep 2; done
[ "${HTTPS_OK:-}" = 1 ] || { echo; avert "HTTPS pas encore joignable : vérifiez que le DNS de $DOMAINE pointe vers ce serveur, puis : journalctl -u caddy -n 50"; }

cat <<EOF

  ════════════════════════════════════════════════════════════
   ✓ INSTALLATION TERMINÉE
  ════════════════════════════════════════════════════════════
   Site public ........ https://$DOMAINE
   Espace personnel ... https://$DOMAINE/pro
   Code d'installation  $SETUP_CODE   (à saisir UNE fois pour créer l'administrateur)

   ⚠ CLÉ DE CHIFFREMENT — recopiez-la MAINTENANT dans votre coffre-fort de mots de passe :
     $(grep '^TNB_DATA_KEY=' "$ENV_FILE" | cut -d= -f2-)
     Sans elle, vos sauvegardes sont illisibles (même pour vous).

   Base MySQL ......... $DB_USER@$DB_HOST:$DB_PORT/$DB_NAME
   Configuration ...... $ENV_FILE
   Sauvegardes appli .. $DATA_DIR/sauvegardes   (réglages : Administration → Sauvegardes)
   Sauvegardes SQL .... /var/backups/ticketndebiso (chaque nuit, 30 jours)
   Paiement en ligne .. $( [ "$PAYMENT_PROVIDER" = flexpay ] && echo "FlexPay (live)" || echo "désactivé — ajoutez vos clés FlexPay dans $ENV_FILE" )

   Commandes utiles :
     journalctl -u ticketndebiso -f              journal en direct
     sudo systemctl restart ticketndebiso        redémarrer après un changement de configuration
     sudo bash $0 --mise-a-jour   mettre à jour vers la dernière version

   Notez le code d'installation et le mot de passe MySQL (dans $ENV_FILE) en lieu sûr.
EOF
