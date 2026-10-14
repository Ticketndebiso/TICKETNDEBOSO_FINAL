// Logos des partenaires (page d'accueil) : dossier modifié à la main, lecture sûre.
// Noms de fichiers piégés, sortie du dossier, fausses images, SVG avec script, fichier trop lourd, JSON mal
// écrit, liens dangereux, fichiers non listés : rien de cela n'est servi.
// Autonome : node server/tests/partenaires.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { createPartners } from '../partners.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#0a7"/></svg>';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-part-'));
const dir = path.join(base, 'partenaires');
const outside = path.join(base, 'secret.png');
fs.writeFileSync(outside, PNG);
fs.writeFileSync(path.join(base, 'kolapass.json'), '{"secret":"ne-doit-jamais-sortir"}');

// Dossier absent : section masquée
let pt = createPartners(dir);
ok(pt.list().partners.length === 0 && pt.list().title === '', 'dossier absent : aucune section');
fs.mkdirSync(dir);

// Sans partenaires.json : toutes les images du dossier
fs.writeFileSync(path.join(dir, 'salle-lumiere.png'), PNG);
fs.writeFileSync(path.join(dir, 'radio_kin.jpg'), JPG);
fs.writeFileSync(path.join(dir, 'LISEZMOI.txt'), 'texte');
pt = createPartners(dir);
let l = pt.list();
ok(l.partners.length === 2 && l.partners[1].name === 'Salle Lumiere' && l.title === 'Ils nous font confiance', 'sans fichier de liste : images affichées, nom tiré du fichier', l);

// Avec partenaires.json (BOM du Bloc-notes toléré), et pièges
fs.writeFileSync(path.join(dir, 'faux.png'), '<html><script>alert(1)</script></html>');
fs.writeFileSync(path.join(dir, 'piege.svg'), '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script></svg>');
fs.writeFileSync(path.join(dir, 'logo.svg'), SVG);
fs.writeFileSync(path.join(dir, 'lourd.png'), Buffer.concat([PNG, Buffer.alloc(1024 * 1024 + 10)]));
try { fs.symlinkSync(outside, path.join(dir, 'lien.png')); } catch { /* Windows */ }
fs.writeFileSync(path.join(dir, 'partenaires.json'), '﻿' + JSON.stringify({
  titre: 'Nos partenaires <b>officiels</b>',
  partenaires: [
    { nom: 'Salle Lumière', logo: 'salle-lumiere.png', lien: 'https://salle.example' },
    { nom: 'Logo vectoriel', logo: 'logo.svg', lien: 'javascript:alert(1)' },
    { nom: 'Sortie du dossier', logo: '../secret.png' },
    { nom: 'Base de données', logo: '../kolapass.json' },
    { nom: 'Fausse image', logo: 'faux.png' },
    { nom: 'SVG piégé', logo: 'piege.svg' },
    { nom: 'Trop lourd', logo: 'lourd.png' },
    { nom: 'Lien symbolique', logo: 'lien.png' },
    { nom: 'Absent', logo: 'absent.png' },
    { nom: '<img src=x onerror=alert(1)>Radio', logo: 'radio_kin.jpg' },
  ],
}));
pt.refresh();
l = pt.list();
ok(l.partners.length === 3, '3 logos valides sur 10 lignes (les 7 pièges sont écartés)', l.partners.map(x => x.name));
ok(l.title === 'Nos partenaires bofficiels/b', 'titre : balises retirées', l.title);
ok(l.partners[0].url === 'https://salle.example' && l.partners[1].url === undefined, 'lien https gardé, lien javascript: retiré');
ok(!l.partners[2].name.includes('<') && l.partners[2].name.endsWith('Radio'), 'nom : balises retirées');
const pb = pt.problems().join(' | ');
ok(/secret\.png/.test(pb) && /Fausse image|faux\.png/.test(pb) && /piege\.svg/.test(pb) && /lourd\.png/.test(pb) && /absent\.png/.test(pb) && /https/.test(pb), 'chaque problème est expliqué à l\'administrateur', pb);
ok(pt.logo('salle-lumiere.png')?.type === 'image/png' && pt.logo('logo.svg')?.type === 'image/svg+xml', 'logos listés servis avec le bon type');
ok(!pt.logo('../secret.png') && !pt.logo('../kolapass.json') && !pt.logo('faux.png') && !pt.logo('piege.svg') && !pt.logo('lien.png') && !pt.logo('lourd.png'), 'pièges jamais servis');

// JSON mal écrit : section vide, problème expliqué, aucun plantage
fs.writeFileSync(path.join(dir, 'partenaires.json'), '{ "partenaires": [ { "nom": "A", "logo": "salle-lumiere.png" }, ] ');
pt.refresh();
ok(pt.list().partners.length === 0 && /illisible/.test(pt.problems()[0]), 'JSON mal écrit : section masquée, erreur indiquée (virgules, guillemets)');

// Par l'API
fs.writeFileSync(path.join(dir, 'partenaires.json'), JSON.stringify({ partenaires: [{ nom: 'Salle Lumière', logo: 'salle-lumiere.png' }, { nom: 'Logo', logo: 'logo.svg' }] }));
pt.refresh();
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', partners: pt, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let r = await fetch(`${B}/api/public/partners`);
let j = await r.json();
ok(r.status === 200 && j.partners.length === 2 && j.partners[0].logo.startsWith('/api/public/partners/logo/salle-lumiere.png?v='), 'API : liste publique', j);
r = await fetch(B + j.partners[1].logo);
ok(r.status === 200 && r.headers.get('content-type') === 'image/svg+xml' && /sandbox/.test(r.headers.get('content-security-policy')) && r.headers.get('x-content-type-options') === 'nosniff', 'API : SVG servi avec CSP « sandbox » et nosniff (aucun script possible)');
for (const bad of ['..%2Fsecret.png', '..%2F..%2Fkolapass.json', '%2E%2E%2Fsecret.png', 'radio_kin.jpg', 'faux.png', '%00.png', 'LISEZMOI.txt']) {
  r = await fetch(`${B}/api/public/partners/logo/${bad}`);
  ok(r.status === 404 || r.status === 400, `API : ${decodeURIComponent(bad).replace('\0', '\\0')} → ${r.status}`);
  const t = await r.text();
  ok(!t.includes('ne-doit-jamais-sortir'), `API : ${bad} ne laisse rien fuiter`);
}
r = await fetch(`${B}/api/partners/check`, { headers: { 'X-Requested-With': 'kolapass' } });
ok(r.status === 403, 'API : diagnostic du dossier réservé à l\'administrateur');
// Sans dossier configuré : liste vide
const srv2 = await new Promise(rr => { const s = http.createServer(createApp({ store, setupCode: 'code', payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => rr(s)); });
r = await fetch(`http://127.0.0.1:${srv2.address().port}/api/public/partners`);
j = await r.json();
ok(j.partners.length === 0, 'sans dossier configuré : liste vide');
srv.close(); srv2.close();
fs.rmSync(base, { recursive: true, force: true });
console.log(`\n${passed} vérifications réussies (logos des partenaires).`);
