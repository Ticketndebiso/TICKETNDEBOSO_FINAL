// Déroulé réel du circuit de reversement sur un serveur de l'application lancé en mémoire (mêmes routes et règles).
// Rejouable : node server/tests/demonstration-reversement.mjs  (écrit demonstration-reversement.json, ou OUT=chemin). Utilisé pour le guide « Tester une demande de reversement ».
import http from 'node:http';
import fs from 'node:fs';
const R = new URL('..', import.meta.url).pathname.replace(/[/]$/, '');
const { createApp } = await import(`${R}/app.mjs`);
const { createMemoryStore } = await import(`${R}/store.mjs`);
const { createPaymentProvider } = await import(`${R}/payments.mjs`);
const { setDataKey } = await import(`${R}/auth.mjs`);
const { DEFAULT_DOCUMENTS_VERSION } = await import(`${R}/kolapass.mjs`);
const { TEAM, MOMO_ACCOUNTS, teamClients, createOrganizer, closeForPayout } = await import(`${R}/tests/equipe.mjs`);
setDataKey('cle-de-demonstration-reversement-2026-longue');
process.env.TNB_AUTO_CLOSE = 'off';
const mails = [];
const notifier = { mode: 'off', mailReady: true, problems: [], describe: 'demo', sms: async () => {}, mail: async (to, subject, text) => { mails.push({ to, subject, text }); } };
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, notifier, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let ipN = 10;
const mk = (ip = `198.18.0.${ipN++}`) => { let cookie = ''; return async (method, url, body) => {
  const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
  return { status: res.status, json: await res.json().catch(() => null) }; }; };

const steps = [];
let cur = null;
const begin = (id, title) => { cur = { id, title, lines: [] }; steps.push(cur); };
const line = (t, cls = '') => cur.lines.push({ t, cls });
/** Appel + trace : acteur, requête, code, extrait de la réponse. */
const call = async (who, c, method, url, body, pick) => {
  const r = await c(method, url, body);
  const shown = body ? JSON.stringify(body).replace(/"(password|setupCode)":"[^"]*"/g, '"$1":"••••"') : ''; line(`${who} › ${method} ${url}${shown ? '  ' + (shown.length > 190 ? shown.slice(0, 187) + '…}' : shown) : ''}`, 'req');
  line(`   → HTTP ${r.status}${r.status >= 400 ? '  ' + (r.json?.error || '') : ''}`, r.status >= 400 ? 'err' : 'ok');
  if (r.status < 400 && pick) for (const l of pick(r.json)) line('     ' + l, 'val');
  return r;
};

// 1. Installation et équipe ---------------------------------------------------------------------------------
begin('equipe', 'Étape 0 — L\'équipe de validation existe (créée à l\'installation)');
const admin = mk();
let r = await call('Administrateur', admin, 'POST', '/api/setup', { setupCode: 'code', name: 'Admin Plateforme', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM }, j => j.team.map(t => `${t.role.padEnd(10)} ${t.login}  (mot de passe provisoire remis en main propre)`));
const team = await teamClients(mk, r.json, admin, { momo: false });
line('Les trois membres (Chef d\'entreprise, Responsable commercial, Admin financier) se connectent et choisissent leur mot de passe.', 'note');

// 2. Comptes Mobile Money -------------------------------------------------------------------------------------
begin('momo', 'Étape 1 — Admin financier : les trois comptes Mobile Money de l\'entreprise');
await call('Admin financier', team.finance, 'PUT', '/api/settings/momo', MOMO_ACCOUNTS, j => [`configuré : ${j.momo.configured}`, ...j.momo.accounts.map(a => `${a.label}`)]);

// 3. Organisateur -------------------------------------------------------------------------------------------
begin('orga', 'Étape 2 — Organisateur ouvert par l\'administrateur, coordonnées vérifiées par l\'Admin financier');
const orga = await createOrganizer(admin, mk, { name: 'Salle Lumière', organizationName: 'Salle Lumière SARL', email: 'lumiere@ex.cd' });
line('Administrateur › POST /api/users  (rôle organisateur, pièces d\'identité et RCCM vérifiées) → compte créé et validé', 'req');
await call('Organisateur', orga.c, 'POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await call('Organisateur', orga.c, 'PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0815550199', accountName: 'Titulaire Vérifié' });
r = await call('Admin financier', team.finance, 'POST', `/api/organizers/${orga.id}/verify-payout`, {});

// 4. Événement + vente ----------------------------------------------------------------------------------------
begin('vente', 'Étape 3 — L\'événement a des ventes (4 billets en ligne à 50 $)');
const start = Date.now() + 20 * 86400_000;
r = await call('Organisateur', orga.c, 'POST', '/api/events', { standardGates: ['Porte A'], title: 'Concert Lumière', venue: 'Salle Lumière', eventDate: new Date(start).toISOString(), endsAt: new Date(start + 4 * 3600_000).toISOString(), standardPriceUSD: 50, standardCap: 100 }, j => [`${j.result.code}  début ${j.result.eventDate}`, `fin ${j.result.endsAt}`]);
const ev = r.json.result;
await orga.c('PATCH', `/api/events/${ev.id}`, { onlineSale: true });
const cl = mk();
await cl('POST', '/api/public/register', { name: 'Client Démo', phone: '0993012345', email: 'client.demo@example.cd', password: 'Client-Demo-2026-x', acceptPrivacy: true });
r = await call('Client', cl, 'POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 4, method: 'mobile' }, j => [`commande ${j.order.id.slice(0, 12)}… ${j.order.amount} $ en attente de paiement`]);
r = await call('Client', cl, 'POST', `/api/orders/${r.json.order.id}/simulate`, { outcome: 'paid' }, j => [`statut : ${j.order.status}`]);
const o = store.read().orders.find(x => x.eventId === ev.id);
line(`Trace comptable : commission ${o.commissionUSD} $ (8 %), part de l'organisateur ${o.organizerNetUSD} $`, 'val');
await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet administration', quantity: 4 });
line('Administrateur › POST /api/passes/sell  4 billets au guichet, encaissés en espèces (200 $). Le paiement en ligne ci-dessus est simulé (mode test) : il n est jamais compté dans la trésorerie réelle', 'req');

// 5. Reversement refusé avant la clôture ----------------------------------------------------------------------
begin('avant', 'Étape 4 — Avant la fin de l\'événement : la demande est limitée, puis refusée après la date tant que non clos');
await store.write(d => { const e = d.events.find(x => x.id === ev.id); e.eventDate = new Date(Date.now() - 86400_000).toISOString(); e.endsAt = new Date(Date.now() - 86400_000 + 4 * 3600_000).toISOString(); });
line('(La date de l\'événement est ramenée à hier pour simuler la suite.)', 'note');
await call('Organisateur', orga.c, 'POST', '/api/payouts', { eventId: ev.id, amountUSD: 60 });

// 6. Clôture ---------------------------------------------------------------------------------------------------
begin('cloture', 'Étape 5 — Clôture de l\'événement (fin signalée, puis déclarée close)');
await call('Organisateur', orga.c, 'POST', `/api/events/${ev.id}/end`, undefined, j => ['fin signalée à l\'administrateur']);
r = await call('Administrateur', admin, 'POST', `/api/events/${ev.id}/close`, undefined, j => ['événement déclaré clos : vente et portique fermés']);
line('(Sans action humaine, le système clôture seul l\'événement 6 h après l\'heure de fin : voir le guide « heure de fin ».)', 'note');
mails.length = 0;

// 7. Demande ---------------------------------------------------------------------------------------------------
begin('demande', 'Étape 6 — L\'organisateur demande un reversement de 60 $');
await call('Chef d\'entreprise', team.ceo, 'GET', `/api/events/${ev.id}/dossier`, undefined, j => [`avant la demande : déjà reversé ${j.result.balances.paidOutUSD} $ · reste ${j.result.balances.remainingUSD} $`]);
r = await call('Organisateur', orga.c, 'POST', '/api/payouts', { eventId: ev.id, amountUSD: 60 }, j => [`référence ${j.result.reference}`, `statut : ${j.result.status}  (étape 1 : Chef d'entreprise)`, `destination : ${j.result.destinationAccount}`]);
const pay = r.json.result;
line(`E-mail au service financier : « ${mails[0]?.subject} » (numéro de compte masqué)`, 'val');
line('Contrôles : l\'organisateur ne peut ni valider, ni modifier sa demande.', 'note');
await call('Organisateur', orga.c, 'PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
await call('Organisateur', orga.c, 'POST', `/api/payouts/${pay.id}/amend`, { amountUSD: 90, reason: 'je change' });

// 8. Circuit ---------------------------------------------------------------------------------------------------
begin('circuit', 'Étape 7 — Les quatre décisions, dans l\'ordre, par quatre personnes différentes');
await call('Admin financier', team.finance, 'PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MP-SAUT-1' });
line('↑ Essai de sauter les étapes : refusé.', 'note');
const step = async (who, c, body) => call(who, c, 'PATCH', `/api/payouts/${pay.id}`, body, j => [`statut : ${j.result.status}`, `décisions enregistrées : ${j.result.approvals.map(a => a.role).join(' → ')}`]);
await step('1 Chef d\'entreprise', team.ceo, { status: 'approved' });
await call('Responsable commercial', team.commercial, 'PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MP-SAUT-2' });
line('↑ Le Responsable commercial ne peut pas payer à la place de l\'étape en cours.', 'note');
await step('2 Responsable commercial', team.commercial, { status: 'approved' });
await step('3 Administrateur (validation finale)', admin, { status: 'approved' });
r = await step('4 Admin financier (transfert Mobile Money fait)', team.finance, { status: 'completed', reference: 'MPESA-DEMO-0001' });
line('↑ Refusé : les espèces du guichet doivent d\'abord être versées sur le compte d\'encaissement Mobile Money.', 'note');
begin('depot', 'Étape 7 bis — Dépôt des espèces du guichet (obligatoire avant le transfert)');
await call('Admin financier', team.finance, 'POST', '/api/deposits', { eventId: ev.id, amountUSD: 200, reference: 'MPESA-DEPOT-0001' }, j => ['versement de 200 $ enregistré (référence MPESA-DEPOT-0001)']);
begin('paiement', 'Étape 7 ter — Transfert Mobile Money à l\'organisateur, puis saisie de la référence');
r = await call('Admin financier', team.finance, 'PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MPESA-DEMO-0001' }, j => [`statut : ${j.result.status}`, `décisions : ${j.result.approvals.map(a => a.role).join(' → ')}`]);

// 9. Résultat -------------------------------------------------------------------------------------------------
begin('resultat', 'Étape 8 — Après le paiement : ce que chacun voit');
const fin = store.read().payouts.find(x => x.id === pay.id);
line(`Reversement ${fin.reference} : ${fin.status}, ${fin.amountUSD} $ vers ${fin.destinationAccount}`, 'val');
line(`Référence du transfert saisie : ${fin.transferReference || fin.paymentReference || fin.reference_transfer || fin.approvals.at(-1)?.reference || fin.approvals.at(-1)?.note || '?'}`, 'val');
line(`E-mails envoyés : ${mails.map(m => m.to + ' ← ' + m.subject).join(' | ')}`, 'val');
const dos = (await call('Chef d\'entreprise', team.ceo, 'GET', `/api/events/${ev.id}/dossier`, undefined, j => [`reversements : ${j.result.payouts.map(p => `${p.reference} ${p.amountUSD} $ ${p.status}`).join(', ')}`, `déjà reversé ${j.result.balances.paidOutUSD} $ · en cours ${j.result.balances.inProgressUSD} $ · reste ${j.result.balances.remainingUSD} $`])).json;
line('Journal d\'audit :', 'note');
for (const a of store.read().audit.filter(a => /eversement/.test(a.action)).slice(0, 6).reverse()) line(`  ${a.user || a.userName || ''} — ${a.action} — ${String(a.details).slice(0, 90)}`, 'val');

// 10. Refus avec motif -------------------------------------------------------------------------------------------
begin('refus', 'Variante — Refus avec motif, et modification par l\'Admin financier');
r = await call('Organisateur', orga.c, 'POST', '/api/payouts', { eventId: ev.id, amountUSD: 30 }, j => [`référence ${j.result.reference}`]);
const p2 = r.json.result;
await call('Chef d\'entreprise', team.ceo, 'PATCH', `/api/payouts/${p2.id}`, { status: 'rejected' });
line('↑ Un refus sans motif est refusé.', 'note');
await call('Chef d\'entreprise', team.ceo, 'PATCH', `/api/payouts/${p2.id}`, { status: 'rejected', reason: 'Compte à revérifier avec l\'organisateur' }, j => [`statut : ${j.result.status}`, `motif : ${j.result.rejectReason}`]);
r = await call('Organisateur', orga.c, 'POST', '/api/payouts', { eventId: ev.id, amountUSD: 20 }, j => [`référence ${j.result.reference}`]);
const p3 = r.json.result;
await call('Admin financier', team.finance, 'POST', `/api/payouts/${p3.id}/amend`, { amountUSD: 25, reason: 'Courriel de l\'organisateur du jour' }, j => [`montant : ${j.result.amendments?.at(-1)?.before?.amountUSD} $ → ${j.result.amendments?.at(-1)?.after?.amountUSD} $`, `circuit reparti à l'étape 1 : ${j.result.status}`]);

fs.writeFileSync(process.env.OUT || 'demonstration-reversement.json', JSON.stringify({ steps, event: ev.code }, null, 1));
console.log(steps.map(s => `## ${s.title}\n` + s.lines.map(l => l.t).join('\n')).join('\n\n'));
srv.close(); process.exit(0);
