#!/usr/bin/env node
// 2.13.0 : contrôle avant mise en production. Ne démarre rien, ne se connecte à rien : il lit la configuration
// (variables d'environnement ou fichier : node server/preflight.mjs --env-file /chemin/ticketndebiso.env ;
// installation Docker : node server/preflight.mjs --docker --env-file deploy/.env.production)
// et dit si le serveur acceptera de démarrer en exploitation, avec des avertissements en plus.
// Code de sortie : 0 = prêt, 1 = au moins un point bloquant. Aucun secret n'est affiché.
import { createNotifier } from './notify.mjs';

/**
 * Installation Docker (deploy/docker-compose.production.yml) : le fichier .env.production ne contient pas tout ;
 * le compose ajoute lui-même APP_ENV, COOKIE_SECURE, TRUST_PROXY, PUBLIC_URL, MYSQL_URL et des valeurs par défaut.
 * Cette fonction reproduit ce calcul pour que le contrôle voie ce que verra le serveur.
 */
export function fromCompose(f) {
  const d = (k, v) => (f[k] === undefined || f[k] === '' ? v : f[k]);
  const enc = encodeURIComponent;
  return {
    ...f, APP_ENV: 'production', NODE_ENV: 'production', COOKIE_SECURE: 'true', TRUST_PROXY: 'true',
    REQUIRE_2FA: d('REQUIRE_2FA', 'true'), PAYMENT_PROVIDER: d('PAYMENT_PROVIDER', 'flexpay'), FLEXPAY_ENV: d('FLEXPAY_ENV', 'live'),
    VERIFICATION: d('VERIFICATION', 'on'), BACKUP_DIR: '/data/sauvegardes',
    PUBLIC_URL: f.DOMAINE ? `https://${f.DOMAINE}` : '',
    MYSQL_URL: f.MYSQL_PASSWORD ? `mysql://${enc(d('MYSQL_USER', 'tnb'))}:${enc(f.MYSQL_PASSWORD)}@mysql:3306/${enc(d('MYSQL_DATABASE', 'ticketndebiso'))}` : '',
  };
}

export function preflight(env) {
  const blocking = [], warnings = [], ok = [];
  const need = (cond, good, bad) => (cond ? ok.push(good) : blocking.push(bad));
  const warn = (cond, bad) => { if (!cond) warnings.push(bad); };
  const key = String(env.TNB_DATA_KEY || '').trim();
  const code = String(env.SETUP_CODE || '');

  need(env.APP_ENV === 'production', 'APP_ENV=production', 'APP_ENV=production est absent : les garde-fous d\'exploitation ne sont pas actifs.');
  need(code.length >= 12 && !/^CHANGEZ|remplacez/i.test(code), 'SETUP_CODE solide', 'SETUP_CODE : au moins 12 caractères, différent de l\'exemple.');
  need(env.COOKIE_SECURE === 'true', 'COOKIE_SECURE=true', 'COOKIE_SECURE=true est obligatoire (HTTPS).');
  need(/^https:\/\/[^/\s]+/.test(env.PUBLIC_URL || ''), 'PUBLIC_URL en https', 'PUBLIC_URL doit être l\'adresse https du site.');
  need(env.TRUST_PROXY === 'true', 'TRUST_PROXY=true', 'TRUST_PROXY=true est obligatoire derrière le proxy HTTPS.');
  need(env.REQUIRE_2FA === 'true', 'REQUIRE_2FA=true', 'REQUIRE_2FA=true est obligatoire.');
  need(env.PAYMENT_PROVIDER === 'flexpay', 'paiement réel FlexPay', 'PAYMENT_PROVIDER=flexpay est requis pour encaisser (« off » ne vend rien en ligne, la simulation est interdite).');
  if (env.PAYMENT_PROVIDER === 'flexpay') {
    need(env.FLEXPAY_ENV === 'live', 'FLEXPAY_ENV=live', 'FLEXPAY_ENV=live est obligatoire (sandbox = argent fictif).');
    need(!!env.FLEXPAY_MERCHANT && !!env.FLEXPAY_TOKEN, 'identifiants FlexPay renseignés', 'FLEXPAY_MERCHANT et FLEXPAY_TOKEN doivent être renseignés (donnés par FlexPay après signature du contrat).');
    warn(!/sandbox|test|demo/i.test(`${env.FLEXPAY_API_URL || ''} ${env.FLEXPAY_CHECK_URL || ''}`), 'Les adresses FlexPay contiennent « sandbox/test/demo » : vérifiez qu\'elles sont celles du compte réel.');
  }
  need(!!env.MYSQL_URL, 'base MySQL', 'MYSQL_URL est obligatoire (le stockage par fichier n\'est pas destiné à l\'exploitation).');
  if (env.MYSQL_URL) {
    let u = null; try { u = new URL(env.MYSQL_URL); } catch { /* adresse illisible */ }
    need(!!u, 'MYSQL_URL lisible', 'MYSQL_URL est illisible (format mysql://utilisateur:motdepasse@hote:3306/base).');
    if (u) {
      warn(decodeURIComponent(u.username) !== 'root', 'La base est ouverte avec l\'utilisateur « root » : créez un utilisateur dédié à cette seule base.');
      warn(decodeURIComponent(u.password).length >= 16, 'Mot de passe de la base court (moins de 16 caractères).');
    }
  }
  need(key.length >= 32 && !/CHANGEZ|REMPLAC/i.test(key), 'TNB_DATA_KEY de 32 caractères ou plus', 'TNB_DATA_KEY : 32 caractères minimum (openssl rand -hex 32). Ne la changez jamais ensuite et gardez une copie hors du serveur.');
  if (key) warn(new Set(key).size >= 10, 'TNB_DATA_KEY a très peu de caractères différents : générez-la avec openssl rand -hex 32.');
  // SMS, e-mail et mode de vérification : exactement les mêmes règles que le démarrage du serveur.
  try { const n = createNotifier(env, { strict: true }); for (const t of n.problems) blocking.push(t); if (!n.problems.length) ok.push('vérification des comptes (code SMS, lien e-mail) configurée'); } catch (e) { blocking.push(`Messagerie : ${e.message}`); }
  // Invitations numériques (2.13.0) : l'invité reçoit son lien PAR SMS, et ce lien est construit avec PUBLIC_URL.
  const smsOk = env.SMS_PROVIDER === 'africastalking' ? !!(env.AT_USERNAME && env.AT_API_KEY) : env.SMS_PROVIDER === 'webhook' ? /^https:\/\//.test(env.SMS_WEBHOOK_URL || '') : false;
  warn(smsOk, 'Aucun service SMS configuré (SMS_PROVIDER) : les invités ne recevront ni leur invitation ni le lien de confirmation, et l\'organisateur sans compte ne recevra pas son lien personnel.');
  warn(!/^https:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(env.PUBLIC_URL || ''), 'PUBLIC_URL pointe vers une adresse privée : les liens envoyés par SMS aux invités ne s\'ouvriront pas depuis leur téléphone.');
  warn(!!env.GOOGLE_CLIENT_ID, 'GOOGLE_CLIENT_ID absent : le bouton « Vérifier avec Google » n\'apparaîtra pas (le lien e-mail fonctionne seul).');
  warn(!env.GOOGLE_CLIENT_ID || /^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID), 'GOOGLE_CLIENT_ID n\'a pas la forme attendue (xxxx.apps.googleusercontent.com) : « Continuer avec Google » ne fonctionnera pas.');
  warn(!!env.BACKUP_DIR, 'BACKUP_DIR non défini : les sauvegardes utiliseront le dossier par défaut.');
  warn(!!env.BACKUP_MIRROR_DIR, 'BACKUP_MIRROR_DIR non défini : aucune copie des sauvegardes sur un second disque (gardez au moins une copie hors du serveur).');
  warn(env.VERIFICATION !== 'off', 'VERIFICATION=off : les comptes inscrits ne sont pas vérifiés (ni SMS, ni lien e-mail, ni Google).');
  warn(env.NODE_ENV === 'production', 'NODE_ENV=production conseillé.');
  return { blocking, warnings, ok };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--env-file');
  if (i > 0) {
    try { process.loadEnvFile(process.argv[i + 1]); } catch (e) { console.error(`Fichier illisible : ${e.message}`); process.exit(2); }
  }
  const { blocking, warnings, ok } = preflight(process.argv.includes('--docker') ? fromCompose(process.env) : process.env);
  for (const t of ok) console.log(`  ✓ ${t}`);
  for (const t of warnings) console.log(`  ! ${t}`);
  for (const t of blocking) console.log(`  ✗ ${t}`);
  console.log(blocking.length ? `\nNON PRÊT : ${blocking.length} point(s) bloquant(s).` : `\nPRÊT : la configuration passe les contrôles${warnings.length ? ` (${warnings.length} avertissement(s) à lire)` : ''}.`);
  process.exit(blocking.length ? 1 : 0);
}
