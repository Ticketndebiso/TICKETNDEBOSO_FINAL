// 3.0.1 : capacité et performance. Mesure (stockage fichier réel, serveur HTTP réel, FlexPay simulé) :
//   lectures publiques, connexions et inscriptions (PBKDF2 600 000 tours), achats Mobile Money simultanés (sans survente),
//   et croissance des données (50 000 billets : taille sur disque, rechargement, mémoire).
// Les seuils sont volontairement larges : ils détectent une régression grave, pas un petit écart de machine.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/capacite.test.mjs   (CAP_BILLETS=50000 par défaut)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bootApp, check, client, fakeFlexPay, finish, sleep } from './qa-outils.mjs';
import { createFileStore, loadFileDb } from '../store.mjs';
import { setDataKey } from '../auth.mjs';
import { callbackTokenOf } from '../payments.mjs';

setDataKey('cle-de-test-capacite-2026-assez-longue-pour-aes');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-cap-'));
const fp = fakeFlexPay();
const ctx = await bootApp({ payment: fp, store: createFileStore(dir) });
const { admin, store, B, srv } = ctx;
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const mb = n => Math.round(n / 1048576);
async function pool(n, conc, fn) {
  const lat = new Array(n); let next = 0;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: conc }, async () => { while (next < n) { const i = next++; const s = performance.now(); await fn(i); lat[i] = performance.now() - s; } }));
  return { lat, ms: Date.now() - t0, rate: Math.round(n / ((Date.now() - t0) / 1000)) };
}
const report = {};

// A. Lectures publiques (page d'accueil, catalogue) : 600 requêtes, 50 en parallèle, adresses différentes (limite par adresse)
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
for (let i = 0; i < 20; i++) await admin('POST', '/api/events', { standardGates: ['P1'], title: `Événement ${i}`, venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 500 });
let errs = 0;
let r = await pool(600, 50, async i => { const x = await client(B, `203.0.113.${(i % 250) + 1}`)('GET', '/api/public/events'); if (x.status !== 200) errs++; });
report.lectures = { rps: r.rate, p50: Math.round(pct(r.lat, .5)), p95: Math.round(pct(r.lat, .95)) };
check(errs === 0 && r.rate >= 100, `lectures publiques : ${r.rate} requêtes/s, médiane ${report.lectures.p50} ms, p95 ${report.lectures.p95} ms, ${errs} erreur(s)`);

// B. Inscriptions (PBKDF2) puis connexions
const cl = [];
r = await pool(40, 8, async i => { const c = client(B, `198.18.0.${(i % 250) + 1}`); const x = await c('POST', '/api/public/register', { name: `Client Cap ${i}`, phone: `0993${String(100000 + i)}`, email: `cap${i}@ex.cd`, password: `Cap-Client-${i}-2026x`, acceptPrivacy: true }); if (x.status !== 201) errs++; else cl[i] = c; });
report.inscriptions = { rate: r.rate, p95: Math.round(pct(r.lat, .95)) };
check(errs === 0 && r.rate >= 3, `inscriptions : ${r.rate}/s (hachage PBKDF2), p95 ${report.inscriptions.p95} ms`);
r = await pool(40, 8, async i => { const x = await client(B, `198.19.0.${(i % 250) + 1}`)('POST', '/api/auth/login', { login: `0993${String(100000 + i)}`, password: `Cap-Client-${i}-2026x` }); if (x.status !== 200) errs++; });
report.connexions = { rate: r.rate, p95: Math.round(pct(r.lat, .95)) };
check(errs === 0 && r.rate >= 3, `connexions : ${r.rate}/s, p95 ${report.connexions.p95} ms`);

// C. Achats Mobile Money simultanés : 150 acheteurs pour 100 places, aucun billet en trop
const hot = (await admin('POST', '/api/events', { standardGates: ['P1'], title: 'Concert complet', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100 })).json.result;
const buyers = [];
for (let i = 0; i < 150; i++) { const c = client(B, `192.0.2.${(i % 250) + 1}`); const x = await c('POST', '/api/public/register', { name: `Acheteur ${i}`, phone: `0994${String(100000 + i)}`, email: `ach${i}@ex.cd`, password: `Ach-Client-${i}-2026x`, acceptPrivacy: true }); if (x.status === 201) buyers.push(c); }
const orders = [];
r = await pool(buyers.length, 30, async i => { const x = await buyers[i]('POST', '/api/orders', { eventId: hot.id, tierName: 'Standard', quantity: 1, method: 'mobile' }); if (x.json?.order) orders.push(x.json.order); });
report.commandes = { rate: r.rate, p95: Math.round(pct(r.lat, .95)), creees: orders.length };
for (const o of orders) fp.outcome.set(o.reference, 'paid');
await sleep(1200); // le serveur espace d'une seconde deux vérifications d'une même commande
// FlexPay rappelle le serveur pour chaque paiement (en parallèle) : le serveur vérifie auprès de FlexPay puis émet le billet
const ping = o => fetch(`${B}/api/payments/flexpay/callback?t=${callbackTokenOf(o.reference)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: o.reference, status: '0', code: '0' }) });
r = await pool(orders.length, 30, async i => { await ping(orders[i]); });
report.confirmations = { rate: r.rate };
for (let k = 0; k < 20 && store.read().orders.filter(o => o.eventId === hot.id && o.status === 'paid').length < orders.length; k++) await sleep(500);
const db = store.read();
const passes = db.passes.filter(p => p.eventId === hot.id).length;
const paid = db.orders.filter(o => o.eventId === hot.id && o.status === 'paid').length;
report.survente = { places: 100, billets: passes, payees: paid };
check(passes <= 100 && orders.length <= 100 && paid === orders.length, `aucune survente : ${orders.length} commandes acceptées sur 150 demandes pour 100 places, ${paid} payées, ${passes} billets émis (${report.confirmations.rate} confirmations/s)`);
check(report.commandes.rate >= 5, `création de commandes : ${report.commandes.rate}/s, p95 ${report.commandes.p95} ms`);
check(db.passes.filter(p => p.eventId === hot.id).every((p, i, a) => a.findIndex(q => q.id === p.id) === i), 'aucun billet en double');

// D. Croissance des données : 50 000 billets dans le stockage fichier
const N = Number(process.env.CAP_BILLETS) || 50000;
const big = (await admin('POST', '/api/events', { standardGates: ['P1'], title: 'Grand stade', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: N })).json.result;
let t0 = Date.now();
for (let n = 0; n < N; n += 5000) {
  await store.write(d => { for (let i = n; i < Math.min(N, n + 5000); i++) d.passes.push({ id: `cap-${i}`, eventId: big.id, tierName: 'Standard', holderName: `Porteur ${i}`, code: `TNB-CAP-${i}`, status: 'valid', createdAt: new Date().toISOString(), qrPayload: `qr-${i}-`.padEnd(60, 'x') }); });
}
const tWrite = Date.now() - t0;
const files = fs.readdirSync(dir).map(f => ({ f, size: fs.statSync(path.join(dir, f)).size }));
const disk = files.reduce((s, x) => s + x.size, 0);
t0 = Date.now(); loadFileDb(dir); const tLoad = Date.now() - t0;
const rss = process.memoryUsage().rss;
report.donnees = { billets: N, ecriture_ms: tWrite, disque_Mo: +(disk / 1048576).toFixed(1), rechargement_ms: tLoad, memoire_Mo: mb(rss) };
check(tLoad < 30_000, `${N} billets : écriture ${tWrite} ms, ${(disk / 1048576).toFixed(1)} Mo sur disque, rechargement ${tLoad} ms, mémoire du processus ${mb(rss)} Mo`);
t0 = Date.now(); const st = await client(B, '203.0.113.250')('GET', '/api/public/events'); const tRead = Date.now() - t0;
check(st.status === 200 && tRead < 2000, `lecture publique avec ${N} billets en base : ${tRead} ms`);
console.log('RAPPORT_CAPACITE ' + JSON.stringify(report));
srv.close(); fs.rmSync(dir, { recursive: true, force: true });
finish('Capacité et performance');
