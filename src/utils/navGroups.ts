// src/utils/navGroups.ts — regroupement des onglets de la navigation (3.10.93).
// Fonctions pures : aucune dépendance à React, faciles à relire. Chaque onglet appartient à UN groupe ;
// un groupe n'apparaît que s'il contient au moins un onglet autorisé pour le rôle connecté.

export interface NavTab { id: string; label: string; /** Nombre d'éléments qui attendent une action (pastille). */ badge?: number }

export interface NavGroupDef {
  id: string;
  label: string;
  /** Aide courte (info-bulle) : à quoi sert le groupe. */
  hint: string;
  /** Onglets du groupe, dans l'ordre d'affichage. */
  ids: string[];
}

export const NAV_GROUPS: NavGroupDef[] = [
  { id: 'pilotage', label: 'Pilotage', hint: 'Tableaux de bord, analyse, objectifs et rapports', ids: ['dashboard', 'ceo-home', 'analytics', 'reports'] },
  { id: 'events', label: 'Événements & ventes', hint: 'Créer et suivre les événements, les ventes en ligne, les plages de billets', ids: ['events', 'orders', 'batches', 'team-events'] },
  { id: 'access', label: 'Accès & billets', hint: 'Contrôle au portique, billets émis, journal des scans', ids: ['scanner', 'passes', 'logs'] },
  { id: 'invitations', label: 'Invitations', hint: 'Invitations offertes et revenus des invitations', ids: ['invitations', 'inv-revenue'] },
  { id: 'money', label: 'Argent', hint: 'Reversements, trésorerie, rentabilité', ids: ['finance', 'organizers', 'monetization'] },
  { id: 'security', label: 'Contrôle & sécurité', hint: 'Dossiers des établissements, vérification des hôtes (KYC) et journal d\'audit', ids: ['dossiers', 'kyc', 'audit'] },
  { id: 'support', label: 'Discussions', hint: 'Chat en direct avec les clients : file, discussions prises en main, historique', ids: ['support-chat'] },
  { id: 'admin', label: 'Administration', hint: 'Comptes, messages, tarifs, contrat, archives', ids: ['admin'] },
];

export interface NavGroup { id: string; label: string; hint: string; tabs: NavTab[]; badge: number }

/** Répartit les onglets autorisés dans les groupes (ordre des groupes et des onglets conservé). */
export function groupTabs(tabs: NavTab[], defs: NavGroupDef[] = NAV_GROUPS): NavGroup[] {
  const byId = new Map(tabs.map(t => [t.id, t]));
  const used = new Set<string>();
  const out: NavGroup[] = [];
  for (const g of defs) {
    const list = g.ids.map(id => byId.get(id)).filter((t): t is NavTab => !!t);
    list.forEach(t => used.add(t.id));
    if (list.length) out.push({ id: g.id, label: g.label, hint: g.hint, tabs: list, badge: list.reduce((s, t) => s + (t.badge || 0), 0) });
  }
  // Filet de sécurité : un onglet oublié dans les groupes n'est jamais perdu.
  const rest = tabs.filter(t => !used.has(t.id));
  if (rest.length) out.push({ id: 'other', label: 'Autres', hint: 'Autres sections', tabs: rest, badge: rest.reduce((s, t) => s + (t.badge || 0), 0) });
  return out;
}

/** Groupe qui contient l'onglet donné (le premier groupe si l'onglet est inconnu). */
export function groupOfTab(groups: NavGroup[], tabId: string): NavGroup | undefined {
  return groups.find(g => g.tabs.some(t => t.id === tabId)) || groups[0];
}
