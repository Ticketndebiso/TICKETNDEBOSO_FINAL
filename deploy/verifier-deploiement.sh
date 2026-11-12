#!/usr/bin/env bash
# =============================================================================================
#  TICKET NDE BISO — contrôle d'un site DÉJÀ déployé (à lancer après chaque installation ou mise à jour).
#  Usage :  bash deploy/verifier-deploiement.sh https://billets.mondomaine.cd
#           bash deploy/verifier-deploiement.sh http://127.0.0.1:3000 --local     (essai sur la machine)
#  N'écrit rien, ne crée aucun compte, n'utilise aucun secret : seulement des requêtes publiques.
#  Code de sortie : 0 = tout est conforme, 1 = au moins un point à corriger.
# =============================================================================================
set -uo pipefail
URL="${1:?Indiquez ladresse du site, ex. https://billets.mondomaine.cd}"
URL="${URL%/}"
LOCAL=0; [ "${2:-}" = "--local" ] && LOCAL=1
KO=0; N=0
ok()  { N=$((N+1)); printf '  \033[1;32m✓\033[0m %s\n' "$1"; }
ko()  { N=$((N+1)); KO=$((KO+1)); printf '  \033[1;31m✗\033[0m %s\n' "$1"; }
chk() { if eval "$2"; then ok "$1"; else ko "$1"; fi; }
H() { curl -sS -A "TNB-verification/1.0" -m 15 -o /dev/null -D - "$@" 2>/dev/null; }
code() { curl -sS -A "TNB-verification/1.0" -m 15 -o /dev/null -w '%{http_code}' "$@" 2>/dev/null; }

echo "Contrôle de $URL"
chk "le site répond et la santé est bonne (/api/health)" '[ "$(code "$URL/api/health")" = 200 ]'

if [[ "$URL" == https://* ]]; then
  chk "certificat HTTPS valide (vérification stricte)" '[ "$(code "$URL/api/health")" = 200 ]'
  HOST="${URL#https://}"; HOST="${HOST%%/*}"
  if [ "$LOCAL" = 0 ]; then
    chk "http:// redirige vers https://" 'H "http://$HOST/" | head -1 | grep -qE "30[1278]" && H "http://$HOST/" | grep -qi "^location: https://"'
  fi
  chk "HSTS actif (navigateur forcé en HTTPS)" 'H "$URL/" | grep -qi "^strict-transport-security:.*max-age=[0-9]\{6,\}"'
else
  [ "$LOCAL" = 1 ] && ok "adresse locale en http (essai) : contrôles HTTPS ignorés" || ko "adresse en http:// : en exploitation, le site doit être servi en https://"
fi

HDR="$(H "$URL/api/health")"
chk "en-tête X-Content-Type-Options: nosniff" 'grep -qi "^x-content-type-options: nosniff" <<<"$HDR"'
chk "en-tête X-Frame-Options (pas d'affichage dans un cadre)" 'grep -qiE "^x-frame-options: (deny|sameorigin)" <<<"$HDR"'
chk "en-tête Referrer-Policy" 'grep -qi "^referrer-policy:" <<<"$HDR"'
chk "aucune fuite de version serveur (X-Powered-By absent)" '! grep -qi "^x-powered-by:" <<<"$HDR"'
chk "réponses de l'API jamais mises en cache" 'grep -qi "^cache-control:.*no-store" <<<"$HDR"'
PAGE="$(H "$URL/")"
chk "politique CSP sur la page d'accueil, sans eval" 'grep -qi "^content-security-policy:.*default-src" <<<"$PAGE" && ! grep -qi "^content-security-policy:.*unsafe-eval" <<<"$PAGE"'

echo "Invitations numériques"
CFG="$(curl -sS -A "TNB-verification/1.0" -m 15 "$URL/api/public/invitations/config" 2>/dev/null)"
chk "la page publique « Invitations » est servie sans compte" 'grep -q "\"priceUSD\"" <<<"$CFG"'
chk "paiement disponible (paymentAvailable=true)" 'grep -q "\"paymentAvailable\":true" <<<"$CFG"'
chk "lien de confirmation inconnu : 404 (aucune énumération)" '[ "$(code "$URL/api/public/rsvp?c=ZZ-0000000000&s=00000000000000000000000000000000")" = 404 ]'
chk "export calendrier sans signature valide : 404" '[ "$(code "$URL/api/public/rsvp/ics?c=ZZ-0000000000&s=0")" = 404 ]'
chk "création d'événement sans en-tête anti-CSRF : refusée (403)" '[ "$(code -X POST -H "content-type: application/json" -d "{}" "$URL/api/public/invitations/start")" = 403 ]'
chk "lien personnel invalide : 401" '[ "$(code -H "x-host-token: faux.faux" "$URL/api/host/me")" = 401 ]'

echo "Zones protégées"
chk "administration refusée sans connexion (401)" '[ "$(code "$URL/api/admin/kyc")" = 401 ]'
chk "pièces d'identité jamais servies publiquement" '[ "$(code "$URL/api/public/media/kyc-test")" = 404 ]'
chk "le retour FlexPay sans jeton ne change rien (200, ignoré)" '[ "$(code -X POST -H "content-type: application/json" -d "{\"reference\":\"x\"}" "$URL/api/payments/flexpay/callback")" = 200 ]'
chk "dossiers sensibles non exposés (.env, .git, data : aucun secret dans les réponses)" '! { curl -sS -A "TNB-verification/1.0" -m 15 "$URL/.env" "$URL/.git/config" "$URL/data/kolapass.json" "$URL/server/app.mjs" "$URL/deploy/.env.production" 2>/dev/null | grep -qE "TNB_DATA_KEY|SETUP_CODE|MYSQL_PASSWORD|FLEXPAY_TOKEN|\[core\]|\"passwordHash\"|createApp"; }'
chk "SETUP fermé après l'installation (code incorrect refusé)" 'c=$(code -X POST -H "content-type: application/json" -H "x-requested-with: kolapass" -d "{\"setupCode\":\"x\"}" "$URL/api/setup"); [ "$c" != 200 ] && [ "$c" != 201 ]'

echo
if [ "$KO" = 0 ]; then printf '\033[1;32mCONFORME : %s contrôles réussis.\033[0m\n' "$N"; exit 0; fi
printf '\033[1;31m%s point(s) à corriger sur %s contrôles.\033[0m\n' "$KO" "$N"; exit 1
