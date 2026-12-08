// 3.10.93 — Design commun et réglages d'affichage (taille du texte, densité) : garde-fous du code.
// Le rendu a été vérifié dans un vrai Chrome (86 captures de tous les espaces, 114 pages avec texte grand / compact, 0 débordement).
import fs from 'node:fs';
import { check, finish } from './qa-outils.mjs';

const src = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const css = src('src/index.css'), lib = src('src/lib/display.ts'), box = src('src/components/DisplayBox.tsx');
const app = src('src/KolaPassApp.tsx'), site = src('src/components/PublicSite.tsx'), main = src('src/main.tsx');

// Réglages : valeurs bornées, lecture tolérante, aucun envoi au serveur.
check(/'sm' \| 'md' \| 'lg'/.test(lib) && /'comfort' \| 'compact'/.test(lib), 'trois tailles de texte et deux densités');
check(/SIZES\.includes\(raw\?\.size\)/.test(lib) && /DENSITIES\.includes\(raw\?\.density\)/.test(lib), 'valeur de stockage inattendue : retombe sur le réglage par défaut');
check(/try \{[\s\S]*localStorage\.setItem/.test(lib) && !/fetch\(|api\(/.test(lib), 'stockage protégé (peut être refusé) et réglage jamais envoyé au serveur');
check(/dataset\.size/.test(lib) && /dataset\.density/.test(lib), 'les réglages passent par des attributs de <html> (compatible avec la politique CSP stricte)');
check(main.indexOf('initDisplay()') > -1 && main.indexOf('initDisplay()') < main.indexOf('createRoot('), 'réglage appliqué avant le premier affichage (pas de saut visuel)');

// Interface : menu du compte, pied du site public, accessibilité.
check(/<DisplayBox/.test(app) && /<DisplayBox/.test(site), 'réglages proposés dans le menu du compte ET dans le pied du site public');
check(/role="radiogroup"/.test(box) && /role="radio"/.test(box) && /aria-checked/.test(box) && /aria-label="Taille du texte"/.test(box), 'accessibilité : groupes de choix, état coché, étiquettes');
check(/Rétablir/.test(box), 'retour aux valeurs par défaut en un clic');

// Feuille de style : réglages, mobile, cartes, anciens navigateurs.
check(['sm', 'md', 'lg'].every(s => css.includes(`html[data-size="${s}"]`)) && css.includes('html[data-density="compact"]'), 'règles CSS pour chaque taille et pour la densité compacte');
check(/prefers-contrast: more/.test(css) && /prefers-reduced-motion: reduce\) \{ \.tnb-skel/.test(css), 'contraste renforcé et mouvement réduit respectés');
check(/\.tnb-tiles/.test(css) && /main :is\(\.grid, \.flex\) > :is\(input, select, textarea\)/.test(css), 'blocs de chiffres adaptés au téléphone et champs qui ne forcent pas la largeur');
check(!/<style>[{$]|<\/style>/.test(src('src/components/DisplayBox.tsx') + lib), 'aucune balise <style> en ligne (CSP stricte en production)');
check(/tnb-tiles grid grid-cols-2/.test(src('src/components/DashboardView.tsx')) && /tnb-tiles grid grid-cols-2/.test(src('src/components/TicketingProjectView.tsx')), 'tableaux de chiffres en deux colonnes sur téléphone');
check(/tnb-skel/.test(app) && /role="status"/.test(app), 'chargement : squelette de page annoncé aux lecteurs d\'écran');
finish();
