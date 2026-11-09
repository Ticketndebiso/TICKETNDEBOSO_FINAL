#!/usr/bin/env bash
# =============================================================================================
#  TICKET NDE BISO — assistant d'installation avec Docker (routes A et B)
#
#   cd /opt/ticketndebiso/deploy
#   sudo bash install.sh
#
#  Pose les questions, génère les mots de passe, écrit deploy/.env.production (chmod 600),
#  vérifie la base de données, puis démarre le site en HTTPS.
#   A. MySQL fourni dans Docker (le plus simple)
#   B. VOTRE propre base MySQL (même serveur hors Docker, autre serveur, ou base managée)
# =============================================================================================
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
ENV_FILE=.env.production

bleu() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
avert(){ printf '\033[1;33m⚠ %s\033[0m\n' "$*"; }
stop() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
demander() { local q="$1" def="${2:-}" r; if [ -n "$def" ]; then read -r -p "$q [$def] : " r; REPONSE="${r:-$def}"; else read -r -p "$q : " r; REPONSE="$r"; fi; }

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
urlencode() { local LC_ALL=C s="$1" o="" c i; for ((i = 0; i < ${#s}; i++)); do c="${s:i:1}"; case "$c" in [a-zA-Z0-9.~_-]) o+="$c" ;; *) o+="$(printf '%%%02X' "'$c")" ;; esac; done; printf '%s' "$o"; }

[ "$(id -u)" -eq 0 ] || stop "Lancez l'assistant avec sudo : sudo bash install.sh"
command -v openssl >/dev/null || { apt-get update -q && apt-get install -y -q openssl; }

# ----- Docker -----
if ! command -v docker >/dev/null; then
  bleu "Docker n'est pas installé"
  demander "L'installer maintenant (script officiel get.docker.com) ? (o/n)" "o"
  [[ "$REPONSE" =~ ^[oOyY] ]] || stop "Docker est nécessaire. Sinon, utilisez la route C : deploy/sans-docker/installer-sans-docker.sh"
  curl -fsSL https://get.docker.com | sh
fi
docker compose version >/dev/null 2>&1 || stop "« docker compose » introuvable : installez le plugin docker-compose-plugin."
ok "$(docker --version)"

cat <<'EOF'

  ════════════════════════════════════════════════════════════
     TICKET NDE BISO — assistant d'installation (Docker)
  ════════════════════════════════════════════════════════════
  Prérequis : le nom de domaine pointe déjà vers ce serveur (DNS « A »),
  et les ports 80 et 443 sont ouverts.

EOF

if [ -f "$ENV_FILE" ]; then
  avert "$ENV_FILE existe déjà."
  demander "Le garder et seulement (re)démarrer le site ? (o = garder / n = tout reconfigurer)" "o"
  if [[ "$REPONSE" =~ ^[oOyY] ]]; then
    COMPOSE_FILE="$(grep -q '^MYSQL_URL=..*' "$ENV_FILE" && echo docker-compose.externe.yml || echo docker-compose.production.yml)"
    SKIP_CONFIG=1
  else
    cp "$ENV_FILE" "$ENV_FILE.ancien-$(date +%Y%m%d-%H%M%S)"
  fi
fi

if [ -z "${SKIP_CONFIG:-}" ]; then
  demander "Nom de domaine du site (ex. billets.mondomaine.cd)"; DOMAINE="$REPONSE"
  [[ "$DOMAINE" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || stop "Nom de domaine invalide : $DOMAINE"
  demander "E-mail (certificat HTTPS)"; EMAIL="$REPONSE"

  # Vérification DNS
  IP_SERVEUR="$(curl -fsS4 --max-time 5 https://api.ipify.org 2>/dev/null || true)"
  IP_DNS="$(getent ahostsv4 "$DOMAINE" 2>/dev/null | awk 'NR==1{print $1}' || true)"
  if [ -n "$IP_SERVEUR" ] && [ "$IP_DNS" != "$IP_SERVEUR" ]; then
    avert "Le DNS de $DOMAINE donne « ${IP_DNS:-rien} » alors que ce serveur est $IP_SERVEUR."
    avert "Le certificat HTTPS ne pourra pas être obtenu tant que l'enregistrement A n'est pas corrigé."
    demander "Continuer quand même ? (o/n)" "o"; [[ "$REPONSE" =~ ^[oOyY] ]] || exit 1
  fi

  echo
  echo "Base de données :"
  echo "  A. MySQL fourni dans Docker (recommandé : rien à installer)"
  echo "  B. Ma propre base MySQL (sur ce serveur hors Docker, un autre serveur, ou une base managée)"
  demander "Choix (A/B)" "A"; MODE="$(echo "$REPONSE" | tr '[:lower:]' '[:upper:]')"

  MYSQL_PASSWORD="$(secret 24)"; MYSQL_ROOT_PASSWORD="$(secret 24)"; MYSQL_URL=""; MYSQL_SSL=""; MYSQL_SSL_CA=""
  if [ "$MODE" = "B" ]; then
    echo "  Sur ce serveur hors Docker, répondez « host.docker.internal » comme hôte."
    demander "Hôte MySQL" "host.docker.internal"; DB_HOST="$REPONSE"
    demander "Port" "3306"; DB_PORT="$REPONSE"
    demander "Nom de la base" "ticketndebiso"; DB_NAME="$REPONSE"
    demander "Utilisateur" "tnb"; DB_USER="$REPONSE"
    read -r -s -p "Mot de passe de cet utilisateur : " DB_PASS; echo
    MYSQL_URL="mysql://$(urlencode "$DB_USER"):$(urlencode "$DB_PASS")@$DB_HOST:$DB_PORT/$DB_NAME"
    if [ "$DB_HOST" != "host.docker.internal" ] && [ "$DB_HOST" != "127.0.0.1" ]; then
      demander "Connexion chiffrée SSL (recommandé pour une base distante) ? (o/n)" "o"
      if [[ "$REPONSE" =~ ^[oOyY] ]]; then
        MYSQL_SSL=true
        demander "Fichier ca.pem fourni par l'hébergeur (chemin, ou vide si aucun)" ""
        if [ -n "$REPONSE" ]; then
          [ -f "$REPONSE" ] || stop "Fichier introuvable : $REPONSE"
          mkdir -p certs && cp "$REPONSE" certs/ca.pem && chmod 644 certs/ca.pem
          MYSQL_SSL_CA=/certs/ca.pem
        fi
      fi
    fi
    # Test de connexion depuis un conteneur (même chemin réseau que l'application)
    bleu "Test de connexion à votre base"
    SSLM="--ssl-mode=DISABLED"; [ -n "$MYSQL_SSL" ] && SSLM="--ssl-mode=REQUIRED"
    if docker run --rm --add-host host.docker.internal:host-gateway -e MYSQL_PWD="$DB_PASS" mysql:8.4 \
         mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" $SSLM -e "SELECT VERSION()" "$DB_NAME" >/tmp/tnb-test.txt 2>&1; then
      ok "Connexion réussie (MySQL $(tail -1 /tmp/tnb-test.txt))"
    else
      cat /tmp/tnb-test.txt >&2
      avert "Connexion impossible. Vérifiez : base créée (deploy/sans-docker/creer-base.sql), utilisateur autorisé pour l'IP du conteneur ('tnb'@'172.%'),"
      avert "MySQL qui écoute sur l'interface Docker (bind-address), pare-feu (ufw allow from 172.16.0.0/12 to any port 3306)."
      demander "Écrire la configuration quand même ? (o/n)" "n"; [[ "$REPONSE" =~ ^[oOyY] ]] || exit 1
    fi
    rm -f /tmp/tnb-test.txt
    COMPOSE_FILE=docker-compose.externe.yml
  else
    COMPOSE_FILE=docker-compose.production.yml
  fi

  echo
  echo "Paiement en ligne FlexPay. Laissez vide si le contrat n'est pas encore signé (vente au guichet seulement) :"
  demander "FLEXPAY_MERCHANT" ""; FP_MERCHANT="$REPONSE"; FP_TOKEN=""
  if [ -n "$FP_MERCHANT" ]; then read -r -s -p "FLEXPAY_TOKEN (ne s'affiche pas) : " FP_TOKEN; echo; PAYMENT_PROVIDER=flexpay; else PAYMENT_PROVIDER=off; fi

  demander_messagerie
  SETUP_CODE="$(secret 9)"
  umask 077
  cat > "$ENV_FILE" <<EOF
# Ticket Nde Biso — généré par install.sh le $(date '+%d/%m/%Y %H:%M'). NE PAS PUBLIER.
# Après modification : docker compose --env-file .env.production -f $COMPOSE_FILE up -d
DOMAINE=$DOMAINE
EMAIL=$EMAIL
SETUP_CODE=$SETUP_CODE

# Clé de chiffrement des données (billets, 2FA, sauvegardes) — À RECOPIER EN LIEU SÛR, À PART.
# Sans elle, les sauvegardes chiffrées sont irrécupérables. Ne la changez jamais.
TNB_DATA_KEY=$(secret 32)
# Double authentification obligatoire pour les administrateurs et organisateurs
REQUIRE_2FA=true

# Base MySQL fournie dans Docker (docker-compose.production.yml)
MYSQL_DATABASE=ticketndebiso
MYSQL_USER=tnb
MYSQL_PASSWORD=$MYSQL_PASSWORD
MYSQL_ROOT_PASSWORD=$MYSQL_ROOT_PASSWORD

# Votre propre base (docker-compose.externe.yml) — vide = base fournie dans Docker
MYSQL_URL=$MYSQL_URL
MYSQL_SSL=$MYSQL_SSL
MYSQL_SSL_CA=$MYSQL_SSL_CA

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
  chmod 600 "$ENV_FILE"
  ok "Configuration écrite dans deploy/$ENV_FILE (lisible par root uniquement)"
fi

# Mise à jour d'une installation antérieure à la v2.2 : clé de chiffrement ajoutée si absente.
if ! grep -q '^TNB_DATA_KEY=..' "$ENV_FILE"; then
  printf '\n# Clé de chiffrement des données — À RECOPIER EN LIEU SÛR, À PART. Ne la changez jamais.\nTNB_DATA_KEY=%s\nREQUIRE_2FA=true\n' "$(secret 32)" >> "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  ok "Clé de chiffrement TNB_DATA_KEY ajoutée à deploy/$ENV_FILE"
fi

# ----- Pare-feu -----
if command -v ufw >/dev/null; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw status | grep -q "Status: active" || ufw --force enable >/dev/null
  ok "Pare-feu : SSH, HTTP, HTTPS"
fi

# ----- Démarrage -----
bleu "Construction et démarrage ($COMPOSE_FILE) — quelques minutes la première fois"
mkdir -p data
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build

DOMAINE="$(grep '^DOMAINE=' "$ENV_FILE" | cut -d= -f2-)"
echo -n "Attente du serveur… "
for _ in $(seq 1 90); do
  if docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T app wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then echo "OK"; APP_OK=1; break; fi
  sleep 2
done
if [ -z "${APP_OK:-}" ]; then
  echo
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs --tail 40 app
  stop "L'application ne démarre pas (journal ci-dessus)."
fi
echo -n "Vérification HTTPS… "
for _ in $(seq 1 30); do curl -fsS "https://$DOMAINE/api/health" >/dev/null 2>&1 && { echo "OK"; HTTPS_OK=1; break; }; sleep 2; done
[ -n "${HTTPS_OK:-}" ] || { echo; avert "HTTPS pas encore joignable (DNS ? ports ?) : docker compose --env-file $ENV_FILE -f $COMPOSE_FILE logs caddy"; }

cat <<EOF

  ════════════════════════════════════════════════════════════
   ✓ TICKET NDE BISO EST EN LIGNE
  ════════════════════════════════════════════════════════════
   Site public ........ https://$DOMAINE
   Espace personnel ... https://$DOMAINE/pro
   Code d'installation  $(grep '^SETUP_CODE=' "$ENV_FILE" | cut -d= -f2-)   (création du compte administrateur)
   Configuration ...... deploy/$ENV_FILE
   Sauvegardes appli .. deploy/data/sauvegardes   (Administration → Sauvegardes, chiffrées)

   ⚠ CLÉ DE CHIFFREMENT — recopiez-la MAINTENANT dans votre coffre-fort de mots de passe :
     $(grep '^TNB_DATA_KEY=' "$ENV_FILE" | cut -d= -f2-)
     Sans elle, vos sauvegardes sont illisibles (même pour vous).

   Commandes (depuis le dossier deploy) :
     docker compose --env-file $ENV_FILE -f $COMPOSE_FILE ps          état
     docker compose --env-file $ENV_FILE -f $COMPOSE_FILE logs -f app journal
     docker compose --env-file $ENV_FILE -f $COMPOSE_FILE up -d --build   après avoir copié le nouveau code (mise à jour)
EOF
