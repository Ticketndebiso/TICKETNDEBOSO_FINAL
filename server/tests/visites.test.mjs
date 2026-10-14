// Compteur de visiteurs : périodes (heure de Kinshasa, semaine ISO), visiteurs uniques par jour / semaine / mois,
// robots ignorés, plafond par adresse, enregistrement dans la base (mémoire et fichier, redémarrage),
// affichage masquable par l'administrateur, aucune donnée personnelle conservée.
// Autonome : node server/tests/visites.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.mjs';
import { createFileStore, createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { addVisits, createVisitCounter, isBot, MAX_PER_IP_PER_DAY, newPeriods, periodKeys } from '../visits.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
const UA = 'Mozilla/5.0 (Linux; Android 14) Chrome/128 Mobile';

// --- Périodes ---------------------------------------------------------------------------------------
let k = periodKeys(Date.parse('2026-10-13T10:00:00Z'));
ok(k.day === '2026-10-13' && k.week === '2026-W42' && k.month === '2026-10', 'mardi 13 octobre 2026 : jour, semaine ISO 42, mois', k);
k = periodKeys(Date.parse('2026-10-31T23:30:00Z')); // 00:30 le 1er novembre à Kinshasa (UTC+1)
ok(k.day === '2026-11-01' && k.month === '2026-11', 'minuit passé à Kinshasa : nouveau jour et nouveau mois', k);
k = periodKeys(Date.parse('2027-01-01T12:00:00Z'));
ok(k.week === '2026-W53', '1er janvier 2027 (vendredi) : semaine 53 de 2026', k);
k = periodKeys(Date.parse('2026-10-19T00:10:00Z')); // lundi 01:10 à Kinshasa
ok(k.week === '2026-W43', 'la semaine commence le lundi', k);
ok(isBot('Googlebot/2.1') && isBot('curl/8.0') && isBot('WhatsApp/2.23') && isBot('') && !isBot(UA), 'robots, aperçus de liens et outils reconnus ; navigateur compté');
const keys = periodKeys(Date.parse('2026-10-13T10:00:00Z'));
ok(JSON.stringify(newPeriods(null, keys)) === '{"day":true,"week":true,"month":true}', 'premier passage : compté dans les trois périodes');
ok(JSON.stringify(newPeriods({ day: '2026-10-12', week: '2026-W42', month: '2026-10' }, keys)) === '{"day":true,"week":false,"month":false}', 'revenu le lendemain : compté seulement dans la journée');
ok(JSON.stringify(newPeriods(keys, keys)) === '{"day":false,"week":false,"month":false}', 'même jour : pas compté de nouveau');

// --- Conservation limitée ---------------------------------------------------------------------------
const d = { visits: { days: Object.fromEntries(Array.from({ length: 410 }, (_, i) => [`2025-${String(i).padStart(5, '0')}`, 1])) } };
addVisits(d, { days: { '2026-10-13': 3 }, weeks: { '2026-W42': 3 }, months: { '2026-10': 3 } });
ok(Object.keys(d.visits.days).length === 400 && d.visits.days['2026-10-13'] === 3, 'au plus 400 jours gardés, les plus anciens effacés');

// --- Compteur seul : plafond par adresse ------------------------------------------------------------
const mem = createMemoryStore();
const c = createVisitCounter(mem);
const t = Date.parse('2026-10-13T10:00:00Z');
for (let i = 0; i < MAX_PER_IP_PER_DAY + 20; i++) c.record({ ip: '10.0.0.1', ua: UA, seen: null, now: t });
c.record({ ip: '10.0.0.2', ua: UA, seen: null, now: t });
ok(c.stats(t).today === MAX_PER_IP_PER_DAY + 1, `au plus ${MAX_PER_IP_PER_DAY} nouveaux visiteurs par adresse et par jour (une box partagée reste comptée)`, c.stats(t));
await c.flush();
ok(mem.read().visits.days['2026-10-13'] === MAX_PER_IP_PER_DAY + 1 && !c.hasPending(), 'comptes enregistrés dans la base');
ok(!JSON.stringify(mem.read().visits).includes('10.0.0'), 'aucune adresse IP dans la base');

// --- Par l'API, stockage mémoire puis fichier ---------------------------------------------------------
async function suite(label, store, reopen) {
  let app = createApp({ store, setupCode: 'code', payment: createPaymentProvider({}) });
  let srv = await listen(app);
  let B = `http://127.0.0.1:${srv.address().port}`;
  const visit = async (seen, ua = UA, cookie = '') => {
    const r = await fetch(`${B}/api/public/visit`, { method: 'POST', headers: { 'X-Requested-With': 'kolapass', 'Content-Type': 'application/json', 'User-Agent': ua, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ seen }) });
    return { status: r.status, json: await r.json() };
  };
  let r = await visit(null);
  ok(r.status === 200 && r.json.stats.today === 1 && r.json.stats.week === 1 && r.json.stats.month === 1 && r.json.keys.day, `[${label}] première visite : 1 / 1 / 1`, r.json);
  const kk = r.json.keys;
  r = await visit(kk);
  ok(r.json.stats.today === 1, `[${label}] même navigateur, même jour : toujours 1`);
  r = await visit(null);
  ok(r.json.stats.today === 2 && r.json.stats.month === 2, `[${label}] deuxième appareil : 2`);
  r = await visit({ day: '2000-01-01', week: kk.week, month: kk.month });
  ok(r.json.stats.today === 3 && r.json.stats.week === 2 && r.json.stats.month === 2, `[${label}] revenu un autre jour de la semaine : compté dans la journée seulement`, r.json.stats);
  r = await visit(null, 'Googlebot/2.1');
  ok(r.json.stats.today === 3, `[${label}] robot : pas compté`);
  r = await fetch(`${B}/api/public/visit`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: '{}' });
  ok(r.status === 403, `[${label}] requête d'un autre site (sans en-tête de l'application) : refusée`);
  r = await visit({ day: 'x'.repeat(500) });
  ok(r.status === 200, `[${label}] valeurs envoyées tronquées, pas d'erreur`);

  // Administrateur : masquer le compteur de l'accueil.
  const ar = await fetch(`${B}/api/setup`, { method: 'POST', headers: { 'X-Requested-With': 'kolapass', 'Content-Type': 'application/json' }, body: JSON.stringify({ setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM }) });
  const cookie = ar.headers.get('set-cookie').split(';')[0];
  const adm = (m, u, b) => fetch(B + u, { method: m, headers: { 'X-Requested-With': 'kolapass', Cookie: cookie, 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(async x => ({ status: x.status, json: await x.json() }));
  r = await adm('GET', '/api/visits');
  ok(r.status === 200 && r.json.stats.today === 4 && r.json.last30.length === 30 && r.json.last30[29].visitors === 4, `[${label}] administrateur : chiffres et 30 derniers jours`, r.json.stats);
  r = await fetch(`${B}/api/visits`).then(x => x.status);
  ok(r === 401 || r === 403, `[${label}] chiffres détaillés réservés à l'administrateur`);
  r = await adm('PUT', '/api/settings', { showVisitorCounter: false });
  ok(r.status === 200, `[${label}] compteur masqué sur l'accueil`);
  r = await visit(kk);
  ok(r.json.shown === false && r.json.stats === undefined, `[${label}] masqué : le public ne reçoit plus les chiffres`);
  r = await visit(kk, UA, cookie);
  ok(r.json.stats && r.json.stats.today === 4, `[${label}] masqué : l'administrateur les voit toujours`);
  r = await fetch(`${B}/api/public/status`).then(x => x.json());
  ok(r.brand.showVisitorCounter === false, `[${label}] réglage transmis au site public`);
  await adm('PUT', '/api/settings', { showVisitorCounter: true });

  // Arrêt du serveur : les comptes en attente sont enregistrés ; ils survivent au redémarrage.
  await app.flushVisits();
  await new Promise(res => srv.close(res));
  if (reopen) {
    await store.flush?.();
    const again = reopen();
    app = createApp({ store: again, setupCode: 'code', payment: createPaymentProvider({}) });
    srv = await listen(app);
    B = `http://127.0.0.1:${srv.address().port}`;
    r = await visit(kk);
    ok(r.json.stats.today === 4 && r.json.stats.month === 3, `[${label}] après redémarrage : chiffres conservés`, r.json.stats);
    await new Promise(res => srv.close(res));
  }
}

await suite('mémoire', createMemoryStore(), null);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-visites-'));
await suite('fichier', createFileStore(dir), () => createFileStore(dir));

console.log(`\n${passed} vérifications réussies (compteur de visiteurs).`);
process.exit(0);
