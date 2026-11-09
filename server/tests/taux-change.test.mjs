// 2.12.0 : bornes des taux de change (un taux absurde ne doit jamais produire un montant envoyé à l'agrégateur).
// Autonome : node server/tests/taux-change.test.mjs
import { bootApp, check, finish } from './qa-outils.mjs';

const ctx = await bootApp();
const { admin, store } = ctx;
const put = rates => admin('PUT', '/api/settings', { rates });
let r = await put({ CDF: 2800, XOF: 600, EUR: 0.9 });
check(r.status === 200, 'taux réalistes acceptés');
r = await put({ CDF: 1e308, XOF: 600, EUR: 0.9 });
check(r.status === 400 && /CDF/.test(r.json.error), 'CDF absurde (10^308) refusé', r.json);
r = await put({ CDF: 28, XOF: 600, EUR: 0.9 });
check(r.status === 400, 'CDF trop bas (faute de frappe : 28 au lieu de 2800) refusé');
r = await put({ CDF: 280000, XOF: 600, EUR: 0.9 });
check(r.status === 400, 'CDF trop haut (zéros en trop) refusé');
r = await put({ CDF: 2800, XOF: 6, EUR: 0.9 });
check(r.status === 400 && /XOF/.test(r.json.error), 'XOF hors bornes refusé');
r = await put({ CDF: 2800, XOF: 600, EUR: 90 });
check(r.status === 400 && /EUR/.test(r.json.error), 'EUR hors bornes refusé');
r = await put({ CDF: -5, XOF: 600, EUR: 0.9 });
check(r.status === 400, 'taux négatif refusé');
check(store.read().settings.rates.CDF === 2800, 'le dernier taux valide reste en vigueur après les refus');
ctx.srv.close();
finish('Taux de change bornés (2.12.0)');
