// src/lib/display.ts — réglages d'affichage personnels (3.10.93) : taille du texte et densité.
// Choix gardés dans ce navigateur seulement (aucune donnée envoyée au serveur), appliqués par les attributs
// data-size / data-density de <html> ; les règles correspondantes sont dans index.css.
export type TextSize = 'sm' | 'md' | 'lg';
export type Density = 'comfort' | 'compact';
export interface DisplayPrefs { size: TextSize; density: Density }

export const DEFAULT_DISPLAY: DisplayPrefs = { size: 'md', density: 'comfort' };
const KEY = 'tnb.affichage';
const SIZES: TextSize[] = ['sm', 'md', 'lg'];
const DENSITIES: Density[] = ['comfort', 'compact'];

/** Lit les réglages ; toute valeur absente ou inattendue retombe sur le réglage par défaut. */
export function loadDisplay(): DisplayPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      size: SIZES.includes(raw?.size) ? raw.size : DEFAULT_DISPLAY.size,
      density: DENSITIES.includes(raw?.density) ? raw.density : DEFAULT_DISPLAY.density,
    };
  } catch { return { ...DEFAULT_DISPLAY }; }
}

export function applyDisplay(p: DisplayPrefs): void {
  try {
    document.documentElement.dataset.size = p.size;
    document.documentElement.dataset.density = p.density;
  } catch { /* affichage facultatif : jamais bloquant */ }
}

/** Enregistre puis applique (le stockage du navigateur peut être refusé : le réglage reste alors valable jusqu'au rechargement). */
export function saveDisplay(p: DisplayPrefs): void {
  applyDisplay(p);
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* stockage refusé */ }
}

/** À appeler une fois au démarrage, avant le premier affichage (pas de saut visuel). */
export function initDisplay(): void { applyDisplay(loadDisplay()); }
