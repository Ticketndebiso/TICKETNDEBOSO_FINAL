// server/store-core.mjs — cœur commun des stockages (fichier, MySQL, mémoire).
//
//   write(fn)  : fn(base) s'exécute seul (file d'attente), dans une transaction (annulée entière si fn
//                échoue), puis la promesse ne se résout qu'une fois les modifications ENREGISTRÉES (disque
//                ou MySQL). Les écritures rapprochées partagent un même enregistrement (« group commit »).
//   quiet(fn)  : mise à jour technique (activité des sessions) : transaction, enregistrée sans attendre.
//   Si l'enregistrement échoue (disque plein, MySQL arrêté…) : nouvel essai automatique, et les nouvelles
//   écritures sont REFUSÉES (503) tant que le stockage ne répond pas, au lieu d'accumuler en mémoire des
//   opérations qu'une coupure ferait perdre. Les lectures continuent ; les portiques passent hors ligne.
import { createTracker, deltaSize } from './tracking.mjs';
import { decodeDb, decodeDelta, encodeDelta } from './fieldcrypto.mjs';

/** Collections : clé et sens d'ajout (front = les plus récents en tête de liste). */
export const COLLECTION_KEYS = {
  users: { key: 'id', dir: 'back' },
  sessions: { key: 'tokenHash', dir: 'back' },
  events: { key: 'id', dir: 'front' },
  batches: { key: 'id', dir: 'front' },
  passes: { key: 'id', dir: 'front' },
  logs: { key: 'id', dir: 'front', deferFront: true }, // 3.10.93 : insertion en tête différée (voir tracking.mjs)
  payouts: { key: 'id', dir: 'front' },
  orders: { key: 'id', dir: 'front' },
  audit: { key: 'id', dir: 'front' },
  media: { key: 'id', dir: 'front' },
  messages: { key: 'id', dir: 'front' },
  pieces: { key: 'id', dir: 'front' }, // 3.10.93 : fiches des pièces justificatives (les fichiers chiffrés sont sur le disque)
  chats: { key: 'id', dir: 'front' }, // 3.10.93 : chat en direct avec le support
  transfers: { key: 'id', dir: 'front' }, // virements internes (commissions vers le compte des commissions)
};

export class StoreUnavailableError extends Error {
  constructor(message) { super(message); this.status = 503; }
}

/** Délai d'attente d'un enregistrement avant de répondre « en attente » au poste. */
const DURABLE_TIMEOUT_MS = 15_000;

/**
 * Applique un lot de modifications (journal, contrôle) à une base brute. Idempotent : rejouer un lot déjà
 * appliqué ne change rien (remplacement par clé), ce qui rend le rejeu du journal sûr.
 */
export function applyDelta(db, delta, collections = COLLECTION_KEYS) {
  for (const [k, v] of Object.entries(delta.meta || {})) db[k] = v;
  for (const [name, recs] of Object.entries(delta.rebuild || {})) db[name] = recs;
  for (const [name, keys] of Object.entries(delta.removed || {})) {
    if (!keys.length) continue;
    const key = collections[name].key;
    const drop = new Set(keys.map(String));
    db[name] = (db[name] || []).filter(r => !drop.has(String(r[key])));
  }
  for (const part of ['changed', 'added']) {
    for (const [name, recs] of Object.entries(delta[part] || {})) {
      if (!recs.length) continue;
      const { key, dir } = collections[name];
      const arr = db[name] || (db[name] = []);
      const at = new Map();
      for (let i = 0; i < arr.length; i++) at.set(String(arr[i][key]), i);
      const fresh = [];
      for (const r of recs) {
        const i = at.get(String(r[key]));
        if (i !== undefined) arr[i] = r; else fresh.push(r);
      }
      // concat plutôt que unshift(...x) / push(...x) : au-delà d'environ 100 000 éléments, l'étalement dépasse la pile d'appels.
      if (fresh.length) db[name] = dir === 'front' ? fresh.concat(arr) : arr.concat(fresh);
    }
  }
  return db;
}

/** Empreinte de chaque élément de la base (contrôle du suivi, tests). */
function fingerprint(db, collections) {
  const meta = new Map();
  const rows = {};
  for (const [k, v] of Object.entries(db)) {
    if (collections[k]) {
      const m = new Map();
      for (const r of v || []) m.set(String(r[collections[k].key]), JSON.stringify(r));
      rows[k] = m;
    } else meta.set(k, JSON.stringify(v));
  }
  return { meta, rows };
}

/**
 * @param db       base brute (modifiée sur place)
 * @param persist  (delta) => void | Promise<void> : enregistre un lot ; lève une erreur en cas d'échec
 */
export function createStoreCore(db, { persist, collections = COLLECTION_KEYS, verify = false, label = 'stockage', log = console, empty = () => ({}) } = {}) {
  let queue = Promise.resolve();
  let waiters = [];
  let flushing = false;
  let retryTimer = null;
  let failures = 0;
  let lastError = null;
  let stats = { batches: 0, rows: 0 };
  const tracker = createTracker(db, collections, { onDirty: () => schedule() });
  // Contrôle (tests) : la copie reconstruite à partir des seuls lots enregistrés doit être identique à la base.
  let shadow = verify ? JSON.parse(JSON.stringify(db)) : null;

  function schedule() {
    if (flushing || retryTimer) return;
    flushing = true;
    setImmediate(flushLoop);
  }
  async function flushLoop() {
    try {
      while (tracker.hasDirty()) {
        const batch = waiters;
        waiters = [];
        const delta = tracker.take();
        // Sérialisé tout de suite : les modifications suivantes iront dans le lot suivant.
        const frozen = JSON.parse(JSON.stringify(delta));
        // Données personnelles et coordonnées de paiement chiffrées avant d'être écrites (fieldcrypto.mjs).
        const stored = encodeDelta(frozen);
        try {
          await persist(stored);
        } catch (e) {
          tracker.restore(delta);
          waiters = batch.concat(waiters);
          failures++;
          lastError = e;
          const delay = Math.min(10_000, 1000 * failures);
          log.error?.(`Enregistrement (${label}) impossible : ${e.code || e.message} — nouvel essai dans ${delay / 1000} s ; écritures suspendues.`);
          // Minuteur actif (non « unref ») : des données attendent d'être enregistrées, le processus reste en vie.
          retryTimer = setTimeout(() => { retryTimer = null; schedule(); }, delay);
          return;
        }
        if (failures) log.log?.(`Enregistrement (${label}) rétabli.`);
        failures = 0;
        lastError = null;
        stats.batches++; stats.rows += deltaSize(frozen);
        if (process.env.TNB_DEBUG) console.error("LOT", JSON.stringify({ m: Object.keys(frozen.meta), r: Object.keys(frozen.rebuild), a: Object.fromEntries(Object.entries(frozen.added).map(([k, v]) => [k, v.length])), c: Object.fromEntries(Object.entries(frozen.changed).map(([k, v]) => [k, v.length])), d: frozen.removed }));
        // Contrôle sur ce qui a VRAIMENT été écrit (relu et déchiffré).
        if (shadow) check(stored === frozen ? frozen : decodeDelta(JSON.parse(JSON.stringify(stored))), !tracker.hasDirty());
        for (const w of batch) w.resolve();
      }
      const rest = waiters; waiters = [];
      for (const w of rest) w.resolve();
    } finally {
      flushing = false;
      if (tracker.hasDirty() && !retryTimer) schedule();
    }
  }
  function check(delta, compare = true) {
    applyDelta(shadow, JSON.parse(JSON.stringify(delta)), collections);
    // 3.10.93 : l'enregistrement attend le disque sans bloquer la boucle : des modifications plus récentes sont déjà en
    // mémoire et partiront au lot suivant. La comparaison se fait donc quand plus rien n'attend (fin de la boucle d'enregistrement).
    if (!compare) return;
    const a = fingerprint(db, collections);
    const b = fingerprint(shadow, collections);
    const diffs = [];
    for (const [k, v] of a.meta) if (b.meta.get(k) !== v) diffs.push(`valeur « ${k} »`);
    for (const k of b.meta.keys()) if (!a.meta.has(k)) diffs.push(`valeur « ${k} » (supprimée)`);
    for (const [name, m] of Object.entries(a.rows)) {
      const o = b.rows[name] || new Map();
      for (const [id, j] of m) if (o.get(id) !== j) { diffs.push(`${name} ${id}`); if (diffs.length === 1) console.error('  en mémoire :', j.slice(0, 300), '\n  enregistré :', String(o.get(id)).slice(0, 300)); }
      for (const id of o.keys()) if (!m.has(id)) diffs.push(`${name} ${id} (supprimé)`);
      // Ordre des listes : identique (le journal doit reconstruire la même base).
      if (!diffs.length && JSON.stringify([...m.keys()]) !== JSON.stringify([...o.keys()])) diffs.push(`ordre de ${name}`);
    }
    if (diffs.length) {
      console.error(`MODIFICATION NON ENREGISTRÉE (suivi incomplet) : ${diffs.slice(0, 10).join(', ')}`);
      process.exit(97);
    }
  }
  function durable() {
    return new Promise((resolve, reject) => {
      const w = { resolve: () => { clearTimeout(w.t); resolve(); }, reject };
      w.t = setTimeout(() => {
        reject(new StoreUnavailableError('Enregistrement en attente : la base de données ne répond pas. L\'opération sera enregistrée dès son retour ; vérifiez avant de la refaire.'));
      }, DURABLE_TIMEOUT_MS);
      w.t.unref?.();
      waiters.push(w);
      schedule();
    });
  }
  function refuseIfDown() {
    if (failures > 0) throw new StoreUnavailableError('Enregistrement momentanément impossible (base de données indisponible) : réessayez dans quelques instants. Les portiques passent en mode hors ligne.');
  }
  function transaction(fn, bump) {
    tracker.begin();
    let result;
    try {
      result = fn(tracker.root);
      if (result && typeof result.then === 'function') throw new Error('store.write : la fonction doit être synchrone.');
      if (bump) tracker.root.version = (db.version || 0) + 1;
    } catch (e) {
      tracker.rollback();
      throw e;
    }
    tracker.commit();
    return result;
  }

  return {
    /** Lecture (pas de copie : ne pas modifier l'objet renvoyé hors de `write`). */
    read: () => db,
    /** Modification durable : résolue une fois enregistrée. */
    write(fn, opts) {
      const run = queue.then(() => { refuseIfDown(); return transaction(fn, true); });
      queue = run.catch(() => {});
      // 3.10.93 : { early: true } (option TNB_SCAN_DURABILITY=fast, réservée aux scans) — réponse dès que la modification est en
      // mémoire (source de vérité) ; l'enregistrement part aussitôt, par lots, derrière. Contrepartie : si le PROCESSUS est tué
      // dans la fenêtre d'un lot (≈ 1 ms sur fichier, quelques ms sur MySQL), l'entrée confirmée est perdue (le billet redevient
      // valable une fois). Arrêt normal : tout est enregistré avant de quitter. Stockage en panne : la modification reste en
      // mémoire et repart au retour (écritures suivantes refusées en 503). Par défaut : pas d'option, réponse après enregistrement.
      if (opts?.early) return run.then(result => { schedule(); return result; });
      return run.then(result => durable().then(() => result));
    },
    /** Mise à jour technique : enregistrée sans attendre (ignorée si le stockage est indisponible). */
    quiet(fn) {
      const run = queue.then(() => { if (failures === 0) transaction(fn, false); });
      queue = run.catch(() => {});
      return run;
    },
    /** Remplacement complet (restauration d'une sauvegarde). */
    replace(next) {
      decodeDb(next); // une photographie brute (champs chiffrés) est acceptée
      return this.write(d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, empty(), next); });
    },
    /** Attend que tout ce qui est en mémoire soit enregistré. */
    async drain() {
      await queue;
      if (tracker.hasDirty() || flushing || waiters.length) await durable();
    },
    /** Tout réécrire au prochain enregistrement (import, première mise en service). */
    markAll() { tracker.markAll(); schedule(); },
    /** État du stockage (pour /api/health). */
    healthy: () => failures === 0,
    status: () => ({ healthy: failures === 0, failures, lastError: lastError ? String(lastError.code || lastError.message) : null, ...stats }),
  };
}
