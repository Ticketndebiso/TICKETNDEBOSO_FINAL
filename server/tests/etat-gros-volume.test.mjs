// 3.10.93 — Gros volumes : les rafraîchissements automatiques ne reconstruisent pas l'état à chaque modification ; une demande
// explicite reste toujours à jour ; petits états inchangés. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/etat-gros-volume.test.mjs
import fs from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, check, finish, sleep } from './qa-outils.mjs';

const touch = (store, n) => store.write(d => { d.settings.brandName = `Marque ${n}`; });
const brand = j => j.settings?.brandName;

// ----- 1. Seuil très bas : le plafond de reconstruction est actif -----
let ctx = await bootApp({ payment: createPaymentProvider({}), stateThrottle: { bytes: 1000, ms: 1200 } });
let { admin, store } = ctx;
let r = await admin('GET', '/api/state');
const v1 = r.json.version;
check(r.status === 200 && v1 > 0, 'état initial servi', r.status);
await touch(store, 'A');
r = await admin('GET', `/api/state?since=${v1}`);
check(r.json.unchanged === true && r.json.version === v1, 'rafraîchissement automatique juste après une modification : réutilise la vue récente (pas de reconstruction)', r.json);
r = await admin('GET', '/api/state');
check(r.json.version > v1 && brand(r.json) === 'Marque A', 'demande explicite (sans ?since=) : toujours à jour', brand(r.json));
const v2 = r.json.version;
await touch(store, 'B');
r = await admin('GET', `/api/state?since=${v1}`);
check(r.json.version === v2 && brand(r.json) === 'Marque A', 'client en retard : reçoit la vue récente sans recalcul (jamais une réponse vide)', r.json.version);
r = await admin('GET', `/api/state?since=${v2}`);
check(r.json.unchanged === true, 'même version que la vue récente : « inchangé »');
await sleep(1400);
r = await admin('GET', `/api/state?since=${v2}`);
check(r.json.version > v2 && brand(r.json) === 'Marque B', 'après 1,2 s : la vue est reconstruite avec la dernière modification', brand(r.json));
const v3 = r.json.version;
r = await admin('GET', `/api/state?since=${v3}`);
check(r.json.unchanged === true, 'rien de nouveau : « inchangé »');
ctx.srv.close();

// ----- 2. Réglage par défaut : un petit état n'est jamais retardé -----
ctx = await bootApp({ payment: createPaymentProvider({}) });
({ admin, store } = ctx);
r = await admin('GET', '/api/state');
const w1 = r.json.version;
await touch(store, 'C');
r = await admin('GET', `/api/state?since=${w1}`);
check(r.json.version > w1 && brand(r.json) === 'Marque C', 'petit état : modification visible immédiatement (aucun retard)', r.json);
ctx.srv.close();

// ----- Interface : intervalles de rafraîchissement -----
const app = fs.readFileSync(new URL('../../src/KolaPassApp.tsx', import.meta.url), 'utf8');
check(/> 30000 \? 30000 : \(state\?\.passes\.length \|\| 0\) > 5000 \? 15000 : 5000/.test(app), 'interface : 5 s, 15 s au-delà de 5 000 billets, 30 s au-delà de 30 000');
finish();
