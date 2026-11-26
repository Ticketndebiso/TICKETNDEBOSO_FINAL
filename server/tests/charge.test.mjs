// 2.13.0 : tenue en charge (évolution). 3 000 billets vendus, puis scannés en parallèle par 12 portiques,
// plus un rejeu complet : zéro double entrée, aucune erreur serveur, durée mesurée.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/charge.test.mjs
import { bootApp, verifiedOrganizer, client, check, finish } from './qa-outils.mjs';

const N = Number(process.env.CHARGE_BILLETS) || 3000, GATES = 12;
const ctx = await bootApp();
const { admin, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const gates = Array.from({ length: GATES }, (_, i) => `Porte ${i + 1}`);
const ev = (await A.c('POST', '/api/events', { standardGates: gates, title: 'Charge', venue: 'Stade des Martyrs', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: N })).json.result;
let t0 = Date.now();
const sold = [];
for (let n = 0; n < N; n += 50) sold.push(...(await A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Lot', quantity: Math.min(50, N - n) })).json.result.passes);
const tSell = Date.now() - t0;
check(sold.length === N, `${N} billets émis en ${tSell} ms`);

const agents = [];
for (let i = 0; i < GATES; i++) {
  const login = `agent.ch${i}`;
  const pw = (await admin('POST', '/api/users', { name: login, login, role: 'agent' })).json.temporaryPassword;
  const c = client(B);
  await c('POST', '/api/auth/login', { login, password: pw });
  await c('POST', '/api/auth/password', { currentPassword: pw, newPassword: `Gombe-Charge-${i}-2026x` });
  agents.push(c);
}
const scan = (i, s) => agents[i % GATES]('POST', '/api/scan', { code: s.qrPayload, gate: gates[i % GATES] });
t0 = Date.now();
// Chaque portique envoie ses scans par petites rafales (5 en même temps), comme des agents réels.
async function wave(list, shift) {
  const out = new Array(list.length); let next = 0;
  const worker = async () => { while (next < list.length) { const i = next++; out[i] = await scan(i + shift, list[i]); } };
  await Promise.all(Array.from({ length: GATES * 5 }, worker));
  return out;
}
const res = await wave(sold, 0);
const tScan = Date.now() - t0;
const ok = res.filter(r => r.json?.result?.outcome === 'valid_entry').length;
check(ok === N, `${N} scans (60 en parallèle) : ${ok} entrées valides, ${Math.round(N / (tScan / 1000))} scans/s (${tScan} ms)`);
check(res.every(r => r.status < 500), 'aucune erreur serveur (5xx) pendant la charge');
const granted = store.read().logs.filter(l => l.result === 'granted').length;
check(granted === N, `journal : exactement ${granted} entrées accordées`);

// Rejeu de tous les billets : aucune seconde entrée
t0 = Date.now();
const again = await wave(sold, 1);
check(again.every(r => r.json?.result?.outcome !== 'valid_entry'), `rejeu des ${N} billets : aucune seconde entrée (${Date.now() - t0} ms)`);
check(store.read().logs.filter(l => l.result === 'granted').length === N, 'toujours exactement N entrées accordées après le rejeu');
check(tScan < 60_000, `durée des ${N} scans sous 60 s (${tScan} ms)`);
ctx.srv.close();
finish(`Tenue en charge (${N} billets, ${GATES} portiques)`);
