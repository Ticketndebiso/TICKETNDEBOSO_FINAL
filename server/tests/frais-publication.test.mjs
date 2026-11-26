// Version 3.10.92 — paiement de publication (3 $) activable par l'Administrateur ou le Chef d'entreprise, en début ou en fin de trimestre.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/frais-publication.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { invitationPricing, publishFeeIsEnabled, publishFeeStatus, quarterInfo, PUBLISH_FEE_REVIEW_DAYS } from '../invitation-pricing.mjs';
import { bootApp, check, finish, client } from './qa-outils.mjs';
import { createOrganizer } from './equipe.mjs';
import { setPublishFee } from '../kolapass.mjs';

const DAY = 86400_000;
const at = iso => Date.parse(iso);

// ----- Trimestres (heure de Kinshasa, UTC+1) et fenêtres de décision -----
check(PUBLISH_FEE_REVIEW_DAYS === 15, 'fenêtre de décision : 15 jours au début et 15 jours à la fin du trimestre');
let q = quarterInfo(at('2026-11-17T08:24:00+01:00'));
check(q.label === 'T4 2026' && q.inWindow === false && q.windowKind === null, 'mi-trimestre (17 novembre) : T4 2026, hors fenêtre', q);
q = quarterInfo(at('2026-10-05T10:00:00+01:00'));
check(q.label === 'T4 2026' && q.windowKind === 'début' && q.inWindow, '5 octobre : début de T4', q);
q = quarterInfo(at('2026-12-20T10:00:00+01:00'));
check(q.label === 'T4 2026' && q.windowKind === 'fin' && q.inWindow, '20 décembre : fin de T4', q);
q = quarterInfo(at('2026-12-31T23:30:00Z'));
check(q.label === 'T1 2027' && q.windowKind === 'début', 'le 31 décembre à 23 h 30 UTC il est déjà 0 h 30 le 1er janvier à Kinshasa : T1 2027, début', q);
q = quarterInfo(at('2026-09-30T23:30:00Z'));
check(q.label === 'T4 2026' && q.windowKind === 'début', '30 septembre 23 h 30 UTC : T4 2026 déjà ouvert à Kinshasa', q);
q = quarterInfo(at('2026-09-30T22:30:00Z'));
check(q.label === 'T3 2026' && q.windowKind === 'fin', '30 septembre 22 h 30 UTC : encore T3 2026 (fin)', q);
const q4 = quarterInfo(at('2026-11-17T12:00:00Z'));
check(quarterInfo(q4.start + 15 * DAY - 1).windowKind === 'début' && quarterInfo(q4.start + 15 * DAY).windowKind === null, 'la fenêtre de début se ferme exactement au 16e jour');
check(quarterInfo(q4.end - 15 * DAY - 1).windowKind === null && quarterInfo(q4.end - 15 * DAY).windowKind === 'fin', 'la fenêtre de fin s\'ouvre 15 jours avant la fin');
for (const [m, l] of [['2027-01-10', 'T1 2027'], ['2027-04-10', 'T2 2027'], ['2027-07-10', 'T3 2027'], ['2027-10-10', 'T4 2027']]) check(quarterInfo(at(`${m}T12:00:00+01:00`)).label === l, `${m} : ${l}`);

// ----- Réglage : désactivé par défaut, montant conservé quand il est désactivé -----
check(!publishFeeIsEnabled({}) && !publishFeeIsEnabled(undefined) && invitationPricing({}).publishFeeUSD === 0 && invitationPricing({}).publishFeeAmountUSD === 3, 'par défaut : paiement de publication DÉSACTIVÉ (0 $ effectif), montant de 3 $ prêt pour l\'activation')
check(invitationPricing({ eventPublishFeeEnabled: true }).publishFeeUSD === 3 && publishFeeIsEnabled({ eventPublishFeeEnabled: true }), 'activé explicitement : 3 $');
check(!publishFeeIsEnabled({ eventPublishFeeEnabled: 'true' }) && !publishFeeIsEnabled({ eventPublishFeeEnabled: 1 }), 'seule la valeur true active (une valeur douteuse reste désactivée)');
const off = invitationPricing({ eventPublishFeeEnabled: false, eventPublishFeeUSD: 4 });
check(off.publishFeeUSD === 0 && off.publishFeeAmountUSD === 4 && off.publishFeeEnabled === false, 'désactivé : frais effectifs 0 $, montant configuré (4 $) conservé', off);
let st = publishFeeStatus({}, at('2026-11-17T12:00:00Z'));
check(st.dueNow === false && st.enabled === false && st.amountUSD === 3 && st.effectiveUSD === 0 && st.quarter === 'T4 2026', 'mi-trimestre : désactivé par défaut, aucun rappel', st);
st = publishFeeStatus({}, at('2026-10-03T12:00:00Z'));
check(st.dueNow === true && st.windowKind === 'début', 'début de trimestre sans décision : à décider', st);
st = publishFeeStatus({ publishFeeDecision: { enabled: true, at: '2026-10-02T09:00:00Z' } }, at('2026-10-03T12:00:00Z'));
check(st.dueNow === false, 'décision prise depuis l\'ouverture de la fenêtre : plus de rappel');
st = publishFeeStatus({ publishFeeDecision: { enabled: true, at: '2026-09-20T09:00:00Z' } }, at('2026-10-03T12:00:00Z'));
check(st.dueNow === true, 'décision datant du trimestre précédent (même si prise en fin de T3, avant la fenêtre de fin) : rappel de début de T4');
st = publishFeeStatus({ publishFeeDecision: { enabled: false, at: '2026-12-18T09:00:00Z' } }, at('2026-12-28T12:00:00Z'));
check(st.dueNow === false && st.windowKind === 'fin', 'décision prise dans la fenêtre de fin : pas de rappel jusqu\'au trimestre suivant');
st = publishFeeStatus({ publishFeeDecision: { enabled: false, at: '2026-12-18T09:00:00Z' } }, at('2027-01-03T12:00:00Z'));
check(st.dueNow === true && st.quarter === 'T1 2027', 'au début du trimestre suivant : le rappel revient');

// ----- API -----
const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ pricing: 'default', payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B, admin, team } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = { category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * DAY).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * DAY).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'] };
let seq = 0;
const start = () => { seq++; return call('POST', '/api/public/invitations/start', { name: `Papa ${seq}`, phone: `08123457${String(10 + seq)}`, acceptPrivacy: true, event: ev }); };
const orderOf = async n => { const h = await start(); const o = await call('POST', `/api/host/events/${h.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: Array.from({ length: n }, (_, i) => ({ name: `Invité ${i + 1}`, phone: `08${String(10000000 + i + seq * 100).slice(0, 8)}` })) }, h.json.token); return o.json.order; };

let cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.publishFeeUSD === 0, 'par défaut : le catalogue public n\'annonce aucun frais de publication', cfg.json);
let o = await orderOf(2);
check(o.publishFeeUSD === 0 && o.totalUSD === 1.2, 'par défaut : la première commande ne porte que les invitations (2 × 0,60 = 1,20 $)', o);

// Habilitations
const stateAs = async c => (await c('GET', '/api/state')).json;
const sAdmin = await stateAs(admin);
check(sAdmin?.settings?.publishFee?.enabled === false && sAdmin.settings.publishFee.amountUSD === 3, 'l\'état de l\'administrateur contient l\'état du paiement de publication', sAdmin?.settings?.publishFee);
const sCeo = await stateAs(team.ceo);
check(sCeo?.settings?.publishFee?.enabled === false, 'l\'état du Chef d\'entreprise le contient aussi');
const { c: orga } = await createOrganizer(admin, () => client(B), { name: 'Orga Frais', organizationName: 'Structure Frais', phone: '0813000099', email: `frais.${Date.now().toString(36)}@ex.cd` });
const sOrga = await stateAs(orga);
check(!sOrga?.settings?.publishFee, 'l\'organisateur ne voit pas ce réglage');
for (const [who, c] of [['Responsable commercial', team.commercial], ['Admin financier', team.finance], ['organisateur', orga]]) {
  const r = await c('PUT', '/api/settings/publish-fee', { enabled: true });
  check(r.status === 403, `${who} : refusé (403)`, r);
}
check((await client(B)('PUT', '/api/settings/publish-fee', { enabled: true })).status === 401, 'sans connexion : refusé (401)');
check(store.read().settings.eventPublishFeeEnabled === undefined, 'les refus n\'ont rien modifié');

// Entrées invalides et doublon
for (const body of [{}, { enabled: 'oui' }, { enabled: 1 }, { enabled: null }]) check((await team.ceo('PUT', '/api/settings/publish-fee', body)).status === 400, `corps invalide refusé : ${JSON.stringify(body)}`);
let r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: false });
check(r.status === 409, 'déjà désactivé et rien ne change : 409', r.json);
r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: true, amountUSD: 99 });
check(r.status === 400, 'montant hors limites refusé', r.json);

// Confirmation d'identité
await store.write(d => { for (const s of d.sessions) s.confirmedAt = Date.now() - 6 * 60_000; });
r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: true });
check(r.status === 403 && r.json?.needConfirm === true, 'sans confirmation d\'identité récente : demandée (needConfirm)', r);
check(store.read().settings.eventPublishFeeEnabled === undefined, 'rien n\'est modifié tant que l\'identité n\'est pas confirmée');
await store.write(d => { for (const s of d.sessions) s.confirmedAt = Date.now(); });

// Le Chef d'entreprise active
r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: true, reason: 'Début de trimestre : lancement des frais' });
check(r.status === 200 && r.json?.result?.enabled === true && r.json?.result?.effectiveUSD === 3 && r.json?.result?.amountUSD === 3, 'le Chef d\'entreprise active : 3 $ en vigueur', r.json);
check(r.json?.result?.decision?.byRole === 'ceo' && r.json?.result?.decision.reason === 'Début de trimestre : lancement des frais' && r.json?.result?.decision.quarter === quarterInfo().label, 'décision enregistrée : qui, rôle, trimestre, motif', r.json?.result?.decision);
check(store.read().audit.some(a => /Paiement de publication activé/.test(JSON.stringify(a))), 'journal d\'audit : activation');
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.publishFeeUSD === 3, 'catalogue public : 3 $ de publication annoncés', cfg.json);
o = await orderOf(2);
check(o.publishFeeUSD === 3 && o.totalUSD === 4.2, 'première commande d\'un nouvel événement : 3 $ + 2 × 0,60 = 4,20 $', o);
check(((await stateAs(admin)).settings.publishFee.enabled === true), 'l\'administrateur voit l\'état activé');
r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: true });
check(r.status === 409, 'activer à nouveau : 409');

// L'administrateur désactive (montant conservé)
r = await admin('PUT', '/api/settings/publish-fee', { enabled: false });
check(r.status === 200 && r.json?.result?.enabled === false && r.json?.result?.effectiveUSD === 0 && r.json?.result?.amountUSD === 3 && r.json?.result?.decision.byRole === 'admin', 'l\'administrateur désactive : 0 $ effectif, montant 3 $ gardé', r.json);
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.publishFeeUSD === 0, 'catalogue public : plus de ligne de publication (0 $)', cfg.json);
o = await orderOf(2);
check(o.publishFeeUSD === 0 && o.totalUSD === 1.2, 'nouvelle commande : seulement les invitations (1,20 $)', o);

// L'administrateur réactive
r = await admin('PUT', '/api/settings/publish-fee', { enabled: true });
check(r.status === 200 && r.json?.result?.enabled && r.json?.result?.effectiveUSD === 3 && r.json?.result?.decision.byRole === 'admin', 'l\'administrateur réactive : 3 $ rétablis', r.json);
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.publishFeeUSD === 3, 'catalogue public : 3 $ de nouveau');
o = await orderOf(1);
check(o.publishFeeUSD === 3 && o.totalUSD === 3.6, 'nouvelle commande : 3 $ + 0,60 $ = 3,60 $', o);

// Montant modifié en même temps, et refus d'activer à 0 $
r = await admin('PUT', '/api/settings/publish-fee', { enabled: true, amountUSD: 5 });
check(r.status === 200 && r.json?.result?.amountUSD === 5 && r.json?.result?.effectiveUSD === 5, 'activation avec un nouveau montant (5 $)', r.json);
r = await admin('PUT', '/api/settings/publish-fee', { enabled: false, amountUSD: 0 });
check(r.status === 200 && r.json?.result?.enabled === false && r.json?.result?.amountUSD === 0, 'désactivation avec montant 0 acceptée');
r = await admin('PUT', '/api/settings/publish-fee', { enabled: true });
check(r.status === 400, 'activer avec un montant de 0 $ : refusé', r.json);
r = await admin('PUT', '/api/settings/publish-fee', { enabled: true, amountUSD: 3 });
check(r.status === 200 && r.json?.result?.effectiveUSD === 3, 'retour à 3 $');

// Historique
const hist = store.read().settings.publishFeeHistory;
check(Array.isArray(hist) && hist.length === 6 && hist[0].enabled === true && hist.at(-1).byRole === 'ceo', 'historique : 6 décisions, la plus récente en tête', hist.map(h => `${h.byRole}:${h.enabled}`));
const audits = store.read().audit.filter(a => /Paiement de publication/.test(JSON.stringify(a)));
check(audits.length === 6, 'chaque décision est dans le journal d\'audit', audits.length);

// Les anciennes commandes gardent leur prix ; un événement déjà publié ne repaie pas
const oldOrders = store.read().orders.filter(x => x.kind === 'invitations');
check(oldOrders.some(x => x.publishFeeUSD === 3) && oldOrders.some(x => x.publishFeeUSD === 0), 'les commandes passées gardent les frais qui leur ont été appliqués');

// Compte d'équipe non confirmé
await store.write(d => { const u = d.users.find(x => x.role === 'ceo'); u.teamPending = true; });
r = await team.ceo('PUT', '/api/settings/publish-fee', { enabled: false });
check(r.status === 403, 'compte d\'équipe en attente de confirmation : refusé', r.json);
await store.write(d => { const u = d.users.find(x => x.role === 'ceo'); delete u.teamPending; });

// Confirmer l'état en début de trimestre (rien ne change, mais la décision est prise et le rappel disparaît)
const realNow = Date.now;
const fakeNow = at('2027-01-04T10:00:00+01:00');
Date.now = () => fakeNow;
try {
  const ceoUser = () => store.read().users.find(u => u.role === 'ceo');
  const before = publishFeeStatus(store.read().settings);
  check(before.dueNow === true && before.windowKind === 'début' && before.quarter === 'T1 2027', 'début de T1 2027 : décision à prendre (rappel)', before);
  let e = await store.write(d => setPublishFee(d, d.users.find(u => u.id === ceoUser().id), { enabled: true })).then(() => null, x => x);
  check(!e, 'confirmer l\'état actuel est accepté quand la décision est due', e?.message);
  // L'horodatage de la décision vient de l'horloge réelle : on le place à l'instant simulé.
  await store.write(d => { const dec = d.settings.publishFeeDecision; dec.at = new Date(fakeNow).toISOString(); d.settings.publishFeeHistory[0].at = dec.at; });
  const after = publishFeeStatus(store.read().settings);
  check(after.dueNow === false && after.decision.confirmed === true && after.decision.window === 'début' && after.enabled, 'le rappel disparaît ; la décision est marquée « confirmée » (début de trimestre)', after.decision);
  check(store.read().audit.some(a => /maintenu activé/.test(JSON.stringify(a))), 'journal d\'audit : « maintenu activé »');
  e = await store.write(d => setPublishFee(d, d.users.find(u => u.id === ceoUser().id), { enabled: true })).then(() => null, x => x);
  check(e && e.status === 409, 'une fois décidé, confirmer à nouveau sans changement : 409');
} finally { Date.now = realNow; }

ctx.srv.close();
finish('frais-publication');
