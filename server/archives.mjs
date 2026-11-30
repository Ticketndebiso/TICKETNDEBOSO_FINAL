// server/archives.mjs — archivage des événements terminés et soldés.
//
// La base de travail est en mémoire (environ 1 Go par million de billets). Un événement terminé depuis plus de
// 30 jours, sans paiement ni reversement en cours et dont le solde est reversé, peut être ARCHIVÉ par
// l'administrateur : ses billets, scans, commandes, plages, reversements et sa photo quittent la base (mémoire,
// fichier ou MySQL) et sont rangés dans un fichier d'archive :
//   BACKUP_DIR/archives/archive-EVT-2026-07-20261013-101500.json.gz(.enc)
// compressé, chiffré avec TNB_DATA_KEY, empreinte SHA-256 notée sur l'événement. Les données personnelles
// (noms, téléphones des participants et acheteurs) y sont ANONYMISÉES : l'archive sert à la comptabilité.
// L'événement reste dans la base avec un résumé (billets, entrées, recette, commission, reversements).
// Restauration possible à tout moment (billets et comptes, sans les noms).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { decryptBuffer, encryptBuffer, hasDataKey } from './auth.mjs';
import { ANON, audit, HttpError, payoutBalance } from './kolapass.mjs';
import { writeFileDurable } from './store.mjs';

export const ARCHIVE_AFTER_DAYS = 30;
const DAY = 86400_000;
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const safeKeys = (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v);
const NAME_RE = /^archive-[A-Za-z0-9-]+-\d{8}-\d{6}\.json\.gz(\.enc)?$/;

/** Raison pour laquelle un événement ne peut pas (encore) être archivé, ou null. */
export function archiveBlocker(db, ev, now = Date.now()) {
  if (ev.archived) return 'déjà archivé';
  const age = (now - Date.parse(ev.eventDate)) / DAY;
  if (!(age >= ARCHIVE_AFTER_DAYS)) return `événement de moins de ${ARCHIVE_AFTER_DAYS} jours`;
  if ((db.orders || []).some(o => o.eventId === ev.id && o.status === 'pending')) return 'paiement en ligne en cours';
  if ((db.orders || []).some(o => o.eventId === ev.id && o.status === 'refund_required')) return 'remboursement à faire';
  if (db.passes.some(p => p.eventId === ev.id && p.refund && p.refund.status !== 'done')) return 'remboursement du guichet à faire';
  if ((db.payouts || []).some(p => p.eventId === ev.id && ['pending', 'ceo_approved', 'commercial_approved', 'admin_approved'].includes(p.status))) return 'reversement en cours de validation';
  const bal = payoutBalance(db, ev.id);
  if (bal > 0.009) return `solde de ${bal} $ à reverser à l'organisateur`;
  return null;
}

/** Liste pour l'administration : événements archivables, bloqués, archivés ; taille de la base. */
export function archiveOverview(db, now = Date.now()) {
  const byEvent = new Map();
  const count = (coll, key) => { for (const r of db[coll] || []) { const e = byEvent.get(r.eventId) || byEvent.set(r.eventId, { passes: 0, logs: 0, orders: 0 }).get(r.eventId); e[key]++; } };
  count('passes', 'passes'); count('logs', 'logs'); count('orders', 'orders');
  const events = db.events.map(ev => {
    const n = byEvent.get(ev.id) || { passes: 0, logs: 0, orders: 0 };
    return {
      id: ev.id, code: ev.code, title: ev.title, eventDate: ev.eventDate, organizerName: ev.organizerName,
      records: n.passes + n.logs + n.orders, passes: n.passes,
      blocker: ev.archived ? null : archiveBlocker(db, ev, now), archived: ev.archived || null,
    };
  });
  return {
    totals: { events: db.events.length, passes: db.passes.length, logs: db.logs.length, orders: (db.orders || []).length },
    memoryMB: Math.round(process.memoryUsage().rss / 1048576),
    archivable: events.filter(e => !e.archived && !e.blocker).sort((a, b) => b.records - a.records),
    blocked: events.filter(e => !e.archived && e.blocker && !/moins de/.test(e.blocker)),
    archived: events.filter(e => e.archived).sort((a, b) => (b.archived.at || '').localeCompare(a.archived.at || '')),
  };
}

const anonPass = p => ({ ...p, holderName: ANON, holderPhone: '', buyerUserId: undefined });
const anonLog = l => ({ ...l, holderName: l.holderName ? ANON : l.holderName });
const anonOrder = o => ({ ...o, userName: ANON, userPhone: '', userId: undefined, payPhone: o.payPhone ? '••••' : o.payPhone, holderNames: (o.holderNames || []).map(() => ANON) });

/** Contenu de l'archive (données anonymisées) et résumé gardé sur l'événement. */
export function buildArchive(db, ev, by) {
  const of = coll => (db[coll] || []).filter(r => r.eventId === ev.id);
  const passes = of('passes');
  const payouts = of('payouts');
  const content = {
    schema: 'tnb-archive-1', createdAt: new Date().toISOString(), by,
    event: { ...ev },
    passes: passes.map(anonPass), logs: of('logs').map(anonLog), orders: of('orders').map(anonOrder),
    batches: of('batches'), payouts, media: (db.media || []).filter(m => m.eventId === ev.id || m.id === ev.imageId),
  };
  const sum = (arr, f) => round2(arr.reduce((n, x) => n + (Number(x[f]) || 0), 0));
  const summary = {
    counts: { passes: passes.length, used: passes.filter(p => p.status === 'used').length, logs: content.logs.length, orders: content.orders.length, batches: content.batches.length, payouts: payouts.length, media: content.media.length },
    totals: {
      grossUSD: sum(passes, 'pricePaidUSD'), platformFeeUSD: sum(passes, 'platformFeeUSD'), netOrganizerUSD: sum(passes, 'netOrganizerUSD'),
      payoutsUSD: sum(payouts.filter(p => p.status === 'completed'), 'amountUSD'),
    },
    tiers: ev.tiers.map(t => ({ name: t.name, sold: t.sold, capacity: t.capacity })),
  };
  return { content, summary };
}

/** Écrit le fichier d'archive (avant de retirer quoi que ce soit de la base). */
export function writeArchiveFile(dir, content) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const name = `archive-${String(content.event.code || content.event.id).replace(/[^A-Za-z0-9-]/g, '')}-${stamp}.json.gz${hasDataKey() ? '.enc' : ''}`;
  let buf = zlib.gzipSync(JSON.stringify(content));
  if (hasDataKey()) buf = encryptBuffer(buf);
  writeFileDurable(path.join(dir, name), buf); // relu et vérifié avant d'être conservé (2.10.0)
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  // Relecture finale : l'archive doit être exactement celle calculée avant de retirer quoi que ce soit de la base.
  const back = fs.readFileSync(path.join(dir, name));
  if (back.length !== buf.length || crypto.createHash('sha256').update(back).digest('hex') !== sha256) {
    throw new HttpError(507, 'Archive incomplète sur le disque (disque plein ?) : rien n\'a été retiré de la base.');
  }
  return { name, sha256, bytes: buf.length };
}

export function readArchiveFile(dir, name, sha256) {
  if (!NAME_RE.test(String(name))) throw new HttpError(400, 'Nom d\'archive invalide.');
  const f = path.join(dir, name);
  if (!fs.existsSync(f)) throw new HttpError(404, `Fichier d'archive introuvable : ${name} (dossier ${dir}).`);
  const buf = fs.readFileSync(f);
  if (sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== sha256) throw new HttpError(422, 'Archive endommagée ou modifiée (empreinte différente) : restauration refusée.');
  try { return JSON.parse(zlib.gunzipSync(decryptBuffer(buf)).toString('utf8'), safeKeys); } catch (e) {
    throw new HttpError(422, `Archive illisible (${e.message}) : vérifiez la clé TNB_DATA_KEY.`);
  }
}

/** Dans la transaction : retire de la base ce qui a été écrit dans l'archive. */
export function commitArchive(db, admin, id, file, summary) {
  if (admin?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const ev = db.events.find(e => e.id === id);
  if (!ev) throw new HttpError(404, 'Événement introuvable.');
  const blocker = archiveBlocker(db, ev);
  if (blocker) throw new HttpError(409, `Archivage impossible : ${blocker}.`);
  // L'archive doit contenir exactement ce qui est retiré (rien n'a changé entre-temps).
  const n = db.passes.filter(p => p.eventId === id).length;
  if (n !== summary.counts.passes) throw new HttpError(409, 'Des billets ont changé pendant l\'archivage : recommencez.');
  const removed = {};
  for (const coll of ['passes', 'logs', 'orders', 'batches', 'payouts']) removed[coll] = db[coll].removeWhere(r => r.eventId === id);
  const imageId = ev.imageId;
  removed.media = db.media.removeWhere(m => m.eventId === id || m.id === imageId);
  Object.assign(ev, { status: 'completed', onlineSale: false, imageId: undefined, archived: { at: new Date().toISOString(), by: admin.name, file: file.name, sha256: file.sha256, bytes: file.bytes, ...summary } });
  audit(db, admin, 'Événement archivé', `${ev.code} — ${removed.passes} billets, ${removed.logs} scans, ${removed.orders} commandes → ${file.name}`);
  return ev;
}

/** Dans la transaction : remet dans la base le contenu d'une archive (données personnelles non restaurées). */
export function restoreArchive(db, admin, id, content) {
  if (admin?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const ev = db.events.find(e => e.id === id);
  if (!ev || !ev.archived) throw new HttpError(404, 'Événement archivé introuvable.');
  if (content?.schema !== 'tnb-archive-1' || content.event?.id !== id) throw new HttpError(422, 'Cette archive ne correspond pas à l\'événement.');
  const back = {};
  for (const coll of ['passes', 'logs', 'orders', 'batches', 'payouts', 'media']) {
    const have = new Set(db[coll].filter(r => r.eventId === id || coll === 'media').map(r => r.id));
    const items = (content[coll] || []).filter(r => r && !have.has(r.id));
    // Les plus récents en tête de liste, comme à l'origine.
    for (let i = 0; i < items.length; i += 5000) db[coll].push(...items.slice(i, i + 5000));
    back[coll] = items.length;
  }
  const file = ev.archived.file;
  const img = (content.media || []).find(m => !m.invitationPhoto); // les photos d'invitation (3.10.93) ne sont pas la photo de l'événement
  ev.archived = undefined;
  if (img) ev.imageId = img.id;
  // État d'avant l'archivage (clôture, vente en ligne).
  ev.status = content.event.status || ev.status;
  ev.onlineSale = content.event.onlineSale !== false;
  audit(db, admin, 'Archive restaurée', `${ev.code} — ${back.passes} billets, ${back.logs} scans (noms anonymisés) ← ${file}`);
  return ev;
}
