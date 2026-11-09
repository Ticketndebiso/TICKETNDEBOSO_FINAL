// src/lib/watermark.ts — filigrane du logo Ticket Nde Biso (3.0.0).
// Le fond de l'application affiche le logo en très faible visibilité (voir « Filigrane » dans index.css).
// Si l'administrateur a téléversé son logo, c'est lui qui sert de filigrane ; sinon le logo intégré (/logo-tnb.svg).
let current = '';

/** Pose le logo du filigrane. Une adresse vide remet le logo intégré. Seules les adresses du site sont acceptées. */
export function applyWatermark(logoUrl?: string | null): void {
  try {
    const url = logoUrl && /^\/[A-Za-z0-9_\-./]+$/.test(logoUrl) ? logoUrl : '';
    if (url === current) return;
    current = url;
    document.documentElement.style.setProperty('--tnb-wm', url ? `url("${url}")` : 'url("/logo-tnb.svg")');
  } catch { /* filigrane facultatif : jamais bloquant */ }
}

/** Lit le logo public de la plateforme au démarrage (un seul appel léger, sans connexion). */
export async function initWatermark(): Promise<void> {
  try {
    const r = await fetch('/api/public/status', { headers: { Accept: 'application/json' } });
    if (!r.ok) return;
    const j = await r.json();
    applyWatermark(j?.brand?.logoUrl);
  } catch { /* hors ligne : logo intégré */ }
}
