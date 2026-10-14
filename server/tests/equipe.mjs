// Aide aux tests 2.6.0 : équipe de validation des reversements (créée à l'installation), comptes
// organisateurs ouverts par l'administrateur, circuit de validation en trois étapes.
export const TEAM = {
  ceo: { name: 'Chef Entreprise', login: 'chef.entreprise', email: 'ceo@tnb.example' },
  commercial: { name: 'Responsable Commercial', login: 'commercial.kin', region: 'Kinshasa' },
  finance: { name: 'Admin Financier', login: 'admin.finance', email: 'finance@tnb.example' },
};
export const NEW_PW = { ceo: 'Gombe-Direction-2026x', commercial: 'Limete-Region-2026x', finance: 'Tresor-Bandal-2026x' };

/** Connexion avec le mot de passe provisoire, puis mot de passe définitif. `mk()` rend un client (method, url, body). */
export async function activate(mk, login, temp, next) {
  const c = mk();
  const r = await c('POST', '/api/auth/login', { login, password: temp });
  if (r.status !== 200) throw new Error(`connexion ${login} : ${r.status} ${JSON.stringify(r.json)}`);
  const p = await c('POST', '/api/auth/password', { currentPassword: temp, newPassword: next });
  if (p.status !== 200) throw new Error(`mot de passe ${login} : ${p.status} ${JSON.stringify(p.json)}`);
  return c;
}

/** Clients connectés des trois membres, à partir de la réponse de /api/setup. */
export async function teamClients(mk, setupJson) {
  const out = {};
  for (const t of setupJson.team) out[t.role] = await activate(mk, t.login, t.temporaryPassword, NEW_PW[t.role]);
  return out;
}

/** Les trois étapes : confirmation, confirmation, transfert. Renvoie la dernière réponse. */
export async function approveAll(team, payoutId, reference = 'MPESA-TEST-001') {
  let r = await team.ceo('PATCH', `/api/payouts/${payoutId}`, { status: 'approved' });
  if (r.status !== 200) return r;
  r = await team.commercial('PATCH', `/api/payouts/${payoutId}`, { status: 'approved' });
  if (r.status !== 200) return r;
  return team.finance('PATCH', `/api/payouts/${payoutId}`, { status: 'completed', reference });
}

let orgN = 0;
/**
 * Organisateur (ou partenaire) ouvert par l'administrateur après vérification des documents. Avec onboarding :
 * contrat à accepter et coordonnées de transfert à saisir en ligne (fonctionnement des anciens comptes inscrits).
 */
export async function createOrganizer(admin, mk, { name, organizationName, email, phone, plan = 'online', onboarding = true, accountKind = 'organizer' } = {}) {
  orgN++;
  const login = (email || `orga${orgN}.${Date.now().toString(36)}@ex.cd`).toLowerCase();
  const r = await admin('POST', '/api/users', {
    role: 'organizer', name: name || `Orga ${orgN}`, login, email: login, phone: phone || `08120${String(orgN).padStart(5, '0')}`,
    organizationName: organizationName || `Structure ${orgN}`, plan, onboarding, accountKind,
    documents: ['Pièce d\'identité', 'RCCM'],
  });
  if (r.status !== 201) throw new Error(`création organisateur : ${r.status} ${JSON.stringify(r.json)}`);
  const c = await activate(mk, login, r.json.temporaryPassword, `Orga-${orgN}-Kinshasa-2026x`);
  return { c, id: r.json.user.id, login };
}

/** Nouvelle connexion d'un membre de l'équipe (après désactivation / réactivation). */
export async function relogin(mk, role) {
  const c = mk();
  const r = await c('POST', '/api/auth/login', { login: TEAM[role].login, password: NEW_PW[role] });
  if (r.status !== 200) throw new Error(`reconnexion ${role} : ${r.status} ${JSON.stringify(r.json)}`);
  return c;
}
