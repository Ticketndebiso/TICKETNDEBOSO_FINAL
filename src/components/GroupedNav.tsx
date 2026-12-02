// src/components/GroupedNav.tsx — navigation principale à deux niveaux (3.10.93) :
// 1) les groupes (Pilotage, Événements & ventes, Accès & billets, Invitations, Argent, …) ;
// 2) sous le groupe actif, ses onglets. Une pastille orange indique ce qui attend une action.
// Un seul groupe → seule la rangée des onglets s'affiche. Un groupe à un seul onglet l'ouvre directement.
import React, { useEffect, useMemo, useRef } from 'react';
import { groupOfTab, groupTabs, type NavTab } from '../utils/navGroups';

interface Props {
  tabs: NavTab[];
  active: string;
  onSelect: (id: string) => void;
}

const Pill: React.FC<{ n?: number }> = ({ n }) => (n && n > 0
  ? <span className={`ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full px-1.5 text-[10px] font-black bg-amber-400 text-slate-950`} aria-label={`${n} à traiter`}>{n}</span>
  : null);

export const GroupedNav: React.FC<Props> = ({ tabs, active, onSelect }) => {
  const groups = useMemo(() => groupTabs(tabs), [tabs]);
  const navRef = useRef<HTMLElement>(null);
  const current = groupOfTab(groups, active);
  const showGroups = groups.length > 1;
  const showTabs = !!current && (current.tabs.length > 1 || !showGroups);
  // Téléphone : la rubrique et la section actives sont ramenées au centre de la barre défilante.
  useEffect(() => {
    navRef.current?.querySelectorAll<HTMLElement>('[aria-current]').forEach(el => el.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
  }, [active, current?.id]);
  return (
    <nav ref={navRef} aria-label="Navigation principale" className="border-b-2 border-slate-300 bg-slate-100" data-testid="grouped-nav">
      {showGroups && (
        <div role="group" aria-label="Rubriques" className="flex items-center gap-1 overflow-x-auto px-3 pt-2">
          {groups.map(g => {
            const on = g.id === current?.id;
            return (
              <button key={g.id} type="button" title={g.hint} data-group={g.id} aria-current={on ? 'true' : undefined}
                onClick={() => { if (!on) onSelect(g.tabs[0].id); }}
                className={`whitespace-nowrap rounded-t-xl border border-b-0 px-3.5 py-2 text-xs font-black transition-colors ${on ? 'border-slate-300 bg-white text-slate-950' : 'border-transparent text-slate-600 hover:bg-slate-200 hover:text-slate-900'}`}>
                {g.label}<Pill n={g.badge} />
              </button>
            );
          })}
        </div>
      )}
      {showTabs && current && (
        <div role="group" aria-label={`Sections : ${current.label}`} className={`flex items-center gap-1.5 overflow-x-auto bg-white px-3 py-2 ${showGroups ? 'border-t border-slate-300' : ''}`}>
          {current.tabs.map(t => (
            <button key={t.id} type="button" data-tab={t.id} aria-current={active === t.id ? 'page' : undefined} onClick={() => onSelect(t.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-all ${active === t.id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>
              {t.label}<Pill n={t.badge} />
            </button>
          ))}
        </div>
      )}
    </nav>
  );
};
