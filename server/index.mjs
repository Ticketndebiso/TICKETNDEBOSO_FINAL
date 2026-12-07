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
//   TRUST_PROXY=true    si un reverse proxy (Caddy, Synology, Nginx, Apache) est devant le serveur
//   HOST=127.0.0.1      écoute seulement sur la machine (proxy sur la même machine : XAMPP, systemd)
//   PAYMENT_PROVIDER    simulation (défaut) | flexpay | off — voir server/payments.mjs et docs/PRODUCTION.md
//   PUBLIC_URL          adresse publique https du site (obligatoire avec FlexPay)
//   BACKUP_DIR          dossier des sauvegardes (défaut DATA_DIR/sauvegardes) — fréquence et durée : Administration → Sauvegardes
//   TNB_DATA_KEY        clé de chiffrement des données (64 caractères : openssl rand -hex 32) — chiffre la clé de
//                       signature des billets, les secrets 2FA et les sauvegardes. À GARDER EN LIEU SÛR, à part :
//                       sans elle, les sauvegardes chiffrées sont irrécupérables. Obligatoire avec APP_ENV=production.
//   REQUIRE_2FA=true    double authentification obligatoire pour les administrateurs et organisateurs
//   VERIFICATION        on | console | off — vérification des comptes inscrits en ligne (voir server/notify.mjs :
//                       SMS_PROVIDER, AT_*, SMS_WEBHOOK_*, SMTP_*, MAIL_FROM). Défaut : on en exploitation, console sinon.
//   BACKUP_MIRROR_DIR   second dossier (autre disque, partage réseau) où chaque sauvegarde est aussi copiée
//
// Commandes de secours (sur le serveur, avec la même configuration). Stockage fichier : SERVEUR ARRÊTÉ (le serveur
// en marche écraserait la modification). MySQL : à lancer dans le conteneur EN MARCHE ; la demande est enregistrée
// dans DATA_DIR/secours et appliquée au redémarrage suivant du serveur :
//   node server/index.mjs --reset-2fa <identifiant>       désactive la double authentification (téléphone perdu)
//   node server/index.mjs --reset-password <identifiant>  donne un mot de passe provisoire (à changer à la connexion)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createApp, randomSetupCode } from './app.mjs';
import { appendAudit } from './audit.mjs';
import { createPaymentProvider } from './payments.mjs';
import { createNotifier } from './notify.mjs';
import { createFileStore, loadFileDb, DataFileError } from './store.mjs';
import { createBackupManager } from './backups.mjs';
import { hasDataKey, hashPassword, openSecret, previousKeyCount, sealDatabaseSecrets, temporaryPassword } from './auth.mjs';
import { runRotation } from './rotation.mjs';
import { captchaFromEnv } from './captcha.mjs';
import { sealMissing } from './fieldcrypto.mjs';
import { fixCancelledSold, migrateMobileMoney, stampSoldByAdmin } from './kolapass.mjs';
import { TEAM_LABEL, TEAM_ROLES, isTeamMemberActive, teamComplete } from './kolapass.mjs';
import { createPartners } from './partners.mjs';

const env = process.env;
const PROD = env.NODE_ENV === 'production' || process.argv.includes('--production');
const STRICT = env.APP_ENV === 'production';
const PORT = Number(env.PORT) || 3000;
// Adresse d'écoute : 0.0.0.0 (défaut, Docker et réseau local) ou 127.0.0.1 quand un proxy sur la même machine
// (Apache de XAMPP, Nginx, service systemd) publie le site : personne ne peut alors joindre le port 3000 en
// direct, ni se faire passer pour le proxy (en-tête X-Forwarded-For).
const HOST = /^[0-9a-fA-F.:]+$/.test(env.HOST || '') ? env.HOST : '0.0.0.0';
const DATA_DIR = path.resolve(env.DATA_DIR || './data');

// ----- Réglages de sécurité : SÛRS PAR DÉFAUT (3.10.93) -----
// Avant : COOKIE_SECURE, TRUST_PROXY et REQUIRE_2FA devaient être posés à la main, sinon le site restait protégé a minima.
// Maintenant, en exploitation (NODE_ENV=production, comme dans l'image Docker et sur Railway) :
//   - la double authentification est obligatoire pour l'administration, l'équipe de validation et les organisateurs (REQUIRE_2FA=false pour l'éviter) ;
//   - le cookie de session est « Secure » dès que la requête arrive en HTTPS (toujours, si PUBLIC_URL est en https) ;
//   - le proxy est reconnu automatiquement sur Railway ou dès que PUBLIC_URL est en https (TRUST_PROXY=false pour l'éviter).
// Une valeur « true » ou « false » écrite explicitement l'emporte toujours.
const flag = (name, dflt) => (env[name] === 'true' ? true : env[name] === 'false' ? false : dflt);
const onRailway = !!(env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.RAILWAY_PUBLIC_DOMAIN || env.RAILWAY_SERVICE_ID);
const httpsSite = /^https:\/\//.test(env.PUBLIC_URL || '');
const REQUIRE_2FA = flag('REQUIRE_2FA', PROD);
const COOKIE_SECURE = flag('COOKIE_SECURE', PROD && httpsSite);
const TRUST_PROXY = flag('TRUST_PROXY', onRailway || (PROD && httpsSite));
// Nombre de proxys de confiance devant le serveur (Railway seul : 1 ; Cloudflare devant Railway : 2).
const TRUST_PROXY_HOPS = Math.min(5, Math.max(1, Number.parseInt(env.TRUST_PROXY_HOPS, 10) || 1));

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
  if (!COOKIE_SECURE) problems.push('Le cookie de session doit être « Secure » : PUBLIC_URL en https (ou COOKIE_SECURE=true), et jamais COOKIE_SECURE=false.');
  if (!/^https:\/\//.test(env.PUBLIC_URL || '')) problems.push('PUBLIC_URL doit être l\'adresse https du site (ex. https://billets.mondomaine.cd).');
  if (!['flexpay', 'off'].includes(env.PAYMENT_PROVIDER)) problems.push('PAYMENT_PROVIDER doit valoir « flexpay » (paiement réel) ou « off » : la simulation est interdite en exploitation.');
  if (env.PAYMENT_PROVIDER === 'flexpay' && env.FLEXPAY_ENV !== 'live') problems.push('FLEXPAY_ENV=live est obligatoire en exploitation (sandbox = argent fictif).');
  if (!env.MYSQL_URL) problems.push('MYSQL_URL est obligatoire en exploitation (base MySQL).');
  // Les comptes qui voient l'argent et les données personnelles doivent avoir la double authentification.
  if (!REQUIRE_2FA) problems.push('REQUIRE_2FA=true est obligatoire (double authentification des administrateurs et organisateurs) : retirez REQUIRE_2FA=false.');
  // En HTTPS, un proxy (Caddy, Synology, Nginx) est forcément devant le serveur : sans TRUST_PROXY, toutes les
  // requêtes semblent venir du proxy et les limites par adresse IP (anti-force brute) ne servent plus à rien.
  if (!TRUST_PROXY) problems.push('TRUST_PROXY=true est obligatoire (le site est servi en HTTPS derrière un proxy : Caddy, Synology, Nginx) ; une PUBLIC_URL en https l\'active d\'elle-même : retirez TRUST_PROXY=false.');
  if (!env.TNB_DATA_KEY || env.TNB_DATA_KEY.trim().length < 32 || /CHANGEZ|REMPLAC/i.test(env.TNB_DATA_KEY)) problems.push('TNB_DATA_KEY : clé de chiffrement d\'au moins 32 caractères obligatoire (générez-la avec : openssl rand -hex 32, et gardez-en une copie à part).');
  // Vérification des comptes inscrits en ligne : SMS et e-mail configurés (ou VERIFICATION=off, explicitement).
  problems.push(...createNotifier(env, { strict: true }).problems);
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

// ----- Commande de secours avec MySQL : demande enregistrée, appliquée au redémarrage du serveur -----
if (env.MYSQL_URL && (process.argv.includes('--reset-2fa') || process.argv.includes('--reset-password'))) {
  const action = process.argv.includes('--reset-2fa') ? 'reset-2fa' : 'reset-password';
  const login = String(process.argv[process.argv.indexOf(`--${action}`) + 1] || '').trim().toLowerCase();
  if (!/^[a-z0-9._@+-]{3,80}$/.test(login)) { console.error('Indiquez l\'identifiant du compte : --' + action + ' IDENTIFIANT'); process.exit(1); }
  const temp = action === 'reset-password' ? temporaryPassword() : null;
  const dir = path.join(DATA_DIR, 'secours');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `${Date.now()}-${action}.json`);
  fs.writeFileSync(file, JSON.stringify({ action, login, passwordHash: temp ? await hashPassword(temp) : undefined, at: new Date().toISOString() }), { mode: 0o600 });
  console.log(`Demande enregistrée (${action} pour « ${login} »).\nRedémarrez maintenant le serveur (Container Manager : ticketndebiso-app → Action → Redémarrer) : elle sera appliquée au démarrage.`
    + (temp ? `\nMot de passe provisoire, valable après le redémarrage : ${temp}\nÀ changer à la première connexion.` : ''));
  process.exit(0);
}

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

// ----- Commandes de secours : double authentification perdue, mot de passe oublié -----
// Fichier : appliquées directement (serveur arrêté). MySQL : le serveur en marche tient la base (verrou) ;
// la commande enregistre donc une DEMANDE dans DATA_DIR/secours, appliquée au prochain démarrage du serveur.
function applyRescue(d, req) {
  const u = d.users.find(x => x.login === req.login);
  if (!u) return false;
  if (req.action === 'reset-2fa') {
    Object.assign(u, { totpSecret: undefined, totpEnabled: false, totpPending: undefined });
  } else {
    Object.assign(u, { passwordHash: req.passwordHash, mustChangePassword: true, lockedUntil: undefined, failedAttempts: 0 });
  }
  d.sessions = d.sessions.filter(s => s.userId !== u.id);
  appendAudit(d, { id: u.id, name: 'Système', role: 'system' }, req.action === 'reset-2fa' ? 'Double authentification réinitialisée' : 'Mot de passe réinitialisé', `${req.login} (commande de secours sur le serveur)`);
  return true;
}
const rescueDir = path.join(DATA_DIR, 'secours');
// Demandes enregistrées pendant que le serveur tournait : appliquées maintenant, avant l'ouverture du site.
if (fs.existsSync(rescueDir)) {
  for (const f of fs.readdirSync(rescueDir).filter(x => x.endsWith('.json')).sort()) {
    const file = path.join(rescueDir, f);
    try {
      const req = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!['reset-2fa', 'reset-password'].includes(req.action) || typeof req.login !== 'string' || (req.action === 'reset-password' && typeof req.passwordHash !== 'string')) throw new Error('demande invalide');
      const ok = await store.write(d => applyRescue(d, req));
      console.log(ok ? `Commande de secours appliquée : ${req.action} pour « ${req.login} ».` : `Commande de secours ignorée : compte « ${req.login} » introuvable.`);
    } catch (e) {
      console.error(`Commande de secours ${f} ignorée : ${e.message}`);
    }
    fs.rmSync(file, { force: true });
  }
}
const rescueAction = process.argv.includes('--reset-2fa') ? 'reset-2fa' : process.argv.includes('--reset-password') ? 'reset-password' : null;
if (rescueAction) {
  const login = String(process.argv[process.argv.indexOf(`--${rescueAction}`) + 1] || '').trim().toLowerCase();
  const temp = rescueAction === 'reset-password' ? temporaryPassword() : null;
  const req = { action: rescueAction, login, passwordHash: temp ? await hashPassword(temp) : undefined };
  const ok = await store.write(d => applyRescue(d, req));
  await store.flush();
  if (!ok) { console.log(`Compte « ${login} » introuvable.`); process.exit(1); }
  console.log(rescueAction === 'reset-2fa'
    ? `Double authentification désactivée pour « ${login} ». Reconnectez-vous avec le mot de passe seul.`
    : `Mot de passe provisoire de « ${login} » : ${temp}\nÀ changer à la première connexion. Les sessions ouvertes de ce compte sont fermées.`);
  process.exit(0);
}

// ----- Chiffrement des secrets (TNB_DATA_KEY) -----
try {
  openSecret(store.read().secret);
  for (const u of store.read().users) { openSecret(u.totpSecret); openSecret(u.totpPending); }
} catch (e) {
  console.error(`Démarrage refusé : ${e.message}\nRemettez la TNB_DATA_KEY d'origine dans la configuration du serveur.`);
  process.exit(1);
}
// 2.10.0 : « vendu par l'administration » figé sur chaque billet ancien (un changement de rôle ne déplace plus l'argent).
{
  const stamped = await store.write(d => stampSoldByAdmin(d));
  if (stamped) console.log(`Comptabilité : ${stamped} billet(s) marqué(s) « vendu par l'administration » ou non (figé à la vente).`);
  // 2.10.2 : événements annulés en 2.10.1 : les billets annulés ne comptent plus comme places écoulées.
  const fixed = await store.write(d => fixCancelledSold(d));
  if (fixed) console.log(`Comptabilité : places écoulées recalculées pour ${fixed} événement(s) annulé(s).`);
  // 2.11.0 : nouveaux taux, Mobile Money seul (plus de compte bancaire).
  const momo = await store.write(d => migrateMobileMoney(d));
  if (momo) console.log(`2.11.0 : ${momo} réglage(s) mis à jour (taux de commission, comptes bancaires retirés).`);
}
// ----- Rotation de TNB_DATA_KEY : tout est ré-écrit avec la nouvelle clé (docs/ROTATION-CLE.md) -----
if (hasDataKey() && previousKeyCount() > 0) {
  await runRotation(store, [
    path.resolve(env.BACKUP_DIR || path.join(DATA_DIR, 'sauvegardes')),
    env.BACKUP_MIRROR_DIR ? path.resolve(env.BACKUP_MIRROR_DIR) : null,
    path.join(DATA_DIR, 'sauvegardes'),
  ]);
}
if (hasDataKey()) {
  const sealed = await store.write(d => sealDatabaseSecrets(d));
  if (sealed) { await store.flush?.(); console.log(`Chiffrement : ${sealed} secret(s) protégé(s) par TNB_DATA_KEY.`); }
  const sealedRecords = await store.write(d => sealMissing(d));
  if (sealedRecords) { await store.flush?.(); console.log(`Intégrité : ${sealedRecords} commande(s) et reversement(s) scellé(s).`); }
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
const notifier = createNotifier(env, { strict: STRICT });
// ----- Sauvegardes automatiques (planifiées) et manuelles -----
let backups = null;
try {
  backups = createBackupManager({
    store,
    dir: path.resolve(env.BACKUP_DIR || path.join(DATA_DIR, 'sauvegardes')),
    mirrorDir: env.BACKUP_MIRROR_DIR ? path.resolve(env.BACKUP_MIRROR_DIR) : undefined,
    piecesDir: path.join(DATA_DIR, 'pieces'), // pièces justificatives chiffrées : copiées avec chaque sauvegarde
  });
  backups.start();
} catch (e) {
  console.error(`Module de sauvegarde désactivé : ${e.message}`);
}
// Logos des partenaires (page d'accueil) : dossier modifiable à la main (docs/PARTENAIRES-LOGOS.md).
const PARTNERS_DIR = path.resolve(env.PARTNERS_DIR || path.join(DATA_DIR, 'partenaires'));
try {
  if (!fs.existsSync(PARTNERS_DIR)) {
    fs.mkdirSync(PARTNERS_DIR, { recursive: true });
    fs.writeFileSync(path.join(PARTNERS_DIR, 'LISEZMOI.txt'), [
      'Logos des partenaires affichés sur la page d\'accueil (section « Ils nous font confiance »).',
      '',
      '1. Copiez ici les logos : PNG, JPEG, WebP ou SVG, 1 Mo au plus, nom simple sans espace (ex. salle-lumiere.png).',
      '2. Copiez partenaires.exemple.json en partenaires.json et remplacez les exemples (nom, logo, lien https://).',
      '   Sans partenaires.json, toutes les images de ce dossier sont affichées.',
      '3. Enregistrez : le site se met à jour en 30 secondes au plus, sans redémarrage.',
      'Problèmes : Administration → (en tant qu\'administrateur) adresse /api/partners/check.',
      'Guide complet : docs/PARTENAIRES-LOGOS.md',
    ].join('\r\n'));
    fs.writeFileSync(path.join(PARTNERS_DIR, 'partenaires.exemple.json'), JSON.stringify({
      titre: 'Ils nous font confiance',
      partenaires: [
        { nom: 'Nom du partenaire 1', logo: 'partenaire-1.png', lien: 'https://www.exemple.cd' },
        { nom: 'Nom du partenaire 2', logo: 'partenaire-2.svg' },
      ],
    }, null, 2));
  }
} catch (e) { console.warn(`Dossier des partenaires ${PARTNERS_DIR} : ${e.message}`); }
const partners = createPartners(PARTNERS_DIR);
for (const pb of partners.problems()) console.warn(`⚠ Partenaires : ${pb}`);

const handler = createApp({
  store,
  partners,
  payment,
  backups,
  require2fa: REQUIRE_2FA,
  notifier,
  setupCode,
  distDir: PROD ? path.resolve(env.DIST_DIR || 'dist') : null,
  secureCookies: COOKIE_SECURE,
  trustProxy: TRUST_PROXY,
  trustProxyHops: TRUST_PROXY_HOPS,
  captcha: captchaFromEnv(env, PROD),
  limitsFile: path.join(DATA_DIR, 'limites.json'), // compteurs anti-abus conservés d'un redémarrage à l'autre
  devMiddleware,
  piecesDir: path.join(DATA_DIR, 'pieces'), // pièces justificatives chiffrées (volume de données)
});

const server = http.createServer(handler);
// Protection contre les connexions lentes (attaque « slowloris ») et les requêtes interminables.
server.headersTimeout = 66_000;
server.requestTimeout = 120_000;
// 3.10.93 : connexions gardées ouvertes plus longtemps que celles des proxys (≈ 60 s) : le téléphone n'a plus à refaire
// la connexion sécurisée (plusieurs centaines de ms sur le réseau mobile) entre deux scans. Les connexions lentes à envoyer
// leurs en-têtes restent coupées par requestTimeout (120 s) et par la limite de 20 000 connexions.
server.keepAliveTimeout = 65_000;
server.maxHeadersCount = 100;
server.maxConnections = 20_000; // au-delà, le système refuse proprement au lieu de saturer la mémoire
server.listen(PORT, HOST, 1024, () => { // 2.13.0 : file d’attente de 1 024 connexions (pic d’entrée de stade) au lieu de 511
  console.log(`Ticket Nde Biso prêt sur http://${HOST}:${PORT} (données : ${store.file === 'MySQL' ? 'MySQL' : store.file})${STRICT ? ' — mode EXPLOITATION' : ''}`);
  if (payment.name === 'simulation') console.warn('⚠ Vente en ligne en MODE TEST (paiements simulés, aucun argent encaissé). En production : PAYMENT_PROVIDER=flexpay ou off.');
  else console.log(`Vente en ligne : ${payment.label}${payment.configProblem ? ` — À CORRIGER : ${payment.configProblem}` : ''}`);
  if (backups) console.log(`Sauvegardes : ${backups.dir}`);
  console.log(`Sécurité : 2FA ${REQUIRE_2FA ? 'obligatoire' : 'facultative'} — cookie ${COOKIE_SECURE ? 'Secure' : 'Secure si HTTPS détecté'} — proxy ${TRUST_PROXY ? `reconnu (${TRUST_PROXY_HOPS} saut${TRUST_PROXY_HOPS > 1 ? 's' : ''}${onRailway ? ', Railway' : ''})` : 'NON reconnu'} — clé de données ${hasDataKey() ? 'présente' : 'ABSENTE'}${previousKeyCount() ? ` (+${previousKeyCount()} ancienne(s) : rotation)` : ''}`);
  if (PROD && !REQUIRE_2FA) console.warn('⚠ Double authentification NON obligatoire (REQUIRE_2FA=false) : à réserver aux essais.');
  if (PROD && !TRUST_PROXY) console.warn('⚠ Proxy non reconnu (TRUST_PROXY) : si le site est derrière un proxy HTTPS, les limites par adresse IP ne protègent plus.');
  if (PROD && !COOKIE_SECURE) console.warn('⚠ PUBLIC_URL n\'est pas en https : le cookie ne sera « Secure » que si la requête arrive en HTTPS (en-tête du proxy).');
  console.log(`Vérification des comptes (téléphone, e-mail des organisateurs) : ${notifier.describe}`);
  if (notifier.mode === 'off') console.warn('⚠ Vérification des comptes DÉSACTIVÉE (VERIFICATION=off) : numéros et e-mails non vérifiés.');
  for (const pb of notifier.problems) console.warn(`⚠ Vérification des comptes : ${pb}`);
  if (store.read().users.length > 0 && !teamComplete(store.read())) {
    const missing = TEAM_ROLES.filter(r => !store.read().users.some(u => u.role === r && isTeamMemberActive(u))).map(r => TEAM_LABEL[r]);
    console.warn(`⚠ Équipe de validation des reversements incomplète (manque : ${missing.join(', ')}) : aucun reversement ni nouvel organisateur possible. Administration → Comptes.`);
  }
  if (store.read().users.length === 0) {
    console.log(env.SETUP_CODE ? 'Premier démarrage : créez le compte administrateur avec votre SETUP_CODE.' : `Premier démarrage : code d'installation = ${setupCode}`);
  }
});

let stopping = false;
// 3.1.1 : une erreur imprévue (hors requête) laisserait le serveur dans un état inconnu : on enregistre ce qui est en mémoire,
// on journalise, puis on s'arrête (code 1) pour que Docker / systemd le relance proprement (restart: unless-stopped).
const crash = async (kind, e) => {
  console.error(`✖ ${kind} :`, e);
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(1), 8000).unref();
  try { await store.flush(); } catch (err) { console.error('Enregistrement final impossible :', err.message); }
  process.exit(1);
};
process.on('uncaughtException', e => { void crash('exception non rattrapée', e); });
process.on('unhandledRejection', e => { void crash('promesse rejetée non rattrapée', e); });
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => process.exit(0), 8000).unref();
    try { handler.closeStreams?.(); } catch { /* sans effet */ }
    try { handler.flushLimits?.(); } catch { /* sans effet */ }
    server.close();
    try { await handler.flushVisits?.(); } catch { /* stockage indisponible : quelques visites perdues */ }
    try { await store.flush(); } catch (e) { console.error('Enregistrement final impossible :', e.message); }
    process.exit(0);
  });
}
