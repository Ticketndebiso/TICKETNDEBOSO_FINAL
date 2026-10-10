// server/store-mysql.mjs — stockage des données dans MySQL 8 (production).
//
// Même fonctionnement que le fichier JSON (store.mjs) : la base de travail est en mémoire, les
// modifications passent une à une par une file, et sont enregistrées au plus une fois par seconde.
// Ici, l'enregistrement se fait dans de vraies tables MySQL, une ligne par enregistrement : seules
// les lignes modifiées sont écrites (INSERT … ON DUPLICATE KEY UPDATE), dans une transaction.
//
// Tables : tnb_meta (réglages, clé de signature, version) et une table par collection
// (tnb_users, tnb_events, tnb_passes, tnb_orders, tnb_logs…). Chaque ligne contient l'enregistrement
// complet (colonne JSON `data`) et des colonnes indexées pour les recherches SQL (code du billet,
// événement, statut, dates…).
//
// Un seul serveur Ticket Nde Biso doit utiliser une même base (le serveur garde la base en mémoire).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { EMPTY_DB } from './store.mjs';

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

const hash = s => crypto.createHash('sha1').update(s).digest('base64');
// mysql2 renvoie les colonnes JSON déjà décodées (MySQL) ou en texte (MariaDB) : on accepte les deux.
const parse = v => (typeof v === 'string' ? JSON.parse(v) : v);
// Les valeurs de tnb_meta sont enveloppées ({ value }) : une simple chaîne y serait ambiguë.
const unwrap = v => parse(v)?.value;

/**
 * @param pool  pool mysql2/promise (ou équivalent : query(sql, params), getConnection())
 * @param opts  { seed: base à importer si MySQL est vide (ex. ancien fichier JSON) }
 */
export async function createMysqlStoreFromPool(pool, { seed = null, log = console } = {}) {
  await pool.query(META_DDL);
  for (const name of Object.keys(COLLECTIONS)) await pool.query(ddl(name));

  // ----- Chargement -----
  const [metaRows] = await pool.query('SELECT `k`, `v` FROM `tnb_meta`');
  const empty = metaRows.length === 0;
  let db = EMPTY_DB();
  const persisted = { meta: new Map(), rows: Object.fromEntries(Object.keys(COLLECTIONS).map(n => [n, new Map()])) };
  if (!empty) {
    for (const r of metaRows) { const v = unwrap(r.v); db[r.k] = v; persisted.meta.set(r.k, hash(JSON.stringify(v))); }
    for (const [name, c] of Object.entries(COLLECTIONS)) {
      const [rows] = await pool.query(`SELECT \`id\`, \`ord\`, \`data\` FROM \`${table(name)}\` ORDER BY \`ord\` ${c.dir === 'front' ? 'DESC' : 'ASC'}`);
      db[name] = rows.map(r => parse(r.data));
      for (const r of rows) persisted.rows[name].set(r.id, hash(`${r.ord}|${JSON.stringify(parse(r.data))}`));
    }
    db.settings = { ...EMPTY_DB().settings, ...(db.settings || {}) };
  } else if (seed) {
    db = { ...EMPTY_DB(), ...seed };
    log.log?.(`MySQL vide : import des données existantes (${db.passes?.length || 0} billets, ${db.users?.length || 0} comptes).`);
  }

  // ----- Enregistrement (seulement ce qui a changé) -----
  async function persist() {
    const metaChanges = [];
    for (const [k, v] of Object.entries(db)) {
      if (Array.isArray(v) || COLLECTIONS[k] || v === undefined) continue;
      const json = JSON.stringify(v);
      const h = hash(json);
      if (persisted.meta.get(k) !== h) metaChanges.push([k, json, h]);
    }
    const changes = [];
    for (const [name, c] of Object.entries(COLLECTIONS)) {
      const arr = db[name] || [];
      const seen = new Set();
      const upserts = [];
      const n = arr.length;
      for (let i = 0; i < n; i++) {
        const rec = arr[i];
        const id = String(rec[c.key]);
        if (seen.has(id)) continue; // sécurité : jamais deux fois la même clé
        seen.add(id);
        const ord = c.dir === 'front' ? n - i : i;
        const json = JSON.stringify(rec);
        const h = hash(`${ord}|${json}`);
        if (persisted.rows[name].get(id) !== h) upserts.push([id, ord, json, h]);
      }
      const deletes = [...persisted.rows[name].keys()].filter(id => !seen.has(id));
      if (upserts.length || deletes.length) changes.push({ name, upserts, deletes });
    }
    if (!metaChanges.length && !changes.length) return;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (metaChanges.length) {
        await conn.query('INSERT INTO `tnb_meta` (`k`, `v`) VALUES ? ON DUPLICATE KEY UPDATE `v` = VALUES(`v`)', [metaChanges.map(([k, json]) => [k, `{"value":${json}}`])]);
      }
      for (const { name, upserts, deletes } of changes) {
        for (let i = 0; i < deletes.length; i += 1000) {
          await conn.query(`DELETE FROM \`${table(name)}\` WHERE \`id\` IN (?)`, [deletes.slice(i, i + 1000)]);
        }
        for (let i = 0; i < upserts.length; i += 500) {
          const chunk = upserts.slice(i, i + 500).map(([id, ord, json]) => [id, ord, json]);
          await conn.query(`INSERT INTO \`${table(name)}\` (\`id\`, \`ord\`, \`data\`) VALUES ? ON DUPLICATE KEY UPDATE \`ord\` = VALUES(\`ord\`), \`data\` = VALUES(\`data\`)`, [chunk]);
        }
      }
      await conn.commit();
      // Mémorise ce qui est désormais en base (seulement après la validation de la transaction).
      for (const [k, , h] of metaChanges) persisted.meta.set(k, h);
      for (const { name, upserts, deletes } of changes) {
        for (const id of deletes) persisted.rows[name].delete(id);
        for (const [id, , , h] of upserts) persisted.rows[name].set(id, h);
      }
    } catch (e) {
      await conn.rollback().catch(() => {});
      throw e;
    } finally {
      conn.release();
    }
  }

  let queue = Promise.resolve();
  let timer = null;
  let saving = Promise.resolve();
  let failures = 0;
  function runPersist() {
    saving = saving.then(() => persist()).then(
      () => { if (failures) log.log?.('MySQL : enregistrement rétabli.'); failures = 0; },
      e => { failures++; log.error?.(`MySQL : enregistrement impossible (${e.code || e.message}) — nouvel essai dans 2 s.`); schedulePersist(2000); },
    );
    return saving;
  }
  function schedulePersist(delay = 1000) {
    if (timer) return;
    timer = setTimeout(() => { timer = null; runPersist(); }, delay);
  }
  if (empty && seed) await runPersist();
  else if (empty) await runPersist(); // crée la clé de signature et les réglages par défaut

  return {
    file: 'MySQL',
    read: () => db,
    write(fn) {
      const run = queue.then(() => {
        const result = fn(db);
        db.version = (db.version || 0) + 1;
        schedulePersist();
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
    quiet(fn) { const run = queue.then(() => { fn(db); schedulePersist(); }); queue = run.catch(() => {}); return run; },
    replace(next) {
      return this.write(d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, EMPTY_DB(), next); });
    },
    /** Enregistre immédiatement (arrêt du serveur). */
    async flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      await queue;
      await runPersist();
    },
    async close() { await this.flush(); await pool.end?.(); },
    /** État de la connexion (pour /api/health). */
    healthy: () => failures === 0,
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
