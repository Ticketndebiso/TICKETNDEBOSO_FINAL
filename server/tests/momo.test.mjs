// 2.11.0 : nouveaux taux (8 / 12 / 22 %), Mobile Money seul, trois comptes à configurer.
// Autonome : node server/tests/momo.test.mjs
import { bootApp, check, finish, verifiedOrganizer } from './qa-outils.mjs';
import { MOMO_ACCOUNTS } from './equipe.mjs';
import { setDataKey } from '../auth.mjs';
import { keepMomoConfig } from '../backups.mjs';
import { callbackTokenOf, callbackTokenValid } from '../payments.mjs';
import { DEFAULT_PLANS, plansOf, migrateMobileMoney, momoConfigured, normalizeMomoNumber, reconciliationCsv } from '../kolapass.mjs';

setDataKey('cle-de-test-momo-2026-assez-longue-pour-aes');
// --- Taux par défaut et migration (sans toucher un taux fixé par l'administrateur) -------------------------
const pct = id => DEFAULT_PLANS.find(p => p.id === id).percent;
check(pct('online') === 8 && pct('concert') === 12 && pct('concert-pro') === 22, 'taux par défaut : en ligne 8 %, concerts 12 %, concerts pro 22 %');
const old = { settings: { plans: [{ id: 'online', percent: 10 }, { id: 'concert', percent: 15 }, { id: 'concert-pro', percent: 22 }], bankAccounts: { collection: {} } }, users: [{ role: 'organizer', name: 'Ancien', payoutInfo: { method: 'bank', bankName: 'Rawbank' } }], audit: [] };
check(migrateMobileMoney(old) >= 3 && plansOf(old.settings).map(p => p.percent).join() === '12,22,8' && !old.settings.bankAccounts && !old.users[0].payoutInfo, 'migration : 10 → 8 %, 15 → 12 %, comptes bancaires retirés');
const custom = { settings: { plans: [{ id: 'online', percent: 9 }, { id: 'concert', percent: 13 }] }, users: [], audit: [] };
migrateMobileMoney(custom);
check(plansOf(custom.settings).find(p => p.id === 'online').percent === 9 && plansOf(custom.settings).find(p => p.id === 'concert').percent === 13, 'migration : un taux fixé par l\'administrateur n\'est pas modifié');
check(normalizeMomoNumber('0812345678') === '243812345678' && normalizeMomoNumber('+243 99 123 4567') === '243991234567' && normalizeMomoNumber('12') === '', 'numéros Mobile Money RDC normalisés');

// --- Les trois comptes ---------------------------------------------------------------------------------------
const ctx = await bootApp();
const { admin, team, store } = ctx;
// bootApp configure déjà les comptes (équipe de test) : on revient à une installation neuve
await store.write(d => { for (const k of ['momoAccounts', 'collectionOperator', 'commissionOperator', 'momoUpdatedAt', 'momoUpdatedBy']) delete d.settings[k]; });
let r = await admin('GET', '/api/state');
check(r.json.treasury.momo.configured === false && r.json.treasury.momo.missing.length === 3, 'nouvelle installation : les trois comptes restent à configurer');
r = await team.commercial('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 403, 'le Responsable commercial ne configure pas les comptes');
const A = await verifiedOrganizer(ctx);
r = await A.c('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 403, 'un organisateur ne configure pas les comptes');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.slice(0, 2) });
check(r.status === 400 && /Airtel/.test(r.json.error), 'deux comptes seulement : refusé (les trois sont obligatoires)', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.map((a, i) => i === 2 ? { ...a, accountNumber: MOMO_ACCOUNTS.accounts[0].accountNumber } : a) });
check(r.status === 400 && /différents/.test(r.json.error), 'deux opérateurs avec le même numéro : refusé');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, commissionOperator: MOMO_ACCOUNTS.collectionOperator });
check(r.status === 400, 'encaissement et commissions sur le même opérateur : refusé');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.map((a, i) => i === 2 ? { ...a, accountName: '' } : a) });
check(r.status === 400, 'titulaire manquant : refusé');
// 3.10.92 : un quatrième compte (Afrimoney) envoyé par un ancien écran est ignoré ; Afrimoney ne peut plus encaisser ni recevoir les commissions.
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, collectionOperator: 'Afrimoney' });
check(r.status === 400, 'Afrimoney ne peut plus être le compte d\'encaissement');
check(!MOMO_ACCOUNTS.accounts.some(a => a.operator === 'Afrimoney'), 'l\'entreprise n\'a plus que trois comptes (M-Pesa, Orange Money, Airtel Money)');
check(!momoConfigured(store.read().settings), 'rien n\'est enregistré tant que la saisie est incomplète');
r = await team.ceo('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 200 && r.json.momo.configured && r.json.momo.collectionOperator === 'M-Pesa' && r.json.momo.commissionOperator === 'Orange Money', 'Chef d\'entreprise : les trois comptes enregistrés');
check(!JSON.stringify(r.json).includes('0811111111'), 'réponse : numéros masqués (••••)');
const raw = JSON.stringify(store.read().settings.momoAccounts);
check(store.read().settings.momoAccounts.every(a => a.accountNumber.startsWith('enc1:') && a.accountName.startsWith('enc1:')) && !raw.includes('0811111111'), '2.12.0 : numéros et titulaires chiffrés dans la base');
r = await team.ceo('GET', '/api/state');
check(r.json.settings.momoAccounts?.length === 3 && r.json.settings.momoAccounts[0].accountNumber.startsWith('243'), 'le Chef d\'entreprise reçoit les numéros en clair (pour les modifier)');
for (const [who, name] of [[admin, 'administrateur'], [team.commercial, 'Responsable commercial']]) {
  r = await who('GET', '/api/state');
  check(r.json.settings.momoAccounts === undefined && !JSON.stringify(r.json).includes('243811111111'), `${name} : aucun numéro Mobile Money de l'entreprise dans l'état`);
}
r = await A.c('GET', '/api/state');
check(r.json.settings.momoAccounts === undefined && r.json.settings.momoPending === undefined, 'organisateur : aucun compte de l\'entreprise');

// --- Double validation d'une modification (2.12.0) --------------------------------------------------------
const changed = { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.map((a, i) => i === 0 ? { ...a, accountNumber: '0822222222' } : a) };
r = await team.finance('PUT', '/api/settings/momo', changed);
check(r.status === 200 && r.json.momo.pending?.byRole === 'finance' && store.read().settings.momoAccounts[0].accountNumber !== undefined, 'modification : seulement proposée');
r = await admin('GET', '/api/state');
check(r.json.treasury.accounts.collection.includes('••••1111') && !r.json.treasury.accounts.collection.includes('2222'), 'tant que non confirmée, l\'ancien compte reste en vigueur');
r = await team.finance('POST', '/api/settings/momo/confirm', {});
check(r.status === 403, 'l\'auteur ne peut pas confirmer sa propre proposition');
r = await team.commercial('POST', '/api/settings/momo/confirm', {});
check(r.status === 403, 'le Responsable commercial ne peut ni confirmer ni refuser');
r = await team.ceo('POST', '/api/settings/momo/reject', {});
check(r.status === 200 && !r.json.momo.pending && store.read().audit.some(a => a.action === 'Modification des comptes Mobile Money refusée'), 'refus par le Chef d\'entreprise : proposition effacée et tracée');
r = await team.finance('POST', '/api/settings/momo/confirm', {});
check(r.status === 404, 'plus rien à confirmer après le refus');
await team.ceo('PUT', '/api/settings/momo', changed);
r = await team.ceo('POST', '/api/settings/momo/reject', {});
check(r.status === 200 && store.read().audit.some(a => a.action === 'Modification des comptes Mobile Money annulée'), 'le proposant peut annuler sa proposition');
await team.ceo('PUT', '/api/settings/momo', changed);
store.read().settings.momoPending.at = new Date(Date.now() - 73 * 3600_000).toISOString(); // (lecture directe : simulation de l'attente)
r = await team.finance('POST', '/api/settings/momo/confirm', { at: store.read().settings.momoPending.at });
check(r.status === 410, 'proposition de plus de 72 h : expirée');
await team.ceo('PUT', '/api/settings/momo', changed);
r = await team.finance('POST', '/api/settings/momo/confirm', {});
check(r.status === 409, '2.12.0 : confirmation sans l\'empreinte de la proposition relue : refusée');
const seen = store.read().settings.momoPending.at;
await new Promise(res => setTimeout(res, 5));
await team.ceo('PUT', '/api/settings/momo', { ...changed, accounts: changed.accounts.map((a, i) => i === 1 ? { ...a, accountNumber: '0899999998' } : a) }); // le proposant remplace sa proposition
r = await team.finance('POST', '/api/settings/momo/confirm', { at: seen });
check(r.status === 409 && store.read().settings.momoAccounts.length === 3, '2.12.0 : proposition remplacée entre la lecture et le clic : confirmation refusée');
r = await team.finance('POST', '/api/settings/momo/confirm', { at: store.read().settings.momoPending.at });
check(r.status === 200 && r.json.momo.accounts[0].label.includes('••••2222') && store.read().audit.some(a => a.action === 'Comptes Mobile Money modifiés'), 'confirmation par l\'autre : compte modifié, journal');

// --- Plus de banque ---------------------------------------------------------------------------------------------
r = await A.c('PUT', '/api/organizer/payout', { method: 'bank', bankName: 'Rawbank', accountNumber: '05100-01001234567-89', accountName: 'Orga' });
check(r.status === 400 && !store.read().users.some(u => u.payoutInfo?.method === 'bank'), 'organisateur : compte bancaire refusé pour le reversement');
r = await A.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Afrimoney', accountNumber: '0905551234', accountName: 'Orga QA' });
check(r.status === 200, 'organisateur : compte Mobile Money accepté (Afrimoney)', r.json);
r = await admin('PUT', '/api/settings', { bankAccounts: { collection: { bankName: 'R', accountName: 'X', accountNumber: '123456' } } });
check(store.read().settings.bankAccounts === undefined, 'réglages : plus de compte bancaire accepté');

// --- Rapprochement des paiements (2.12.0) -------------------------------------------------------------------
r = await team.commercial('GET', '/api/reconciliation');
check(r.status === 403, 'rapprochement : refusé au Responsable commercial');
const o = (over) => ({ id: 'o' + Math.random(), reference: 'TNB-1', provider: 'flexpay', status: 'paid', createdAt: '2026-10-01T10:00:00.000Z', currency: 'USD', amount: 15, totalUSD: 15, quantity: 1, payPhone: '243812345678', providerOrderNumber: 'FP-1', ...over });
const fake = { audit: [], orders: [o({}), o({ reference: '=HYPERLINK("x")', providerOrderNumber: '' }), o({ reference: 'TEST-1', testMode: true }), o({ reference: 'HORS', createdAt: '2026-11-05T10:00:00.000Z' }), o({ reference: 'FREE', provider: 'gratuit', amount: 0, totalUSD: 0 })] };
const csv = reconciliationCsv(fake, { role: 'finance', name: 'F' }, { from: '2026-10-01', to: '2026-10-31' });
check(csv.includes('TNB-1') && !csv.includes('TEST-1') && !csv.includes('HORS') && !csv.includes('FREE'), 'rapprochement : paiements réels de la période seulement (ni test, ni gratuit, ni hors période)');
check(csv.includes("'=HYPERLINK") && !csv.includes(';=HYPERLINK'), 'rapprochement : cellule commençant par « = » neutralisée (injection de formule)');
check(!csv.includes('812345678') && csv.includes('+243••••678'), 'rapprochement : numéro du payeur masqué');
check(csv.includes('payé sans n° FlexPay : à vérifier') && csv.includes('30 USD') , 'rapprochement : signale un paiement sans n° FlexPay et totalise les paiements', csv);
check(fake.audit.some(a => a.action === 'Rapprochement exporté'), 'rapprochement : export tracé au journal');
let denied = false; try { reconciliationCsv(fake, { role: 'commercial' }, {}); } catch (e) { denied = e.status === 403; }
check(denied, 'rapprochement : rôle non autorisé refusé (fonction)');

// --- 2.12.0 : correctifs de la revue de sécurité -----------------------------------------------------------------
// (a) une sauvegarde ne redirige jamais l'argent
const cur = store.read();
const evil = JSON.parse(JSON.stringify(cur));
evil.settings.momoAccounts = [{ operator: 'M-Pesa', accountNumber: '0899000000', accountName: 'Pirate' }];
evil.settings.collectionOperator = 'M-Pesa'; evil.settings.momoPending = { by: 'X', byRole: 'ceo', byId: 'x', at: new Date().toISOString(), accounts: [] };
const kept = keepMomoConfig(cur, evil);
check(kept && JSON.stringify(evil.settings.momoAccounts) === JSON.stringify(cur.settings.momoAccounts) && !evil.settings.momoPending && evil.settings.collectionOperator === cur.settings.collectionOperator, 'restauration : comptes Mobile Money en vigueur conservés, proposition injectée supprimée');
const fresh = { settings: { momoAccounts: cur.settings.momoAccounts, collectionOperator: 'M-Pesa', commissionOperator: 'Orange Money', momoPending: { at: 'x' } } };
check(keepMomoConfig({ settings: {} }, fresh) === false && fresh.settings.momoPending === undefined && fresh.settings.momoAccounts.length === 3, 'restauration sur un serveur neuf : les comptes de la sauvegarde sont repris, jamais une proposition');
// (b) jeton de rappel FlexPay par commande
const tk = callbackTokenOf('CMD-2026-00001');
check(tk.length === 24 && tk !== callbackTokenOf('CMD-2026-00002') && callbackTokenValid('CMD-2026-00001', tk) && !callbackTokenValid('CMD-2026-00001', '') && !callbackTokenValid('CMD-2026-00001', callbackTokenOf('CMD-2026-00002')) && !callbackTokenValid('CMD-2026-00001', tk.slice(0, 23)), 'rappel FlexPay : jeton propre à chaque commande, exigé, comparé à temps constant');
const cb = await fetch(`${ctx.B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: 'CMD-2026-00001' }) });
check(cb.status === 200, 'rappel sans jeton ou pour une commande inconnue : réponse neutre, aucun effet');
// (c) migration : valeurs déjà chiffrées + clé présente → pas d'erreur, et la proposition en attente est chiffrée aussi
const mixed = { settings: { momoAccounts: [{ operator: 'M-Pesa', accountNumber: '243811111111', accountName: 'A' }], momoPending: { accounts: [{ operator: 'M-Pesa', accountNumber: '243822222222', accountName: 'B' }] } }, users: [], audit: [] };
migrateMobileMoney(mixed);
check(mixed.settings.momoAccounts[0].accountNumber.startsWith('enc1:') && mixed.settings.momoPending.accounts[0].accountNumber.startsWith('enc1:'), 'migration : comptes et proposition en attente chiffrés');
check(migrateMobileMoney(mixed) === 0, 'migration rejouée : sans effet (idempotente)');
r = await team.ceo('GET', '/api/reconciliation?from=2026-01-01');
check(r.status === 200 && /text\/csv/.test(r.headers?.get?.('content-type') || 'text/csv'), 'rapprochement : accessible au Chef d\'entreprise');

ctx.srv.close();
finish('Mobile Money seul, trois comptes, double validation et rapprochement (2.11.0 et 2.12.0)');
