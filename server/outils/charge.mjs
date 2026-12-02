// server/outils/charge.mjs — mesure de charge reproductible (3.10.93).
// Stockage FICHIER durable (fsync, comme en production), serveur réel en mémoire de test, requêtes HTTP réelles.
// Usage : node server/outils/charge.mjs            (défaut : 20 000 billets, 2 000 ventes guichet, 2 000 scans)
//         CHARGE_BILLETS=50000 CHARGE_SCANS=5000 node server/outils/charge.mjs
// Ne touche à aucune donnée réelle : tout est créé dans un dossier temporaire supprimé à la fin.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFileStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, client, verifiedOrganizer } from '../tests/qa-outils.mjs';

const env = (k, d) => Number(process.env[k]) || d;
const TOTAL = env('CHARGE_BILLETS', 20000), SALES = env('CHARGE_VENTES', 2000), SCANS = env('CHARGE_SCANS', 2000), CONC = env('CHARGE_CONCURRENCE', 40);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-charge-'));
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;
const stat = (label, ms, wall, n) => console.log(`  ${label.padEnd(34)} ${String(n).padStart(6)} req | ${(n / (wall / 1000)).toFixed(0).padStart(5)} /s | médiane ${pct(ms, .5).toFixed(0)} ms | p95 ${pct(ms, .95).toFixed(0)} ms | max ${Math.max(...ms).toFixed(0)} ms`);
const mb = n => (n / 1048576).toFixed(1);
async function pool(items, conc, fn) {
  const lat = []; let i = 0, errors = {}; const t0 = performance.now();
  await Promise.all(Array.from({ length: conc }, async (_, w) => { while (i < items.length) { const k = i++; const t = performance.now(); const r = await fn(items[k], w); lat.push(performance.now() - t); if (r && r.status >= 400) { errors[r.status] = (errors[r.status] || 0) + 1; if (!errors.exemple) Object.defineProperty(errors, 'exemple', { value: JSON.stringify(r.json).slice(0, 140), enumerable: true }); } } }));
  return { lat, wall: performance.now() - t0, errors };
}

console.log(`Mesure de charge — ${TOTAL} billets, ${SALES} ventes guichet, ${SCANS} scans, concurrence ${CONC} (Node ${process.version}, ${os.cpus().length} cœur(s))`);
const store = createFileStore(dir);
const ctx = await bootApp({ payment: createPaymentProvider({}), store });
const { admin, B } = ctx;
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 5 * 86400_000).toISOString();
const ev = (await A.c('POST', '/api/events', { standardGates: ['Porte A'], title: 'Charge', venue: 'Stade', city: 'Kinshasa', eventDate: future, endsAt: new Date(Date.parse(future) + 6 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: TOTAL + SALES + 400, plan: 'online' })).json.result;
if (!ev?.id) throw new Error('événement non créé');

const sizeOf = async c => { const t = performance.now(); const r = await c('GET', '/api/state'); return { ms: performance.now() - t, bytes: JSON.stringify(r.json).length }; };
console.log('\n1. Génération de plages (5 000 billets par plage) et poids de l\'état envoyé à l\'écran');
let made = 0;
while (made < TOTAL) {
  const n = Math.min(5000, TOTAL - made);
  const t = performance.now();
  const r = await A.c('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', name: `Plage ${made}`, startNumber: made + 1, endNumber: made + n });
  if (r.status !== 200) { console.log('  plage refusée', r.status, JSON.stringify(r.json).slice(0, 120)); break; }
  made += n;
  const a = await sizeOf(admin), o = await sizeOf(A.c);
  console.log(`  ${String(made).padStart(6)} billets : plage en ${(performance.now() - t).toFixed(0)} ms | état administrateur ${mb(a.bytes)} Mo en ${a.ms.toFixed(0)} ms | état organisateur ${mb(o.bytes)} Mo en ${o.ms.toFixed(0)} ms`);
}

// Postes de vente et de portique : adresses différentes (la limite de requêtes s'applique par adresse, comme en production).
const gates = await Promise.all(Array.from({ length: 8 }, async (_, i) => { const c = client(B, `203.0.113.${10 + i}`); const r = await c('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' }); if (r.status !== 200) throw new Error(`login poste ${i} : ${r.status}`); return c; }));
console.log('\n2. Ventes au guichet (écriture durable à chaque vente)');
const seqSales = await pool(Array.from({ length: Math.min(200, SALES) }), 1, () => gates[0]('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Client', quantity: 1 }));
stat('ventes une par une', seqSales.lat, seqSales.wall, seqSales.lat.length);
const conSales = await pool(Array.from({ length: SALES }), 20, (_, w) => gates[w % gates.length]('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Client', quantity: 1 }));
stat('ventes simultanées (20 postes)', conSales.lat, conSales.wall, conSales.lat.length);
if (Object.keys(conSales.errors).length) console.log('  refus :', JSON.stringify(conSales.errors));

console.log('\n3. Scans au portique (plusieurs postes, adresses différentes)');
const sold = store.read().passes.filter(p => p.eventId === ev.id && p.holderName === 'Client').slice(0, SCANS);
const scans = await pool(sold, CONC, (p, w) => gates[w % gates.length]('POST', '/api/scan', { code: p.qrPayload, gate: 'Porte A' }));
stat('premiers scans (entrées)', scans.lat, scans.wall, scans.lat.length);
const rescans = await pool(sold.slice(0, 500), CONC, (p, w) => gates[w % gates.length]('POST', '/api/scan', { code: p.qrPayload, gate: 'Porte A' }));
stat('deuxièmes scans (refus doublon)', rescans.lat, rescans.wall, rescans.lat.length);
if (Object.keys(scans.errors).length) console.log('  refus :', JSON.stringify(scans.errors));

console.log('\n4. Lecture pendant l\'activité');
const reads = await pool(Array.from({ length: 30 }), 6, (_, w) => gates[w % gates.length]('GET', '/api/state'));
stat('état administrateur (6 écrans)', reads.lat, reads.wall, reads.lat.length);
const a = await sizeOf(gates[7]);
console.log(`  état final administrateur : ${mb(a.bytes)} Mo`);

console.log('\n5. Disque, mémoire, redémarrage');
const files = fs.readdirSync(dir).filter(f => /^kolapass\./.test(f)).map(f => `${f} ${mb(fs.statSync(path.join(dir, f)).size)} Mo`);
console.log(`  fichiers : ${files.join(' | ')} | mémoire du processus : ${mb(process.memoryUsage().rss)} Mo`);
ctx.srv.close();
await store.close?.();
const t = performance.now();
const again = createFileStore(dir);
console.log(`  rechargement de la base au démarrage : ${(performance.now() - t).toFixed(0)} ms (${again.read().passes.length} billets)`);
await again.close?.();
fs.rmSync(dir, { recursive: true, force: true });
process.exit(0);
