// 2.11.0 : nouveaux taux (8 / 12 / 22 %), Mobile Money seul, quatre comptes à configurer.
// Autonome : node server/tests/momo.test.mjs
import { bootApp, check, finish, verifiedOrganizer } from './qa-outils.mjs';
import { MOMO_ACCOUNTS } from './equipe.mjs';
import { DEFAULT_PLANS, plansOf, migrateMobileMoney, momoConfigured, normalizeMomoNumber } from '../kolapass.mjs';

// --- Taux par défaut et migration (sans toucher un taux fixé par l'administrateur) -------------------------
const pct = id => DEFAULT_PLANS.find(p => p.id === id).percent;
check(pct('online') === 8 && pct('concert') === 12 && pct('concert-pro') === 22, 'taux par défaut : en ligne 8 %, concerts 12 %, concerts pro 22 %');
const old = { settings: { plans: [{ id: 'online', percent: 10 }, { id: 'concert', percent: 15 }, { id: 'concert-pro', percent: 22 }], bankAccounts: { collection: {} } }, users: [{ role: 'organizer', name: 'Ancien', payoutInfo: { method: 'bank', bankName: 'Rawbank' } }], audit: [] };
check(migrateMobileMoney(old) >= 3 && plansOf(old.settings).map(p => p.percent).join() === '12,22,8' && !old.settings.bankAccounts && !old.users[0].payoutInfo, 'migration : 10 → 8 %, 15 → 12 %, comptes bancaires retirés');
const custom = { settings: { plans: [{ id: 'online', percent: 9 }, { id: 'concert', percent: 13 }] }, users: [], audit: [] };
migrateMobileMoney(custom);
check(plansOf(custom.settings).find(p => p.id === 'online').percent === 9 && plansOf(custom.settings).find(p => p.id === 'concert').percent === 13, 'migration : un taux fixé par l\'administrateur n\'est pas modifié');
check(normalizeMomoNumber('0812345678') === '243812345678' && normalizeMomoNumber('+243 99 123 4567') === '243991234567' && normalizeMomoNumber('12') === '', 'numéros Mobile Money RDC normalisés');

// --- Les quatre comptes ---------------------------------------------------------------------------------------
const ctx = await bootApp();
const { admin, team, store } = ctx;
// bootApp configure déjà les comptes (équipe de test) : on revient à une installation neuve
await store.write(d => { for (const k of ['momoAccounts', 'collectionOperator', 'commissionOperator', 'momoUpdatedAt', 'momoUpdatedBy']) delete d.settings[k]; });
let r = await admin('GET', '/api/state');
check(r.json.treasury.momo.configured === false && r.json.treasury.momo.missing.length === 4, 'nouvelle installation : les quatre comptes restent à configurer');
r = await team.commercial('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 403, 'le Responsable commercial ne configure pas les comptes');
const A = await verifiedOrganizer(ctx);
r = await A.c('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 403, 'un organisateur ne configure pas les comptes');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.slice(0, 3) });
check(r.status === 400 && /Afrimoney/.test(r.json.error), 'trois comptes seulement : refusé (les quatre sont obligatoires)', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.map((a, i) => i === 2 ? { ...a, accountNumber: MOMO_ACCOUNTS.accounts[0].accountNumber } : a) });
check(r.status === 400 && /différents/.test(r.json.error), 'deux opérateurs avec le même numéro : refusé');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, commissionOperator: MOMO_ACCOUNTS.collectionOperator });
check(r.status === 400, 'encaissement et commissions sur le même opérateur : refusé');
r = await team.ceo('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, accounts: MOMO_ACCOUNTS.accounts.map((a, i) => i === 3 ? { ...a, accountName: '' } : a) });
check(r.status === 400, 'titulaire manquant : refusé');
check(!momoConfigured(store.read().settings), 'rien n\'est enregistré tant que la saisie est incomplète');
r = await team.ceo('PUT', '/api/settings/momo', MOMO_ACCOUNTS);
check(r.status === 200 && r.json.momo.configured && r.json.momo.collectionOperator === 'M-Pesa' && r.json.momo.commissionOperator === 'Orange Money', 'Chef d\'entreprise : les quatre comptes enregistrés');
check(!JSON.stringify(r.json).includes('0811111111'), 'réponse : numéros masqués (••••)');
r = await team.finance('PUT', '/api/settings/momo', { ...MOMO_ACCOUNTS, collectionOperator: 'Airtel Money' });
check(r.status === 200 && r.json.momo.collectionOperator === 'Airtel Money', 'Admin financier : peut aussi modifier les comptes');
check(store.read().audit.some(a => a.action === 'Comptes Mobile Money configurés') && store.read().audit.some(a => a.action === 'Comptes Mobile Money modifiés'), 'configuration puis modification tracées au journal');

// --- Plus de banque ---------------------------------------------------------------------------------------------
r = await A.c('PUT', '/api/organizer/payout', { method: 'bank', bankName: 'Rawbank', accountNumber: '05100-01001234567-89', accountName: 'Orga' });
check(r.status === 400 && !store.read().users.some(u => u.payoutInfo?.method === 'bank'), 'organisateur : compte bancaire refusé pour le reversement');
r = await A.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Afrimoney', accountNumber: '0905551234', accountName: 'Orga QA' });
check(r.status === 200, 'organisateur : compte Mobile Money accepté (Afrimoney)', r.json);
r = await admin('PUT', '/api/settings', { bankAccounts: { collection: { bankName: 'R', accountName: 'X', accountNumber: '123456' } } });
check(store.read().settings.bankAccounts === undefined, 'réglages : plus de compte bancaire accepté');

ctx.srv.close();
finish('Mobile Money seul, quatre comptes et nouveaux taux (2.11.0)');
