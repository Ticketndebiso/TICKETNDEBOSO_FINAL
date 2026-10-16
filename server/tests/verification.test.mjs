// Vérification des comptes inscrits en ligne : téléphone (SMS) des clients, téléphone + e-mail des organisateurs.
// Codes, limites, blocage tant que le compte n'est pas vérifié, reprise d'un compte jamais vérifié, vérification
// manuelle par l'administrateur ; envoi réel : client SMTP (STARTTLS, authentification), Africa's Talking, webhook.
// Autonome : node server/tests/verification.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { createNotifier, smtpSend } from '../notify.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { CODE_TTL_MS, UNVERIFIED_TAKEOVER_MS } from '../verification.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
let ipN = 10;
function client(base, ip = `198.51.100.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}

// Messages « envoyés » capturés (le code est lu ici, comme l'utilisateur le lirait sur son téléphone).
const sent = [];
let failSms = false;
const notifier = {
  mode: 'on', problems: [], describe: 'test',
  sms: async (to, text) => { if (failSms) throw new Error('passerelle SMS en panne'); sent.push({ kind: 'sms', to, text }); },
  mail: async (to, subject, text) => { sent.push({ kind: 'mail', to, subject, text }); },
};
const lastCode = (kind, to) => { const m = [...sent].reverse().find(x => x.kind === kind && x.to === to); return m && /(\d{6})/.exec(m.text)[1]; };

const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}), notifier }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const ev = (await admin('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert', venue: 'Stade', eventDate: new Date(Date.now() + 9e8).toISOString(), standardPriceUSD: 10, standardCap: 100 })).json.result;
ok((await admin('GET', '/api/auth/me')).json.user.mustVerify.length === 0, 'administrateur (créé à l\'installation) : aucune vérification demandée');

// ----- Client : SMS -----
const c1 = client(B);
let r = await c1('POST', '/api/public/register', { name: 'Marie Kabila', phone: '0812345678', password: 'Fleuve-2026-ok', acceptPrivacy: true });
ok(r.status === 201 && r.json.user.mustVerify.join() === 'phone' && /^\+24381•••••78$/.test(r.json.user.verifyTo.phone), 'inscription client : téléphone à vérifier, numéro masqué', r.json);
ok(sent.length === 1 && sent[0].kind === 'sms' && sent[0].to === '+243812345678' && /code de vérification est \d{6}/.test(sent[0].text), 'SMS envoyé automatiquement à l\'inscription');
ok(!JSON.stringify(r.json).includes(lastCode('sms', '+243812345678')) && !JSON.stringify(store.read().users).includes(lastCode('sms', '+243812345678')), 'le code n\'apparaît ni dans la réponse ni en clair dans la base');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 403 && r.json.needVerification === true, 'compte non vérifié : achat refusé (needVerification)');
r = await c1('GET', '/api/state');
ok(r.status === 403 && r.json.needVerification, 'compte non vérifié : données refusées');
r = await c1('GET', '/api/auth/../state');
ok(r.status === 403 || r.status === 404 || r.status === 401, 'chemin piégé : pas d\'accès sans vérification');
r = await c1('POST', '/api/verify/send', { channel: 'phone' });
ok(r.status === 429 && r.json.retryInS > 0, 'renvoi immédiat refusé (60 s entre deux codes)');
for (let i = 4; i >= 1; i--) {
  r = await c1('POST', '/api/verify/confirm', { channel: 'phone', code: '000000' });
}
ok(r.status === 400 && /1 essai restant/.test(r.json.error), 'codes faux comptés (essais restants annoncés)', r.json);
const good = lastCode('sms', '+243812345678');
r = await c1('POST', '/api/verify/confirm', { channel: 'phone', code: good === '000001' ? '000002' : '000001' });
r = await c1('POST', '/api/verify/confirm', { channel: 'phone', code: good });
ok(r.status === 429 && /Trop d'essais/.test(r.json.error), '5 essais faux : même le bon code est refusé, il faut un nouveau code');
await store.write(d => { d.users.find(u => u.login === '243812345678').verifyCodes.phone.lastSent = Date.now() - 61_000; });
r = await c1('POST', '/api/verify/send', { channel: 'phone' });
ok(r.status === 200 && r.json.sentTo === '+24381•••••78', 'nouveau code envoyé après 60 s');
const code2 = lastCode('sms', '+243812345678');
await store.write(d => { d.users.find(u => u.login === '243812345678').verifyCodes.phone.exp = Date.now() - 1; });
r = await c1('POST', '/api/verify/confirm', { channel: 'phone', code: code2 });
ok(r.status === 400 && /expiré/.test(r.json.error), `code expiré refusé (validité ${CODE_TTL_MS / 60000} min)`);
await store.write(d => { const v = d.users.find(u => u.login === '243812345678').verifyCodes.phone; v.exp = Date.now() + 60_000; });
r = await c1('POST', '/api/verify/confirm', { channel: 'phone', code: code2 });
ok(r.status === 200 && r.json.user.mustVerify.length === 0 && r.json.user.phoneVerifiedAt, 'bon code : téléphone vérifié');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 201, 'compte vérifié : achat possible');
r = await c1('POST', '/api/verify/send', { channel: 'phone' });
ok(r.status === 400, 'compte déjà vérifié : plus de code envoyé');
ok(store.read().audit.some(a => a.action === 'Téléphone vérifié'), 'vérification tracée dans le journal d\'audit');

// Limite horaire des envois
const c2 = client(B);
await c2('POST', '/api/public/register', { name: 'Paul Mbala', phone: '0991112233', password: 'Matadi-2026-ok', acceptPrivacy: true });
let lastStatus = 0;
for (let i = 0; i < 6; i++) {
  await store.write(d => { const v = d.users.find(u => u.login === '243991112233').verifyCodes.phone; v.lastSent = Date.now() - 61_000; });
  lastStatus = (await c2('POST', '/api/verify/send', { channel: 'phone' })).status;
}
ok(lastStatus === 429, 'au plus 5 codes par heure (coût des SMS, harcèlement d\'un numéro)');

// SMS en panne : l'inscription réussit, l'envoi peut être retenté tout de suite
failSms = true;
const c3 = client(B);
r = await c3('POST', '/api/public/register', { name: 'Jean Ilunga', phone: '0823334455', password: 'Kisangani-2026', acceptPrivacy: true });
ok(r.status === 201 && r.json.user.mustVerify.join() === 'phone', 'passerelle SMS en panne : le compte est créé quand même');
r = await c3('POST', '/api/verify/send', { channel: 'phone' });
ok(r.status === 502 && /SMS/.test(r.json.error), 'renvoi pendant la panne : erreur claire (502)');
failSms = false;
r = await c3('POST', '/api/verify/send', { channel: 'phone' });
ok(r.status === 200, 'passerelle revenue : renvoi possible tout de suite (pas de délai après un échec)');

// Numéro d'un autre : un compte jamais vérifié ne bloque pas le vrai titulaire (après 30 min)
r = await client(B)('POST', '/api/public/register', { name: 'Usurpateur', phone: '0823334455', password: 'Autre-Mot-2026', acceptPrivacy: true });
ok(r.status === 409 && /attente de vérification/.test(r.json.error), 'même numéro, compte en attente récent : refusé (30 min de protection)');
await store.write(d => { d.users.find(u => u.login === '243823334455').createdAt = new Date(Date.now() - UNVERIFIED_TAKEOVER_MS - 1000).toISOString(); });
const c4 = client(B);
r = await c4('POST', '/api/public/register', { name: 'Vrai Titulaire', phone: '0823334455', password: 'Titulaire-2026', acceptPrivacy: true });
ok(r.status === 201 && store.read().users.filter(u => u.login === '243823334455').length === 1 && store.read().users.find(u => u.login === '243823334455').name === 'Vrai Titulaire', 'compte jamais vérifié de plus de 30 min : remplacé par le vrai titulaire');
r = await c3('GET', '/api/auth/me');
ok(r.status === 401, 'la session de l\'ancien compte non vérifié est fermée');
r = await client(B)('POST', '/api/public/register', { name: 'Autre', phone: '0812345678', password: 'Encore-2026-ok', acceptPrivacy: true });
ok(r.status === 409 && /connectez-vous/.test(r.json.error), 'numéro déjà vérifié : jamais remplacé');

// ----- Organisateur : ouvert par l'administrateur, e-mail confirmé par code -----
r = await client(B)('POST', '/api/public/register', { accountType: 'organizer', name: 'Patrick Mbala', organizationName: 'Kin Events', phone: '0812000001', email: 'patrick@kinevents.cd', password: 'Kin-Events-2026', acceptPrivacy: true, eventType: 'online' });
ok(r.status === 403, 'inscription organisateur en ligne : fermée (2.6.0)');
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Patrick Mbala', login: 'patrick@kinevents.cd', email: 'patrick@kinevents.cd', phone: '0812000001', organizationName: 'Kin Events', onboarding: true, documents: ['Pièce d\'identité', 'RCCM'] });
const tmp1 = r.json.temporaryPassword;
const orga = client(B);
await orga('POST', '/api/auth/login', { login: 'patrick@kinevents.cd', password: tmp1 });
r = await orga('POST', '/api/auth/password', { currentPassword: tmp1, newPassword: 'Kin-Events-2026' });
ok(r.status === 200 && r.json.user.mustVerify.join() === 'email' && r.json.user.verifyTo.email === 'p•••@kinevents.cd', 'organisateur ouvert par l\'administrateur : e-mail à confirmer (téléphone et pièces vérifiés en personne)', r.json);
r = await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
ok(r.status === 403 && r.json.needVerification && r.json.channels.join() === 'email', 'organisateur non vérifié : contrat et espace bloqués');
r = await orga('POST', '/api/verify/send', { channel: 'email' });
const mail = [...sent].reverse().find(x => x.kind === 'mail');
ok(r.status === 200 && mail && mail.to === 'patrick@kinevents.cd' && /code de vérification/.test(mail.subject) && /\d{6}/.test(mail.text), 'e-mail de vérification envoyé à l\'adresse de l\'organisateur');
r = await orga('POST', '/api/verify/confirm', { channel: 'email', code: lastCode('mail', 'patrick@kinevents.cd') });
ok(r.status === 200 && r.json.user.mustVerify.length === 0 && r.json.user.emailVerifiedAt, 'e-mail vérifié : compte vérifié');
r = await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
ok(r.status === 200, 'organisateur vérifié : il passe à l\'écran d\'accueil (contrat, coordonnées)');
r = await admin('GET', '/api/state');
const seen = r.json.users.find(u => u.login === 'patrick@kinevents.cd');
ok(seen.emailVerifiedAt && !('verifyCodes' in seen), 'administration : état de vérification visible, jamais les codes');

// Vérification manuelle par l'administrateur
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Grâce Ndaya', login: 'grace@ndako.cd', email: 'grace@ndako.cd', phone: '0812000002', organizationName: 'Ndako Prod', onboarding: true, documents: ['RCCM'] });
const tmp2 = r.json.temporaryPassword;
const orga2 = client(B);
await orga2('POST', '/api/auth/login', { login: 'grace@ndako.cd', password: tmp2 });
await orga2('POST', '/api/auth/password', { currentPassword: tmp2, newPassword: 'Ndako-Prod-2026' });
const g = store.read().users.find(u => u.login === 'grace@ndako.cd');
r = await orga2('POST', `/api/users/${g.id}/verify`, { channel: 'email' });
ok(r.status === 403, 'un organisateur ne peut pas se vérifier lui-même');
r = await admin('POST', `/api/users/${g.id}/verify`, { channel: 'email' });
ok(r.status === 200 && (await orga2('GET', '/api/auth/me')).json.user.mustVerify.length === 0 && store.read().audit.some(a => a.action === 'Vérification manuelle'), 'administrateur : vérification manuelle (après contrôle), tracée');

// Comptes existants avant cette version (sans exigence) : rien ne change
await store.write(d => { d.users.push({ id: 'cli-ancien', name: 'Ancien', login: '243970000000', phone: '+243970000000', role: 'client', passwordHash: d.users.find(u => u.login === '243812345678').passwordHash, active: true, createdAt: '2026-01-01T00:00:00Z' }); });
const old = client(B);
r = await old('POST', '/api/auth/login', { login: '0970000000', password: 'Fleuve-2026-ok' });
ok(r.status === 200 && r.json.user.mustVerify.length === 0 && (await old('GET', '/api/state')).status === 200, 'compte client antérieur : aucune vérification exigée');
srv.close();

// ----- Envoi réel : client SMTP avec STARTTLS et authentification -----
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-smtp-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
const key = fs.readFileSync(path.join(dir, 'k.pem')); const cert = fs.readFileSync(path.join(dir, 'c.pem'));
const smtpLog = [];
const smtp = net.createServer(sock => {
  let s = sock; let buf = ''; let data = false; let lines = [];
  const handle = line => {
    if (data) { if (line === '.') { data = false; smtpLog.push({ msg: lines.join('\n') }); s.write('250 OK\r\n'); } else lines.push(line); return; }
    smtpLog.push(line);
    if (/^EHLO/.test(line)) s.write(s.encrypted ? '250-faux\r\n250 AUTH PLAIN\r\n' : '250-faux\r\n250 STARTTLS\r\n');
    else if (line === 'STARTTLS') {
      s.write('220 go\r\n');
      s.removeAllListeners('data');
      const t = new tls.TLSSocket(s, { isServer: true, key, cert });
      s = t; t.on('data', onData);
    } else if (/^AUTH PLAIN /.test(line)) s.write(s.encrypted && Buffer.from(line.slice(11), 'base64').toString() === '\0tnb@x.cd\0mdp' ? '235 OK\r\n' : '535 non\r\n');
    else if (/^(MAIL FROM|RCPT TO)/.test(line)) s.write('250 OK\r\n');
    else if (line === 'DATA') { data = true; lines = []; s.write('354 go\r\n'); }
    else if (line === 'QUIT') { s.write('221 bye\r\n'); s.end(); }
  };
  const onData = d => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); handle(l); } };
  s.write('220 faux ESMTP\r\n'); s.on('data', onData);
});
await new Promise(r2 => smtp.listen(0, '127.0.0.1', r2));
await smtpSend({ host: '127.0.0.1', port: smtp.address().port, secure: 'starttls', rejectUnauthorized: false, user: 'tnb@x.cd', pass: 'mdp', from: 'Ticket Nde Biso <no-reply@x.cd>', to: 'patrick@kinevents.cd', subject: 'Votre code de vérification', text: 'Code : 123456' });
const msg = smtpLog.find(x => x.msg)?.msg || '';
const b64 = msg.split('\n\n').slice(1).join('');
ok(smtpLog.includes('STARTTLS') && smtpLog.some(l => /^AUTH PLAIN/.test(l)) && /Subject: =\?UTF-8\?B\?/.test(msg) && Buffer.from(b64.replace(/\s/g, ''), 'base64').toString() === 'Code : 123456', 'SMTP : STARTTLS, authentification, sujet et texte UTF-8 corrects');
let err = null;
try { await smtpSend({ host: '127.0.0.1', port: smtp.address().port, secure: 'starttls', user: 'tnb@x.cd', pass: 'mdp', from: 'a@x.cd', to: 'b@x.cd', subject: 's', text: 't' }); } catch (e) { err = e; }
ok(err, 'SMTP : certificat non reconnu refusé par défaut (pas d\'envoi du mot de passe à un faux serveur)');
err = null;
try { await smtpSend({ host: '127.0.0.1', port: smtp.address().port, secure: 'starttls', rejectUnauthorized: false, from: 'a@x.cd', to: 'b@x.cd\r\nBcc: tous@x.cd', subject: 's', text: 't' }); } catch (e) { err = e; }
ok(err && /destinataire invalide/i.test(err.message), 'SMTP : adresse piégée (saut de ligne, en-tête ajouté) refusée');
smtp.close();
fs.rmSync(dir, { recursive: true, force: true });

// ----- Envoi réel : Africa's Talking et webhook (requêtes vérifiées sur un faux service) -----
const calls = [];
const fake = await listen((req, res) => {
  let body = ''; req.on('data', d => { body += d; });
  req.on('end', () => {
    calls.push({ url: req.url, headers: req.headers, body });
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ SMSMessageData: { Recipients: [{ status: 'Success', statusCode: 101, number: '+243812345678' }] } }));
  });
});
const F = `http://127.0.0.1:${fake.address().port}`;
const at = createNotifier({ VERIFICATION: 'on', SMS_PROVIDER: 'africastalking', AT_USERNAME: 'tnb', AT_API_KEY: 'cle-secrete', AT_SENDER_ID: 'TNB', AT_API_URL: F, SMTP_HOST: 'x', MAIL_FROM: 'a@x.cd' });
await at.sms('+243812345678', 'Ticket Nde Biso : votre code de vérification est 123456');
const atCall = new URLSearchParams(calls[0].body);
ok(calls[0].url === '/version1/messaging' && calls[0].headers.apikey === 'cle-secrete' && atCall.get('username') === 'tnb' && atCall.get('to') === '+243812345678' && atCall.get('from') === 'TNB' && /123456/.test(atCall.get('message')), 'Africa\'s Talking : requête conforme (clé, expéditeur, numéro international)');
const wh = createNotifier({ VERIFICATION: 'on', SMS_PROVIDER: 'webhook', SMS_WEBHOOK_URL: `${F}/sms`, SMS_WEBHOOK_TOKEN: 'jeton', SMTP_HOST: 'x', MAIL_FROM: 'a@x.cd' });
await wh.sms('+243812345678', 'code 654321');
ok(calls[1].url === '/sms' && calls[1].headers.authorization === 'Bearer jeton' && JSON.parse(calls[1].body).to === '+243812345678', 'webhook SMS : POST JSON avec jeton');
fake.close();

// ----- Exploitation : configuration obligatoire -----
const n = createNotifier({}, { strict: true });
ok(n.mode === 'on' && n.problems.length === 2, 'exploitation sans SMS ni e-mail : 2 problèmes signalés (démarrage refusé)');
ok(createNotifier({ VERIFICATION: 'console' }, { strict: true }).problems.some(p => /interdit en exploitation/.test(p)), 'exploitation : mode console (codes dans le journal) interdit');
ok(createNotifier({ VERIFICATION: 'off' }, { strict: true }).problems.length === 0, 'VERIFICATION=off : choix explicite accepté (avertissement au démarrage)');
const p = spawnSync(process.execPath, ['server/index.mjs', '--production'], { env: { PATH: process.env.PATH, PORT: '3396', APP_ENV: 'production', SETUP_CODE: 'un-code-tres-long-2026', COOKIE_SECURE: 'true', PUBLIC_URL: 'https://b.exemple.cd', PAYMENT_PROVIDER: 'off', MYSQL_URL: 'mysql://x:y@127.0.0.1:1/z', REQUIRE_2FA: 'true', TRUST_PROXY: 'true', TNB_DATA_KEY: 'a'.repeat(64) }, encoding: 'utf8', timeout: 20000 });
ok(p.status === 1 && /SMS/.test(p.stderr) && /SMTP_HOST/.test(p.stderr), 'APP_ENV=production sans SMS ni e-mail : démarrage refusé avec la liste à compléter', p.stderr);

console.log(`\n${passed} vérifications réussies (vérification des comptes).`);
process.exit(0);
