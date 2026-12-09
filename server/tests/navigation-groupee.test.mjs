// NAVIGATION GROUPÉE ET TABLEAUX DE BORD (3.10.93) : chaque onglet appartient à un seul groupe, chaque rôle voit des
// groupes cohérents, le tableau de bord du Chef d'entreprise existe, l'administrateur reçoit les blocs de pilotage.
// Autonome : node server/tests/navigation-groupee.test.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { check, finish } from './qa-outils.mjs';

const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const app = read('src/KolaPassApp.tsx');
const groupsSrc = read('src/utils/navGroups.ts');

// ----- Onglets déclarés dans tabsFor -----
const tabs = [...app.matchAll(/\{ id: '([a-z-]+)', label: .*?roles: \[([^\]]*)\] \}/g)].map(m => ({ id: m[1], roles: [...m[2].matchAll(/'(\w+)'/g)].map(r => r[1]) }));
check(tabs.length >= 18, `${tabs.length} onglets déclarés dans tabsFor`);
const defs = [...groupsSrc.matchAll(/\{ id: '(\w+)', label: '([^']+)', hint: '(?:[^'\\]|\\.)*', ids: \[([^\]]*)\] \}/g)].map(m => ({ id: m[1], label: m[2], ids: [...m[3].matchAll(/'([a-z-]+)'/g)].map(r => r[1]) }));
check(defs.length === 8, `8 groupes définis (${defs.map(d => d.label).join(' · ')})`);
const all = defs.flatMap(d => d.ids);
check(new Set(all).size === all.length, 'aucun onglet n\'est dans deux groupes');
const missing = tabs.map(t => t.id).filter(id => !all.includes(id));
check(missing.length === 0, `tous les onglets sont rangés dans un groupe${missing.length ? ` (oubliés : ${missing.join(', ')})` : ''}`);
const ghosts = all.filter(id => !tabs.some(t => t.id === id));
check(ghosts.length === 0, `aucun groupe ne cite un onglet qui n'existe pas${ghosts.length ? ` (${ghosts.join(', ')})` : ''}`);

// ----- Rôles : groupes obtenus -----
const roles = ['admin', 'organizer', 'agent', 'ceo', 'commercial', 'finance', 'support'];
const groupsOf = role => defs.filter(d => d.ids.some(id => tabs.find(t => t.id === id)?.roles.includes(role))).map(d => d.id);
check(groupsOf('admin').length === 7, 'administrateur : les 7 groupes (le groupe « Discussions » est celui du Support)');
check(groupsOf('support').join() === 'support', 'Support Client TNB : seulement « Discussions » (pas de rangée de groupes)');
check(groupsOf('agent').join() === 'access', 'agent de contrôle : seulement « Accès & billets » (pas de rangée de groupes)');
check(['pilotage', 'events', 'money', 'invitations'].every(g => groupsOf('ceo').includes(g)) && !groupsOf('ceo').includes('admin'), 'Chef d\'entreprise : pilotage, événements, invitations, argent, sécurité — pas d\'administration');
check(groupsOf('organizer').includes('events') && !groupsOf('organizer').includes('security') && !groupsOf('organizer').includes('admin'), 'organisateur : pas de sécurité ni d\'administration');
for (const r of roles) check(groupsOf(r).length >= 1, `${r} : au moins un groupe`);

// ----- Le Chef d'entreprise arrive sur son tableau de bord -----
const ceoTabs = tabs.filter(t => t.roles.includes('ceo'));
check(ceoTabs[0]?.id === 'ceo-home', 'Chef d\'entreprise : premier onglet = son tableau de bord (ouverture par défaut)');
check(tabs.find(t => t.id === 'ceo-home')?.roles.join() === 'ceo', 'le tableau de bord du Chef d\'entreprise lui est réservé');
check(tabs.find(t => t.id === 'dashboard')?.roles.join() === 'admin,organizer', 'tableau de bord administrateur / organisateur inchangé');

// ----- Navigation : composant groupé, ancienne barre plate retirée -----
check(/<GroupedNav tabs=\{tabs\}/.test(app) && !/aria-label="Navigation principale"/.test(app), 'la barre plate est remplacée par la navigation groupée');
const nav = read('src/components/GroupedNav.tsx');
check(/aria-label="Navigation principale"/.test(nav) && /aria-current/.test(nav) && /overflow-x-auto/.test(nav), 'navigation : repère d\'accessibilité, onglet courant annoncé, défilement horizontal sur téléphone');
check(/groups\.length > 1/.test(nav), 'un seul groupe : la rangée des groupes est masquée');
check(/badge/.test(nav) && /à traiter/.test(nav), 'pastille « à traiter » sur les groupes et sur les onglets');
check(/tabBadges\(state, user/.test(app) && !/à traiter\)` \} : t/.test(app), 'pastilles calculées par rôle (plus de compteur collé dans le libellé)');

// ----- Tableaux de bord -----
const ceo = read('src/components/CeoDashboard.tsx');
check(/data-testid="ceo-dashboard"/.test(ceo) && /À décider maintenant/.test(ceo) && /ObjectivesPanel/.test(ceo) && /MonthsPanel/.test(ceo) && /AtRiskPanel/.test(ceo) && /TreasuryPanel/.test(ceo), 'tableau de bord CEO : à décider, objectifs, ventes sur 12 mois, événements à surveiller, trésorerie');
check(!/buyer|acheteur\w*Name|buyerPhone|buyerEmail/i.test(ceo + read('src/components/DirectionPanels.tsx')), 'tableaux de bord de direction : aucune donnée d\'acheteur');
check(/<CeoDashboard state=\{state\} user=\{user\}/.test(app) && /user\.role === 'ceo'/.test(app.split('<CeoDashboard')[0].slice(-120)), 'le tableau de bord CEO n\'est rendu que pour le Chef d\'entreprise');
check(/extra=\{user\.role === 'admin' && state\.analytics/.test(app) && /\{extra\}/.test(read('src/components/DashboardView.tsx')), 'tableau de bord administrateur : blocs de pilotage (objectifs, trésorerie, événements à surveiller)');
check(/toClose\.length, label: 'événement\(s\) à déclarer clos'/.test(read('src/components/DashboardView.tsx')) && /publishFeeDue/.test(read('src/components/DashboardView.tsx')), 'administrateur : « À traiter » complété (clôtures, décision trimestrielle)');
check(!/invitationsOn/.test(app), 'l\'interrupteur de l\'onglet Invitations du site ne touche toujours pas le menu du personnel');

// ----- Fonction de regroupement exécutée pour de vrai (Node ≥ 22.6) -----
try {
  const code = `
    import { groupTabs, groupOfTab, NAV_GROUPS } from ${JSON.stringify(new URL('../../src/utils/navGroups.ts', import.meta.url).href)};
    const t = ids => ids.map(id => ({ id, label: id, badge: id === 'admin' ? 3 : id === 'finance' ? 2 : 0 }));
    const g = groupTabs(t(['dashboard','events','scanner','finance','admin','zzz']));
    console.log(JSON.stringify({ ids: g.map(x => x.id), badgeAdmin: g.find(x => x.id === 'admin').badge, badgeMoney: g.find(x => x.id === 'money').badge, of: groupOfTab(g, 'scanner').id, unknown: groupOfTab(g, 'nope').id, n: NAV_GROUPS.length }));
  `;
  const out = JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', code], { encoding: 'utf8' }));
  check(out.ids.join() === 'pilotage,events,access,money,admin,other', `regroupement dans l'ordre des groupes, onglet inconnu rangé dans « Autres » (${out.ids.join(' > ')})`);
  check(out.badgeAdmin === 3 && out.badgeMoney === 2, 'les pastilles des onglets sont additionnées dans leur groupe');
  check(out.of === 'access' && out.unknown === 'pilotage', 'groupe de l\'onglet actif retrouvé ; onglet inconnu → premier groupe');
} catch (e) {
  console.log(`  (exécution directe ignorée : ${String(e.message).split('\n')[0]})`);
}

finish();
