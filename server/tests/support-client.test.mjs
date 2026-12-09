// 3.10.93 — Rôle « Support Client TNB » : file des nouveaux messages, prise en main (« Je prends la main »), discussion visible du seul
// conseiller et du client, historique, export et import. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/support-client.test.mjs
import fs from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, check, finish, client, sleep } from './qa-outils.mjs';
import { activate } from './equipe.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) });
const { admin, store, B } = ctx;
const db = () => store.read();
const PW = n => `Support-${n}-Kinshasa-2026x`;

// ----- Comptes : l'administrateur en crée autant qu'il veut -----
const mkSupport = async (n, extra = {}) => {
  const r = await admin('POST', '/api/users', { role: 'support', name: `Conseiller ${n} Mukendi`, login: `support.${n}`, phone: `08100000${n}`, ...extra });
  if (r.status !== 201) throw new Error(`création support ${n} : ${r.status} ${JSON.stringify(r.json)}`);
  const c = await activate(() => client(B), `support.${n}`, r.json.temporaryPassword, PW(n));
  return { c, id: r.json.user.id, user: r.json.user };
};
let r = await admin('POST', '/api/users', { role: 'support', name: 'Awa Kalonji', login: 'support.0', phone: '0810000000' });
check(r.status === 201 && r.json.user.role === 'support' && r.json.temporaryPassword, 'administrateur : crée un compte Support Client TNB (mot de passe provisoire)');
const S1 = await mkSupport(1), S2 = await mkSupport(2), S3 = await mkSupport(3);
const sup = [S1, S2, S3];
check(sup.length === 3 && db().users.filter(u => u.role === 'support').length === 4, 'plusieurs comptes Support (n illimité)');
check((await S1.c('GET', '/api/auth/me')).json?.user?.role === 'support', 'le conseiller se connecte avec son rôle');
r = await S1.c('POST', '/api/users', { role: 'support', name: 'X', login: 'x.x.x' });
check(r.status === 403, 'un conseiller ne crée pas de comptes');

// ----- Aucun accès à l'argent, aux billets, aux organisateurs -----
let st = await S1.c('GET', '/api/state');
check(st.status === 200 && st.json.events.length === 0 && st.json.payouts.length === 0 && st.json.orders.length === 0 && st.json.passes.length === 0 && st.json.users.length === 0 && !st.json.treasury && !st.json.balances, 'état du conseiller : ni événements, ni argent, ni billets, ni comptes');
for (const [m, url] of [['GET', '/api/users'], ['GET', '/api/audit'], ['GET', '/api/backups'], ['GET', '/api/payouts'], ['GET', '/api/messages'], ['GET', '/api/export/passes']]) {
  const x = await S1.c(m, url);
  check([401, 403, 404].includes(x.status) || (x.status === 200 && !x.json?.datasets?.length && !(x.json?.users?.length)), `conseiller : ${m} ${url} refusé ou vide (${x.status})`);
}
check(((await S1.c('GET', '/api/export')).json?.datasets || []).length === 0, 'centre d\'export : aucun jeu de données pour le Support');

// ----- Un visiteur écrit : le message arrive dans la FILE de tous -----
const V = client(B, '203.0.113.10'), V2 = client(B, '203.0.113.11');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', phone: '0812345678', email: 'marie@ex.cd', text: 'Bonjour, mon billet n\'arrive pas.' });
check(r.status === 201 && r.json.chat.waiting === true && r.json.chat.handler === undefined, 'visiteur : discussion en attente (aucun conseiller encore)');
const { id, token } = r.json;
for (const [i, s] of sup.entries()) {
  const l = await s.c('GET', '/api/chats');
  check(l.status === 200 && l.json.chats.length === 1 && l.json.chats[0].queue === true && l.json.chats[0].messages[0].text.includes('billet n\'arrive pas') && l.json.chats[0].unreadAdmin === 1, `conseiller ${i + 1} : voit le nouveau message dans la file`);
}
check((await S1.c('GET', '/api/state')).json.chatUnread === 1 && (await S1.c('GET', '/api/state')).json.chatQueue === 1, 'pastille : 1 message non lu, 1 en attente');
r = await S1.c('POST', `/api/chats/${id}/reply`, { text: 'Bonjour' });
check(r.status === 409 && /Je prends la main/.test(r.json.error), 'répondre sans avoir pris la main : refusé (« Je prends la main » d\'abord)');

// ----- Prise en main : deux conseillers cliquent en même temps, un seul gagne -----
const race = await Promise.all([S1.c('POST', `/api/chats/${id}/take`, {}), S2.c('POST', `/api/chats/${id}/take`, {}), S3.c('POST', `/api/chats/${id}/take`, {})]);
const won = race.filter(x => x.status === 200), lost = race.filter(x => x.status === 409);
check(won.length === 1 && lost.length === 2, `prise simultanée par trois conseillers : un gagnant, deux refus (${race.map(x => x.status).join('/')})`);
check(lost.every(x => /vient d'être prise en main/.test(x.json.error)), 'les perdants reçoivent « vient d\'être prise en main par … »');
const winnerIdx = race.findIndex(x => x.status === 200), W = sup[winnerIdx], others = sup.filter((_, i) => i !== winnerIdx);
check(db().chats[0].handlerId === W.id, 'la base enregistre le conseiller de la discussion');
r = await W.c('POST', `/api/chats/${id}/take`, {});
check(r.status === 200 && r.json.result?.already !== false, 'reprendre sa propre discussion est sans effet (idempotent)');

// ----- Confidentialité : visible seulement du conseiller et du client -----
const secretWords = ['billet n\'arrive pas', '0812345678', 'marie@ex.cd'];
for (const [i, s] of others.entries()) {
  const l = await s.c('GET', '/api/chats');
  const j = JSON.stringify(l.json);
  check(l.status === 200 && l.json.chats.length === 0 && !secretWords.some(w => j.includes(w)), `conseiller non retenu ${i + 1} : la discussion a disparu de la file, ni texte ni coordonnées`);
  check((await s.c('POST', `/api/chats/${id}/reply`, { text: 'Je peux aider ?' })).status === 403, `conseiller non retenu ${i + 1} : ne peut pas répondre`);
  check((await s.c('PATCH', `/api/chats/${id}`, { read: true })).status === 403 && (await s.c('PATCH', `/api/chats/${id}`, { closed: true })).status === 403, `conseiller non retenu ${i + 1} : ne peut ni la lire (marquer lue) ni la clore`);
  check((await s.c('POST', `/api/chats/${id}/release`, {})).status === 403, `conseiller non retenu ${i + 1} : ne peut pas la libérer`);
  check((await s.c('POST', `/api/chats/${id}/take`, {})).status === 409, `conseiller non retenu ${i + 1} : ne peut pas la reprendre`);
}
// Export / import : confirmation d'identité exigée quand la dernière confirmation est périmée.
{
  const fresh = client(B); await fresh('POST', '/api/auth/login', { login: 'support.2', password: PW(2) });
  await store.write(d => { for (const x of d.sessions) x.confirmedAt = 0; }); // confirmation périmée (la connexion confirme l'identité pour quelques minutes)
  const exp = await fresh('GET', '/api/chats/export'), imp0 = await fresh('POST', '/api/chats/import', { format: 'TNB-CHAT', version: 1, chats: [] });
  check(exp.status === 403 && exp.json?.needConfirm && imp0.status === 403 && imp0.json?.needConfirm, 'confirmation périmée : export et import demandent la confirmation d\'identité');
}
let l = await admin('GET', '/api/chats');
const aj = JSON.stringify(l.json);
check(l.json.chats.length === 0 && l.json.others?.length === 1 && l.json.others[0].handlerName === W.user.name && l.json.others[0].name === 'Marie Kasa', 'administrateur : voit que la discussion existe (visiteur, conseiller), sans la lire');
check(!secretWords.some(w => aj.includes(w)) && !('messages' in l.json.others[0]) && !('phone' in l.json.others[0]) && !('email' in l.json.others[0]), 'administrateur : ni contenu, ni téléphone, ni e-mail de la discussion d\'un conseiller');
check((await admin('POST', `/api/chats/${id}/reply`, { text: 'Je m\'en occupe' })).status === 403, 'administrateur : ne répond pas dans la discussion d\'un conseiller');
check((await admin('PATCH', `/api/chats/${id}`, { read: true })).status === 403, 'administrateur : ne marque pas lue la discussion d\'un conseiller');
st = await admin('GET', '/api/state');
check(st.json.chatUnread === 0, 'pastille de l\'administrateur : la discussion d\'un conseiller ne compte pas');

// ----- Le client : annonce de prise en main, prénom du conseiller, conseillers en ligne -----
await W.c('GET', '/api/chats'); // le conseiller est « en ligne »
r = await V('POST', `/api/public/chat/${id}/poll`, { token, since: 0 });
const firstName = W.user.name.split(' ')[0];
check(r.json.waiting === false && r.json.handler === firstName && r.json.online >= 1, `client : « ${firstName} » est son conseiller, ${r.json.online} conseiller(s) en ligne`);
check(r.json.messages.some(m => m.from === 'system' && m.text.includes(firstName) && m.text.includes('Support Client TNB')), 'client : voit l\'annonce « … a pris en main votre discussion »');
check(!JSON.stringify(r.json).includes(W.user.name) && !JSON.stringify(r.json).includes('Mukendi'), 'client : jamais le nom complet du conseiller');
r = await W.c('POST', `/api/chats/${id}/reply`, { text: 'Bonjour Marie, quelle est votre référence ?' });
check(r.status === 200 || r.status === 201, 'conseiller : répond');
r = await V('POST', `/api/public/chat/${id}/send`, { token, text: 'REF-123' });
check(r.status === 201, 'client : répond');
l = await W.c('GET', '/api/chats');
check(l.json.chats.length === 1 && l.json.chats[0].mine && l.json.chats[0].messages.at(-1).text === 'REF-123' && l.json.chats[0].unreadAdmin === 1, 'conseiller : reçoit la réponse du client (1 non lu)');
check((await W.c('GET', '/api/state')).json.chatUnread === 1 && (await others[0].c('GET', '/api/state')).json.chatUnread === 0, 'pastille : seulement chez le conseiller de la discussion');
// Un deuxième visiteur : file chez tous, la discussion du premier reste privée.
r = await V2('POST', '/api/public/chat', { name: 'Paul Ilunga', text: 'Question sur les tarifs' });
const id2 = r.json.id, token2 = r.json.token;
check((await others[0].c('GET', '/api/chats')).json.chats.length === 1 && (await W.c('GET', '/api/chats')).json.chats.length === 2, 'nouvelle discussion : dans la file de tous ; la première reste chez son conseiller');
check((await others[0].c('POST', `/api/chats/${id2}/take`, {})).status === 200, 'un autre conseiller prend la deuxième');
check((await W.c('GET', '/api/chats')).json.chats.length === 1, 'la deuxième disparaît de la file de W');

// ----- Libérer : retour dans la file -----
r = await W.c('POST', `/api/chats/${id}/release`, {});
check(r.status === 200 && (await others[1].c('GET', '/api/chats')).json.chats.some(c => c.id === id && c.queue), 'libérer : la discussion revient dans la file des autres');
check(!(await W.c('GET', '/api/chats')).json.chats.some(c => c.mine), 'libérer : l\'ancien conseiller n\'en est plus le conseiller');
r = await V('POST', `/api/public/chat/${id}/poll`, { token, since: 0 });
check(r.json.waiting === true && r.json.handler === undefined && r.json.messages.at(-1).from === 'system', 'client : revoit « remise dans la file »');
check((await others[1].c('POST', `/api/chats/${id}/take`, {})).status === 200, 'un autre conseiller la reprend');
const H = others[1]; // conseiller actuel de la discussion 1

// ----- Désactivation d'un compte : ses discussions ouvertes retournent dans la file -----
const cf = await admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026' });
check(cf.status === 200, 'administrateur : confirme son identité');
r = await admin('PATCH', `/api/users/${H.id}`, { active: false });
check(r.status === 200, 'administrateur : désactive le conseiller');
const back = db().chats.find(c => c.id === id);
check(!back.handlerId && back.status === 'open', 'ses discussions ouvertes sont remises dans la file');
check((await others[0].c('GET', '/api/chats')).json.chats.some(c => c.id === id && c.queue), 'un autre conseiller peut la reprendre');
check((await H.c('GET', '/api/chats')).status === 401, 'le conseiller désactivé n\'a plus accès');

// ----- Clore, rouvrir -----
const R = others[0]; // a pris la discussion 2
r = await R.c('PATCH', `/api/chats/${id2}`, { closed: true });
check(r.status === 200 && db().chats.find(c => c.id === id2).status === 'closed', 'le conseiller clôt sa discussion');
r = await V2('POST', `/api/public/chat/${id2}/send`, { token: token2, text: 'Merci, une dernière question' });
check(r.status === 201 && db().chats.find(c => c.id === id2).status === 'open' && db().chats.find(c => c.id === id2).handlerId === R.id, 'le client rouvre : la discussion revient chez le même conseiller');
await R.c('POST', `/api/chats/${id2}/reply`, { text: 'Avec plaisir.' });
await R.c('PATCH', `/api/chats/${id2}`, { closed: true });

// ----- Historique conservé (dans la base, donc dans les sauvegardes) -----
check(db().chats.find(c => c.id === id2).messages.length >= 4, 'l\'historique complet est conservé dans la base');
const snap = JSON.parse(JSON.stringify(db().chats));
check(snap.length === 2, 'rien n\'est effacé à la clôture');

// ----- Export : JSON, CSV, Excel -----
await R.c('POST', '/api/auth/confirm', { password: PW(R === S1 ? 1 : R === S2 ? 2 : 3) });
let ex = await R.c('GET', '/api/chats/export?format=json');
check(ex.status === 200 && ex.json?.format === 'TNB-CHAT' && ex.json.version === 1, 'export JSON : format TNB-CHAT v1');
check(ex.json.chats.length === 1 && ex.json.chats[0].id === id2 && ex.json.chats[0].messages.length >= 4, 'l\'export ne contient QUE les discussions de ce conseiller');
check(!ex.text.includes('tokenHash') && !ex.text.includes(token2) && !ex.text.includes('handlerId') && !ex.text.includes('billet n\'arrive pas'), 'export : ni jeton, ni identifiant interne, ni discussion d\'un autre');
let csv = await R.c('GET', '/api/chats/export?format=csv');
const rawCsv = Buffer.from(await (await fetch(`${B}/api/chats/export?format=csv`, { headers: { Cookie: R.c.cookie(), 'X-Requested-With': 'kolapass', 'X-Forwarded-For': '198.51.100.78' } })).arrayBuffer());
check(csv.status === 200 && rawCsv[0] === 0xEF && rawCsv[1] === 0xBB && csv.text.split('\r\n')[0].includes('Discussion;Client') && csv.text.includes('Paul Ilunga'), 'export CSV : marque UTF-8, en-têtes, une ligne par message, lisible dans Excel');
const xl = await fetch(`${B}/api/chats/export?format=xlsx`, { headers: { Cookie: R.c.cookie(), 'X-Requested-With': 'kolapass', 'X-Forwarded-For': '198.51.100.77' } });
const xb = Buffer.from(await xl.arrayBuffer());
check(xl.status === 200 && xb.subarray(0, 2).toString() === 'PK' && /spreadsheetml/.test(xl.headers.get('content-type')), 'export Excel (.xlsx)');
check(db().audit.some(a => a.action === 'Chat : historique exporté'), 'chaque export est tracé dans le journal d\'audit');

// ----- Import : un fichier d'historique devient les discussions du conseiller qui l'importe -----
const bundle = JSON.parse(ex.text);
const mkBundle = chats => ({ ...bundle, chats });
const imp = body => R.c('POST', '/api/chats/import', body);
r = await imp(bundle);
check(r.status === 200 && r.json.added === 0 && r.json.skipped === 1, 'réimporter la même discussion : ignorée (déjà présente), pas de doublon');
const fresh = { ...bundle.chats[0], id: 'chat-import-0001', messages: [...bundle.chats[0].messages, { n: 99, from: 'visitor', at: '2026-01-01T10:00:00.000Z', text: '<img src=x onerror=alert(1)>Texte <b>gras</b>' }] };
r = await imp(mkBundle([fresh]));
check(r.status === 200 && r.json.added === 1 && r.json.messages === fresh.messages.length, 'import : une nouvelle discussion ajoutée');
const imported = db().chats.find(c => c.id === 'chat-import-0001');
check(imported.handlerId === R.id && imported.status === 'closed' && imported.importedAt, 'importée : devient une discussion de celui qui importe (close, marquée importée)');
check(!/[<>]/.test(imported.messages.map(m => m.text).join('')), 'import : balises HTML retirées des messages');
l = await R.c('GET', '/api/chats');
check(l.json.chats.some(c => c.id === 'chat-import-0001' && c.imported), 'elle apparaît dans « mes discussions » du conseiller');
check(!(await W.c('GET', '/api/chats')).json.chats.some(c => c.id === 'chat-import-0001') && !(await admin('GET', '/api/chats')).json.chats.some(c => c.id === 'chat-import-0001'), 'et chez lui seul : ni les autres conseillers ni l\'administrateur');
const forged = await V('POST', `/api/public/chat/chat-import-0001/poll`, { token: fresh.tokenHash || 'x', since: 0 });
check(forged.status === 404, 'une discussion importée n\'est joignable par aucun jeton de visiteur');
r = await imp({ format: 'autre', version: 1, chats: [] });
check(r.status === 400, 'import : fichier d\'un autre format refusé');
r = await imp({ format: 'TNB-CHAT', version: 1, chats: Array.from({ length: 501 }, (_, i) => ({ ...fresh, id: `chat-big-${i}` })) });
check(r.status === 400, 'import : plus de 500 discussions refusées');
r = await imp(mkBundle([{ id: '../../etc', name: 'X', messages: [{ from: 'visitor', text: 'a' }] }, { id: 'chat-ok-2', name: 'Y', messages: [] }, { id: 'chat-ok-3', name: 'Zed', messages: [{ from: 'root', text: 'pirate' }] }, { id: 'chat-ok-4', name: 'Zoé', tokenHash: 'a'.repeat(64), handlerId: 'usr-admin', messages: [{ from: 'visitor', text: 'x'.repeat(5000), at: 'pas une date' }] }]));
check(r.status === 200 && r.json.added === 1 && r.json.invalid === 3, `import hostile : identifiant piégé, discussion vide, auteur inventé ignorés (${JSON.stringify(r.json)})`);
const z = db().chats.find(c => c.id === 'chat-ok-4');
check(z.messages[0].text.length === 1000 && z.handlerId === R.id && z.tokenHash !== 'a'.repeat(64) && /^\d{4}-/.test(z.messages[0].at), 'import : texte tronqué à 1000, jeton et conseiller imposés par le serveur, date réparée');
check(db().audit.some(a => a.action === 'Chat : historique importé'), 'chaque import est tracé');
const big = await R.c('POST', '/api/chats/import', { format: 'TNB-CHAT', version: 1, chats: [], pad: 'x'.repeat(7 * 1024 * 1024) });
check(big.status === 413 || big.status === 400, `import : fichier de plus de 6 Mo refusé (${big.status})`);

// ----- Administrateur : peut aussi répondre aux discussions de la file (comme avant) -----
r = await V2('POST', '/api/public/chat', { name: 'Nadia Tshala', text: 'Bonjour' });
const id3 = r.json.id;
r = await admin('POST', `/api/chats/${id3}/reply`, { text: 'Bonjour Nadia' });
check(r.status === 200 || r.status === 201, 'administrateur : répond à une discussion de la file (prise en main implicite)');
check(!(await W.c('GET', '/api/chats')).json.chats.some(c => c.id === id3), 'elle disparaît alors de la file du Support');

// ----- Changement de rôle : les discussions sont libérées -----
r = await V2('POST', '/api/public/chat', { name: 'Jean Mbuyi', text: 'Aide SVP' });
const id4 = r.json.id; await W.c('POST', `/api/chats/${id4}/take`, {});
r = await admin('PATCH', `/api/users/${W.id}`, { role: 'agent' });
check(r.status === 200 && !db().chats.find(c => c.id === id4).handlerId, 'un conseiller qui change de rôle libère ses discussions');

// ----- Sauvegarde : l'historique fait partie de la base -----
check(Array.isArray(db().chats) && db().chats.length >= 5, 'historique présent dans la base (donc dans chaque sauvegarde)');

// ----- Interface : branchements du code (le comportement a été vérifié dans un vrai Chrome, deux conseillers + un client) -----
const src = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
check(/id: 'support-chat', label: 'Discussions', roles: \['support'\]/.test(src('src/KolaPassApp.tsx')) && /ids: \['support-chat'\]/.test(src('src/utils/navGroups.ts')), 'onglet « Discussions » réservé au rôle support, rangé dans la navigation groupée');
check(/<SupportDesk isAdmin=\{false\}/.test(src('src/KolaPassApp.tsx')) && /<SupportDesk isAdmin \/>/.test(src('src/components/AdminControl.tsx')), 'même écran pour le Support et pour l\'administrateur (rubrique Chat)');
check(/<option value="support">Support Client TNB/.test(src('src/components/AdminPanel.tsx')), 'l\'administrateur crée les comptes Support depuis « Comptes du personnel »');
const desk = src('src/components/SupportDesk.tsx');
check(/Je prends la main/.test(desk) && /\/api\/chats\/\$\{[^}]+\}\/take/.test(desk) && /chats\/export/.test(desk) && /chats\/import/.test(desk) && /ensureConfirmed/.test(desk), 'écran : « Je prends la main », export, import et confirmation d\'identité');
check(!/dangerouslySetInnerHTML|innerHTML/.test(desk + src('src/components/SupportChat.tsx')), 'aucun HTML injecté dans les discussions');
finish();
