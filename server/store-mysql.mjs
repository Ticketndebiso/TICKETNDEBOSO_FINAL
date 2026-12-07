// server/store-mysql.mjs — stockage des données dans MySQL 8 (production).
//
// Même fonctionnement que le fichier (voir store-core.mjs) : la base de travail est en mémoire, chaque
// modification est une transaction, et n'est confirmée qu'une fois enregistrée dans MySQL. Seules les
// lignes modifiées sont écrites (INSERT … ON DUPLICATE KEY UPDATE / DELETE), dans une transaction MySQL ;
// les modifications rapprochées partagent la même transaction.
//
// Tables : tnb_meta (réglages, clé de signature, version) et une table par collection
// (tnb_users, tnb_events, tnb_passes, tnb_orders, tnb_logs…). Chaque ligne contient l'enregistrement
// complet (colonne JSON `data`) et des colonnes indexées pour les recherches SQL (code du billet,
// événement, statut, dates…).
//
// Un seul serveur Ticket Nde Biso doit utiliser une même base (le serveur garde la base en mémoire).
import fs from 'node:fs';
import { EMPTY_DB } from './store.mjs';
import { createStoreCore } from './store-core.mjs';
import { decodeDb } from './fieldcrypto.mjs';
import { hasDataKey } from './auth.mjs';

/** Collections : sens d'insertion (front = les plus récents en tête du tableau) et colonnes indexées. */
export const COLLECTIONS = {
  users: { key: 'id', dir: 'back', cols: { login: ['VARCHAR(80)', '$.login'], role: ['VARCHAR(20)', '$.role'], phone: ['VARCHAR(40)', '$.phone'] }, unique: ['login'] },
  sessions: { key: 'tokenHash', dir: 'back', cols: { user_id: ['VARCHAR(80)', '$.userId'] } },
  events: { key: 'id', dir: 'front', cols: { code: ['VARCHAR(40)', '$.code'], title: ['VARCHAR(200)', '$.title'], event_date: ['VARCHAR(40)', '$.eventDate'], status: ['VARCHAR(20)', '$.status'] } },
  batches: { key: 'id', dir: 'front', cols: { event_id: ['VARCHAR(80)', '$.eventId'], batch_number: ['VARCHAR(40)', '$.batchNumber'] } },
  passes: { key: 'id', dir: 'front', cols: { pass_code: ['VARCHAR(40)', '$.passCode'], event_id: ['VARCHAR(80)', '$.eventId'], status: ['VARCHAR(20)', '$.status'], holder_name: ['VARCHAR(200)', '$.holderName'], order_id: ['VARCHAR(80)', '$.orderId'] } },
  logs: { key: 'id', dir: 'front', cols: { at: ['VARCHAR(40)', '$.timestamp'], pass_code: ['VARCHAR(40)', '$.passCode'], event_id: ['VARCHAR(80)', '$.eventId'], result: ['VARCHAR(30)', '$.result'] } },
  payouts: { key: 'id', dir: 'front', cols: { event_id: ['VARCHAR(80)', '$.eventId'], status: ['VARCHAR(20)', '$.status'] } },
  orders: { key: 'id', dir: 'front', cols: { reference: ['VARCHAR(40)', '$.reference'], user_id: ['VARCHAR(80)', '$.userId'], event_id: ['VARCHAR(80)', '$.eventId'], status: ['VARCHAR(20)', '$.status'], created_at: ['VARCHAR(40)', '$.createdAt'] } },
  audit: { key: 'id', dir: 'front', cols: { at: ['VARCHAR(40)', '$.at'], action: ['VARCHAR(120)', '$.action'] } },
  media: { key: 'id', dir: 'front', cols: { event_id: ['VARCHAR(80)', '$.eventId'] } },
  messages: { key: 'id', dir: 'front', cols: { at: ['VARCHAR(40)', '$.at'] } },
  pieces: { key: 'id', dir: 'front', cols: { at: ['VARCHAR(40)', '$.createdAt'] } }, // 3.10.93
  chats: { key: 'id', dir: 'front', cols: { at: ['VARCHAR(40)', '$.at'] } }, // 3.10.93 : chat en direct avec le support
  // Virements des commissions et dépôts des espèces (2.6.0) : absents des tables MySQL avant la 2.9.0.
  transfers: { key: 'id', dir: 'front', cols: { kind: ['VARCHAR(20)', '$.kind'], event_id: ['VARCHAR(80)', '$.eventId'], at: ['VARCHAR(40)', '$.at'] } },
};
const table = name => `tnb_${name}`;

function ddl(name) {
  const c = COLLECTIONS[name];
  const cols = Object.entries(c.cols).map(([col, [type, path]]) =>
    `\`${col}\` ${type} GENERATED ALWAYS AS (LEFT(JSON_UNQUOTE(JSON_EXTRACT(\`data\`, '${path}')), ${parseInt(type.match(/\d+/)[0], 10)})) STORED`);
  const idx = Object.keys(c.cols).map(col => (c.unique?.includes(col) ? `UNIQUE KEY \`u_${col}\` (\`${col}\`)` : `KEY \`i_${col}\` (\`${col}\`)`));
  return `CREATE TABLE IF NOT EXISTS \`${table(name)}\` (
    \`id\` VARCHAR(128) NOT NULL PRIMARY KEY,
    \`ord\` BIGINT NOT NULL,
    \`data\` JSON NOT NULL,
    ${cols.join(',\n    ')},
    KEY \`i_ord\` (\`ord\`),
    ${idx.join(',\n    ')}
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
}

const META_DDL = `CREATE TABLE IF NOT EXISTS \`tnb_meta\` (
  \`k\` VARCHAR(64) NOT NULL PRIMARY KEY,
  \`v\` JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

// mysql2 renvoie les colonnes JSON déjà décodées (MySQL) ou en texte (MariaDB) : on accepte les deux.
const parse = v => (typeof v === 'string' ? JSON.parse(v) : v);
// Les valeurs de tnb_meta sont enveloppées ({ value }) : une simple chaîne y serait ambiguë.
const unwrap = v => parse(v)?.value;

/**
 * @param pool  pool mysql2/promise (ou équivalent : query(sql, params), getConnection())
 * @param opts  { seed: base à importer si MySQL est vide (ex. ancien fichier JSON) }
 */
export async function createMysqlStoreFromPool(pool, { seed = null, log = console, verifyTracking = false, onLockLost = null } = {}) {
  // ----- Un seul serveur par base -----
  // Le serveur garde la base en mémoire : deux serveurs sur la même base s'écraseraient mutuellement.
  // Verrou MySQL exclusif (GET_LOCK), tenu par une connexion dédiée pendant toute la vie du serveur.
  const lock = await acquireServerLock(pool, log, onLockLost);
  // Taille maximale d'une requête (max_allowed_packet) : 1 Mo par défaut dans XAMPP (MariaDB), 64 Mo dans
  // MySQL 8. Les lots d'écriture sont découpés pour rester dessous ; en dessous de 16 Mo, un avertissement.
  let maxPacket = 64 * 1024 * 1024;
  try { const [[r]] = await pool.query('SELECT @@max_allowed_packet AS m'); if (Number(r?.m) > 0) maxPacket = Number(r.m); } catch { /* pool de test */ }
  const budget = Math.max(64 * 1024, Math.floor(maxPacket * 0.8) - 4096); // un lot
  const rowLimit = Math.max(64 * 1024, maxPacket - 16 * 1024);              // une seule ligne
  if (maxPacket < 16 * 1024 * 1024) {
    log.warn?.(`⚠ MySQL/MariaDB : max_allowed_packet = ${Math.round(maxPacket / 1024)} Ko. Les écritures sont découpées, mais une restauration ou de grosses photos peuvent échouer : réglez max_allowed_packet=64M (XAMPP : fichier mysql\\bin\\my.ini, section [mysqld]) puis redémarrez MySQL.`);
  }
  await pool.query(META_DDL);
  for (const name of Object.keys(COLLECTIONS)) await pool.query(ddl(name));

  // ----- Chargement -----
  const [metaRows] = await pool.query('SELECT `k`, `v` FROM `tnb_meta`');
  const empty = metaRows.length === 0;
  let db = EMPTY_DB();
  if (!empty) {
    for (const r of metaRows) db[r.k] = unwrap(r.v);
    for (const [name, c] of Object.entries(COLLECTIONS)) {
      const [rows] = await pool.query(`SELECT \`id\`, \`ord\`, \`data\` FROM \`${table(name)}\` ORDER BY \`ord\` ${c.dir === 'front' ? 'DESC' : 'ASC'}`);
      db[name] = rows.map(r => parse(r.data));
    }
    db.settings = { ...EMPTY_DB().settings, ...(db.settings || {}) };
  } else if (seed) {
    db = { ...EMPTY_DB(), ...seed };
    log.log?.(`MySQL vide : import des données existantes (${db.passes?.length || 0} billets, ${db.users?.length || 0} comptes).`);
  }

  // Plus grand numéro d'ordre de chaque table : les nouveaux enregistrements prennent les suivants.
  const maxOrd = {};
  for (const name of Object.keys(COLLECTIONS)) {
    const [[row]] = await pool.query(`SELECT COALESCE(MAX(\`ord\`), 0) AS m FROM \`${table(name)}\``);
    maxOrd[name] = Number(row.m) || 0;
  }

  // ----- Enregistrement d'un lot (seulement ce qui a changé), dans une transaction -----
  async function persist(delta) {
    const conn = await pool.getConnection();
    const ords = { ...maxOrd };
    try {
      await conn.beginTransaction();
      const meta = Object.entries(delta.meta).filter(([k, v]) => !COLLECTIONS[k] && v !== undefined && !Array.isArray(v));
      if (meta.length) await conn.query('INSERT INTO `tnb_meta` (`k`, `v`) VALUES ? ON DUPLICATE KEY UPDATE `v` = VALUES(`v`)', [meta.map(([k, v]) => [k, JSON.stringify({ value: v })])]);
      const gone = Object.keys(delta.meta).filter(k => !COLLECTIONS[k] && delta.meta[k] === undefined);
      if (gone.length) await conn.query('DELETE FROM `tnb_meta` WHERE `k` IN (?)', [gone]);
      const insert = async (name, rows, keepOrd) => {
        const sql = `INSERT INTO \`${table(name)}\` (\`id\`, \`ord\`, \`data\`) VALUES ? ON DUPLICATE KEY UPDATE ${keepOrd ? '' : '`ord` = VALUES(`ord`), '}\`data\` = VALUES(\`data\`)`;
        // Lots de 500 lignes au plus, et sous max_allowed_packet (XAMPP : 1 Mo par défaut).
        let batch = [];
        let bytes = 0;
        for (const row of rows) {
          // Taille réelle une fois échappée par mysql2 (guillemets, barres obliques, retours à la ligne).
          const size = Buffer.byteLength(row[2]) + (row[2].match(/["'\\\n\r\0\x1a]/g)?.length || 0) + row[0].length + 64;
          if (size > rowLimit) {
            throw new Error(`Enregistrement trop volumineux pour MySQL (${Math.round(size / 1024)} Ko, max_allowed_packet = ${Math.round(maxPacket / 1024)} Ko) : réglez max_allowed_packet=64M puis redémarrez MySQL.`);
          }
          if (batch.length && (batch.length >= 500 || bytes + size > budget)) { await conn.query(sql, [batch]); batch = []; bytes = 0; }
          batch.push(row); bytes += size;
        }
        if (batch.length) await conn.query(sql, [batch]);
      };
      // Collections réécrites en entier (liste remplacée : sessions filtrées, restauration…).
      for (const [name, recs] of Object.entries(delta.rebuild)) {
        const c = COLLECTIONS[name];
        await conn.query(`DELETE FROM \`${table(name)}\``);
        const n = recs.length;
        const seen = new Set();
        const rows = [];
        recs.forEach((r, i) => { const id = String(r[c.key]); if (seen.has(id)) return; seen.add(id); rows.push([id, c.dir === 'front' ? n - i : i + 1, JSON.stringify(r)]); });
        await insert(name, rows, false);
        ords[name] = n;
      }
      for (const [name, ids] of Object.entries(delta.removed)) {
        if (delta.rebuild[name]) continue;
        for (let i = 0; i < ids.length; i += 1000) await conn.query(`DELETE FROM \`${table(name)}\` WHERE \`id\` IN (?)`, [ids.slice(i, i + 1000)]);
      }
      for (const [name, recs] of Object.entries(delta.changed)) {
        if (delta.rebuild[name]) continue;
        const c = COLLECTIONS[name];
        await insert(name, recs.map(r => [String(r[c.key]), 0, JSON.stringify(r)]), true); // ordre conservé
      }
      for (const [name, recs] of Object.entries(delta.added)) {
        if (delta.rebuild[name]) continue;
        const c = COLLECTIONS[name];
        const n = recs.length;
        // front : recs[0] est le plus récent (numéro le plus grand) ; back : dans l'ordre d'ajout.
        await insert(name, recs.map((r, j) => [String(r[c.key]), c.dir === 'front' ? ords[name] + n - j : ords[name] + j + 1, JSON.stringify(r)]), false);
        ords[name] += n;
      }
      await conn.commit();
      Object.assign(maxOrd, ords);
    } catch (e) {
      await conn.rollback().catch(() => {});
      throw e;
    } finally {
      conn.release();
    }
  }

  // Champs chiffrés au repos (fieldcrypto.mjs) : déchiffrés en mémoire ; ceux encore en clair seront chiffrés.
  let plainFields = 0;
  try { plainFields = decodeDb(db); } catch (e) {
    throw new Error(`Données chiffrées illisibles dans MySQL (${e.message}) : TNB_DATA_KEY absente ou différente de celle utilisée jusqu'ici. Remettez la bonne clé.`);
  }
  const core = createStoreCore(db, { persist, collections: COLLECTIONS, label: 'MySQL', log, empty: EMPTY_DB, verify: verifyTracking });
  if (!empty && plainFields > 0 && hasDataKey()) {
    core.markAll();
    await core.drain();
    log.log?.(`Chiffrement au repos : ${plainFields} donnée(s) personnelle(s) ou de paiement chiffrée(s) dans MySQL.`);
  }
  if (empty) {
    // Première mise en service (ou import des données de la phase de test) : tout est écrit.
    core.markAll();
    await core.drain();
  }

  return {
    ...core,
    file: 'MySQL',
    /** Enregistre immédiatement (arrêt du serveur). */
    flush: () => core.drain(),
    async close() { await core.drain(); await lock.release(); await pool.end?.(); },
  };
}

/** Verrou « un seul serveur par base » ; vérifié toutes les 10 s, repris si la connexion a été coupée. */
async function acquireServerLock(pool, log, onLockLost) {
  const [[{ db: dbName }]] = await pool.query('SELECT DATABASE() AS db');
  const name = `ticketndebiso:${dbName}`.slice(0, 64);
  let conn = null;
  async function take() {
    const c = await pool.getConnection();
    try {
      // Connexion du verrou abandonnée (serveur éteint d'un coup) : MySQL la ferme et libère le verrou après
      // 60 s sans activité (au lieu de 8 h par défaut). Le serveur vivant l'interroge toutes les 10 s.
      await c.query('SET SESSION wait_timeout = 60, SESSION interactive_timeout = 60');
      const [[{ got }]] = await c.query('SELECT GET_LOCK(?, 0) AS got', [name]);
      if (Number(got) !== 1) { c.release(); return null; }
      return c;
    } catch (e) { c.release(); throw e; }
  }
  // Au démarrage, le verrou d'un serveur qui vient de s'éteindre brutalement peut mettre jusqu'à ~70 s à se
  // libérer : on attend (MYSQL_LOCK_WAIT_S, 75 s par défaut) avant de conclure qu'un autre serveur tourne.
  const waitS = Number(process.env.MYSQL_LOCK_WAIT_S ?? 75);
  const t0 = Date.now();
  conn = await take();
  while (!conn && Date.now() - t0 < waitS * 1000) {
    if (Date.now() - t0 < 5500) log.log?.(`Base MySQL « ${dbName} » verrouillée par un autre serveur : attente de sa libération (${waitS} s au plus)…`);
    await new Promise(r => setTimeout(r, 5000));
    conn = await take();
  }
  if (!conn) {
    throw new Error(`Un autre serveur Ticket Nde Biso utilise déjà la base MySQL « ${dbName} » : démarrage refusé (deux serveurs sur la même base s'écraseraient). Arrêtez l'autre serveur, ou donnez à celui-ci sa propre base.`);
  }
  let stopped = false;
  const lost = onLockLost || (() => {
    log.error?.(`Verrou de la base MySQL « ${dbName} » perdu au profit d'un autre serveur : arrêt immédiat pour ne rien écraser (les opérations confirmées sont déjà enregistrées).`);
    process.exit(1);
  });
  const timer = setInterval(async () => {
    if (stopped) return;
    try {
      const [[{ mine }]] = await conn.query('SELECT IS_USED_LOCK(?) = CONNECTION_ID() AS mine', [name]);
      if (Number(mine) === 1) return;
    } catch { /* connexion coupée : on tente de reprendre le verrou */ }
    try { conn.destroy?.(); } catch { /* déjà fermée */ }
    try {
      const again = await take();
      if (again) { conn = again; log.log?.(`Verrou de la base MySQL « ${dbName} » repris après une coupure.`); return; }
      stopped = true;
      lost();
    } catch { /* MySQL injoignable : nouvel essai dans 10 s (les écritures sont suspendues par ailleurs) */ }
  }, 10_000);
  timer.unref?.();
  return {
    async release() {
      stopped = true;
      clearInterval(timer);
      try { await conn.query('SELECT RELEASE_LOCK(?)', [name]); conn.release(); } catch { /* fermeture */ }
    },
  };
}

/**
 * Options TLS pour une base distante (hébergeur, MySQL managé) :
 *   MYSQL_SSL=true          connexion chiffrée, certificat du serveur vérifié (autorités publiques)
 *   MYSQL_SSL_CA=/chemin.pem certificat d'autorité fourni par l'hébergeur (implique MYSQL_SSL=true)
 *   MYSQL_SSL=insecure      chiffrée sans vérification du certificat (dépannage uniquement)
 */
export function mysqlSslOptions(env = process.env) {
  const mode = String(env.MYSQL_SSL || '').toLowerCase();
  if (env.MYSQL_SSL_CA) return { ca: fs.readFileSync(env.MYSQL_SSL_CA, 'utf8'), rejectUnauthorized: true };
  if (['true', '1', 'required', 'oui'].includes(mode)) return { rejectUnauthorized: true };
  if (mode === 'insecure') return { rejectUnauthorized: false };
  return undefined;
}

/** Connexion à partir de MYSQL_URL (mysql://utilisateur:motdepasse@hôte:3306/base). */
export async function createMysqlStore(url, opts = {}) {
  let mysql;
  try { mysql = await import('mysql2/promise'); } catch {
    throw new Error('Le module « mysql2 » est absent : lancez « npm install » (ou utilisez le paquet serveur / l\'image Docker, qui l\'incluent).');
  }
  const pool = mysql.createPool({
    uri: url, connectionLimit: 4, waitForConnections: true, charset: 'utf8mb4',
    supportBigNumbers: true, bigNumberStrings: false, dateStrings: true, enableKeepAlive: true,
    ...(opts.ssl ? { ssl: opts.ssl } : {}),
  });
  // Attente de MySQL au démarrage (conteneur MySQL encore en initialisation).
  for (let attempt = 1; ; attempt++) {
    try { await pool.query('SELECT 1'); break; } catch (e) {
      if (attempt >= 30) throw new Error(`MySQL injoignable (${e.code || e.message}). Vérifiez MYSQL_URL${opts.ssl ? ', MYSQL_SSL' : ''} et que le serveur MySQL accepte cette adresse.`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return createMysqlStoreFromPool(pool, opts);
}
