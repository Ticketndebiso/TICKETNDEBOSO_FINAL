// RENDU ET MODÈLES D'INVITATION (3.0.0) : filigrane du logo Ticket Nde Biso en arrière-plan et qualité des six modèles.
// Autonome : node server/tests/rendu.test.mjs
import fs from 'node:fs';
import { INVITATION_TEMPLATES, HOST_TEMPLATES, templateView } from '../invitation-templates.mjs';
import { check, finish } from './qa-outils.mjs';

const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

// ----- Filigrane -----
const svg = read('public/logo-tnb.svg');
check(/<svg[^>]+viewBox="0 0 512 512"/.test(svg) && /TNB/.test(svg) && !/<script|onload=|href="http/i.test(svg), 'logo intégré : SVG valide, sigle TNB, sans script ni lien externe');
const css = read('src/index.css');
check(/body::before\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none/s.test(css), 'filigrane : fixe, sans gêner les clics (pointer-events: none)');
const op = /--tnb-wm-opacity:\s*(0?\.\d+)/.exec(css);
check(op && Number(op[1]) > 0 && Number(op[1]) <= 0.1, `filigrane : très faible visibilité (opacité ${op?.[1]})`);
check(/@media print\s*\{\s*body::before\s*\{\s*display:\s*none/.test(css), 'filigrane : masqué à l\'impression');
check(/prefers-contrast:\s*more/.test(css), 'filigrane : encore plus discret si l\'utilisateur demande plus de contraste');
check(/\.app-bg\s*\{\s*background-color:\s*transparent/.test(css) && /\.site-bg\s*\{\s*background-color:\s*transparent/.test(css), 'les fonds de l\'application laissent voir le filigrane');
const wm = read('src/lib/watermark.ts');
check(/\^\\\/\[A-Za-z0-9_\\-\.\/\]\+\$/.test(wm) && /\/logo-tnb\.svg/.test(wm), 'logo téléversé : seules les adresses du site sont acceptées, sinon logo intégré');
check(/initWatermark\(\)/.test(read('src/main.tsx')) && /applyWatermark/.test(read('src/KolaPassApp.tsx')), 'filigrane lancé au démarrage et mis à jour avec le logo de l\'administrateur');
check(/rel="icon"[^>]+logo-tnb\.svg/.test(read('index.html')), 'icône de l\'onglet : logo Ticket Nde Biso');

// ----- Modèles -----
const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
check(HOST_TEMPLATES.length === 13 && new Set(HOST_TEMPLATES.map(t => t.occasion)).size === 5, 'treize modèles d\'hôtes pour cinq occasions (mariage en trois styles, fêtes, gala, conférence, affaires)');
check(new Set(HOST_TEMPLATES.map(t => t.pattern)).size === 11 && HOST_TEMPLATES.some(t => t.id === 'soiree-eclat' && t.pattern === 'sparkles'), 'huit décors différents (cadre, floral, confettis, lignes, quadrillage, minimal, étincelles, uni)');
for (const t of INVITATION_TEMPLATES) {
  const c = t.colors;
  const worst = Math.min(ratio(c.text, c.from), ratio(c.text, c.to), ratio(c.accent, c.from), ratio(c.accent, c.to));
  check(worst >= 4.5, `modèle « ${t.id} » : contraste lisible (${worst.toFixed(1)}:1, 4,5 au moins)`);
  check(/\{invite\}/.test(t.message) && /\{lien\}/.test(t.message) && /\{evenement\}/.test(t.message), `modèle « ${t.id} » : le message contient l'invité, l'événement et le lien`);
}
const v = templateView(HOST_TEMPLATES[0]);
check(v.pattern && v.font && v.colors && !('message' in v), 'l\'habillage envoyé à la carte ne contient pas le message interne');
const card = read('src/components/InvitationCard.tsx');
for (const [re, what] of [[/Ornament/, 'séparateurs ornés'], [/Corner/, 'coins décoratifs (cadre et floral)'], [/logo-tnb\.svg/, 'logo TNB dans la carte'], [/Entrée contrôlée par Ticket Nde Biso/, 'mention « Entrée contrôlée par Ticket Nde Biso »'], [/Organisé par/, 'organisateur'], [/Vous êtes invité\(e\)/, 'texte « Vous êtes invité(e) »'], [/SvgQrCode/, 'QR code']]) check(re.test(card), `carte d'invitation : ${what}`);
// ----- Format rectangulaire (3.0.2) -----
check(/@container/.test(card) && /@xl:grid-cols-\[/.test(card), 'carte rectangulaire : paysage (texte + souche QR) quand la carte est large, empilée sur téléphone (requête de conteneur)');
check(/@xl:min-h-\[26rem\]/.test(card) && /max-w-3xl/.test(card), 'carte rectangulaire : format paysage d\'environ 7:4 (largeur max 48 rem, hauteur mini 26 rem)');
check(!/rounded-3xl/.test(card) && /rounded-xl/.test(card), 'angles de la carte plus nets (rectangle, plus de grand arrondi)');
check(/border-dashed/.test(card) && /@xl:border-l-2/.test(card), 'perforation de la souche : horizontale sur téléphone, verticale en paysage');
check(/size=\{176\}/.test(card), 'QR code : même taille de 176 px dans les deux dispositions (lisible au portique)');
const host = read('src/components/HostSpace.tsx');
check(/@page\s*\{\s*size:\s*A4 landscape/.test(host) && /print:grid-cols-1/.test(host), 'impression des cartes : A4 paysage, une carte par ligne');
finish('rendu et modèles');
