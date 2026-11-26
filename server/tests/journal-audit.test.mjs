// Journal d'audit chaîné (2.13.0) : historique complet, inviolable en pratique, consultable, exportable,
// conservé à la restauration, vie privée respectée. Autonome : node server/tests/journal-audit.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryStore } from '../store.mjs';
import { createBackupManager } from '../backups.mjs';
import { setDataKey } from '../auth.mjs';
import { AUDIT_KEEP, appendAudit, auditCsv, searchAudit, verifyAudit } from '../audit.mjs';
import { applyRetention } from '../kolapass.mjs';
import { bootApp, check, finish, newClient, verifiedOrganizer } from './qa-outils.mjs';

const ok = (c, m, x) => check(c, m, x);
const clone = o => JSON.parse(JSON.stringify(o));

// ----- 1. Module seul : chaîne, falsifications, plafond -----
for (const withKey of [false, true]) {
  setDataKey(withKey ? 'cle-de-test-journal-audit-32-caracteres!!' : '');
  const db = { audit: [] };
  const u = { id: 'u1', name: 'Alice', role: 'admin' };
  for (let i = 0; i < 20; i++) appendAudit(db, i % 2 ? u : null, `Action ${i}`, `détail ${i}`);
  const tag = withKey ? 'HMAC' : 'SHA-256';
  let v = verifyAudit(db);
  ok(v.ok && v.chained === 20 && v.sealed === withKey, `[${tag}] chaîne de 20 lignes intacte`, v);
  ok(db.audit[0].seq === 20 && db.audit[19].prev === 'GENESIS' && db.audit[0].prev === db.audit[1].hash, `[${tag}] ordre, empreinte précédente, première ligne = GENESIS`);

  let t = clone(db); t.audit[7].action = 'Autre action';
  v = verifyAudit(t); ok(!v.ok && /modifiée/.test(v.issues[0].problem), `[${tag}] action modifiée : détectée`, v.issues);
  t = clone(db); t.audit[7].details = 'montant changé';
  v = verifyAudit(t); ok(!v.ok && /détail modifié/.test(v.issues[0].problem), `[${tag}] détail modifié : détecté`, v.issues);
  t = clone(db); t.audit[7].userId = 'u9';
  v = verifyAudit(t); ok(!v.ok, `[${tag}] auteur changé : détecté`);
  t = clone(db); t.audit.splice(9, 1);
  v = verifyAudit(t); ok(!v.ok && /supprimée|rompu/.test(v.issues[0].problem), `[${tag}] ligne du milieu supprimée : détectée`, v.issues);
  t = clone(db); t.audit.shift();
  v = verifyAudit(t); ok(!v.ok && /récentes/.test(v.issues.at(-1).problem), `[${tag}] lignes récentes supprimées : détectées (point de tête)`, v.issues);
  t = clone(db); t.audit.pop();
  v = verifyAudit(t); ok(!v.ok, `[${tag}] lignes anciennes supprimées : détectées`);
  t = clone(db); [t.audit[3], t.audit[4]] = [t.audit[4], t.audit[3]];
  v = verifyAudit(t); ok(!v.ok, `[${tag}] lignes échangées : détecté`);
  t = clone(db); const fake = { ...t.audit[5], id: 'aud-faux', details: 'faux' }; t.audit.splice(5, 0, fake);
  v = verifyAudit(t); ok(!v.ok, `[${tag}] ligne copiée / insérée : détectée`);
  t = clone(db); t.audit.splice(2, 0, { id: 'x', at: new Date().toISOString(), action: 'Sans empreinte', details: '' });
  v = verifyAudit(t); ok(!v.ok && /sans empreinte/.test(v.issues[0].problem), `[${tag}] ligne sans empreinte glissée dans la chaîne : détectée`);
  if (withKey) {
    // Sans la clé, un attaquant qui recalcule les empreintes ne peut pas produire de HMAC valide.
    t = clone(db); t.audit[0].details = 'x'; t.audit[0].action = 'Y';
    v = verifyAudit(t); ok(!v.ok, '[HMAC] modification + empreinte non recalculable sans la clé : détectée');
  }
}
setDataKey('cle-de-test-journal-audit-32-caracteres!!');

// Plafond de mémoire : les lignes retirées sont rappelées par auditBase, la vérification reste vraie.
{
  const db = { audit: [] };
  for (let i = 0; i < AUDIT_KEEP + 25; i++) appendAudit(db, null, 'A', String(i));
  const v = verifyAudit(db);
  ok(db.audit.length === AUDIT_KEEP && db.auditBase?.seq === 25 && v.ok && v.firstSeq === 26, 'plafond de mémoire : base conservée, chaîne toujours valable', { n: db.audit.length, base: db.auditBase, ok: v.ok });
  const t = clone({ audit: db.audit.slice(0, 50), auditHead: db.auditHead, auditBase: { seq: 3, hash: 'faux' } });
  ok(!verifyAudit(t).ok, 'base falsifiée : détectée');
}

// Anciennes lignes (avant 2.13.0) : comptées « sans empreinte », la chaîne démarre ensuite.
{
  const db = { audit: [{ id: 'old1', at: '2025-01-01T00:00:00Z', action: 'Ancien', details: '' }] };
  appendAudit(db, null, 'Nouveau', 'x');
  const v = verifyAudit(db);
  ok(v.ok && v.legacy === 1 && v.chained === 1, 'ancien journal : lignes d\'avant comptées à part, chaîne valide ensuite', v);
}

// Filtres et export
{
  const db = { audit: [] };
  appendAudit(db, { id: 'u1', name: 'Alice', role: 'admin' }, 'Compte créé', 'bob');
  appendAudit(db, { id: 'u2', name: 'Bob', role: 'finance' }, 'Reversement', '=cmd|calc');
  const s = searchAudit(db, { user: 'bob' });
  ok(s.total === 1 && s.items[0].action === 'Reversement', 'filtre par compte');
  ok(searchAudit(db, { role: 'admin' }).total === 1 && searchAudit(db, { q: 'compte' }).total === 1 && searchAudit(db, { action: 'revers' }).total === 1, 'filtres rôle, texte, action');
  ok(searchAudit(db, { from: '2999-01-01' }).total === 0, 'filtre par date');
  let bad = false; try { searchAudit(db, { from: 'hier' }); } catch (e) { bad = e.status === 400; }
  ok(bad, 'date invalide refusée (400)');
  const csv = auditCsv(db.audit);
  ok(csv.startsWith('﻿Ordre;') && csv.includes("'=cmd|calc"), 'export CSV : en-têtes, formule neutralisée');
}

// ----- 2. Application : actions tracées, droits, falsification, restauration -----
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-journal-'));
const store = createMemoryStore();
const backups = createBackupManager({ store, dir, log: () => {} });
const { B, admin, team, srv } = await bootApp({ store, backups });
const getAudit = () => store.read().audit;

let r = await admin('GET', '/api/audit');
ok(r.status === 200 && r.json.items.length >= 1 && r.json.items.every(a => a.hash && a.seq && a.dh), 'administrateur : consultation du journal');
ok(r.json.items.some(a => a.ip && /^198\.51\.100\./.test(a.ip)) && r.json.items.every(a => a.req === undefined || /^[0-9a-f]{10}$/.test(a.req)), 'chaque ligne porte l\'adresse et un numéro de requête');

const c1 = await admin('GET', '/api/audit/verify');
ok(c1.status === 200 && c1.json.ok && c1.json.sealed, 'vérification de la chaîne : intacte (HMAC)', c1.json);

// Connexions et déconnexions du personnel tracées
const probe = (await import('./qa-outils.mjs')).client(B);
await probe('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
ok(getAudit().some(a => a.action === 'Connexion' && a.details.startsWith('chef')), 'connexion du personnel tracée');
await probe('POST', '/api/auth/logout');
ok(getAudit().some(a => a.action === 'Déconnexion'), 'déconnexion tracée');

// Droits : administrateur et chef d'entreprise seulement
ok((await team.ceo('GET', '/api/audit')).status === 200, 'chef d\'entreprise : peut consulter');
ok((await team.commercial('GET', '/api/audit')).status === 403, 'responsable commercial : refusé');
ok((await team.finance('GET', '/api/audit')).status === 403, 'admin financier : refusé');
const org = await verifiedOrganizer({ admin, B, team });
ok((await org.c('GET', '/api/audit')).status === 403, 'organisateur : refusé');
ok((await (await import('./qa-outils.mjs')).client(B)('GET', '/api/audit')).status === 401, 'visiteur : refusé (401)');
const cl = await newClient(B);
ok((await cl('GET', '/api/audit/export.csv')).status === 403, 'client : export refusé');

// Aucune route ne modifie ou ne supprime l'historique, même pour l'administrateur
const before = JSON.stringify(getAudit().map(a => a.hash));
for (const [m, u] of [['PUT', '/api/audit'], ['PATCH', '/api/audit'], ['DELETE', '/api/audit'], ['POST', '/api/audit'], ['DELETE', `/api/audit/${getAudit()[0].id}`], ['PATCH', `/api/audit/${getAudit()[0].id}`]]) {
  const x = await admin(m, u, { action: 'effacé' });
  ok(x.status >= 400, `${m} ${u.replace(getAudit()[0].id, ':id')} : refusé (${x.status})`);
}
ok(getAudit().length && JSON.stringify(getAudit().map(a => a.hash)).startsWith(before.slice(0, -1).slice(0, 20)) && verifyAudit(store.read()).ok, 'après tentatives de modification : historique inchangé et chaîne intacte');

// Actions métier tracées : un organisateur, un événement
const ev = await org.c('POST', '/api/events', { title: 'Concert Journal', venue: 'Stade', city: 'Kinshasa', eventDate: new Date(Date.now() + 30 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 30 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 50, plan: 'online', gateCount: 2 });
ok(ev.status === 200 && getAudit().some(a => a.action === 'Création événement' && a.role === 'organizer'), 'création d\'événement tracée avec le rôle de l\'auteur');
const f = await admin('GET', '/api/audit?action=événement&role=organizer');
ok(f.json.total >= 1 && f.json.items.every(a => /événement/i.test(a.action)), 'filtres de l\'API');

// Export : tracé lui-même
const ex = await fetch(`${B}/api/audit/export.csv`, { headers: { 'X-Requested-With': 'kolapass', Cookie: '' } });
ok(ex.status === 401, 'export sans session : refusé');
const n0 = getAudit().length;
const csvRes = await admin('GET', '/api/audit/export.csv');
ok(getAudit().length === n0 + 1 && getAudit()[0].action === 'Export du journal d\'audit', 'l\'export du journal est lui-même tracé');

// Falsification directe de la base (simulée par une écriture hors de l'application) : détectée
const victimId = getAudit().find(a => a.action === 'Création événement').id;
let orig;
await store.write(d => { const x = d.audit.find(a => a.id === victimId); orig = x.details; x.details = 'Création événement — rien à signaler'; });
let v = await admin('GET', '/api/audit/verify');
ok(v.json.ok === false && v.json.issues.some(i => i.id === victimId), 'falsification de la base : la vérification désigne la ligne modifiée', v.json.issues);
await store.write(d => { d.audit.find(a => a.id === victimId).details = orig; });
ok((await admin('GET', '/api/audit/verify')).json.ok === true, 'contenu d\'origine remis : la chaîne redevient valide');
let removed;
await store.write(d => { removed = d.audit.splice(d.audit.findIndex(a => a.id === victimId), 1)[0]; });
v = await admin('GET', '/api/audit/verify');
ok(v.json.ok === false, 'ligne effacée de la base : détectée', v.json.issues);
await store.write(d => { d.audit.splice(d.audit.findIndex(a => a.seq === removed.seq - 1), 0, removed); });
ok((await admin('GET', '/api/audit/verify')).json.ok === true, 'ligne remise : chaîne valide');

// Restauration d'une sauvegarde : le journal en vigueur est conservé
const snap = await admin('POST', '/api/backups', { note: 'avant' });
const snapName = snap.json.backup.name;
await admin('PATCH', `/api/organizers/${org.id}`, { status: 'approved', plan: 'online' });
const marker = `Marqueur ${Date.now()}`;
await store.write(d => { appendAudit(d, { id: 'x', name: 'Test', role: 'admin' }, marker, 'après la sauvegarde'); });
const seqBefore = store.read().auditHead.seq;
const rr = await admin('POST', `/api/backups/${snapName}/restore`);
ok(rr.status === 200, 'restauration d\'une ancienne sauvegarde acceptée', rr.json);
const after = store.read();
ok(after.audit.some(a => a.action === marker), 'après restauration : les actions faites APRÈS la sauvegarde restent dans le journal');
ok(after.audit.some(a => a.action.startsWith('Restauration')) && after.auditHead.seq > seqBefore && verifyAudit(after).ok, 'restauration tracée, chaîne continue et intacte');

// Vie privée : adresse et détail masqués à l'échéance sans casser la chaîne
const oldIso = new Date(Date.now() - 1500 * 86400_000).toISOString();
await store.write(d => {
  const e = appendAudit(d, { id: 'u1', name: 'Alice', role: 'admin' }, 'Connexion bloquée', '5 essais erronés depuis 203.0.113.9', oldIso);
  e.ip = '203.0.113.9';
});
await store.write(d => applyRetention(d, Date.now()));
const masked = store.read().audit.find(a => a.at === oldIso && a.action === 'Connexion bloquée');
const v2 = verifyAudit(store.read());
ok(masked && !masked.ip && /adresse masquée/.test(masked.details) && v2.ok && v2.masked >= 1, 'conservation : adresse masquée, chaîne toujours valide', { masked, v: { ok: v2.ok, masked: v2.masked, issues: v2.issues } });

srv.close();
finish('Journal d\'audit');
