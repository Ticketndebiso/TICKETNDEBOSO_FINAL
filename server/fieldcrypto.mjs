// server/fieldcrypto.mjs — chiffrement AU REPOS des données personnelles et des coordonnées de paiement.
//
// En mémoire, le serveur travaille en clair (recherches, calculs, affichage). À l'ENREGISTREMENT (journal,
// photographie kolapass.json, lignes MySQL), les champs sensibles ci-dessous sont chiffrés un par un
// (AES-256-GCM, clé TNB_DATA_KEY, valeur « enc1:… ») ; ils sont déchiffrés au chargement. Quelqu'un qui
// copie le disque, le NAS ou la base MySQL ne lit ni les numéros Mobile Money, ni les comptes de
// reversement, ni les noms et téléphones des acheteurs.
//
// Sans TNB_DATA_KEY (essai seulement), rien n'est chiffré et un avertissement est affiché au démarrage.
// Une base déjà existante en clair est chiffrée automatiquement au premier démarrage avec la clé.
//
// Sceaux d'intégrité : chaque commande (argent qui entre) et chaque reversement (argent qui sort) porte un
// sceau HMAC sur ses champs d'argent. Une modification faite directement dans la base (montant, compte de
// destination, quantité…) casse le sceau : le serveur refuse alors d'émettre les billets ou de marquer le
// reversement comme payé, et le signale.
import { hasDataKey, integrityTag, integrityTagsAll, openSecret, sealSecret } from './auth.mjs';

/** Champs chiffrés au repos, par collection (chemins simples « a.b »). */
export const SENSITIVE = {
  users: ['name', 'login', 'phone', 'email', 'contractAcceptedIp', 'payoutInfo.accountNumber', 'payoutInfo.accountName', 'payoutInfo.bankName', 'host.kyc.fullName', 'host.kyc.idNumber', 'host.kyc.address'],
  orders: ['userName', 'userPhone', 'payPhone', 'holderNames', 'invitees'],
  passes: ['holderName', 'holderPhone', 'invitation.guestName', 'invitation.group'],
  payouts: ['destinationAccount', 'organizerPhone'],
  events: ['organizerPhone'],
  batches: ['distributorName', 'distributorPhone'],
  logs: ['holderName'],
  audit: ['userName', 'details', 'ip'],
  messages: ['name', 'email', 'phone', 'message'],
  pieces: ['name'],
};
const PATHS = Object.fromEntries(Object.entries(SENSITIVE).map(([k, v]) => [k, v.map(p => p.split('.'))]));
const JSON_TAG = 'encj:'; // valeur non textuelle (liste de noms) : JSON chiffré

const isSealed = v => typeof v === 'string' && (v.startsWith('enc1:') || v.startsWith(JSON_TAG));
function sealValue(v) {
  if (v === undefined || v === null || v === '' || isSealed(v)) return v;
  if (typeof v === 'string') return sealSecret(v);
  return JSON_TAG + sealSecret(JSON.stringify(v));
}
function openValue(v) {
  if (typeof v !== 'string') return v;
  if (v.startsWith(JSON_TAG)) return JSON.parse(openSecret(v.slice(JSON_TAG.length)));
  return openSecret(v);
}

/** Copie d'un enregistrement avec ses champs sensibles chiffrés (l'original n'est pas modifié). */
export function encodeRecord(name, rec) {
  const paths = PATHS[name];
  if (!paths || !rec || !hasDataKey()) return rec;
  let out = rec;
  for (const p of paths) {
    let src = rec;
    for (let i = 0; i < p.length - 1 && src; i++) src = src[p[i]];
    const leaf = p[p.length - 1];
    if (!src || typeof src !== 'object' || src[leaf] === undefined) continue;
    const sealed = sealValue(src[leaf]);
    if (sealed === src[leaf]) continue;
    if (out === rec) out = { ...rec };
    // Copie le long du chemin (objets imbriqués) avant d'y écrire.
    let dst = out;
    for (let i = 0; i < p.length - 1; i++) { dst[p[i]] = { ...dst[p[i]] }; dst = dst[p[i]]; }
    dst[leaf] = sealed;
  }
  return out;
}

/** Déchiffre sur place les champs sensibles d'un enregistrement ; renvoie le nombre de champs trouvés EN CLAIR. */
export function decodeRecord(name, rec) {
  const paths = PATHS[name];
  if (!paths || !rec) return 0;
  let plain = 0;
  for (const p of paths) {
    let obj = rec;
    for (let i = 0; i < p.length - 1 && obj; i++) obj = obj[p[i]];
    const leaf = p[p.length - 1];
    if (!obj || typeof obj !== 'object') continue;
    const v = obj[leaf];
    if (v === undefined || v === null || v === '') continue;
    if (isSealed(v)) obj[leaf] = openValue(v); else plain++;
  }
  return plain;
}

/** Lot de modifications prêt à enregistrer (journal, MySQL) : copie avec champs sensibles chiffrés. */
export function encodeDelta(delta) {
  if (!hasDataKey()) return delta;
  const out = { ...delta };
  for (const part of ['added', 'changed', 'rebuild']) {
    if (!delta[part]) continue;
    out[part] = {};
    for (const [name, recs] of Object.entries(delta[part])) out[part][name] = PATHS[name] ? recs.map(r => encodeRecord(name, r)) : recs;
  }
  return out;
}
/** Lot relu (contrôle) : déchiffré sur place. */
export function decodeDelta(delta) {
  for (const part of ['added', 'changed', 'rebuild']) for (const [name, recs] of Object.entries(delta[part] || {})) for (const r of recs) decodeRecord(name, r);
  return delta;
}

/** Base complète prête à écrire (photographie) : copie superficielle, seules les collections sensibles copiées. */
export function encodeDb(db) {
  if (!hasDataKey()) return db;
  const out = { ...db };
  for (const name of Object.keys(PATHS)) if (Array.isArray(db[name])) out[name] = db[name].map(r => encodeRecord(name, r));
  return out;
}
/** Base chargée : déchiffrée sur place. Renvoie le nombre de champs sensibles trouvés en clair (à migrer). */
export function decodeDb(db) {
  let plain = 0;
  if (!db) return 0;
  for (const name of Object.keys(PATHS)) for (const r of db[name] || []) plain += decodeRecord(name, r);
  return plain;
}

// ---------------------------------------------------------------------------
// Sceaux d'intégrité de l'argent qui entre et qui sort
// ---------------------------------------------------------------------------
const SEALED_FIELDS = {
  orders: ['id', 'userId', 'eventId', 'tierName', 'quantity', 'unitPriceUSD', 'totalUSD', 'currency', 'amount', 'method', 'createdAt'],
  payouts: ['id', 'eventId', 'amountUSD', 'paymentRail', 'destinationAccount', 'requestedAt'],
  transfers: ['id', 'kind', 'amountUSD', 'reference', 'fromAccount', 'toAccount', 'at'],
};
const canonical = (name, rec) => `${name}|${JSON.stringify(SEALED_FIELDS[name].map(k => rec[k] ?? null))}`;

/** Pose (ou renouvelle) le sceau d'un enregistrement. Sans clé : rien. */
export function sealRecord(name, rec) {
  const tag = integrityTag(canonical(name, rec));
  if (tag) rec.seal = tag;
  return rec;
}
/** true si le sceau est présent et exact ; sans clé de chiffrement : toujours true (pas de contrôle possible). */
export function checkSeal(name, rec) {
  // Sans clé : accepté hors exploitation seulement ; en exploitation, un sceau invérifiable est refusé.
  if (!hasDataKey()) return process.env.APP_ENV !== 'production' && process.env.NODE_ENV !== 'production';
  return typeof rec.seal === 'string' && rec.seal === integrityTag(canonical(name, rec));
}
/**
 * Mise en service des sceaux (premier démarrage avec la clé, ou base restaurée sans sceaux) : scelle les
 * commandes et reversements existants. Ne fait RIEN dès qu'un seul enregistrement est déjà scellé : la base
 * est alors sous contrôle, et un sceau manquant signale une modification (il n'est jamais reposé en silence).
 */
export function sealMissing(db) {
  if (!hasDataKey()) return 0;
  for (const name of Object.keys(SEALED_FIELDS)) if ((db[name] || []).some(r => r.seal)) return 0;
  // 2.9.0 : jamais de sceau posé sur de l'argent encore en mouvement (demande de reversement ouverte, commande
  // en attente) : effacer tous les sceaux puis redémarrer ne doit pas « blanchir » une demande falsifiée.
  const open = { payouts: r => ['pending', 'ceo_approved', 'commercial_approved', 'admin_approved'].includes(r.status), orders: r => r.status === 'pending' };
  let n = 0;
  for (const name of Object.keys(SEALED_FIELDS)) for (const r of db[name] || []) if (!r.seal && !open[name]?.(r)) { sealRecord(name, r); n++; }
  return n;
}

/**
 * Rotation de TNB_DATA_KEY : les sceaux posés avec une ANCIENNE clé sont renouvelés avec la clé courante. Un sceau qui ne
 * correspond à aucune clé connue (enregistrement modifié dans la base) n'est jamais renouvelé : il reste invalide.
 * Renvoie { resealed, invalid }.
 */
export function rekeySeals(db) {
  let resealed = 0, invalid = 0;
  if (!hasDataKey()) return { resealed, invalid };
  for (const name of Object.keys(SEALED_FIELDS)) {
    for (const r of db[name] || []) {
      if (!r.seal) continue;
      const text = canonical(name, r);
      const now = integrityTag(text);
      if (r.seal === now) continue;
      if (integrityTagsAll(text).includes(r.seal)) { r.seal = now; resealed++; } else invalid++;
    }
  }
  return { resealed, invalid };
}
