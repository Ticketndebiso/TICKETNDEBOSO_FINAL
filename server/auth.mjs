// server/auth.mjs — mots de passe (PBKDF2), jetons de session, signature des billets (HMAC-SHA256).
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const pbkdf2 = promisify(crypto.pbkdf2);
// Recommandation OWASP (2023) pour PBKDF2-HMAC-SHA256 : 600 000 itérations. Les anciens hachages
// (150 000) sont recalculés automatiquement à la connexion suivante (needsRehash).
const ITERATIONS = 600_000;

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 200;

// Calculs de mots de passe (coûteux exprès) : au plus 4 en même temps, 64 en attente. Au-delà, le serveur
// répond « occupé » (503) au lieu de laisser une rafale de connexions saturer le processeur et retarder
// tout le reste (scans aux portiques, ventes).
const HASH_CONCURRENCY = 4;
const HASH_QUEUE_MAX = 64;
let hashRunning = 0;
const hashQueue = [];
export class ServerBusyError extends Error {
  constructor() { super('Serveur momentanément très sollicité : réessayez dans quelques secondes.'); this.status = 503; }
}
async function limited(fn) {
  if (hashRunning >= HASH_CONCURRENCY) {
    if (hashQueue.length >= HASH_QUEUE_MAX) throw new ServerBusyError();
    await new Promise(r => hashQueue.push(r));
  }
  hashRunning++;
  try { return await fn(); } finally {
    hashRunning--;
    hashQueue.shift()?.();
  }
}
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000; // une journée d'événement
export const SESSION_MAX_MS = 24 * 60 * 60 * 1000;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await limited(() => pbkdf2(String(password).slice(0, MAX_PASSWORD_LENGTH), salt, ITERATIONS, 32, 'sha256'));
  return `pbkdf2-sha256$${ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.startsWith('pbkdf2-sha256$')) return false;
  const [, iter, saltB64, hashB64] = stored.split('$');
  const expected = Buffer.from(hashB64, 'base64');
  // Un mot de passe plus long que permis n'a jamais pu être enregistré : la comparaison est faite quand même
  // (même durée), sur la partie autorisée, puis refusée.
  const tooLong = password.length > MAX_PASSWORD_LENGTH;
  const got = await limited(() => pbkdf2(password.slice(0, MAX_PASSWORD_LENGTH), Buffer.from(saltB64, 'base64'), Number(iter), expected.length, 'sha256'));
  if (tooLong) return false;
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

/** Le hachage stocké utilise-t-il moins d'itérations que le réglage actuel ? */
export function needsRehash(stored) {
  const iter = Number(String(stored || '').split('$')[1]);
  return !Number.isFinite(iter) || iter < ITERATIONS;
}

// ---------------------------------------------------------------------------
// Clé de chiffrement des données (TNB_DATA_KEY) : protège la clé de signature des billets, les secrets
// de double authentification et les sauvegardes. Sans elle, une copie volée de la base ou d'une
// sauvegarde ne permet ni de fabriquer des billets, ni de générer les codes 2FA, ni de lire les données.
// ---------------------------------------------------------------------------
let DATA_KEY = null;
let OLD_KEYS = [];
const deriveKey = raw => {
  const k = String(raw ?? '').trim(); // espace ou retour chariot parasite d'un fichier .env ignoré
  return k ? crypto.createHash('sha256').update(k).digest() : null;
};
/**
 * Définit la clé courante et, pour une ROTATION, les anciennes clés (TNB_DATA_KEY_PREVIOUS, séparées par des virgules) :
 * tout se déchiffre avec la clé courante puis les anciennes ; tout s'écrit avec la clé courante seule. Au démarrage, le
 * serveur ré-écrit alors les données avec la clé courante (server/rotation.mjs) ; l'ancienne clé peut ensuite être retirée.
 */
export function setDataKey(raw, previous = []) {
  DATA_KEY = deriveKey(raw);
  const list = Array.isArray(previous) ? previous : String(previous ?? '').split(/[,;\s]+/);
  OLD_KEYS = [];
  for (const r of list) {
    const k = deriveKey(r);
    if (k && !(DATA_KEY && k.equals(DATA_KEY)) && !OLD_KEYS.some(o => o.equals(k))) OLD_KEYS.push(k);
  }
  openCache.clear();
}
/** Nombre d'anciennes clés encore acceptées pour la lecture (rotation en cours). */
export const previousKeyCount = () => OLD_KEYS.length;
const keyring = () => (DATA_KEY ? [DATA_KEY, ...OLD_KEYS] : []);
export const hasDataKey = () => DATA_KEY !== null;
/**
 * Sceau d'intégrité (HMAC-SHA256, clé dérivée de TNB_DATA_KEY, distincte de la clé de chiffrement) : prouve
 * qu'un enregistrement d'argent n'a pas été modifié directement dans la base. Sans clé : null (pas de sceau).
 */
const integrityKeys = new WeakMap();
const integrityKeyOf = base => {
  let k = integrityKeys.get(base);
  if (!k) { k = Buffer.from(crypto.hkdfSync('sha256', base, Buffer.alloc(0), 'tnb-integrite-v1', 32)); integrityKeys.set(base, k); }
  return k;
};
const macWith = (base, text) => crypto.createHmac('sha256', integrityKeyOf(base)).update(text).digest('base64url');
export function integrityTag(text) {
  if (!DATA_KEY) return null;
  return macWith(DATA_KEY, text);
}
/** Sceaux du même texte avec la clé courante PUIS les anciennes (rotation) : sert à reconnaître un sceau posé avant la rotation. */
export const integrityTagsAll = text => keyring().map(k => macWith(k, text));
const openCache = new Map();

/** Chiffre une valeur courte (AES-256-GCM) : « enc1:… ». Sans clé, la valeur est laissée telle quelle. */
export function sealSecret(value) {
  if (!DATA_KEY || value === undefined || value === null || String(value).startsWith('enc1:')) return value;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', DATA_KEY, iv);
  const ct = Buffer.concat([c.update(String(value), 'utf8'), c.final()]);
  return `enc1:${Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url')}`;
}
function openWith(key, value) {
  const raw = Buffer.from(value.slice(5), 'base64url');
  const d = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}
/** Déchiffre une valeur « enc1:… » (les valeurs en clair sont rendues telles quelles). Clé courante, puis anciennes (rotation). */
export function openSecret(value) {
  if (typeof value !== 'string' || !value.startsWith('enc1:')) return value;
  const hit = openCache.get(value);
  if (hit !== undefined) return hit;
  if (!DATA_KEY) throw new Error('Donnée chiffrée : la variable TNB_DATA_KEY est absente.');
  for (const key of keyring()) {
    try {
      const out = openWith(key, value);
      if (openCache.size > 1000) openCache.clear();
      openCache.set(value, out);
      return out;
    } catch { /* essai suivant */ }
  }
  throw new Error('Donnée chiffrée illisible : TNB_DATA_KEY ne correspond pas à la clé utilisée.');
}
/** true si la valeur « enc1:… » n'est lisible qu'avec une ANCIENNE clé (à ré-écrire avec la clé courante). */
export function needsRekey(value) {
  if (!DATA_KEY || typeof value !== 'string' || !value.startsWith('enc1:')) return false;
  try { openWith(DATA_KEY, value); return false; } catch { return true; }
}
/**
 * Chiffre en place les secrets restés en clair (clé de signature des billets, secrets 2FA).
 * Renvoie le nombre de valeurs chiffrées (0 sans TNB_DATA_KEY).
 */
export function sealDatabaseSecrets(d) {
  if (!DATA_KEY || !d) return 0;
  let n = 0;
  if (d.secret && !String(d.secret).startsWith('enc1:')) { d.secret = sealSecret(d.secret); n++; }
  for (const u of d.users || []) {
    for (const k of ['totpSecret', 'totpPending']) {
      if (u[k] && !String(u[k]).startsWith('enc1:')) { u[k] = sealSecret(u[k]); n++; }
    }
  }
  return n;
}
const FILE_MAGIC = Buffer.from('TNBENC1\n');
/** Chiffre un fichier entier (sauvegardes). */
export function encryptBuffer(buf) {
  if (!DATA_KEY) throw new Error('TNB_DATA_KEY absente.');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', DATA_KEY, iv);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([FILE_MAGIC, iv, c.getAuthTag(), ct]);
}
export const isEncryptedBuffer = buf => Buffer.isBuffer(buf) && buf.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC);
function decryptBufferWith(key, buf) {
  const o = FILE_MAGIC.length;
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(o, o + 12));
  d.setAuthTag(buf.subarray(o + 12, o + 28));
  return Buffer.concat([d.update(buf.subarray(o + 28)), d.final()]);
}
export function decryptBuffer(buf) {
  if (!isEncryptedBuffer(buf)) return buf;
  if (!DATA_KEY) throw new Error('Fichier chiffré : la variable TNB_DATA_KEY est absente sur ce serveur.');
  for (const key of keyring()) {
    try { return decryptBufferWith(key, buf); } catch { /* essai suivant */ }
  }
  throw new Error('Fichier chiffré avec une autre clé (TNB_DATA_KEY différente) ou endommagé.');
}
/** true si le fichier chiffré n'est lisible qu'avec une ANCIENNE clé (à ré-écrire avec la clé courante). */
export function bufferNeedsRekey(buf) {
  if (!DATA_KEY || !isEncryptedBuffer(buf)) return false;
  try { decryptBufferWith(DATA_KEY, buf); return false; } catch { return true; }
}
setDataKey(process.env.TNB_DATA_KEY || '', process.env.TNB_DATA_KEY_PREVIOUS || '');

let dummy;
/** Même durée de calcul quand l'identifiant n'existe pas (on ne révèle pas les comptes existants). */
export async function burnTime(password) {
  dummy ??= await hashPassword('kolapass-dummy-password');
  await verifyPassword(String(password ?? ''), dummy);
}

export function passwordProblem(password, login = '') {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) return 'Mot de passe trop long.';
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  const lower = password.toLowerCase();
  if (['password', 'motdepasse', '1234567890', 'azerty', 'kolapass'].some(w => lower.includes(w))) return 'Mot de passe trop courant.';
  const id = String(login).split('@')[0].toLowerCase();
  if (id.length >= 3 && lower.includes(id)) return 'Le mot de passe ne doit pas contenir votre identifiant.';
  return null;
}

/** Mot de passe provisoire lisible (remis à la personne, à changer à la 1re connexion). */
export function temporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  const digits = '23456789';
  const pick = (s, n) => Array.from(crypto.randomBytes(n), b => s[b % s.length]).join('');
  return `${pick(alphabet, 4)}-${pick(digits, 4)}-${pick(alphabet, 3)}`;
}

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Code de billet imprévisible : PRÉFIXE-XXXXXXXXXX (10 caractères, ~50 bits). */
export function randomPassCode(prefix) {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans 0/O ni 1/I
  const clean = String(prefix || 'KP').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'KP';
  return `${clean}-${Array.from(crypto.randomBytes(10), b => alphabet[b % 32]).join('')}`;
}

/** Signature HMAC-SHA256 d'un billet (code + événement + catégorie). */
export function signPass(secret, pass) {
  return crypto
    .createHmac('sha256', openSecret(secret))
    // qrRev : numéro de révision du QR (2.13.0). Régénérer le QR d'une invitation incrémente la révision : l'ancien QR
    // (copié, transféré, capturé) ne vérifie plus. Absent = révision 0 = formule d'origine (billets existants inchangés).
    .update(`${pass.passCode}|${pass.eventId}|${pass.tierName}${pass.qrRev > 0 ? `|r${pass.qrRev}` : ''}`)
    .digest('hex')
    .slice(0, 32);
}

/** Signature du LIEN de confirmation envoyé par SMS : domaine distinct de celle du QR (le lien ne permet pas de fabriquer un QR). */
export function signRsvp(secret, pass) {
  return crypto
    .createHmac('sha256', openSecret(secret))
    .update(`rsvp-link|${pass.passCode}|${pass.eventId}|${pass.qrRev || 0}`)
    .digest('hex')
    .slice(0, 32);
}
export function verifyRsvpSignature(secret, pass, signature) {
  return typeof signature === 'string' && safeEqual(signRsvp(secret, pass), signature.toLowerCase());
}

export function verifyPassSignature(secret, pass, signature) {
  return typeof signature === 'string' && safeEqual(signPass(secret, pass), signature.toLowerCase());
}

// ---------------------------------------------------------------------------
// Double authentification (TOTP, RFC 6238) : codes à 6 chiffres de Google Authenticator,
// Microsoft Authenticator, Authy… Compatible avec toutes ces applications.
// ---------------------------------------------------------------------------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function base32Decode(s) {
  let bits = '';
  for (const ch of String(s).toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += B32.indexOf(ch).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
export function totpCode(secret, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
/** Vérifie un code (±30 s de tolérance). Renvoie le compteur accepté, ou null. */
export function verifyTotp(secret, code, now = Date.now()) {
  const c = String(code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c) || !secret) return null;
  secret = openSecret(secret);
  const counter = Math.floor(now / 30_000);
  for (const d of [0, -1, 1]) if (safeEqual(totpCode(secret, counter + d), c)) return counter + d;
  return null;
}
export const otpauthUri = (secret, account, issuer) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
