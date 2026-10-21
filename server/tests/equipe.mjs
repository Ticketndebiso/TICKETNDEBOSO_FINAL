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

/**
 * Clients connectés des trois membres, à partir de la réponse de /api/setup. `admin` (client de
 * l'administrateur de la plateforme) est rangé dans `team.admin` : il donne la validation finale (2.8.0).
 */
export async function teamClients(mk, setupJson, admin, opts = {}) {
  const out = {};
  for (const t of setupJson.team) out[t.role] = await activate(mk, t.login, t.temporaryPassword, NEW_PW[t.role]);
  if (admin) out.admin = admin;
  if (opts.momo !== false) await configureMomo(out.finance); // 2.11.0 : sans les quatre comptes Mobile Money, aucun transfert
  return out;
}

/** 2.11.0 : les quatre comptes Mobile Money de l'entreprise (M-Pesa encaisse, Orange Money reçoit les commissions). */
export const MOMO_ACCOUNTS = {
  accounts: [
    { operator: 'M-Pesa', accountNumber: '0811111111', accountName: 'Ticket Nde Biso SARL — Encaissement' },
    { operator: 'Orange Money', accountNumber: '0899999999', accountName: 'Ticket Nde Biso SARL — Commissions' },
    { operator: 'Airtel Money', accountNumber: '0997777777', accountName: 'Ticket Nde Biso SARL — Relais Airtel' },
    { operator: 'Afrimoney', accountNumber: '0905555555', accountName: 'Ticket Nde Biso SARL — Relais Afrimoney' },
  ],
  collectionOperator: 'M-Pesa', commissionOperator: 'Orange Money',
};
export async function configureMomo(client, body = MOMO_ACCOUNTS) {
  const r = await client('PUT', '/api/settings/momo', body);
  if (r.status !== 200) throw new Error(`comptes Mobile Money : ${r.status} ${JSON.stringify(r.json)}`);
  return r;
}

/**
 * Le circuit complet (2.8.0) : Chef d'entreprise, Responsable commercial, administrateur (validation finale),
 * puis transfert par l'Admin financier (`payer`, par défaut team.finance). Renvoie la dernière réponse.
 */
export async function approveAll(team, payoutId, reference = 'MPESA-TEST-001', payer = team.finance) {
  if (!team.admin) throw new Error('approveAll : team.admin manquant (teamClients(mk, setup, admin)).');
  for (const who of [team.ceo, team.commercial, team.admin]) {
    const r = await who('PATCH', `/api/payouts/${payoutId}`, { status: 'approved' });
    if (r.status !== 200) return r;
  }
  return payer('PATCH', `/api/payouts/${payoutId}`, { status: 'completed', reference });
}

/**
 * Deuxième Admin financier (créé par l'administrateur, confirmé par le Chef d'entreprise) : nécessaire quand
 * l'Admin financier lance lui-même une demande, car il ne peut pas la payer.
 */
export async function secondFinance(admin, mk, team, login = 'admin.finance2') {
  const r = await admin('POST', '/api/users', { role: 'finance', name: 'Second Financier', login, email: `${login}@tnb.example` });
  if (r.status !== 201) throw new Error(`second financier : ${r.status} ${JSON.stringify(r.json)}`);
  const c = await team.ceo('POST', `/api/team/${r.json.user.id}`, { action: 'approve' });
  if (c.status !== 200) throw new Error(`confirmation second financier : ${c.status} ${JSON.stringify(c.json)}`);
  return activate(mk, login, r.json.temporaryPassword, 'Tresor-Second-2026x');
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

/**
 * Clôture d'un événement avant tout reversement (2.8.0) : date ramenée dans le passé si besoin (par
 * l'administrateur), fin signalée par l'auteur (`author` = client de l'organisateur, ou null pour un événement
 * de l'administration), puis événement déclaré clos par l'administrateur. Renvoie la réponse de la clôture.
 */
export async function closeForPayout(admin, author, eventId) {
  const st = await admin('GET', '/api/state');
  const ev = st.json.events.find(e => e.id === eventId);
  if (ev && Date.parse(ev.eventDate) > Date.now()) {
    const r = await admin('PATCH', `/api/events/${eventId}`, { eventDate: new Date(Date.now() - 3600_000).toISOString() });
    if (r.status !== 200) throw new Error(`date passée : ${r.status} ${JSON.stringify(r.json)}`);
  }
  if (author && !ev?.endSignaled) {
    const r = await author('POST', `/api/events/${eventId}/end`);
    if (r.status !== 200) throw new Error(`fin signalée : ${r.status} ${JSON.stringify(r.json)}`);
  }
  if (ev?.closed) return { status: 200 };
  const r = await admin('POST', `/api/events/${eventId}/close`);
  if (r.status !== 200) throw new Error(`clôture : ${r.status} ${JSON.stringify(r.json)}`);
  return r;
}
