#!/usr/bin/env bash
# =============================================================================================
#  TICKET NDE BISO — mise à jour SÛRE d'une installation Docker de production, avec retour arrière automatique.
#  Usage (depuis le dossier deploy/) :  bash mettre-a-jour.sh [branche-ou-étiquette]     ex. bash mettre-a-jour.sh v2.13.0
#  Étapes : contrôle de la configuration → sauvegarde de la base → mise de côté de l'image actuelle → récupération
#           du code → construction → redémarrage → attente de la santé → contrôle du site → (échec) retour arrière.
#  Rien n'est supprimé : l'ancienne image reste disponible sous le nom ticketndebiso:avant-maj.
# =============================================================================================
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
REF="${1:-}"
ENVF=".env.production"
DC=(docker compose --env-file "$ENVF" -f docker-compose.production.yml)
bleu() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✓ %s\033[0m\n' "$*"; }
stop() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
[ -f "$ENVF" ] || stop "$ENVF introuvable : lancez ce script depuis le dossier deploy/ de l'installation."
command -v docker >/dev/null || stop "Docker n'est pas installé."
set -a; . "./$ENVF"; set +a
DOMAINE="${DOMAINE:?DOMAINE manquant dans $ENVF}"

bleu "1/7 Contrôle de la configuration"
if command -v node >/dev/null; then node ../server/preflight.mjs --docker --env-file "$ENVF" || stop "Configuration non prête : corrigez les points ✗ ci-dessus."; else printf '  (Node absent sur cet hôte : contrôle de configuration ignoré, il est refait au démarrage du serveur)\n'; fi

bleu "2/7 Sauvegarde de la base (avant toute modification)"
mkdir -p sauvegardes
SAUV="sauvegardes/avant-maj-$(date +%Y%m%d-%H%M%S).sql.gz"
"${DC[@]}" exec -T mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines "$MYSQL_DATABASE"' | gzip > "$SAUV" || stop "Sauvegarde impossible : mise à jour annulée, rien n'a changé."
[ "$(gzip -dc "$SAUV" | head -c 100 | wc -c)" -gt 50 ] || stop "La sauvegarde est vide : mise à jour annulée."
chmod 600 "$SAUV"; ok "Sauvegarde : deploy/$SAUV"

bleu "3/7 Mise de côté de la version actuelle"
if docker image inspect ticketndebiso:latest >/dev/null 2>&1; then docker tag ticketndebiso:latest ticketndebiso:avant-maj; ok "Image actuelle conservée (ticketndebiso:avant-maj)"; else printf '  (première installation : pas de version précédente)\n'; fi

bleu "4/7 Récupération du code"
if [ -d ../.git ]; then
  [ -z "$(git -C .. status --porcelain --untracked-files=no)" ] || stop "Des fichiers du code ont été modifiés sur ce serveur : enregistrez-les ou annulez-les (git stash) avant de mettre à jour."
  git -C .. fetch --tags --prune origin
  if [ -n "$REF" ]; then git -C .. checkout -q "$REF"; fi
  git -C .. pull --ff-only origin "$(git -C .. rev-parse --abbrev-ref HEAD)" 2>/dev/null || true
  ok "Version du code : $(cat ../release/VERSION 2>/dev/null || echo '?') ($(git -C .. rev-parse --short HEAD))"
else
  printf '  (pas de dépôt git ici : déposez la nouvelle version dans ce dossier avant de lancer le script)\n'
fi

bleu "5/7 Construction et redémarrage"
"${DC[@]}" up -d --build

bleu "6/7 Attente de la santé de l'application (2 minutes au plus)"
SAIN=0
for i in $(seq 1 24); do
  if [ "$(docker inspect -f '{{.State.Health.Status}}' "$("${DC[@]}" ps -q app)" 2>/dev/null)" = healthy ]; then SAIN=1; break; fi
  sleep 5
done

bleu "7/7 Contrôle du site"
if [ "$SAIN" = 1 ] && bash ./verifier-deploiement.sh "https://$DOMAINE"; then
  ok "Mise à jour réussie. Sauvegarde conservée : deploy/$SAUV"
  exit 0
fi

printf '\n\033[1;33m⚠ Échec : retour automatique à la version précédente.\033[0m\n'
if docker image inspect ticketndebiso:avant-maj >/dev/null 2>&1; then
  docker tag ticketndebiso:avant-maj ticketndebiso:latest
  "${DC[@]}" up -d --no-build
  stop "Retour arrière effectué (ancienne image remise en service). La base n'a pas été modifiée par le retour. Sauvegarde : deploy/$SAUV. Consultez : docker compose logs app"
fi
stop "Pas d'ancienne image à restaurer. Sauvegarde : deploy/$SAUV. Consultez : docker compose logs app"
