// server/index.mjs — démarrage du serveur Ticket Nde Biso.
//
// Variables d'environnement (toutes facultatives en phase de test) :
//   APP_ENV=production  mode exploitation : refuse de démarrer si un réglage est dangereux (voir plus bas)
//   PORT                port HTTP (défaut 3000)
//   MYSQL_URL           mysql://utilisateur:motdepasse@hôte:3306/base — données dans MySQL (production)
//   MYSQL_HOST + MYSQL_USER/PASSWORD/DATABASE/PORT : alternative à MYSQL_URL
//   MYSQL_SSL / MYSQL_SSL_CA  connexion chiffrée à une base distante (voir server/store-mysql.mjs)
//   DATA_DIR            dossier du fichier de données sans MySQL (défaut ./data)
//   SETUP_CODE          code demandé à la création du compte administrateur (sinon : code aléatoire affiché au démarrage)
//   NODE_ENV=production ou option --production : sert l'application compilée (dist/) ; sinon mode développement (Vite)
//   COOKIE_SECURE=true  si le site est servi en HTTPS
//   TRUST_PROXY=true    si un reverse proxy (Caddy, Synology, Nginx) est devant le serveur
//   PAYMENT_PROVIDER    simulation (défaut) | flexpay | off — voir server/payments.mjs et docs/PRODUCTION.md
//   PUBLIC_URL          adresse publique https du site (obligatoire avec FlexPay)
//   BACKUP_DIR          dossier des sauvegardes (défaut DATA_DIR/sauvegardes) — fréquence et durée : Administration → Sauvegardes
//   TNB_DATA_KEY        clé de chiffrement des données (64 caractères : openssl rand -hex 32) — chiffre la clé de
//                       signature des billets, les secrets 2FA et les sauvegardes. À GARDER EN LIEU SÛR, à part :
//                       sans elle, les sauvegardes chiffrées sont irrécupérables. Obligatoire avec APP_ENV=production.
//   REQUIRE_2FA=true    double authentification obligatoire pour les administrateurs et organisateurs
//   BACKUP_MIRROR_DIR   second dossier (autre disque, partage réseau) où chaque sauvegarde est aussi copiée
//
// Commandes de secours (sur le serveur, avec la même configuration, SERVEUR ARRÊTÉ puis redémarré ensuite :
// le serveur en marche garde les données en mémoire et écraserait la modification) :
//   node server/index.mjs --reset-2fa <identifiant>       désactive la double authentification (téléphone perdu)
//   node server/index.mjs --reset-password <identifiant>  donne un mot de passe provisoire (à changer à la connexion)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createApp, randomSetupCode } from './app.mjs';
import { createPaymentProvider } from './payments.mjs';
import { createFileStore, loadFileDb, DataFileError } from './store.mjs';
import { createBackupManager } from './backups.mjs';
import { hasDataKey, hashPassword, openSecret, sealDatabaseSecrets, temporaryPassword } from './auth.mjs';

const env = process.env;
const PROD = env.NODE_ENV === 'production' || process.argv.includes('--production');
const STRICT = env.APP_ENV === 'production';
const PORT = Number(env.PORT) || 3000;
const DATA_DIR = path.resolve(env.DATA_DIR || './data');

// MySQL décrit en plusieurs variables (Synology Container Manager : un seul fichier de configuration partagé
// avec le conteneur MySQL) : MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD.
if (!env.MYSQL_URL && env.MYSQL_HOST) {
  const enc = encodeURIComponent;
  env.MYSQL_URL = `mysql://${enc(env.MYSQL_USER || 'tnb')}:${enc(env.MYSQL_PASSWORD || '')}@${env.MYSQL_HOST}:${Number(env.MYSQL_PORT) || 3306}/${enc(env.MYSQL_DATABASE || 'ticketndebiso')}`;
}

// ----- Garde-fous du mode exploitation -----
if (STRICT) {
  const problems = [];
  if (!env.SETUP_CODE || env.SETUP_CODE.length < 12 || /^CHANGEZ|remplacez/i.test(env.SETUP_CODE)) problems.push('SETUP_CODE : choisissez un code secret d\'au moins 12 caractères.');
  if (env.COOKIE_SECURE !== 'true') problems.push('COOKIE_SECURE=true est obligatoire (site en HTTPS).');
  if (!/^https:\/\//.test(env.PUBLIC_URL || '')) problems.push('PUBLIC_URL doit être l\'adresse https du site (ex. https://billets.mondomaine.cd).');
  if (!['flexpay', 'off'].includes(env.PAYMENT_PROVIDER)) problems.push('PAYMENT_PROVIDER doit valoir « flexpay » (paiement réel) ou « off » : la simulation est interdite en exploitation.');
  if (env.PAYMENT_PROVIDER === 'flexpay' && env.FLEXPAY_ENV !== 'live') problems.push('FLEXPAY_ENV=live est obligatoire en exploitation (sandbox = argent fictif).');
  if (!env.MYSQL_URL) problems.push('MYSQL_URL est obligatoire en exploitation (base MySQL).');
  // Les comptes qui voient l'argent et les données personnelles doivent avoir la double authentification.
  if (env.REQUIRE_2FA !== 'true') problems.push('REQUIRE_2FA=true est obligatoire (double authentification des administrateurs et organisateurs).');
  // En HTTPS, un proxy (Caddy, Synology, Nginx) est forcément devant le serveur : sans TRUST_PROXY, toutes les
  // requêtes semblent venir du proxy et les limites par adresse IP (anti-force brute) ne servent plus à rien.
  if (env.TRUST_PROXY !== 'true') problems.push('TRUST_PROXY=true est obligatoire (le site est servi en HTTPS derrière un proxy : Caddy, Synology, Nginx).');
  if (!env.TNB_DATA_KEY || env.TNB_DATA_KEY.trim().length < 32 || /CHANGEZ|REMPLAC/i.test(env.TNB_DATA_KEY)) problems.push('TNB_DATA_KEY : clé de chiffrement d\'au moins 32 caractères obligatoire (générez-la avec : openssl rand -hex 32, et gardez-en une copie à part).');
  if (problems.length) {
    console.error('Démarrage refusé (APP_ENV=production) :\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}

let setupCode = env.SETUP_CODE || '';
if (/^CHANGEZ/i.test(setupCode)) {
  console.error('SETUP_CODE contient encore la valeur d\'exemple : choisissez votre propre code.');
  process.exit(1);
}
// Sans SETUP_CODE, un code aléatoire est affiché dans le journal du serveur (visible seulement
// par la personne qui a accès au serveur).
if (!setupCode) setupCode = randomSetupCode();

// ----- Stockage : MySQL (production) ou fichier JSON (essais) -----
let store;
if (env.MYSQL_URL) {
  const { createMysqlStore, mysqlSslOptions } = await import('./store-mysql.mjs');
  // Première mise en service : les données de la phase de test (fichier JSON) sont importées.
  let seed = null;
  try {
    seed = loadFileDb(DATA_DIR).db; // photographie + journal de la phase de test

    store = await createMysqlStore(env.MYSQL_URL, { seed, ssl: mysqlSslOptions(env), verifyTracking: env.TNB_VERIFY_TRACKING === '1' });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
} else {
  try {
    store = createFileStore(DATA_DIR);
  } catch (e) {
    if (!(e instanceof DataFileError)) throw e;
    console.error(`Démarrage refusé : ${e.message}`);
    process.exit(1);
  }
}

// ----- Commande de secours : désactiver la double authentification d'un compte -----
const resetIdx = process.argv.indexOf('--reset-2fa');
if (resetIdx > 0) {
  const login = String(process.argv[resetIdx + 1] || '').trim().toLowerCase();
  const ok = await store.write(d => {
    const u = d.users.find(x => x.login === login);
    if (!u) return false;
    Object.assign(u, { totpSecret: undefined, totpEnabled: false, totpPending: undefined });
    d.sessions = d.sessions.filter(s => s.userId !== u.id);
    return true;
  });
  await store.flush();
  console.log(ok ? `Double authentification désactivée pour « ${login} ». Reconnectez-vous avec le mot de passe seul.` : `Compte « ${login} » introuvable.`);
  process.exit(ok ? 0 : 1);
}

// ----- Commande de secours : mot de passe oublié (seul administrateur, par exemple) -----
const pwdIdx = process.argv.indexOf('--reset-password');
if (pwdIdx > 0) {
  const login = String(process.argv[pwdIdx + 1] || '').trim().toLowerCase();
  const temp = temporaryPassword();
  const passwordHash = await hashPassword(temp);
  const ok = await store.write(d => {
    const u = d.users.find(x => x.login === login);
    if (!u) return false;
    Object.assign(u, { passwordHash, mustChangePassword: true, lockedUntil: undefined, failedAttempts: 0 });
    d.sessions = d.sessions.filter(s => s.userId !== u.id);
    d.audit.unshift({ id: `aud-${Date.now().toString(36)}`, at: new Date().toISOString(), userId: u.id, userName: 'Système', action: 'Mot de passe réinitialisé', details: `${login} (commande de secours sur le serveur)` });
    return true;
  });
  await store.flush();
  console.log(ok ? `Mot de passe provisoire de « ${login} » : ${temp}\nÀ changer à la première connexion. Les sessions ouvertes de ce compte sont fermées.` : `Compte « ${login} » introuvable.`);
  process.exit(ok ? 0 : 1);
}

// ----- Chiffrement des secrets (TNB_DATA_KEY) -----
try {
  openSecret(store.read().secret);
  for (const u of store.read().users) { openSecret(u.totpSecret); openSecret(u.totpPending); }
} catch (e) {
  console.error(`Démarrage refusé : ${e.message}\nRemettez la TNB_DATA_KEY d'origine dans la configuration du serveur.`);
  process.exit(1);
}
if (hasDataKey()) {
  const sealed = await store.write(d => sealDatabaseSecrets(d));
  if (sealed) { await store.flush?.(); console.log(`Chiffrement : ${sealed} secret(s) protégé(s) par TNB_DATA_KEY.`); }
} else {
  console.warn('⚠ TNB_DATA_KEY absente : clé de signature des billets et sauvegardes NON chiffrées (acceptable seulement en essai).');
}

let devMiddleware = null;
if (!PROD) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  devMiddleware = vite.middlewares;
}

const payment = createPaymentProvider(env);
// ----- Sauvegardes automatiques (planifiées) et manuelles -----
let backups = null;
try {
  backups = createBackupManager({
    store,
    dir: path.resolve(env.BACKUP_DIR || path.join(DATA_DIR, 'sauvegardes')),
    mirrorDir: env.BACKUP_MIRROR_DIR ? path.resolve(env.BACKUP_MIRROR_DIR) : undefined,
  });
  backups.start();
} catch (e) {
  console.error(`Module de sauvegarde désactivé : ${e.message}`);
}
const handler = createApp({
  store,
  payment,
  backups,
  require2fa: env.REQUIRE_2FA === 'true',
  setupCode,
  distDir: PROD ? path.resolve(env.DIST_DIR || 'dist') : null,
  secureCookies: env.COOKIE_SECURE === 'true',
  trustProxy: env.TRUST_PROXY === 'true',
  devMiddleware,
});

const server = http.createServer(handler);
// Protection contre les connexions lentes (attaque « slowloris ») et les requêtes interminables.
server.headersTimeout = 20_000;
server.requestTimeout = 120_000;
server.keepAliveTimeout = 10_000;
server.maxHeadersCount = 100;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Ticket Nde Biso prêt sur http://0.0.0.0:${PORT} (données : ${store.file === 'MySQL' ? 'MySQL' : store.file})${STRICT ? ' — mode EXPLOITATION' : ''}`);
  if (payment.name === 'simulation') console.warn('⚠ Vente en ligne en MODE TEST (paiements simulés, aucun argent encaissé). En production : PAYMENT_PROVIDER=flexpay ou off.');
  else console.log(`Vente en ligne : ${payment.label}${payment.configProblem ? ` — À CORRIGER : ${payment.configProblem}` : ''}`);
  if (backups) console.log(`Sauvegardes : ${backups.dir}`);
  if (store.read().users.length === 0) {
    console.log(env.SETUP_CODE ? 'Premier démarrage : créez le compte administrateur avec votre SETUP_CODE.' : `Premier démarrage : code d'installation = ${setupCode}`);
  }
});

let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => process.exit(0), 8000).unref();
    server.close();
    try { await store.flush(); } catch (e) { console.error('Enregistrement final impossible :', e.message); }
    process.exit(0);
  });
}
