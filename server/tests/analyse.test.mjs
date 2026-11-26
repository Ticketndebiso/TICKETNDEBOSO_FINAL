// Version 2.9.0 — analyse prédictive et objectifs du Chef d'entreprise ; événements visibles de l'équipe.
// Autonome : node server/tests/analyse.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { setDataKey, totpCode } from '../auth.mjs';
import { DEFAULT_DOCUMENTS_VERSION, analyticsOf } from '../kolapass.mjs';
import { TEAM, closeForPayout, createOrganizer, teamClients } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
setDataKey('cle-de-test-analyse-2-9-0-assez-longue-pour-test');
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let ipN = 10;
const mk = (ip = `198.20.0.${ipN++}`) => {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
};
const admin = mk();
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
const team = await teamClients(mk, r.json, admin);
const orga = await createOrganizer(admin, mk, { name: 'Grace Ndaya', organizationName: 'Ndako Prod', email: 'grace@ndako.cd' });
await orga.c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await orga.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0815550199', accountName: 'Grace Ndaya' });
await team.finance('POST', `/api/organizers/${orga.id}/verify-payout`, {});

// --- Objectifs : fixés par le Chef d'entreprise seulement --------------------------------------------------
r = await team.ceo('PUT', '/api/objectives', { period: 'month', targets: { grossUSD: 5000, commissionUSD: 500, tickets: 300, events: 4, organizers: 3 } });
ok(r.status === 200 && r.json.result.month.grossUSD === 5000 && r.json.result.month.updatedBy === 'Chef Entreprise', 'Chef d\'entreprise : objectifs du mois fixés', r.json);
for (const [who, c] of [['Responsable commercial', team.commercial], ['Admin financier', team.finance], ['administrateur', admin], ['organisateur', orga.c]]) {
  r = await c('PUT', '/api/objectives', { period: 'month', targets: { grossUSD: 1 } });
  ok(r.status === 403, `${who} : ne fixe pas les objectifs`);
}
r = await team.ceo('PUT', '/api/objectives', { period: 'semaine', targets: { grossUSD: 1 } });
ok(r.status === 400, 'période inconnue refusée');
r = await team.ceo('PUT', '/api/objectives', { period: 'year', targets: { grossUSD: -5 } });
ok(r.status === 400, 'objectif négatif refusé');
r = await team.ceo('PUT', '/api/objectives', { period: 'year', targets: { grossUSD: '1e12' } });
ok(r.status === 400, 'objectif démesuré refusé');
r = await team.ceo('PUT', '/api/objectives', { period: 'year', targets: { grossUSD: '60000,5', tickets: '3600' } });
ok(r.status === 200 && r.json.result.year.grossUSD === 60000.5 && r.json.result.year.tickets === 3600, 'objectifs de l\'année (virgule décimale acceptée)');
ok(store.read().audit.some(a => a.action === 'Objectifs fixés'), 'objectifs tracés dans le journal');

// --- Données : ventes sur plusieurs mois -------------------------------------------------------------------
r = await orga.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Festival Ndako', venue: 'Salle', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 200 });
const ev = r.json.result;
await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet', quantity: 14 });
// Historique : 1, 2, 3, 4 billets lors des 4 mois précédents (tendance croissante)
await store.write(d => {
  const ps = d.passes.filter(p => p.eventId === ev.id);
  let i = 0;
  for (const [back, n] of [[4, 1], [3, 2], [2, 3], [1, 4]]) for (let k = 0; k < n; k++) { const t = new Date(); t.setUTCDate(15); t.setUTCMonth(t.getUTCMonth() - back); ps[i++].purchasedAt = t.toISOString(); }
});
const a = analyticsOf(store.read());
ok(a.months.length === 12 && a.months.at(-1).tickets === 4 && a.months.at(-2).tickets === 4 && a.months.at(-5).tickets === 1, '12 mois d\'historique : billets par mois (1, 2, 3, 4, puis 4 ce mois-ci)', a.months.map(m => m.tickets));
ok(a.historyMonths === 4 && a.reliable === true, 'prévision fiable à partir de 3 mois d\'historique');
ok(a.forecast.length === 3 && a.forecast[0].tickets >= 5 && a.forecast[2].tickets > a.forecast[0].tickets, 'prévision des 3 prochains mois : tendance croissante prolongée', a.forecast.map(f => f.tickets));
ok(a.forecast.every(f => f.grossUSDLow <= f.grossUSD && f.grossUSD <= f.grossUSDHigh), 'prévision : fourchette basse / haute autour de la valeur');
ok(a.periods.month.actual.tickets === 4 && a.periods.month.projected.tickets >= 4 && a.periods.month.target.grossUSD === 5000, 'mois en cours : réel, projection de fin de mois, objectif');
const fe = a.events.find(x => x.eventId === ev.id);
ok(fe && fe.sold === 14 && fe.capacity === 200 && fe.velocityPerDay > 0 && fe.projectedSold >= 14 && fe.projectedSold <= 200 && ['low', 'medium', 'high'].includes(fe.risk), 'événement à venir : vendus, vitesse de vente, remplissage prévu, risque', fe);

// --- Qui voit quoi -----------------------------------------------------------------------------------------
r = await team.ceo('GET', '/api/state');
ok(r.json.analytics && r.json.settings.objectives?.month, 'Chef d\'entreprise : analyse prédictive et objectifs');
ok(r.json.passes.length === 0 && r.json.orders.length === 0 && !JSON.stringify(r.json.analytics).includes('Guichet'), 'analyse : chiffres agrégés seulement, aucune donnée d\'acheteur');
r = await admin('GET', '/api/state');
ok(r.json.analytics && r.json.settings.objectives, 'administrateur : analyse visible (lecture)');
for (const [who, c] of [['Responsable commercial', team.commercial], ['Admin financier', team.finance], ['organisateur', orga.c]]) {
  r = await c('GET', '/api/state');
  ok(!r.json.analytics && !r.json.settings.objectives, `${who} : ni analyse ni objectifs de l'entreprise`);
}

// --- Événements en cours et passés pour l'équipe -----------------------------------------------------------
r = await team.commercial('GET', '/api/state');
let e1 = r.json.events.find(x => x.id === ev.id);
ok(e1 && e1.tiers[0].sold === 14 && e1.venue && !e1.closed, 'équipe : événement en cours visible (ventes, lieu, état de clôture)');
await closeForPayout(admin, orga.c, ev.id);
r = await team.finance('GET', '/api/state');
e1 = r.json.events.find(x => x.id === ev.id);
ok(e1.closed?.by === 'Admin' && e1.endSignaled?.by === 'Grace Ndaya', 'équipe : événement passé, avec fin signalée et clôture (qui, quand)');
ok(!analyticsOf(store.read()).events.some(x => x.eventId === ev.id), 'événement clos : retiré des prévisions de remplissage');

// --- Double authentification exigée : l'équipe peut l'activer (elle était refusée avant la 2.9.0) ----------
r = await admin('PUT', '/api/settings', { require2fa: true });
ok(r.status === 200, 'double authentification rendue obligatoire');
r = await team.commercial('GET', '/api/state');
ok(r.status === 403 && r.json.need2faSetup, 'membre de l\'équipe sans double authentification : invité à l\'activer', r.json);
r = await team.commercial('POST', '/api/auth/2fa/setup', {});
ok(r.status === 200 && r.json.secret, 'Responsable commercial : configuration de la double authentification autorisée', r.json);
r = await team.commercial('POST', '/api/auth/2fa/enable', { code: totpCode(r.json.secret, Math.floor(Date.now() / 30000)) });
ok(r.status === 200, 'double authentification activée');
r = await team.commercial('GET', '/api/state');
ok(r.status === 200 && Array.isArray(r.json.payouts), 'après activation : accès rétabli à l\'onglet financier', { s: r.status, j: r.json && Object.keys(r.json) });
await admin('PUT', '/api/settings', { require2fa: false });

// --- Stockage MySQL : chaque collection du serveur a sa table (les virements manquaient avant la 2.9.0) ------
const { COLLECTION_KEYS } = await import('../store-core.mjs');
const { COLLECTIONS: MYSQL_TABLES } = await import('../store-mysql.mjs');
const missing = Object.keys(COLLECTION_KEYS).filter(k => !MYSQL_TABLES[k]);
ok(missing.length === 0 && MYSQL_TABLES.transfers, 'MySQL : une table pour chaque collection (virements et dépôts compris)', missing);

srv.close();
console.log(`\n${passed} vérifications réussies (analyse prédictive, objectifs, événements de l'équipe).`);
