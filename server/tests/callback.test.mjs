// 2.12.0 : les rappels FlexPay doivent porter le jeton de la commande ; sans lui, aucune requête sortante.
// Autonome : node server/tests/callback.test.mjs
import { bootApp, check, fakeFlexPay, finish, sleep } from './qa-outils.mjs';
import { setDataKey } from '../auth.mjs';
import { callbackTokenOf } from '../payments.mjs';

setDataKey('cle-de-test-callback-2026-assez-longue-pour-aes');
const fp = fakeFlexPay();
const ctx = await bootApp({ payment: fp });
const mk = (n, ref) => ({ id: `o${n}`, reference: ref, provider: 'flexpay', status: 'pending', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 600000).toISOString(), providerOrderNumber: `FP-${n}`, amount: 10, currency: 'USD', eventId: 'e' });
await ctx.store.write(d => { d.orders ||= []; d.orders.push(mk(1, 'CMD-2026-00001'), mk(2, 'CMD-2026-00002')); });
const post = (q, ref = 'CMD-2026-00001') => fetch(`${ctx.B}/api/payments/flexpay/callback${q}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: ref }) });

let r = await post('');
await sleep(150);
check(r.status === 200 && fp.checks === 0, 'rappel sans jeton : réponse neutre, FlexPay n\'est pas interrogé');
r = await post('?t=faux');
await sleep(150);
check(r.status === 200 && fp.checks === 0, 'rappel avec un faux jeton : ignoré');
r = await post(`?t=${callbackTokenOf('CMD-2026-00002')}`);
await sleep(150);
check(r.status === 200 && fp.checks === 0, 'jeton d\'une AUTRE commande : ignoré');
r = await post(`?t=${callbackTokenOf('CMD-2026-00001')}`);
await sleep(150);
check(r.status === 200 && fp.checks === 1, 'rappel avec le bon jeton : la commande est revérifiée chez FlexPay');
// rafale de 200 rappels sans jeton : aucun appel sortant
for (let i = 0; i < 200; i++) await post('', `CMD-2026-${String(i).padStart(5, '0')}`);
await sleep(200);
check(fp.checks === 1, 'rafale de 200 rappels aux références devinées : aucune vérification déclenchée');
ctx.srv.close();
finish('Rappels FlexPay : jeton par commande (2.12.0)');
