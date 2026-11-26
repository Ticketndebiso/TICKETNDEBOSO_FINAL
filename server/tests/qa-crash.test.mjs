// QA : cohérence après plantage — serveur réel (stockage fichier) tué par kill -9 EN PLEINE rafale de ventes au
// guichet, ventes en ligne (simulation), scans en ligne et hors ligne, demandes et validations de reversements.
// Après chaque coupure : base relue depuis le disque, aucune opération confirmée (HTTP 200/201) perdue,
// compteurs cohérents, pas de survente, journal lisible ; puis redémarrage. Répété ROUNDS fois.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/qa-crash.test.mjs   (ROUNDS=6 par défaut)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check, finish, client, startServer, kill9, sleep } from './qa-outils.mjs';
import { TEAM, NEW_PW, activate, configureMomo } from './equipe.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { loadFileDb } from '../store.mjs';

const ROUNDS = Number(process.env.ROUNDS) || 6;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-qa-crash-'));
let s = await startServer(dir);
let ip = 10;
const mk = () => client(s.base, `192.0.2.${(ip++ % 200) + 20}`);
const logIn = async (login, password) => { const c = mk(); const r = await c('POST', '/api/auth/login', { login, password }); if (r.status !== 200) throw new Error(`login ${login} ${r.status} ${JSON.stringify(r.json)}`); return c; };

// ----- Mise en place (une fois) -----
let admin = mk();
const setup = await admin('POST', '/api/setup', { setupCode: 'code-qa-crash', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
for (const t of setup.json.team) await activate(mk, t.login, t.temporaryPassword, NEW_PW[t.role]);
let team = { ceo: await logIn(TEAM.ceo.login, NEW_PW.ceo), commercial: await logIn(TEAM.commercial.login, NEW_PW.commercial), finance: await logIn(TEAM.finance.login, NEW_PW.finance), admin };
await configureMomo(team.finance); // 2.11.0
const orgLogin = 'orga.crash@ex.cd';
let r = await admin('POST', '/api/users', { role: 'organizer', name: 'Orga Crash', login: orgLogin, email: orgLogin, phone: '0814000001', organizationName: 'Crash SARL', plan: 'online', onboarding: true, documents: ['RCCM'] });
const orgId = r.json.user.id;
let org = await activate(mk, orgLogin, r.json.temporaryPassword, 'Orga-Crash-Kinshasa-2026x');
await org('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await org('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0814000001', accountName: 'Orga Crash' });
await team.finance('POST', `/api/organizers/${orgId}/verify-payout`, {});
const E1 = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Rafale', venue: 'Stade', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 600, vipPriceUSD: 30, vipCap: 40, ownerId: orgId })).json.result;
const E2 = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Soldé', venue: 'Salle', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 500, ownerId: orgId })).json.result;
for (let i = 0; i < 4; i++) await admin('POST', '/api/passes/sell', { eventId: E2.id, tierName: 'Standard', holderName: `Cash ${i}`, quantity: 50 });
await admin('PATCH', `/api/events/${E2.id}`, { eventDate: new Date(Date.now() - 3600_000).toISOString() });
await org('POST', `/api/events/${E2.id}/end`);
r = await admin('POST', `/api/events/${E2.id}/close`);
r = await team.finance('POST', '/api/deposits', { eventId: E2.id, amountUSD: '2000', reference: 'BORD-CRASH-1' });
check(r.status === 200, 'mise en place : événement soldé clos, espèces déposées');

const acked = { passes: new Set(), entries: new Set(), payouts: new Map(), orders: new Map() }; // payout id → statut confirmé
const qrOf = new Map();
const RANK = { pending: 0, ceo_approved: 1, commercial_approved: 2, admin_approved: 3, completed: 4, rejected: 4 };
let clientN = 0;
async function newBuyer() {
  clientN++;
  const c = mk();
  const n = String(clientN).padStart(5, '0');
  const x = await c('POST', '/api/public/register', { name: `Acheteur ${n}`, phone: `09940${n}`, password: `Acheteur-${n}-x`, acceptPrivacy: true });
  if (x.status !== 201 && !globalThis.__regErr) { globalThis.__regErr = 1; console.log('  inscription', x.status, JSON.stringify(x.json).slice(0, 200)); }
  return x.status === 201 ? c : null;
}

for (let round = 1; round <= ROUNDS; round++) {
  let stop = false;
  const streams = [];
  const buyers = [];
  for (let i = 0; i < 10; i++) { const c = await newBuyer(); if (c) buyers.push(c); }
  // Ventes au guichet (3 flux)
  for (let k = 0; k < 3; k++) streams.push((async () => {
    while (!stop) {
      const x = await admin('POST', '/api/passes/sell', { eventId: E1.id, tierName: k === 2 ? 'VIP' : 'Standard', holderName: `R${round} G${k}`, quantity: 1 + (k % 2) }).catch(() => null);
      if (x?.status === 200) for (const p of x.json.result.passes) { acked.passes.add(p.passCode); qrOf.set(p.passCode, p.qrPayload); }
    }
  })());
  // Scans en ligne de billets confirmés (2 flux) + synchronisation hors ligne en double
  const pool = () => [...acked.passes];
  streams.push((async () => {
    const st = (await admin('GET', '/api/state').catch(() => null))?.json;
    for (const p of st?.passes || []) if (p.qrPayload) qrOf.set(p.passCode, p.qrPayload);
  })());
  for (let k = 0; k < 2; k++) streams.push((async () => {
    await sleep(30);
    while (!stop) {
      const codes = pool().filter(c => qrOf.has(c) && !acked.entries.has(c));
      if (!codes.length) { await sleep(10); continue; }
      const code = codes[Math.floor(Math.random() * codes.length)];
      const x = k === 0
        ? await admin('POST', '/api/scan', { code: qrOf.get(code), gate: `Porte ${k}` }).catch(() => null)
        : await admin('POST', '/api/scan/sync', { scans: [{ qr: qrOf.get(code), gate: 'Porte H', timestamp: new Date().toISOString() }, { qr: qrOf.get(code), gate: 'Porte H', timestamp: new Date().toISOString() }] }).catch(() => null);
      if (x?.status === 200) {
        const outc = k === 0 ? [x.json.result.outcome] : x.json.result.results.map(y => y.outcome);
        if (outc.includes('valid_entry')) acked.entries.add(code);
      }
    }
  })());
  // Ventes en ligne simulées (2 flux)
  for (let k = 0; k < 2; k++) streams.push((async () => {
    while (!stop) {
      const c = buyers.pop();
      if (!c) { await sleep(20); continue; }
      const o = await c('POST', '/api/orders', { eventId: E1.id, tierName: 'Standard', quantity: 2, method: 'mobile' }).catch(() => null);
      if (o?.status !== 201) { if (!globalThis.__oErr) { globalThis.__oErr = 1; console.log('  commande', o?.status, String(JSON.stringify(o?.json)).slice(0, 200)); } continue; }
      acked.orders.set(o.json.order.id, 'pending');
      const p = await c('POST', `/api/orders/${o.json.order.id}/simulate`, { outcome: 'paid' }).catch(() => null);
      if (p?.status === 200) { acked.orders.set(o.json.order.id, 'paid'); for (const t of p.json.order.passes) acked.passes.add(t.passCode); }
    }
  })());
  // Reversements (au plus 10 demandes / 24 h pour un compte : 1 par manche)
  streams.push((async () => {
    const x = await org('POST', '/api/payouts', { eventId: E2.id, amountUSD: 7 }).catch(() => null);
    if (x?.status !== 200) { console.log('  demande de reversement', x?.status, String(JSON.stringify(x?.json)).slice(0, 200)); return; }
    const id = x.json.result.id;
    acked.payouts.set(id, 'pending');
    for (const [who, body] of [[team.ceo, { status: 'approved' }], [team.commercial, { status: 'approved' }], [team.admin, { status: 'approved' }], [team.finance, { status: 'completed', reference: `MP-CRASH-${round}` }]]) {
      if (stop) return;
      const y = await who('PATCH', `/api/payouts/${id}`, body).catch(() => null);
      if (y?.status === 200) acked.payouts.set(id, y.json.result.status); else return;
    }
  })());
  await sleep(150 + Math.floor(Math.random() * 500));
  await kill9(s); // coupure en pleine rafale
  stop = true;
  await Promise.allSettled(streams);
  if (/MODIFICATION NON ENREGISTRÉE/.test(s.log())) check(false, `manche ${round} : contrôle du suivi en échec (modification non enregistrée)`, s.log().slice(-500));

  // ----- Relecture depuis le disque (exactement ce que le prochain démarrage verra) -----
  let loaded = null, err = null;
  try { loaded = loadFileDb(dir); } catch (e) { err = e; }
  check(!err, `manche ${round} : données relisibles après kill -9 ${loaded?.truncatedTail ? '(dernière ligne incomplète ignorée)' : ''}`, err?.message);
  if (!loaded) break;
  const d = loaded.db;
  const codes = new Set(d.passes.map(p => p.passCode));
  const lostP = [...acked.passes].filter(c => !codes.has(c));
  check(lostP.length === 0, `manche ${round} : ${acked.passes.size} billets confirmés, ${lostP.length} perdu(s)`, lostP.slice(0, 5));
  const byCode = new Map(d.passes.map(p => [p.passCode, p]));
  const lostE = [...acked.entries].filter(c => byCode.get(c)?.status !== 'used');
  check(lostE.length === 0, `manche ${round} : ${acked.entries.size} entrées confirmées, ${lostE.length} redevenue(s) valable(s) (seconde entrée possible)`, lostE.slice(0, 5));
  const lostPay = [...acked.payouts].filter(([id, st]) => { const p = d.payouts.find(x => x.id === id); return !p || RANK[p.status] < RANK[st]; });
  check(lostPay.length === 0, `manche ${round} : ${acked.payouts.size} reversement(s) suivis, ${lostPay.length} décision(s) confirmée(s) perdue(s)`, lostPay);
  const lostO = [...acked.orders].filter(([id, st]) => { const o = d.orders.find(x => x.id === id); return !o || (st === 'paid' && o.status !== 'paid'); });
  check(lostO.length === 0, `manche ${round} : ${acked.orders.size} commande(s), ${lostO.length} confirmée(s) perdue(s)`, lostO.slice(0, 3));
  for (const e of d.events.filter(x => x.id === E1.id || x.id === E2.id)) for (const t of e.tiers) {
    const n = d.passes.filter(p => p.eventId === e.id && p.tierName === t.name).length;
    check(t.sold === n && n <= t.capacity, `manche ${round} : ${e.title}/${t.name} sold=${t.sold} = billets ${n} ≤ ${t.capacity}`);
  }
  const paidOrders = d.orders.filter(o => o.status === 'paid');
  check(paidOrders.every(o => (o.passIds || []).length === o.quantity && o.passIds.every(id => d.passes.some(p => p.id === id))), `manche ${round} : chaque commande payée a ses billets (pas d'écriture partielle)`);
  const usedLogs = new Map();
  for (const l of d.logs) if (l.result === 'granted') usedLogs.set(l.passCode, (usedLogs.get(l.passCode) || 0) + 1);
  check([...usedLogs.values()].every(n => n === 1), `manche ${round} : au plus une entrée accordée par billet dans le journal des scans`);
  check(d.passes.filter(p => p.status === 'used').length === usedLogs.size, `manche ${round} : billets « utilisés » (${d.passes.filter(p => p.status === 'used').length}) = entrées accordées (${usedLogs.size})`);
  const paidOut = d.payouts.filter(p => p.eventId === E2.id && p.status !== 'rejected').reduce((n, p) => n + p.amountUSD, 0);
  check(paidOut <= 1800 + 0.005, `manche ${round} : reversements ${paidOut} $ ≤ part nette 1800 $`);

  // ----- Redémarrage -----
  s = await startServer(dir);
  check(s.exitCode === null, `manche ${round} : redémarrage normal`, s.log().slice(-400));
  if (s.exitCode !== null) break;
  admin = await logIn('chef', 'Gombe-Kin-2026');
  team = { ceo: await logIn(TEAM.ceo.login, NEW_PW.ceo), commercial: await logIn(TEAM.commercial.login, NEW_PW.commercial), finance: await logIn(TEAM.finance.login, NEW_PW.finance), admin };
  org = await logIn(orgLogin, 'Orga-Crash-Kinshasa-2026x');
  // Les reversements restés à mi-chemin du circuit continuent normalement (pas de blocage après coupure).
  for (const [id, st] of acked.payouts) if (st !== 'completed') {
    const seq = [[team.ceo, { status: 'approved' }], [team.commercial, { status: 'approved' }], [team.admin, { status: 'approved' }], [team.finance, { status: 'completed', reference: `MP-REPRISE-${id.slice(-4)}` }]];
    for (const [who, body] of seq.slice(RANK[st])) { const y = await who('PATCH', `/api/payouts/${id}`, body); if (y.status === 200) acked.payouts.set(id, y.json.result.status); }
  }
}
await kill9(s);
fs.rmSync(dir, { recursive: true, force: true });
finish('QA plantages');
