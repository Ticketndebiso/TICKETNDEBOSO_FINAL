// Faire-part détaillé (3.0.4) : types, ambiances de couleurs, filtres photo et outils d'affichage.
// Les couleurs sont choisies pour un contraste lisible : texte blanc sur « deep », titre « deep » sur « paper » (4,5:1 au moins, contrôlé par les tests).
export interface FairePlace { label?: string; time?: string; place?: string; address?: string }
export interface FaireStep { time: string; label: string }
export interface Faire {
  ambiance?: string; photoFilter?: string; contrast?: number;
  families?: string; intro?: string; ceremony?: FairePlace; reception?: FairePlace;
  theme?: string; program?: FaireStep[]; contact?: string; rsvpNote?: string;
}

export interface Ambiance { id: string; label: string; deep: string; accent: string; paper: string; paper2: string }
export const AMBIANCES: Ambiance[] = [
  { id: 'classique', label: 'Classique', deep: '#5b3a29', accent: '#b08968', paper: '#f7f1e8', paper2: '#ece3d5' },
  { id: 'africain', label: 'Africain', deep: '#9a3f08', accent: '#f59e0b', paper: '#fff7ed', paper2: '#fde6c8' },
  { id: 'tradition', label: 'Tradition', deep: '#6b3d17', accent: '#d4a24c', paper: '#fdf6e3', paper2: '#f3e4bd' },
  { id: 'moderne', label: 'Moderne', deep: '#334155', accent: '#94a3b8', paper: '#f8fafc', paper2: '#e2e8f0' },
  { id: 'religieux', label: 'Religieux', deep: '#5b21b6', accent: '#c4b5fd', paper: '#f5f3ff', paper2: '#e5defc' },
  { id: 'minimal', label: 'Minimal', deep: '#262626', accent: '#a3a3a3', paper: '#fafafa', paper2: '#e5e5e5' },
  { id: 'boheme', label: 'Bohème', deep: '#9d355f', accent: '#e8a5bf', paper: '#fdf2f6', paper2: '#f8dbe6' },
  { id: 'royal', label: 'Royal', deep: '#1e3a8a', accent: '#c9a24f', paper: '#f5f1ea', paper2: '#e4e2de' },
  { id: 'champetre', label: 'Champêtre', deep: '#2f5d3a', accent: '#a7c4a0', paper: '#f3f8f2', paper2: '#dde9db' },
];
export const ambianceOf = (id?: string): Ambiance => AMBIANCES.find(a => a.id === id) || AMBIANCES.find(a => a.id === 'royal')!;

export const PHOTO_FILTERS = [
  { id: 'natural', label: 'Naturel', hint: 'Couleurs d\'origine', css: '' },
  { id: 'bright', label: 'Lumineux', hint: 'Clair et doux', css: 'brightness(1.08) saturate(1.05)' },
  { id: 'warm', label: 'Chaleureux', hint: 'Tons dorés', css: 'sepia(0.28) saturate(1.2) hue-rotate(-8deg)' },
  { id: 'bw', label: 'Noir et blanc', hint: 'Sans couleur', css: 'grayscale(1)' },
];
/** Valeur CSS `filter` d'une photo selon le filtre et le contraste choisis (50 à 150 %). */
export function imageFilter(f?: Faire | null): string | undefined {
  if (!f) return undefined;
  const base = PHOTO_FILTERS.find(x => x.id === f.photoFilter)?.css || '';
  const c = Math.min(150, Math.max(50, Number(f.contrast) || 100));
  const out = [base, c !== 100 ? `contrast(${c}%)` : ''].filter(Boolean).join(' ');
  return out || undefined;
}

/** Lien « Ouvrir dans Maps » construit ici à partir du texte (jamais une adresse web saisie). */
export function mapsUrl(...parts: (string | undefined)[]): string | null {
  const q = parts.filter(Boolean).join(', ').trim();
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

export const emptyFaire = (): Faire => ({ ambiance: 'royal', photoFilter: 'natural', contrast: 100 });
export const hasFaire = (f?: Faire | null): boolean => !!f && Object.keys(f).some(k => !['ambiance', 'photoFilter', 'contrast'].includes(k) && (f as any)[k] && ((f as any)[k].length === undefined || (f as any)[k].length > 0));
