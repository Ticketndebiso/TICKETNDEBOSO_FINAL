// 3.10.93 : résumé du contrôle d'accès pour l'application des agents (billets scannés / non scannés, coût). Autonome : node server/tests/resume-scan.test.mjs
import { bootApp, check, finish, verifiedOrganizer, client } from './qa-outils.mjs';
import { activate } from './equipe.mjs';

const ctx = await bootApp();
const { admin, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const Z = await verifiedOrganizer(ctx);
const H = 3600_000, D = 24 * H;
const iso = ms => new Date(ms).toISOString();
const start = Date.now() + 5 * D;
const base = { venue: 'Stade', city: 'Kinshasa', standardPriceUSD: 10, standardCap: 200, vipPriceUSD: 40, vipCap: 50, gateCount: 1, eventDate: iso(start), endsAt: iso(start + 5 * H) };
const E = (await admin('POST', '/api/events', { ...base, title: 'Concert Résumé', ownerId: A.id })).json.result;
const F = (await admin('POST', '/api/events', { ...base, title: 'Autre Événement', ownerId: Z.id })).json.result;

// Agent de contrôle
const ag = await admin('POST', '/api/users', { name: 'Agent Résumé', login: 'agent.resume', role: 'agent' });
check(ag.status === 201, 'agent créé', ag.json);
const agent = await activate(() => client(B), 'agent.resume', ag.json.temporaryPassword, 'Agent-Resume-2026x');

// Ventes : 5 Standard + 2 VIP au guichet ; 3 invitations gratuites ; 1 billet annulé
const sell = (e, tier, n, who = 'Client') => admin('POST', '/api/passes/sell', { eventId: e.id, tierName: tier, holderName: who, quantity: n });
const s1 = (await sell(E, 'Standard', 5)).json.result.passes;
const s2 = (await sell(E, 'VIP', 2)).json.result.passes;
await sell(F, 'Standard', 4);
const db0 = store.read();
const price = id => db0.passes.find(p => p.id === id).pricePaidUSD;
check(s1.length === 5 && s2.length === 2, 'ventes faites (5 Standard, 2 VIP)');

let r = await agent('GET', `/api/scan/summary?eventId=${E.id}`);
check(r.status === 200 && r.json.result.events.length === 1, 'agent : résumé d\'un événement', r.json);
let ev = r.json.result.events[0];
check(ev.total === 7 && ev.scanned === 0 && ev.unscanned === 7, 'avant tout scan : 7 billets, 0 scanné, 7 non scannés', ev);
check(ev.unscannedValueUSD === 5 * 10 + 2 * 40, 'coût total des billets non scannés = 130 $', ev.unscannedValueUSD);
check(ev.tiers.find(t => t.name === 'VIP')?.unscanned === 2 && ev.tiers.find(t => t.name === 'Standard')?.unscannedValueUSD === 50, 'détail par catégorie');

// Scans : 3 Standard + 1 VIP entrés
const codeOf = pid => { const p = store.read().passes.find(x => x.id === pid); return JSON.stringify({ code: p.passCode, sig: p.qrSignature.replace('HMAC-SHA256:', '') }); };
for (const p of [s1[0], s1[1], s1[2], s2[0]]) {
  const t = store.read().passes.find(x => x.id === p.id);
  const res = await agent('POST', '/api/scan', { code: codeOf(p.id), gate: t.tierName === 'VIP' ? 'VIP' : 'Porte 1', eventId: E.id });
  check(res.status === 200 && res.json.result.outcome === 'valid_entry', `scan ${t.tierName} accepté`, res.json);
}
r = await agent('GET', `/api/scan/summary?eventId=${E.id}`); ev = r.json.result.events[0];
check(ev.scanned === 4 && ev.unscanned === 3 && ev.rate === 57.1, 'après 4 entrées : 4 scannés, 3 non scannés, 57,1 %', ev);
check(ev.unscannedValueUSD === 2 * 10 + 1 * 40, 'coût des 3 billets restants = 60 $', ev.unscannedValueUSD);
check(ev.gates.some(g => g.gate === 'Porte 1' && g.count === 3) && ev.gates.some(g => g.gate === 'VIP' && g.count === 1), 'entrées par portique');

// Billet annulé : ni scanné ni non scanné
await store.write(d => { d.passes.find(p => p.id === s1[4].id).status = 'cancelled'; });
r = await agent('GET', `/api/scan/summary?eventId=${E.id}`); ev = r.json.result.events[0];
check(ev.total === 6 && ev.blocked === 1 && ev.unscanned === 2 && ev.unscannedValueUSD === 10 + 40, 'billet annulé : sorti des totaux (compté à part)', ev);

// Billet de plage / invitation : compté, mais sans coût
await store.write(d => { const p = d.passes.find(x => x.id === s1[3].id); p.isBatchTicket = true; });
r = await agent('GET', `/api/scan/summary?eventId=${E.id}`); ev = r.json.result.events[0];
check(ev.unscanned === 2 && ev.unscannedValueUSD === 40, 'billet de plage : compté, hors coût', ev);

// Tous les événements + totaux
r = await agent('GET', '/api/scan/summary');
check(r.json.result.events.length === 2 && r.json.result.totals.total === ev.total + 4, 'sans événement : tous les événements en cours et leurs totaux', r.json.result.totals);

// Aucune donnée personnelle
const txt = JSON.stringify(r.json);
check(!/Client|holderName|passCode|Phone|0813/.test(txt), 'réponse sans nom, code ni téléphone');

// Droits
r = await agent('GET', '/api/scan/summary?eventId=inconnu'); check(r.status === 404, 'événement inconnu : 404');
r = await A.c('GET', '/api/scan/summary'); check(r.status === 200 && r.json.result.events.length === 1 && r.json.result.events[0].id === E.id, 'organisateur : seulement ses événements', r.json);
r = await A.c('GET', `/api/scan/summary?eventId=${F.id}`); check(r.status === 404, 'organisateur : l\'événement d\'un autre est introuvable');
r = await ctx.team.ceo('GET', '/api/scan/summary'); check(r.status === 403, 'équipe (CEO) : pas d\'accès');
r = await client(B)('GET', '/api/scan/summary'); check(r.status === 401, 'sans connexion : refusé');

// Événement clos : plus dans le résumé
await store.write(d => { const e = d.events.find(x => x.id === F.id); e.status = 'completed'; });
r = await agent('GET', '/api/scan/summary'); check(r.json.result.events.length === 1, 'événement terminé : retiré du résumé');

// Cache : un nouveau scan change aussitôt le résultat
const before = (await agent('GET', `/api/scan/summary?eventId=${E.id}`)).json.result.events[0].scanned;
await agent('POST', '/api/scan', { code: codeOf(s2[1].id), gate: 'VIP', eventId: E.id });
const after = (await agent('GET', `/api/scan/summary?eventId=${E.id}`)).json.result.events[0].scanned;
check(after === before + 1, 'cache invalidé par un nouveau scan', { before, after });
finish();
