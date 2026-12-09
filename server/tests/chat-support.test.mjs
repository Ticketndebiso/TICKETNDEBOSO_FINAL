// 3.10.93 — Chat en direct avec le support depuis « Nous contacter ». Autonome : TNB_VERIFY_TRACKING=1 node server/tests/chat-support.test.mjs
import fs from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { applyRetention, retentionDue } from '../kolapass.mjs';
import { bootApp, check, finish, newClient, verifiedOrganizer, client } from './qa-outils.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const V = client(B, '203.0.113.10'); // visiteur sans compte
const V2 = client(B, '203.0.113.11');

// ----- Ouverture -----
let r = await V('POST', '/api/public/chat', { name: 'A', text: 'Bonjour' });
check(r.status === 400, 'nom trop court refusé');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', text: '   ' });
check(r.status === 400, 'message vide refusé');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', email: 'pas-un-mail', text: 'Bonjour' });
check(r.status === 400, 'e-mail invalide refusé');
r = await V('POST', '/api/public/chat', { name: 'Robot', text: 'spam', website: 'http://x' });
check(r.status === 201 && !db().chats?.length, 'champ piège rempli : rien n\'est enregistré');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', phone: '0812345678', text: 'Bonjour, mon billet n\'arrive pas.' });
check(r.status === 201 && r.json.id && r.json.token?.length >= 40, 'conversation ouverte : identifiant + jeton secret');
const { id, token } = r.json;
check(!JSON.stringify(r.json).includes('tokenHash'), 'aucune empreinte renvoyée au visiteur');
check(db().chats[0].tokenHash && db().chats[0].tokenHash !== token && !JSON.stringify(db().chats[0]).includes(token), 'la base ne garde que l\'empreinte du jeton');

// ----- Le visiteur écrit / relève -----
r = await V('POST', `/api/public/chat/${id}/send`, { token: 'faux', text: 'x' });
check(r.status === 404, 'mauvais jeton : refusé (envoi)');
r = await V2('POST', `/api/public/chat/${id}/poll`, { token: 'faux', since: 0 });
check(r.status === 404, 'mauvais jeton : refusé (relevé)');
r = await V('POST', `/api/public/chat/${id}/send`, { token, text: 'x'.repeat(1001) });
check(r.status === 400, 'message de plus de 1 000 caractères refusé');
r = await V('POST', `/api/public/chat/${id}/send`, { token, text: '<img src=x onerror=alert(1)> Merci' });
check(r.status === 201, 'le visiteur envoie un second message');
r = await V('POST', `/api/public/chat/${id}/poll`, { token, since: 0 });
check(r.status === 200 && r.json.total === 2 && r.json.messages.length === 2 && r.json.messages.every(m => m.from === 'visitor'), 'relevé : 2 messages du visiteur');
r = await V('POST', `/api/public/chat/${id}/poll`, { token, since: 2 });
check(r.json.messages.length === 0, 'relevé depuis le dernier numéro : rien de nouveau');

// ----- Réservé à l'administrateur -----
r = await V('GET', '/api/chats');
check(r.status === 401, 'visiteur : liste des conversations refusée');
for (const role of ['ceo', 'finance', 'commercial']) {
  r = await team[role]('GET', '/api/chats');
  check(r.status === 403, `${role} : liste des conversations refusée`);
}
const orga = await verifiedOrganizer(ctx);
r = await orga.c('GET', '/api/chats');
check(r.status === 403, 'organisateur : liste des conversations refusée');
r = await orga.c('POST', `/api/chats/${id}/reply`, { text: 'je réponds' });
check(r.status === 403, 'organisateur : réponse refusée');

// ----- L'administrateur répond -----
r = await admin('GET', '/api/chats');
check(r.status === 200 && r.json.chats.length === 1 && r.json.chats[0].unreadAdmin === 2 && r.json.chats[0].name === 'Marie Kasa', 'administrateur : 1 conversation, 2 messages non lus');
check(!JSON.stringify(r.json).includes('tokenHash'), 'aucune empreinte dans la liste de l\'administrateur');
let st = await admin('GET', '/api/state');
check(st.json.chatUnread === 1, 'état administrateur : 1 conversation non lue (badge)');
st = await team.ceo('GET', '/api/state');
check(st.json.chatUnread === undefined && !JSON.stringify(st.json).includes('Marie Kasa'), 'état des autres rôles : aucune trace du chat');
r = await admin('POST', `/api/chats/${id}/reply`, { text: 'Bonjour Marie, donnez-nous votre référence de commande.' });
check(r.status === 200 || r.status === 201, 'administrateur : réponse envoyée');
r = await V('POST', `/api/public/chat/${id}/poll`, { token, since: 2 });
check(r.json.messages.length === 2 && r.json.messages[0].from === 'system' && r.json.messages[1].from === 'admin' && r.json.messages[1].by === 'Support' && !JSON.stringify(r.json).includes('Admin'), 'visiteur : annonce de prise en main + réponse signée « Support » (pas le nom de l\'administrateur)');
r = await admin('GET', '/api/chats');
check(r.json.chats[0].unreadAdmin === 0, 'la réponse remet le compteur de non lus à zéro');
r = await admin('PATCH', `/api/chats/${id}`, { closed: true });
check(r.status === 200 && db().chats[0].status === 'closed', 'administrateur : conversation close');
r = await V('POST', `/api/public/chat/${id}/send`, { token, text: 'Encore une question' });
check(r.status === 201 && db().chats[0].status === 'open' && db().chats[0].unreadAdmin === 1, 'le visiteur rouvre une conversation close');

// ----- Limites -----
let ok429 = 0;
for (let i = 0; i < 40; i++) { const x = await V('POST', `/api/public/chat/${id}/send`, { token, text: `m${i}` }); if (x.status === 429) ok429++; }
check(ok429 > 0, `plus de 30 messages en 10 min : limité (${ok429} refusés)`);
const W = client(B, '203.0.113.50');
let created = 0, refused = 0;
for (let i = 0; i < 7; i++) { const x = await W('POST', '/api/public/chat', { name: `Visiteur ${i}`, email: `v${i}@ex.cd`, text: 'Bonjour le support' }); x.status === 201 ? created++ : x.status === 429 ? refused++ : 0; }
check(created === 5 && refused === 2, `5 conversations par heure et par adresse (${created} ouvertes, ${refused} refusées)`);

// ----- Conservation des données -----
const later = Date.now() + 26 * 30.44 * 86400_000;
check(retentionDue(db(), later), 'conservation : 26 mois plus tard (> 24), des conversations sont à supprimer');
const before = db().chats.length;
await store.write(d => applyRetention(d, later));
check(db().chats.length === 0 && before > 0, 'conversations supprimées après la durée de conservation');

// ----- Interface -----
const pub = fs.readFileSync(new URL('../../src/components/PublicSite.tsx', import.meta.url), 'utf8');
const chatUi = fs.readFileSync(new URL('../../src/components/SupportChat.tsx', import.meta.url), 'utf8');
const ctl = fs.readFileSync(new URL('../../src/components/AdminControl.tsx', import.meta.url), 'utf8');
check(/<SupportChat/.test(pub) && /ContactSection/.test(pub), 'le chat est affiché dans « Nous contacter »');
check(/\/api\/public\/chat/.test(chatUi) && /localStorage/.test(chatUi) && /dangerouslySetInnerHTML/.test(chatUi) === false, 'composant du chat : jeton gardé dans le navigateur, aucun HTML injecté');
check(/SupportDesk/.test(ctl) && /\/api\/chats/.test(fs.readFileSync(new URL('../../src/components/SupportDesk.tsx', import.meta.url), 'utf8')), 'espace administrateur : rubrique « Chat »');
finish();
