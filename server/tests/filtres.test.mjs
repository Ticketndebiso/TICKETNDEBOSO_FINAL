// Filtrage des données d'entrée de l'argent qui entre (achat en ligne, vente au guichet) et qui sort
// (reversements, coordonnées de transfert) : liste blanche, refus clairs, rien de douteux n'est enregistré.
// Autonome : node server/tests/filtres.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { FilterError, filterOrder, filterPayoutDecision, filterPayoutInfo, filterPayoutRequest, filterSale, money, phone, text } from '../filters.mjs';
import { TEAM, createOrganizer, teamClients, closeForPayout } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const refused = (fn, field) => { try { fn(); return false; } catch (e) { return e instanceof FilterError && e.status === 400 && (!field || e.field === field); } };

// --- Règles de base -----------------------------------------------------------------------------------
ok(text('  Mama Kabila  ', 'nom') === 'Mama Kabila', 'texte : espaces de bord retirés');
ok(text('+243 810 000 001', 'compte') === '+243 810 000 001' && text('M-Pesa +243810000001', 'compte'), 'texte : numéro international +243 accepté');
ok(refused(() => text('<script>alert(1)</script>', 'nom'), 'nom'), 'texte : balise refusée');
ok(refused(() => text('=HYPERLINK("http://x")', 'nom')) && refused(() => text('+cmd|"/c calc"', 'nom')) && refused(() => text('+A1+A2', 'nom')) && refused(() => text('@SUM(A1)', 'nom')), 'texte : formule de tableur refusée (=, @, + suivi de lettres)');
ok(refused(() => text('Jean\r\nBcc: x', 'nom')) && refused(() => text('a\u0000b', 'nom')) && refused(() => text('a b', 'nom')), 'texte : retour chariot, octet nul et séparateur de ligne refusés');
ok(refused(() => text('x'.repeat(121), 'nom')), 'texte : longueur plafonnée');
ok(refused(() => text({ a: 1 }, 'nom')) && refused(() => text(['a'], 'nom')), 'texte : objet ou liste refusés');
ok(money('125.50', 'm') === 125.5 && money('12,5', 'm') === 12.5 && money(20, 'm') === 20, 'montant : 125.50, 12,5 et 20 acceptés');
for (const bad of ['-5', '0', '1e3', '0x10', '10.123', 'Infinity', 'NaN', '', '2000000', ' ', '5 $', null, true])
  ok(refused(() => money(bad, 'montant'), 'montant'), `montant refusé : ${JSON.stringify(bad)}`);
ok(phone('+243 812 000 000', 't') === '+243 812 000 000' && refused(() => phone('12', 't')) && refused(() => phone('08120000ab', 't')) && refused(() => phone('+'.padEnd(30, '1'), 't')), 'téléphone : format et 8 à 15 chiffres');

// --- Opérations : liste blanche ------------------------------------------------------------------------
const o = filterOrder({ eventId: 'evt-1', tierName: 'VIP', quantity: '2', currency: 'CDF', ownerId: 'pirate', amountUSD: 0, status: 'paid', priceUSD: 0.01 });
ok(o.quantity === 2 && !('ownerId' in o) && !('amountUSD' in o) && !('status' in o) && !('priceUSD' in o), 'achat : prix, statut et propriétaire envoyés par le client ignorés', o);
ok(refused(() => filterOrder({ eventId: 'evt-1', tierName: 'Gratuit' })) && refused(() => filterOrder({ eventId: '../x', tierName: 'VIP' })) && refused(() => filterOrder({ eventId: 'e', tierName: 'VIP', quantity: 11 })) && refused(() => filterOrder({ eventId: 'e', tierName: 'VIP', quantity: 1.5 })), 'achat : catégorie inconnue, identifiant piégé, quantité hors limites refusés');
ok(refused(() => filterOrder(JSON.parse('{"__proto__":{"admin":true},"eventId":"e","tierName":"VIP"}'))) && refused(() => filterOrder([])) && refused(() => filterOrder('x')), 'achat : pollution de prototype et corps non-objet refusés');
const RAILS = ['Espèces', 'M-Pesa', 'Airtel Money', 'Orange Money'];
const s = filterSale({ eventId: 'e1', tierName: 'Standard', holderName: 'Kabeya', soldBy: 'x', priceUSD: 0 }, RAILS);
ok(s.paymentRail === 'Espèces' && !('priceUSD' in s) && !('soldBy' in s), 'guichet : moyen par défaut, champs internes ignorés');
ok(refused(() => filterSale({ eventId: 'e1', tierName: 'Standard', holderName: '' }, RAILS), "nom de l'acheteur") && refused(() => filterSale({ eventId: 'e1', tierName: 'Standard', holderName: 'A', paymentRail: 'Bitcoin' }, RAILS)) && refused(() => filterSale({ eventId: 'e1', tierName: 'Standard', holderName: 'A', discountPercent: 150 }, RAILS)), 'guichet : nom obligatoire, moyen inconnu, remise > 100 % refusés');
ok(refused(() => filterSale({ eventId: 'e1', tierName: 'Standard', holderName: 'A', guestNames: Array(51).fill('x') }, RAILS)), 'guichet : 50 invités au plus');
const p = filterPayoutRequest({ eventId: 'e1', amountUSD: '45.00', status: 'completed', reference: 'FAUX' }, ['M-Pesa']);
ok(p.amountUSD === 45 && !('status' in p) && !('reference' in p), 'reversement : statut et référence imposés par l\'organisateur ignorés', p);
ok(refused(() => filterPayoutDecision({ status: 'completed' }), 'référence du transfert') && refused(() => filterPayoutDecision({ status: 'pending' })), 'décision : référence obligatoire pour « payé », statut inconnu refusé');
ok(refused(() => filterPayoutInfo({ method: 'mobile', operator: 'MonOpérateur', accountNumber: '0812', accountName: 'Abc' }, ['M-Pesa'])) && refused(() => filterPayoutInfo({ method: 'bank', accountNumber: '1', accountName: 'Abc' }, ['M-Pesa'])), 'coordonnées : opérateur inconnu refusé, mode banque refusé (2.11.0)');

// --- Par l'API -----------------------------------------------------------------------------------------
let ipN = 40;
function client(base, ip = `203.0.113.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}
const store = createMemoryStore();
const srv = await new Promise(r => { const sv = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}) })); sv.listen(0, '127.0.0.1', () => r(sv)); });
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
const setup = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const team = await teamClients(() => client(B), setup.json, admin);
const { c: orga, id: orgaId } = await createOrganizer(admin, () => client(B), { name: 'Orga Filtre', organizationName: 'Filtre SARL', phone: '0812000099', email: 'f@ex.cd' });
let r;
await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812\r\nBcc 000099', accountName: 'Orga Filtre' });
ok(r.status === 400 && r.json.field === 'numéro de compte', 'API coordonnées : retour chariot dans le numéro refusé (400, champ indiqué)', r);
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812000099', accountName: '=cmd|"/c calc"!A1' });
ok(r.status === 400, 'API coordonnées : formule de tableur dans le titulaire refusée', r);
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812000099', accountName: 'Orga Filtre' });
ok(r.status === 200, 'API coordonnées valides enregistrées', r);
await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'approved', plan: 'online' });
await team.finance('POST', `/api/organizers/${orgaId}/verify-payout`, {});
const future = new Date(Date.now() + 30 * 86400_000).toISOString();
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Filtre', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 100 });
const ev = r.json.result;
const before = JSON.stringify(store.read().passes);
for (const [label, body] of [
  ['balise dans le nom', { holderName: '<img src=x onerror=alert(1)>' }],
  ['formule dans le nom', { holderName: '=1+1' }],
  ['quantité négative', { holderName: 'A', quantity: -3 }],
  ['quantité texte', { holderName: 'A', quantity: '2; DROP TABLE' }],
  ['moyen de paiement inventé', { holderName: 'A', paymentRail: 'Cadeau' }],
  ['téléphone piégé', { holderName: 'A', holderPhone: '<0812>' }],
  ['référence avec retour chariot', { holderName: 'A', paymentReference: 'REF\nX' }],
]) {
  r = await orga('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', ...body });
  ok(r.status === 400 && r.json.field, `API guichet : ${label} → 400 (${r.json?.field})`, r);
}
ok(JSON.stringify(store.read().passes) === before, 'API guichet : aucune vente refusée n\'a laissé de billet');
r = await orga('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: '  Mbuyi Kalala ', quantity: 2, priceUSD: 0.01 });
ok(r.status === 200, 'API guichet : vente valide acceptée', r);
const sold = store.read().passes.filter(x => x.eventId === ev.id);
ok(sold.length === 2 && sold.every(x => x.holderName.startsWith('Mbuyi Kalala') && x.pricePaidUSD === 20), 'API guichet : nom nettoyé, prix venu du serveur (pas du client)', sold.map(x => [x.holderName, x.pricePaidUSD]));
for (const [label, amountUSD] of [['négatif', -10], ['notation 1e3', '1e3'], ['3 décimales', 1.005], ['texte', 'tout'], ['énorme', 1e12]]) {
  r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD });
  ok(r.status === 400 && r.json.field === 'montant', `API reversement : montant ${label} → 400`, r);
}
ok(store.read().payouts.length === 0, 'API reversement : aucune demande refusée n\'a été enregistrée');
const cl = client(B);
await cl('POST', '/api/public/register', { name: 'Client Filtre', phone: '0991000077', password: 'Client-Filtre-2026', acceptPrivacy: true });
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', payPhone: '0812;rm -rf' });
ok(r.status === 400 && r.json.field === 'numéro Mobile Money', 'API achat en ligne : numéro Mobile Money piégé refusé', r);
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', holderNames: ['<svg onload=x>'] });
ok(r.status === 400, 'API achat en ligne : nom sur le billet avec balise refusé', r);
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', amountUSD: 0.01, status: 'paid' });
ok(r.status === 201 && r.json.order.status === 'pending' && r.json.order.totalUSD === 20, 'API achat en ligne : montant et statut imposés ignorés', r.json?.order);

await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet admin', quantity: 3 }); // solde reversable réel
await closeForPayout(admin, orga, ev.id); // 2.8.0 : reversement après clôture
r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD: '10.50', status: 'completed', reference: 'AUTO' });
ok(r.status === 200 || r.status === 201, 'API reversement : demande valide acceptée', r);
const po = store.read().payouts[0];
ok(po && po.amountUSD === 10.5 && po.status === 'pending' && !po.transferReference, 'API reversement : reste « en attente », statut imposé ignoré', po);
r = await team.finance('PATCH', `/api/payouts/${po.id}`, { status: 'completed', reference: '<b>x</b>' });
ok(r.status === 400, 'API décision : référence de transfert avec balise refusée', r);
r = await team.finance('PATCH', `/api/payouts/${po.id}`, { status: 'completed' });
ok(r.status === 400, 'API décision : « payé » sans référence refusé', r);
srv.close();
console.log(`\n${passed} vérifications de filtrage réussies.`);
