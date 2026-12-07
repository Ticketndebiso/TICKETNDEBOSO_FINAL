// server/backups.mjs — module Sauvegardes : copies complètes de la base (MySQL ou fichier),
// automatiques (planifiées) ou manuelles, compressées, vérifiées (empreinte SHA-256),
// téléchargeables et restaurables depuis l'Administration.
//
// Chaque sauvegarde = 2 fichiers dans BACKUP_DIR :
//   tnb-20261008-143000-auto.json.gz        les données (JSON compressé gzip, sans les sessions)
//   tnb-20261008-143000-auto.json.gz.meta   description : date, type, auteur, nombre d'éléments, empreinte
// Le fichier .json.gz se décompresse avec n'importe quel outil (gzip, 7-Zip) et se réimporte tel quel.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { decryptBuffer, encryptBuffer, hasDataKey, isEncryptedBuffer, openSecret, sealDatabaseSecrets } from './auth.mjs';
import { decodeDb, sealMissing } from './fieldcrypto.mjs';
import { appendAudit } from './audit.mjs';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

export const BACKUP_KINDS = ['auto', 'manuel', 'avant-restauration'];
export const BACKUP_DEFAULTS = { enabled: true, intervalHours: 24, keep: 30 };
const NAME_RE = /^tnb-\d{8}-\d{6}-(auto|manuel|avant-restauration)(-\d+)?\.json\.gz(\.enc)?$/;
const KEEP_PRE_RESTORE = 10;
const BUNDLE_MAGIC = Buffer.from('TNBPB1\n');

/** Lit un fichier d'export de pièces (voir piecesBundle) et remet chaque pièce dans le dossier du coffre. Renvoie le nombre de pièces écrites. */
export function importPiecesBundle(buf, vaultDir) {
  if (!Buffer.isBuffer(buf) || !buf.subarray(0, BUNDLE_MAGIC.length).equals(BUNDLE_MAGIC)) throw new BackupError(400, 'Ce fichier n\'est pas un export de pièces Ticket Nde Biso.');
  let pos = BUNDLE_MAGIC.length, n = 0;
  fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  while (pos < buf.length) {
    if (pos + 2 > buf.length) throw new BackupError(422, 'Export de pièces tronqué.');
    const idLen = buf.readUInt16BE(pos); pos += 2;
    const id = buf.toString('utf8', pos, pos + idLen); pos += idLen;
    if (!/^pce-[a-f0-9]{24}$/.test(id) || pos + 4 > buf.length) throw new BackupError(422, 'Export de pièces invalide.');
    const len = buf.readUInt32BE(pos); pos += 4;
    if (pos + len > buf.length) throw new BackupError(422, 'Export de pièces tronqué.');
    const dst = path.join(vaultDir, `${id}.bin`);
    if (!fs.existsSync(dst)) { fs.writeFileSync(dst, buf.subarray(pos, pos + len), { mode: 0o600 }); n++; }
    pos += len;
  }
  return n;
}
const MAX_JSON = 1024 * 1024 * 1024; // 1 Go décompressé au plus (fichier piégé refusé)

/**
 * 2.10.0 : restaurer une sauvegarde ancienne ne doit jamais effacer de l'argent ni des entrées réellement passés
 * (sinon : reversement payé deux fois, billet entré deux fois, client débité sans billet). Depuis l'état actuel,
 * on reprend dans `data` : reversements payés, virements et dépôts, commandes payées / à rembourser / remboursées
 * avec leurs billets, billets vendus depuis (guichet, plages), entrées au portique et journal des scans.
 */
export function keepMomoConfig(cur, data) {
  const s = cur?.settings || {}, d = (data.settings ||= {});
  delete d.momoPending; // une proposition en attente ne se « restaure » pas
  const configured = Array.isArray(s.momoAccounts) && s.momoAccounts.length >= 3 && s.collectionOperator && s.commissionOperator;
  if (!configured) return false;
  for (const k of ['momoAccounts', 'collectionOperator', 'commissionOperator', 'momoUpdatedAt', 'momoUpdatedBy', 'momoPending']) {
    if (s[k] === undefined) delete d[k]; else d[k] = JSON.parse(JSON.stringify(s[k]));
  }
  return true;
}

export function carryForward(cur, data) {
  const out = { payouts: 0, transfers: 0, orders: 0, passesAdded: 0, passesUsed: 0, batches: 0, logs: 0 };
  if (!cur) return out;
  const clone = x => JSON.parse(JSON.stringify(x));
  const byId = list => new Map((list || []).map(x => [x.id, x]));
  const evById = new Map((data.events || []).map(e => [e.id, e]));
  data.payouts ||= []; data.transfers ||= []; data.orders ||= []; data.passes ||= []; data.batches ||= []; data.logs ||= [];
  const bp = byId(data.payouts);
  for (const p of cur.payouts || []) {
    const b = bp.get(p.id);
    if (p.status === 'completed' && b?.status !== 'completed') { if (b) Object.assign(b, clone(p)); else data.payouts.unshift(clone(p)); out.payouts++; }
    else if (!b && p.status === 'rejected') data.payouts.unshift(clone(p));
  }
  const bt = byId(data.transfers);
  for (const t of cur.transfers || []) if (!bt.has(t.id)) { data.transfers.unshift(clone(t)); out.transfers++; }
  const bo = byId(data.orders);
  for (const o of cur.orders || []) {
    if (!['paid', 'refund_required', 'refunded'].includes(o.status) || !evById.has(o.eventId)) continue;
    const b = bo.get(o.id);
    if (!b) { data.orders.unshift(clone(o)); out.orders++; } else if (b.status !== o.status) { Object.assign(b, clone(o)); out.orders++; }
  }
  const bb = byId(data.batches);
  for (const x of cur.batches || []) if (!bb.has(x.id) && evById.has(x.eventId)) { data.batches.unshift(clone(x)); out.batches++; }
  const bpass = byId(data.passes);
  for (const p of cur.passes || []) {
    const b = bpass.get(p.id);
    if (!b) {
      const ev = evById.get(p.eventId);
      if (!ev) continue;
      data.passes.unshift(clone(p)); out.passesAdded++;
      const tier = (ev.tiers || []).find(t => t.name === p.tierName);
      if (tier && p.status !== 'cancelled') tier.sold = (tier.sold || 0) + 1;
      continue;
    }
    if (p.status === 'used' && b.status !== 'used') {
      Object.assign(b, { status: 'used', checkedInAt: p.checkedInAt, checkedInGate: p.checkedInGate, checkedInBy: p.checkedInBy });
      out.passesUsed++;
    }
  }
  const bl = new Set(data.logs.map(l => l.id));
  for (const l of cur.logs || []) if (!bl.has(l.id)) { data.logs.push(clone(l)); out.logs++; }
  data.logs.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  return out;
}

/** Clés dangereuses retirées d'un fichier importé (pollution de prototype). */
const safeKeys = (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v);

export class BackupError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Réglages effectifs (valeurs par défaut si l'administrateur n'a rien changé). */
export function backupSettings(settings) {
  const b = settings?.backup || {};
  return {
    enabled: b.enabled !== undefined ? b.enabled !== false : BACKUP_DEFAULTS.enabled,
    intervalHours: Number(b.intervalHours) > 0 ? Number(b.intervalHours) : BACKUP_DEFAULTS.intervalHours,
    keep: Number(b.keep) > 0 ? Number(b.keep) : BACKUP_DEFAULTS.keep,
  };
}

/** Contrôle d'une base à restaurer : format attendu et au moins un administrateur actif. */
export function validBackupData(data) {
  return !!data && typeof data === 'object' && data.schema === 1 && Array.isArray(data.users)
    && data.users.some(u => u.role === 'admin' && u.active) && Array.isArray(data.events) && Array.isArray(data.passes);
}

const stamp = d => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const counts = db => ({
  events: db.events?.length || 0, passes: db.passes?.length || 0, logs: db.logs?.length || 0,
  users: db.users?.length || 0, orders: db.orders?.length || 0, payouts: db.payouts?.length || 0,
});

/**
 * @param {{ store: any, dir: string, mirrorDir?: string, log?: (msg: string) => void, now?: () => number }} opts
 */
export function createBackupManager({ store, dir, mirrorDir, piecesDir, log = m => console.log(m), now = Date.now }) {
  fs.mkdirSync(dir, { recursive: true });
  if (mirrorDir) fs.mkdirSync(mirrorDir, { recursive: true });
  // 3.10.93 : les pièces justificatives (fichiers chiffrés du volume, hors base) sont copiées avec les sauvegardes, dans
  // BACKUP_DIR/pieces (et BACKUP_MIRROR_DIR/pieces). Un fichier de pièce ne change jamais après son dépôt : chaque pièce n'est copiée qu'une fois.
  const piecesCopyDir = piecesDir ? path.join(dir, 'pieces') : null;
  const pieceFile = id => `${String(id).replace(/[^\w-]/g, '')}.bin`;
  let running = null; // une sauvegarde à la fois
  let lastError = null;
  let timer = null;

  const fileOf = name => {
    if (typeof name !== 'string' || !NAME_RE.test(name)) throw new BackupError(400, 'Nom de sauvegarde invalide.');
    const f = path.join(dir, name);
    if (!fs.existsSync(f)) throw new BackupError(404, 'Sauvegarde introuvable.');
    return f;
  };
  const readMeta = name => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, `${name}.meta`), 'utf8')); } catch { return null; }
  };

  /** Liste, de la plus récente à la plus ancienne. */
  function list() {
    return fs.readdirSync(dir).filter(f => NAME_RE.test(f)).sort().reverse().map(name => {
      const st = fs.statSync(path.join(dir, name));
      const meta = readMeta(name) || {};
      return {
        name, size: st.size, createdAt: meta.createdAt || st.mtime.toISOString(),
        kind: meta.kind || NAME_RE.exec(name)[1], by: meta.by || null, note: meta.note || '',
        counts: meta.counts || null, sha256: meta.sha256 || null, storage: meta.storage || null, dataVersion: meta.dataVersion ?? null, pieces: meta.pieces || null,
      };
    });
  }

  function prune() {
    const { keep } = backupSettings(store.read().settings);
    const all = list();
    const drop = [
      ...all.filter(b => b.kind === 'auto').slice(keep),
      ...all.filter(b => b.kind === 'avant-restauration').slice(KEEP_PRE_RESTORE),
    ];
    for (const b of drop) {
      for (const f of [b.name, `${b.name}.meta`]) fs.rmSync(path.join(dir, f), { force: true });
    }
    prunePieces();
    return drop.length;
  }

  /** Copies de pièces qu'aucune sauvegardes conservée ne référence plus : supprimées (une pièce effacée par l'administrateur ne reste pas indéfiniment). */
  function prunePieces() {
    if (!piecesCopyDir) return;
    const wanted = new Set();
    for (const b of fs.readdirSync(dir).filter(f => NAME_RE.test(f))) for (const id of readMeta(b)?.pieceIds || []) wanted.add(pieceFile(id));
    for (const base of [piecesCopyDir, mirrorDir ? path.join(mirrorDir, 'pieces') : null]) {
      if (!base || !fs.existsSync(base)) continue;
      for (const f of fs.readdirSync(base)) if (/^pce-[a-f0-9]{24}\.bin$/.test(f) && !wanted.has(f)) fs.rmSync(path.join(base, f), { force: true });
    }
  }
  /** Copie les fichiers de pièces manquants vers la sauvegarde ; renvoie { count, copied, missing, bytes }. */
  function syncPieces(ids) {
    const out = { count: ids.length, copied: 0, missing: 0, bytes: 0 };
    if (!piecesCopyDir || !ids.length) return out;
    const targets = [piecesCopyDir, mirrorDir ? path.join(mirrorDir, 'pieces') : null].filter(Boolean);
    for (const t of targets) fs.mkdirSync(t, { recursive: true, mode: 0o700 });
    for (const id of ids) {
      const src = path.join(piecesDir, pieceFile(id));
      if (!fs.existsSync(src)) { out.missing++; continue; }
      out.bytes += fs.statSync(src).size;
      for (const t of targets) {
        const dst = path.join(t, pieceFile(id));
        if (fs.existsSync(dst)) continue;
        try { fs.copyFileSync(src, `${dst}.tmp`); fs.renameSync(`${dst}.tmp`, dst); fs.chmodSync(dst, 0o600); out.copied++; } catch (e) { log(`Sauvegarde : copie de la pièce ${id} impossible (${e.message})`); }
      }
    }
    return out;
  }
  /** Après une restauration : remet dans le volume les fichiers de pièces qui y manquent et qui sont dans les copies. */
  function restorePieces(data) {
    const out = { restored: 0, missing: 0 };
    if (!piecesCopyDir) return out;
    for (const p of data.pieces || []) {
      const dst = path.join(piecesDir, pieceFile(p.id));
      if (fs.existsSync(dst)) continue;
      const from = [piecesCopyDir, mirrorDir ? path.join(mirrorDir, 'pieces') : null].filter(Boolean).map(d => path.join(d, pieceFile(p.id))).find(f => fs.existsSync(f));
      if (!from) { out.missing++; continue; }
      fs.mkdirSync(piecesDir, { recursive: true, mode: 0o700 });
      fs.copyFileSync(from, dst); fs.chmodSync(dst, 0o600); out.restored++;
    }
    return out;
  }
  /** Fichier d'export des pièces d'une sauvegarde (copie hors Railway) : flux de morceaux, une pièce à la fois en mémoire. */
  async function* piecesBundle(name) {
    fileOf(name);
    const ids = readMeta(name)?.pieceIds || [];
    yield BUNDLE_MAGIC;
    for (const id of ids) {
      const f = [piecesCopyDir, piecesDir].filter(Boolean).map(d => path.join(d, pieceFile(id))).find(x => fs.existsSync(x));
      if (!f) continue;
      const blob = fs.readFileSync(f);
      const idBuf = Buffer.from(String(id), 'utf8');
      const head = Buffer.alloc(2 + idBuf.length + 4);
      head.writeUInt16BE(idBuf.length, 0); idBuf.copy(head, 2); head.writeUInt32BE(blob.length, 2 + idBuf.length);
      yield head; yield blob;
    }
  }

  /** Crée une sauvegarde de l'état actuel (cohérent : copie prise en une seule fois). */
  async function create(kind = 'manuel', by = null, note = '') {
    if (!BACKUP_KINDS.includes(kind)) throw new BackupError(400, 'Type de sauvegarde inconnu.');
    while (running) await running.catch(() => {});
    const job = (async () => {
      const { sessions, ...data } = store.read();
      const json = JSON.stringify(data); // instantané synchrone : aucune écriture ne peut s'intercaler
      const meta = {
        createdAt: new Date(now()).toISOString(), kind, by, note: String(note || '').slice(0, 200),
        counts: counts(data), dataVersion: data.version || 0, storage: store.file === 'MySQL' ? 'MySQL' : 'fichier',
        sha256: crypto.createHash('sha256').update(json).digest('hex'), bytes: Buffer.byteLength(json),
      };
      // Pièces justificatives : fichiers (déjà chiffrés un par un) copiés à côté de la sauvegarde.
      const pieceIds = (data.pieces || []).map(x => x.id);
      const ps = syncPieces(pieceIds);
      if (piecesCopyDir) { meta.pieces = { count: ps.count, missing: ps.missing, bytes: ps.bytes }; meta.pieceIds = pieceIds; }
      // Avec TNB_DATA_KEY : fichier chiffré (AES-256-GCM), illisible sans la clé.
      const encrypted = hasDataKey();
      const ext = encrypted ? '.json.gz.enc' : '.json.gz';
      meta.encrypted = encrypted;
      const plain = await gzip(json, { level: 6 });
      const gz = encrypted ? encryptBuffer(plain) : plain;
      let name = `tnb-${stamp(new Date(now()))}-${kind}${ext}`;
      for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `tnb-${stamp(new Date(now()))}-${kind}-${i}${ext}`;
      const tmp = path.join(dir, `.${name}.tmp`);
      fs.writeFileSync(tmp, gz, { mode: 0o600 });
      fs.renameSync(tmp, path.join(dir, name));
      fs.writeFileSync(path.join(dir, `${name}.meta`), JSON.stringify(meta), { mode: 0o600 });
      if (mirrorDir) {
        try {
          fs.copyFileSync(path.join(dir, name), path.join(mirrorDir, name));
          fs.copyFileSync(path.join(dir, `${name}.meta`), path.join(mirrorDir, `${name}.meta`));
        } catch (e) { log(`Sauvegarde : copie vers ${mirrorDir} impossible (${e.message})`); }
      }
      prune();
      lastError = null;
      return { name, size: gz.length, ...meta };
    })();
    running = job;
    try { return await job; } catch (e) { lastError = { at: new Date(now()).toISOString(), message: e.message }; throw e; } finally { running = null; }
  }

  /** Lit et vérifie une sauvegarde (empreinte SHA-256 et format). */
  async function load(name) {
    let buf = fs.readFileSync(fileOf(name));
    if (isEncryptedBuffer(buf)) {
      try { buf = decryptBuffer(buf); } catch (e) { throw new BackupError(422, e.message || 'Sauvegarde chiffrée illisible.'); }
    }
    let raw;
    try { raw = (await gunzip(buf, { maxOutputLength: MAX_JSON })).toString('utf8'); } catch { throw new BackupError(422, 'Sauvegarde illisible.'); }
    const meta = readMeta(name);
    if (meta?.sha256 && crypto.createHash('sha256').update(raw).digest('hex') !== meta.sha256) {
      throw new BackupError(422, 'Sauvegarde endommagée (empreinte différente) : restauration refusée.');
    }
    let data;
    try { data = JSON.parse(raw, safeKeys); } catch { throw new BackupError(422, 'Sauvegarde illisible.'); }
    if (!validBackupData(data)) throw new BackupError(422, 'Sauvegarde invalide (aucun administrateur actif).');
    return data;
  }

  /**
   * Remplace toute la base par `data`. Une sauvegarde « avant-restauration » de l'état actuel
   * est créée d'abord : une restauration se défait toujours.
   */
  async function restoreData(data, by, note) {
    if (!validBackupData(data)) throw new BackupError(400, 'Fichier de sauvegarde invalide.');
    // Les secrets chiffrés doivent l'être avec la clé de CE serveur, sinon les billets deviendraient invalides.
    try { openSecret(data.secret); decodeDb(data); } catch (e) { throw new BackupError(422, `Restauration refusée : ${e.message}`); }
    const safety = await create('avant-restauration', by, note);
    // 2.10.0 : l'argent et les entrées réellement passés depuis la sauvegarde sont repris (jamais effacés).
    // 2.12.0 : une sauvegarde ne redirige jamais l'argent : les comptes Mobile Money en vigueur (et leur double validation) sont conservés.
    const momoKept = keepMomoConfig(store.read(), data);
    const carried = carryForward(store.read(), data);
    // 2.13.0 : le journal d'audit en vigueur est CONSERVÉ tel quel (une sauvegarde ne ramène jamais un vieux journal).
    const keptAudit = { audit: JSON.parse(JSON.stringify(store.read().audit || [])), head: store.read().auditHead || null, base: store.read().auditBase || null };
    // La version repart au-dessus de l'actuelle : les postes connectés rechargent tout.
    const version = Math.max(store.read().version || 0, data.version || 0) + 1;
    await store.replace({ ...data, version, sessions: [] });
    await store.write(d => {
      sealDatabaseSecrets(d); sealMissing(d);
      // 2.9.0 : une ancienne sauvegarde ramènerait en « à payer » des reversements déjà payés depuis (double
      // paiement). Toute demande encore ouverte dans la sauvegarde est donc refusée : elle se relance si besoin.
      const at = new Date().toISOString();
      for (const p of d.payouts || []) {
        if (!['pending', 'ceo_approved', 'commercial_approved', 'admin_approved'].includes(p.status)) continue;
        Object.assign(p, { status: 'rejected', completedAt: at, decidedBy: 'Restauration', rejectReason: `Restauration d'une sauvegarde (${note}) : demande à relancer, par précaution contre un double paiement.` });
      }
      d.audit = keptAudit.audit; d.auditHead = keptAudit.head; d.auditBase = keptAudit.base;
      appendAudit(d, { name: by || 'Administrateur', role: 'admin' }, 'Restauration : faits repris depuis l\'état précédent',
        `${note} — reversements payés : ${carried.payouts} ; virements et dépôts : ${carried.transfers} ; commandes payées ou à rembourser : ${carried.orders} ; billets ajoutés : ${carried.passesAdded} ; entrées au portique : ${carried.passesUsed} ; plages : ${carried.batches} ; comptes Mobile Money : ${momoKept ? 'conservés (état actuel)' : 'ceux de la sauvegarde'} ; journal d\'audit : conservé`);
    });
    await store.flush?.();
    const piecesBack = restorePieces(data);
    if (piecesBack.restored || piecesBack.missing) log(`Pièces justificatives : ${piecesBack.restored} fichier(s) remis, ${piecesBack.missing} introuvable(s) dans les copies.`);
    log(`Sauvegarde restaurée (${note}) — état précédent conservé dans ${safety.name} ; repris : ${JSON.stringify(carried)}`);
    return { safety: safety.name, carried, pieces: piecesBack };
  }
  async function restore(name, by) {
    const data = await load(name);
    return restoreData(data, by, `restauration de ${name}`);
  }

  function remove(name) {
    const f = fileOf(name);
    fs.rmSync(f, { force: true });
    fs.rmSync(`${f}.meta`, { force: true });
  }

  function status() {
    const cfg = backupSettings(store.read().settings);
    const all = list();
    const lastAuto = all.find(b => b.kind === 'auto');
    const last = all[0];
    let free = null;
    try { const s = fs.statfsSync(dir); free = s.bavail * s.bsize; } catch { /* non disponible */ }
    const nextAt = cfg.enabled ? new Date((lastAuto ? Date.parse(lastAuto.createdAt) : now()) + cfg.intervalHours * 3600_000).toISOString() : null;
    return {
      ...cfg, dir, mirrorDir: mirrorDir || null, count: all.length, totalBytes: all.reduce((s, b) => s + b.size, 0), freeBytes: free,
      lastAt: last?.createdAt || null, lastAutoAt: lastAuto?.createdAt || null, nextAt, lastError,
      storage: store.file === 'MySQL' ? 'MySQL' : 'fichier', encrypted: hasDataKey(),
    };
  }

  /** Planificateur : vérifie chaque minute s'il faut faire la sauvegarde automatique. */
  async function tick() {
    const cfg = backupSettings(store.read().settings);
    if (!cfg.enabled || running || !store.read().users?.length) return null;
    const lastAuto = list().find(b => b.kind === 'auto');
    if (lastAuto && now() - Date.parse(lastAuto.createdAt) < cfg.intervalHours * 3600_000 - 30_000) return null;
    try {
      const b = await create('auto', null, 'sauvegarde planifiée');
      log(`Sauvegarde automatique : ${b.name} (${Math.round(b.size / 1024)} Ko)`);
      return b;
    } catch (e) {
      log(`Sauvegarde automatique impossible : ${e.message}`);
      return null;
    }
  }
  function start(everyMs = 60_000) {
    if (timer) return;
    setTimeout(() => tick(), 15_000).unref?.();
    timer = setInterval(() => tick(), everyMs);
    timer.unref?.();
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  /** Décode un fichier importé : chiffré (TNBENC1), gzip ou JSON brut. */
  async function decodeUpload(buf) {
    if (isEncryptedBuffer(buf)) {
      try { buf = decryptBuffer(buf); } catch (e) { throw new BackupError(422, e.message || 'Fichier chiffré illisible.'); }
    }
    if (buf[0] === 0x1f && buf[1] === 0x8b) {
      try { buf = await gunzip(buf, { maxOutputLength: MAX_JSON }); } catch { throw new BackupError(422, 'Fichier compressé illisible.'); }
    }
    try { return JSON.parse(buf.toString('utf8'), safeKeys); } catch { throw new BackupError(400, 'Fichier de sauvegarde illisible.'); }
  }

  return { dir, mirrorDir: mirrorDir || null, piecesBundle, restorePieces, decodeUpload, list, create, load, restore, restoreData, remove, status, tick, start, stop, fileOf, prune };
}
