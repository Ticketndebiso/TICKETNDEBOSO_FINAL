// 3.10.93 — Assistant d'installation en étapes (src/components/SetupWizard.tsx) : contrat avec le serveur et garde-fous du code.
// Le comportement visuel (6 étapes, validations, retour, mobile) a été vérifié dans un vrai Chrome au moment de l'écriture.
import fs from 'node:fs';
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { check, finish } from './qa-outils.mjs';

const src = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const wiz = src('src/components/SetupWizard.tsx'), login = src('src/components/LoginScreen.tsx');

check(login.includes("from './SetupWizard'") && login.includes('<SetupWizard') && !/id="setup-code"/.test(login), 'LoginScreen : le formulaire unique est remplacé par l\'assistant');
check((wiz.match(/\{ id: '[a-z]+', label: .*?short:/g) || []).length === 6 && ['start', 'admin', 'ceo', 'commercial', 'finance', 'review'].every(id => wiz.includes(`id: '${id}'`)), 'six étapes : démarrage, administrateur, chef, commercial, financier, vérification');
check(['setup-code', 'setup-org', 'setup-name', 'setup-login', 'setup-phone', 'setup-password', 'setup-confirm'].every(id => wiz.includes(`id="${id}"`)), 'identifiants des champs conservés');
check(/aria-current/.test(wiz) && /role="progressbar"/.test(wiz) && /role="alert"/.test(wiz) && /aria-label="Étapes de l'installation"/.test(wiz), 'accessibilité : étape courante, progression, alertes');

// Même corps que celui construit par l'assistant (relevé dans le navigateur) : le serveur l'accepte tel quel.
const payload = { setupCode: 'MON-CODE-2026', organizationName: 'Ticket Nde Biso SARL', name: 'Chef Admin', login: 'admin.tnb', phone: '', password: 'Zebre-Orage-4421', team: { ceo: { name: 'Jean Kabila', login: 'dg.kabila' }, commercial: { name: 'Marie Mbuyi', login: 'com.kinshasa', region: 'Kinshasa' }, finance: { name: 'Paul Lunda', login: 'fin.tnb', email: 'fin@tnb.cd' } } };
const srv = http.createServer(createApp({ store: createMemoryStore(), setupCode: 'MON-CODE-2026', trustProxy: true }));
await new Promise(rs => srv.listen(0, '127.0.0.1', rs));
const post = body => fetch(`http://127.0.0.1:${srv.address().port}/api/setup`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass' }, body: JSON.stringify(body) });
let r = await post({ ...payload, setupCode: 'mauvais' });
check(r.status === 403 && /Code d'installation/.test((await r.json()).error), 'code refusé : le message contient « Code d\'installation » (l\'assistant revient alors à l\'étape 1)');
r = await post({ ...payload, team: { ...payload.team, finance: { ...payload.team.finance, login: 'dg.kabila' } } });
check(r.status === 400, 'deux personnes avec le même identifiant : refusé aussi par le serveur');
r = await post(payload);
const j = await r.json();
check(r.status === 201 && j.team?.length === 3 && j.team.every(t => t.temporaryPassword) && j.user.login === 'admin.tnb', 'création acceptée : administrateur + 3 mots de passe provisoires', j);
srv.close();
finish();
