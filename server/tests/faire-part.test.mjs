// Éditeur de faire-part (3.0.4) : validation serveur de « faire », aller-retour création / modification / effacement,
// isolation entre organisateurs, cohérence des palettes et filtres côté interface.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/faire-part.test.mjs
import { readFileSync } from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { cleanFaire } from '../hotes.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle Royale', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], ...over });
const start = (name, phone, event) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event });
const throws = f => { try { f(); return null; } catch (e) { return e.status || 'x'; } };

// ----- cleanFaire : validation pure -----
check(cleanFaire(null) === undefined, 'null : aucun faire-part');
check(throws(() => cleanFaire('texte')) === 400 && throws(() => cleanFaire([1])) === 400, 'une valeur qui n\'est pas un objet : refusée');
let f = cleanFaire({ ambiance: 'inconnue', photoFilter: 'xx', contrast: 100 });
check(f.ambiance === 'classique' && f.photoFilter === 'natural', 'ambiance / filtre inconnus : valeurs par défaut', f);
check(cleanFaire({ contrast: 9999 }).contrast === 150 && cleanFaire({ contrast: -4 }).contrast === 50, 'contraste borné à 50–150');
f = cleanFaire({ ambiance: 'royal', families: '  Famille Mukendi  ', intro: '', ceremony: { label: 'Messe', time: '10:30', place: 'Église', address: 'Av. 1' } });
check(f.families === 'Famille Mukendi' && !('intro' in f) && f.ceremony.time === '10:30', 'texte nettoyé, champs vides supprimés', f);
check(throws(() => cleanFaire({ ceremony: { label: 'x', time: '25:99' } })) === 400 && throws(() => cleanFaire({ ceremony: { time: '9h' } })) === 400, 'heure invalide : refusée');
const steps = n => Array.from({ length: n }, (_, i) => ({ time: `${String(8 + (i % 12)).padStart(2, '0')}:00`, label: `Étape ${i}` }));
check(cleanFaire({ program: steps(12) }).program.length === 12 && throws(() => cleanFaire({ program: steps(13) })) === 400, 'programme : 12 étapes maximum');
f = cleanFaire({ program: [{ time: '14:00', label: 'Dîner' }, { time: '09:00', label: 'Accueil' }] });
check(f.program[0].label === 'Accueil', 'programme trié par heure');
check(throws(() => cleanFaire({ program: [{ time: '09:00', label: '' }] })) === 400, 'étape sans libellé : refusée');
check(throws(() => cleanFaire({ families: '=CMD()' })) === 400 && throws(() => cleanFaire({ intro: 'a\u0000b' })) === 400 && throws(() => cleanFaire({ theme: '@x' })) === 400, 'injection de formule / caractères de contrôle : refusés');
check(throws(() => cleanFaire({ intro: 'a'.repeat(161) })) === 400, 'texte trop long : refusé');

// ----- Aller-retour par l'API -----
const faire = { ambiance: 'africain', photoFilter: 'warm', contrast: 110, families: 'Famille Mukendi & Famille Kalala', theme: 'Blanc et or', program: [{ time: '10:00', label: 'Cérémonie' }], ceremony: { label: 'Cérémonie', time: '10:00', place: 'Cathédrale', address: 'Gombe' } };
let r = await start('Papa Mukendi', '0812345678', ev({ faire }));
check(r.status === 201 && r.json.token, 'création avec faire-part', r.json);
const T = r.json.token; const EID = r.json.eventId;
let me = await call('GET', '/api/host/me', undefined, T);
let e = me.json.events.find(x => x.id === EID);
check(e.faire && e.faire.ambiance === 'africain' && e.faire.contrast === 110 && e.faire.program.length === 1, 'le faire-part est enregistré et renvoyé', e.faire);
r = await start('Autre', '0899999999', ev({ faire: { program: steps(20) } }));
check(r.status === 400, 'création avec faire-part invalide : refusée');
r = await call('PATCH', `/api/host/events/${EID}`, { faire: { ...faire, ambiance: 'royal', theme: 'Bleu' } }, T);
check(r.status === 200 && r.json.event.faire.ambiance === 'royal' && r.json.event.faire.theme === 'Bleu', 'modification du faire-part', r.json);
r = await call('PATCH', `/api/host/events/${EID}`, { faire: { program: steps(13) } }, T);
check(r.status === 400, 'modification invalide : refusée');
me = await call('GET', '/api/host/me', undefined, T);
check(me.json.events.find(x => x.id === EID).faire.ambiance === 'royal', 'après un refus, l\'ancien faire-part est intact');
const r2 = await start('Autre', '0899999999', ev({ title: 'Autre fête', category: 'Fêtes' }));
const T2 = r2.json.token;
r = await call('PATCH', `/api/host/events/${EID}`, { faire: { ambiance: 'minimal' } }, T2);
check(r.status >= 400, 'un autre organisateur ne peut pas modifier mon faire-part', r.status);
check((await call('PATCH', `/api/host/events/${EID}`, { faire: { ambiance: 'minimal' } })).status === 401, 'sans lien : refusé');
r = await call('PATCH', `/api/host/events/${EID}`, { faire: null }, T);
me = await call('GET', '/api/host/me', undefined, T);
check(r.status === 200 && !me.json.events.find(x => x.id === EID).faire, 'faire = null : faire-part effacé');

// ----- Cohérence interface (src/lib/faire.ts) -----
const src = readFileSync(new URL('../../src/lib/faire.ts', import.meta.url), 'utf8');
const hot = readFileSync(new URL('../hotes.mjs', import.meta.url), 'utf8');
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rows = [...src.matchAll(/id: '(\w+)', label: '[^']+', deep: '(#\w{6})', accent: '#\w{6}', paper: '(#\w{6})'/g)];
check(rows.length === 9, '9 ambiances côté interface', rows.length);
const serverIds = /FAIRE_AMBIANCES = \[([^\]]+)\]/.exec(hot)[1].match(/'(\w+)'/g).map(s => s.slice(1, -1));
check(rows.every(m => serverIds.includes(m[1])) && serverIds.length === rows.length, 'ambiances interface = ambiances serveur');
check(rows.every(m => ratio('#ffffff', m[2]) >= 4.5 && ratio(m[2], m[3]) >= 4.5), 'contraste ≥ 4,5:1 : texte blanc sur teinte, teinte sur papier', rows.filter(m => ratio('#ffffff', m[2]) < 4.5 || ratio(m[2], m[3]) < 4.5).map(m => m[1]));
const filt = /FAIRE_FILTERS = \[([^\]]+)\]/.exec(hot)[1].match(/'(\w+)'/g).map(s => s.slice(1, -1));
check(filt.every(id => new RegExp(`\\b${id}\\b`).test(src)), 'filtres photo interface = serveur', filt);
check(/https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/.test(src) && /encodeURIComponent/.test(src), 'lien Maps construit à partir de texte seulement (encodé)');
check(!/dangerouslySetInnerHTML/.test(readFileSync(new URL('../../src/components/FairePart.tsx', import.meta.url), 'utf8')), 'faire-part : aucun HTML injecté');
const fp = readFileSync(new URL('../../src/components/FairePart.tsx', import.meta.url), 'utf8');
check(/prefers-reduced-motion:reduce/.test(fp), 'animations désactivées si l\'appareil demande moins de mouvement');
check(/replace\(\/\[\^\\d\+\]\/g, ''\)/.test(fp), 'lien d\'appel : seuls chiffres et + conservés');
check(/data:text\/calendar/.test(fp) && /encodeURIComponent\(ics\)/.test(fp), 'agenda .ics encodé, construit depuis le texte');
finish();
