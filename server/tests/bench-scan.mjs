// 3.10.93 : mesure de la latence du scan (serveur, stockage fichier réel avec fsync). Autonome : node server/tests/bench-scan.mjs
// Variables : BENCH_PASSES (billets déjà en base, 20000), BENCH_LOGS (lignes de journal, 100000), BENCH_N (scans mesurés, 400).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bootApp, verifiedOrganizer, client } from './qa-outils.mjs';
import { createFileStore } from '../store.mjs';

const PASSES = Number(process.env.BENCH_PASSES) || 20000, LOGS = Number(process.env.BENCH_LOGS) || 100000, N = Number(process.env.BENCH_N) || 400;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-bench-'));
const store = createFileStore(dir);
const ctx = await bootApp({ store });
const { admin, B } = ctx;
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const ev = (await A.c('POST', '/api/events', { standardGates: ['Porte 1'], title: 'Bench', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: PASSES + 1000, gateCount: 1 })).json.result;
const sold = [];
for (let n = 0; n < PASSES; n += 50) sold.push(...(await A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Lot', quantity: Math.min(50, PASSES - n) })).json.result.passes);
// Journal de contrôle déjà volumineux (jour de gros événement).
await store.write(d => { const base = Date.now() - 86400_000; const rows = Array.from({ length: LOGS }, (_, i) => ({ id: `log_b${i}`, timestamp: new Date(base + i).toISOString(), passId: 'x', passCode: 'x', holderName: 'x', eventId: ev.id, eventTitle: 'Bench', tierName: 'Standard', gate: 'Porte 1', scannedBy: 'x', scannedById: 'x', result: 'granted', notes: 'x' })); d.logs = rows.concat(d.logs).slice(0, 100000); });
const pw = (await admin('POST', '/api/users', { name: 'Agent Bench', login: 'agent.bench', role: 'agent' })).json.temporaryPassword;
const ag = client(B);
await ag('POST', '/api/auth/login', { login: 'agent.bench', password: pw });
await ag('POST', '/api/auth/password', { currentPassword: pw, newPassword: 'Gombe-Bench-2026x' });
const scan = s => ag('POST', '/api/scan', { code: s.qrPayload, gate: 'Porte 1', eventId: ev.id });
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const stat = (label, a) => { a.sort((x, y) => x - y); console.log(`${label.padEnd(34)} médiane ${pct(a, .5).toFixed(2)} ms · p95 ${pct(a, .95).toFixed(2)} ms · max ${a[a.length - 1].toFixed(2)} ms`); };
for (let i = 0; i < 20; i++) await scan(sold[i]); // chauffe
let lat = [];
for (let i = 20; i < 20 + N; i++) { const t = performance.now(); const r = await scan(sold[i]); lat.push(performance.now() - t); if (r.json.result.outcome !== 'valid_entry') throw new Error('scan refusé ' + JSON.stringify(r.json)); }
stat(`scan séquentiel (${N})`, lat);
const t0 = performance.now();
const rest = sold.slice(20 + N, 20 + N + 600); const par = [];
await Promise.all(Array.from({ length: 30 }, async () => { while (rest.length) { const s = rest.pop(); const t = performance.now(); await scan(s); par.push(performance.now() - t); } }));
stat('scan en parallèle (30 portiques)', par);
console.log(`débit : ${Math.round(par.length / ((performance.now() - t0) / 1000))} scans/s`);
// Hors ligne : relecture d'un lot
const batch = sold.slice(20 + N + 600, 20 + N + 1100).map(s => ({ qr: s.qrPayload, gate: 'Porte 1', timestamp: new Date().toISOString() }));
let t = performance.now(); const rs = await ag('POST', '/api/scan/sync', { scans: batch }); console.log(`synchronisation de ${batch.length} scans hors ligne : ${(performance.now() - t).toFixed(0)} ms (${rs.status})`);
t = performance.now(); await ag('GET', '/api/state'); console.log(`GET /api/state : ${(performance.now() - t).toFixed(0)} ms`);
ctx.srv.close(); await store.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0);
