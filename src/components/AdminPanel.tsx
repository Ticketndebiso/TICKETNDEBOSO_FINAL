import React, { useEffect, useState } from 'react';
import { KeyRound, Landmark, Plus, Save, Settings, ShieldCheck, Users, Wallet } from 'lucide-react';
import { api, ApiError, op, PAYOUT_STATUS_LABEL, TEAM_LABEL, isPayoutOpen, type ServerState, type ServerUser, type PromoCode } from '../lib/api';
import type { UserRole } from '../types';
import { BackupPanel } from './BackupPanel';
import { BrandMark } from './BrandMark';
import { fitLogo } from '../utils/image';
import { PiecePicker, uploadDrafts, type PieceDraft } from './Pieces';

interface Props {
  state: ServerState;
  currentUser: ServerUser;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const ROLE_LABEL: Record<UserRole, string> = { admin: 'Administrateur', organizer: 'Organisateur / partenaire', agent: 'Agent de contrôle', ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial', finance: 'Admin financier', support: 'Support Client TNB' };
/** Pièces à vérifier avant d'ouvrir un compte organisateur ou partenaire. */
const DOCS = ['Pièce d\'identité du responsable', 'RCCM', 'Identification nationale', 'NIF', 'Statuts ou attestation de la structure', 'Justificatif d\'adresse'];
const box = 'rounded-2xl border-2 border-sky-200 bg-white p-5 shadow-xs space-y-4';
const input = 'rounded-lg border-2 border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-800 focus:outline-none';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50';

export const AdminPanel: React.FC<Props> = ({ state, currentUser, onChanged, onNotify }) => {
  const [busy, setBusy] = useState(false);
  const [credential, setCredential] = useState<{ name: string; login: string; password: string } | null>(null);

  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true);
    try { await fn(); if (success) onNotify('success', success); onChanged(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Erreur inattendue.'); }
    finally { setBusy(false); }
  };

  // ----- Nouveau compte -----
  const emptyNu = { name: '', login: '', phone: '', role: 'agent' as UserRole, email: '', region: '', organizationName: '', accountKind: 'organizer' as 'organizer' | 'partner', plan: '', onboarding: true, documents: [] as string[], documentsNote: '' };
  const [nu, setNu] = useState(emptyNu);
  const [drafts, setDrafts] = useState<PieceDraft[]>([]);
  const createUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (nu.role === 'organizer' && !nu.documents.length) { onNotify('error', 'Cochez les documents vérifiés avant d\'ouvrir le compte.'); return; }
    run(async () => {
      const body = { ...nu, email: nu.email || undefined, region: nu.role === 'commercial' ? nu.region : undefined, plan: nu.role === 'organizer' && nu.plan ? nu.plan : undefined };
      const r = await api<{ user: ServerUser; temporaryPassword: string }>('POST', '/api/users', body);
      setCredential({ name: r.user.name, login: r.user.login, password: r.temporaryPassword });
      // Pièces jointes : envoyées (et chiffrées) une fois le compte créé ; un échec n'annule pas le compte.
      if (nu.role === 'organizer' && drafts.length) {
        const failures = await uploadDrafts(r.user.id, drafts);
        if (failures.length) onNotify('error', `Compte créé, mais ${failures.length} pièce(s) non envoyée(s) — ajoutez-les dans « Dossiers établissements » : ${failures.join(' ; ')}`);
        else onNotify('success', `${drafts.length} pièce(s) jointe(s) et chiffrée(s).`);
        setDrafts([]);
      }
      setNu({ ...emptyNu, role: nu.role });
    }, 'Compte créé.');
  };
  const patchUser = (u: ServerUser, body: Record<string, unknown>, success: string) =>
    run(async () => {
      const r = await api<{ user: ServerUser; temporaryPassword: string | null }>('PATCH', `/api/users/${u.id}`, body);
      if (r.temporaryPassword) setCredential({ name: r.user.name, login: r.user.login, password: r.temporaryPassword });
    }, success);

  // ----- Paramètres -----
  const s = state.settings;
  const [form, setForm] = useState({
    organizationName: s.organizationName || '',
    phone: s.phone || '',
    defaultCommissionPercent: String(s.defaultCommissionPercent ?? 8),
    maxDiscountPercent: String(s.maxDiscountPercent ?? 20),
    maxInvitationPercent: String(s.maxInvitationPercent ?? 10),
    gates: (s.gates || []).join('\n'),
    require2fa: s.require2fa === true,
    retentionMonths: String(s.retentionMonths ?? 24),
    CDF: String(s.rates.CDF), XOF: String(s.rates.XOF), EUR: String(s.rates.EUR),
  });
  const [brand, setBrand] = useState({
    brandName: s.brandName || 'Ticket Nde Biso', logoText: s.logoText || 'TNB',
    homeTitle: s.homeTitle || '', homeSubtitle: s.homeSubtitle || '', footerText: s.footerText || '',
    showVisitorCounter: s.showVisitorCounter !== false,
  });
  const [visits, setVisits] = useState<{ stats: { today: number; week: number; month: number }; last30: Array<{ day: string; visitors: number }> } | null>(null);
  useEffect(() => { api<{ stats: { today: number; week: number; month: number }; last30: Array<{ day: string; visitors: number }> }>('GET', '/api/visits').then(setVisits).catch(() => setVisits(null)); }, []);
  // Logos des partenaires : dossier modifié à la main sur le serveur (docs/PARTENAIRES-LOGOS.md).
  type PartnersCheck = { dir: string | null; title: string; partners: Array<{ name: string; url?: string; logo: string }>; problems: string[] };
  const [partners, setPartners] = useState<PartnersCheck | null>(null);
  const loadPartners = () => api<PartnersCheck>('GET', '/api/partners/check').then(setPartners).catch(() => setPartners(null));
  const [newPartner, setNewPartner] = useState<{ name: string; url: string; dataUrl: string; fileName: string }>({ name: '', url: '', dataUrl: '', fileName: '' });
  const pickLogo = (f?: File | null) => {
    if (!f) return;
    // 2.13.0 : toute taille acceptée ; l'image est adaptée ici avant l'envoi.
    fitLogo(f).then(r => setNewPartner(np => ({ ...np, dataUrl: r.dataUrl, fileName: f.name })), (e: Error) => onNotify('error', e.message));
  };
  const addPartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartner.dataUrl) { onNotify('error', 'Choisissez l\'image du logo (toute taille : elle sera adaptée).'); return; }
    run(async () => { await api('POST', '/api/partners/logo', { name: newPartner.name, url: newPartner.url || undefined, dataUrl: newPartner.dataUrl }); setNewPartner({ name: '', url: '', dataUrl: '', fileName: '' }); await loadPartners(); }, 'Logo ajouté : visible sur l\'accueil.');
  };
  const removePartner = (logo: string, name: string) => {
    if (!window.confirm(`Retirer le logo de ${name} de l'accueil ?`)) return;
    const file = decodeURIComponent(logo.split('/').pop()!.split('?')[0]);
    run(async () => { await api('DELETE', `/api/partners/logo/${encodeURIComponent(file)}`); await loadPartners(); }, 'Logo retiré.');
  };
  useEffect(() => { loadPartners(); }, []);
  // 2.10.2 : logo de la marque (image), affiché dans les en-têtes, le site public, la connexion et les impressions.
  const [logoPick, setLogoPick] = useState<{ dataUrl: string; fileName: string; size: number; note?: string }>({ dataUrl: '', fileName: '', size: 0 });
  const pickBrandLogo = (f?: File | null) => {
    if (!f) return;
    // 2.13.0 : toute taille et tout format lisible par le navigateur ; le logo est adapté (512 px au plus, transparence gardée,
    // poids réduit) une seule fois, ici, avant l'envoi : l'administrateur n'a rien à préparer.
    fitLogo(f).then(
      r => { setLogoPick({ dataUrl: r.dataUrl, fileName: f.name, size: r.bytes, note: `${r.width} × ${r.height} px${r.originalBytes > r.bytes ? `, réduit de ${Math.round(r.originalBytes / 1024)} Ko à ${Math.round(r.bytes / 1024)} Ko` : ''}` }); },
      (e: Error) => onNotify('error', e.message),
    );
  };
  const uploadBrandLogo = () => run(async () => { await api('PUT', '/api/settings/logo', { dataUrl: logoPick.dataUrl }); setLogoPick({ dataUrl: '', fileName: '', size: 0 }); }, 'Logo enregistré : visible tout de suite sur le site et les impressions.');
  const removeBrandLogo = () => { if (window.confirm('Retirer le logo ? Le sigle (texte) sera affiché à la place.')) run(async () => { await api('PUT', '/api/settings/logo', { remove: true }); }, 'Logo retiré : le sigle est affiché à la place.'); };
  const saveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => op('PUT', '/api/settings', brand), 'Personnalisation enregistrée : visible tout de suite sur le site.');
  };
  const [promos, setPromos] = useState<PromoCode[]>(s.promoCodes || []);
  // Recharge les codes uniquement quand ils changent vraiment (pas à chaque actualisation des données),
  // pour ne pas effacer une saisie en cours.
  const promosKey = JSON.stringify(state.settings.promoCodes || []);
  useEffect(() => { setPromos(JSON.parse(promosKey)); }, [promosKey]);
  const saveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const n = (v: string) => Number(v.replace(',', '.'));
    run(() => op('PUT', '/api/settings', {
      organizationName: form.organizationName,
      phone: form.phone,
      defaultCommissionPercent: n(form.defaultCommissionPercent),
      maxDiscountPercent: n(form.maxDiscountPercent),
      maxInvitationPercent: n(form.maxInvitationPercent),
      gates: form.gates.split('\n').map(g => g.trim()).filter(Boolean),
      require2fa: form.require2fa,
      retentionMonths: n(form.retentionMonths),
      promoCodes: promos.filter(p => p.code.trim()),
      rates: { CDF: n(form.CDF), XOF: n(form.XOF), EUR: n(form.EUR) },
    }), 'Paramètres enregistrés.');
  };

  // ----- Reversements (validés par l'équipe : onglet Finance) -----
  const pending = state.payouts.filter(p => isPayoutOpen(p.status));
  const teamMissing = state.team ? (['ceo', 'commercial', 'finance'] as const).filter(r => !state.team![r].length) : [];
  // ----- E-mail du service financier (les comptes Mobile Money se configurent dans l'onglet Finance, 2.11.0) -----
  const [accounts, setAccounts] = useState({ financeEmail: s.financeEmail || '' });
  const saveAccounts = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => op('PUT', '/api/settings', { financeEmail: accounts.financeEmail }), 'E-mail du service financier enregistré.');
  };
  const staff = state.users.filter(u => u.role !== 'client');
  const clients = state.users.filter(u => u.role === 'client');
  const [clientQuery, setClientQuery] = useState('');
  const q = clientQuery.trim().toLowerCase();
  const filteredClients = q ? clients.filter(u => `${u.name} ${u.phone} ${u.email || ''} ${u.login}`.toLowerCase().includes(q)) : clients;
  const shownClients = filteredClients.slice(0, 200);
  const now = Date.now();

  return (
    <div className="space-y-6">
      {teamMissing.length > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-sm text-rose-950">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <p><strong>Configuration incomplète.</strong> Créez d'abord l'équipe de validation des reversements : il manque {teamMissing.map(r => TEAM_LABEL[r]).join(', ')}. Tant qu'elle n'est pas complète, aucun organisateur ne peut être ouvert et aucun reversement demandé.</p>
        </div>
      )}
      {credential && (
        <div role="alert" className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-1">
          <p className="font-bold">Identifiants à remettre à {credential.name} (affichés une seule fois) :</p>
          <p className="font-mono">Identifiant : <strong>{credential.login}</strong> — Mot de passe provisoire : <strong data-testid="temp-password">{credential.password}</strong></p>
          <p className="text-xs">La personne devra choisir son propre mot de passe à la première connexion.</p>
          <button className={`${btn} border-emerald-700 bg-white text-emerald-900 mt-2`} onClick={() => setCredential(null)}>J'ai noté</button>
        </div>
      )}

      {/* COMPTES */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Users className="h-4 w-4 text-sky-700" /> Comptes du personnel ({staff.length})</h2>
        <form onSubmit={createUser} className="flex flex-wrap items-end gap-2">
          <input aria-label="Nom complet" required placeholder="Nom complet" value={nu.name} onChange={e => setNu({ ...nu, name: e.target.value })} className={`${input} w-48`} />
          <input aria-label="Identifiant" required placeholder="Identifiant (ex. agent.porteA)" value={nu.login} onChange={e => setNu({ ...nu, login: e.target.value })} className={`${input} w-52`} />
          <input aria-label="Téléphone" placeholder="Téléphone" value={nu.phone} onChange={e => setNu({ ...nu, phone: e.target.value })} className={`${input} w-36`} />
          <select aria-label="Rôle" value={nu.role} onChange={e => setNu({ ...nu, role: e.target.value as UserRole })} className={input}>
            <option value="agent">Agent de contrôle</option>
            <option value="support">Support Client TNB (chat avec les clients)</option>
            <option value="organizer">Organisateur / partenaire</option>
            <option value="ceo">Chef d'entreprise (validation 1)</option>
            <option value="commercial">Responsable commercial (validation 2)</option>
            <option value="finance">Admin financier (validation 3)</option>
            <option value="admin">Administrateur</option>
          </select>
          {(nu.role === 'finance' || nu.role === 'ceo' || nu.role === 'organizer' || nu.role === 'support') && <input aria-label="E-mail" type="email" required={nu.role === 'finance'} placeholder={nu.role === 'organizer' ? 'E-mail (recommandé)' : nu.role === 'support' ? 'E-mail (alerte nouveau message)' : 'E-mail'} value={nu.email} onChange={e => setNu({ ...nu, email: e.target.value })} className={`${input} w-52`} />}
          {nu.role === 'commercial' && <input aria-label="Région" required placeholder="Région (ex. Kinshasa)" value={nu.region} onChange={e => setNu({ ...nu, region: e.target.value })} className={`${input} w-40`} />}
          <button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}><Plus className="h-3.5 w-3.5" /> Créer le compte</button>
          {nu.role === 'organizer' && (
            <fieldset className="w-full space-y-2 rounded-xl border-2 border-amber-200 bg-amber-50/50 p-3 text-xs">
              <legend className="px-1 font-black text-slate-900">Ouverture après vérification des documents (en rendez-vous)</legend>
              <div className="flex flex-wrap gap-2">
                <input aria-label="Structure" placeholder="Structure / nom d'artiste" value={nu.organizationName} onChange={e => setNu({ ...nu, organizationName: e.target.value })} className={`${input} w-56`} />
                <select aria-label="Type de compte" value={nu.accountKind} onChange={e => setNu({ ...nu, accountKind: e.target.value as 'organizer' | 'partner' })} className={input}>
                  <option value="organizer">Organisateur</option><option value="partner">Partenaire</option>
                </select>
                <select aria-label="Formule" value={nu.plan} onChange={e => setNu({ ...nu, plan: e.target.value })} className={input}>
                  <option value="">Formule : à choisir plus tard</option>
                  {(s.plans || []).map(pl => <option key={pl.id} value={pl.id}>{pl.name} ({pl.percent} %)</option>)}
                </select>
              </div>
              <p className="font-bold text-slate-700">Documents vérifiés (originaux présentés) :</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {DOCS.map(d => (
                  <label key={d} className="flex items-center gap-2"><input type="checkbox" checked={nu.documents.includes(d)} onChange={e => setNu({ ...nu, documents: e.target.checked ? [...nu.documents, d] : nu.documents.filter(x => x !== d) })} /> {d}</label>
                ))}
              </div>
              <PiecePicker value={drafts} onChange={setDrafts} onProblem={m => onNotify('error', m)} />
              <input aria-label="Note sur les documents" placeholder="Note (ex. RCCM CD/KNG/RCCM/26-B-00123)" value={nu.documentsNote} onChange={e => setNu({ ...nu, documentsNote: e.target.value })} className={`${input} w-full`} />
              <label className="flex items-center gap-2"><input type="checkbox" checked={nu.onboarding} onChange={e => setNu({ ...nu, onboarding: e.target.checked })} /> À la 1re connexion : accepter le contrat et l'accord de partenariat, puis saisir ses coordonnées de transfert (recommandé)</label>
              <p className="text-slate-600">Les organisateurs et partenaires ne peuvent plus s'inscrire seuls sur le site : seul l'administrateur ouvre leur compte.</p>
            </fieldset>
          )}
        </form>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-slate-500 border-b border-slate-200">
              <tr><th className="py-2">Nom</th><th>Identifiant</th><th>Rôle</th><th>État</th><th>2FA</th><th>Dernière connexion</th><th className="text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map(u => {
                const locked = !!u.lockedUntil && u.lockedUntil > now;
                const self = u.id === currentUser.id;
                return (
                  <tr key={u.id}>
                    <td className="py-2 font-semibold text-slate-900">{u.name}{self && ' (vous)'}</td>
                    <td className="font-mono">{u.login}</td>
                    <td>
                      <select aria-label={`Rôle de ${u.name}`} value={u.role} disabled={busy || self} onChange={e => patchUser(u, { role: e.target.value }, 'Rôle modifié.')} className={input}>
                        {(Object.keys(ROLE_LABEL) as UserRole[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                    </td>
                    <td>
                      {!u.active ? <span className="font-bold text-slate-500">Désactivé</span>
                        : locked ? <span className="font-bold text-rose-700">Bloqué</span>
                        : u.mustChangePassword ? <span className="font-bold text-amber-700">Mot de passe provisoire</span>
                        : <span className="font-bold text-emerald-700">Actif</span>}
                    </td>
                    <td>{u.totpEnabled ? <span className="font-bold text-emerald-700">activée</span> : <span className="text-slate-400">—</span>}</td>
                    <td>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('fr-FR') : '—'}</td>
                    <td className="text-right space-x-1 whitespace-nowrap">
                      {locked && <button className={`${btn} border-rose-400 text-rose-800`} onClick={() => patchUser(u, { unlock: true }, 'Compte débloqué.')}>Débloquer</button>}
                      {u.totpEnabled && !self && <button className={`${btn} border-amber-400 text-amber-900`} disabled={busy} onClick={() => { if (window.confirm(`Désactiver la double authentification de ${u.name} (téléphone perdu) ?`)) patchUser(u, { resetTotp: true }, 'Double authentification réinitialisée.'); }}>Réinit. 2FA</button>}
                      <button className={`${btn} border-slate-300 text-slate-700`} disabled={busy} onClick={() => { if (window.confirm(`Générer un nouveau mot de passe provisoire pour ${u.name} ?`)) patchUser(u, { resetPassword: true }, 'Mot de passe réinitialisé.'); }}>
                        <KeyRound className="h-3 w-3" /> Réinitialiser
                      </button>
                      {!self && (
                        <button className={`${btn} border-slate-300 text-slate-700`} disabled={busy} onClick={() => patchUser(u, { active: !u.active }, u.active ? 'Compte désactivé.' : 'Compte réactivé.')}>
                          {u.active ? 'Désactiver' : 'Réactiver'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* CLIENTS (inscrits sur la billetterie en ligne) */}
      <section className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Users className="h-4 w-4 text-sky-700" /> Clients inscrits en ligne ({clients.length})</h2>
          <input aria-label="Rechercher un client" placeholder="Rechercher (nom, téléphone, e-mail)" value={clientQuery} onChange={e => setClientQuery(e.target.value)} className={`${input} w-64`} />
        </div>
        {clients.length === 0 ? <p className="text-xs text-slate-500">Aucun client inscrit pour l'instant. Les clients créent eux-mêmes leur compte sur la billetterie en ligne.</p> : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500 border-b border-slate-200 sticky top-0 bg-white">
                <tr><th className="py-2">Nom</th><th>Téléphone</th><th>E-mail</th><th>Inscrit le</th><th>État</th><th className="text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownClients.map(u => {
                  const locked = !!u.lockedUntil && u.lockedUntil > now;
                  return (
                    <tr key={u.id}>
                      <td className="py-2 font-semibold text-slate-900">{u.name}</td>
                      <td className="font-mono">{u.phone}</td>
                      <td>{u.email || '—'}</td>
                      <td>{new Date(u.createdAt).toLocaleDateString('fr-FR')}</td>
                      <td>{!u.active ? <span className="font-bold text-slate-500">Désactivé</span> : locked ? <span className="font-bold text-rose-700">Bloqué</span> : <span className="font-bold text-emerald-700">Actif</span>}</td>
                      <td className="text-right space-x-1 whitespace-nowrap">
                        {locked && <button className={`${btn} border-rose-400 text-rose-800`} onClick={() => patchUser(u, { unlock: true }, 'Compte débloqué.')}>Débloquer</button>}
                        <button className={`${btn} border-slate-300 text-slate-700`} disabled={busy} onClick={() => { if (window.confirm(`Mot de passe oublié de ${u.name} (${u.phone}).\n\nAvant de continuer, VÉRIFIEZ L'IDENTITÉ : rappelez vous-même ce numéro (ne faites pas confiance au numéro qui vous appelle) et faites confirmer une commande récente (référence CMD-…, montant). Ne donnez le mot de passe provisoire qu'à ce numéro.\n\nIdentité vérifiée : générer le mot de passe provisoire ?`)) patchUser(u, { resetPassword: true }, 'Mot de passe réinitialisé.'); }}>
                          <KeyRound className="h-3 w-3" /> Réinitialiser
                        </button>
                        <button className={`${btn} border-slate-300 text-slate-700`} disabled={busy} onClick={() => patchUser(u, { active: !u.active }, u.active ? 'Client désactivé.' : 'Client réactivé.')}>
                          {u.active ? 'Désactiver' : 'Réactiver'}
                        </button>
                        {!u.deletedAt && <button className={`${btn} border-rose-300 text-rose-800`} disabled={busy} title="Droit à l'effacement" onClick={() => { if (window.confirm(`Effacer définitivement les données de ${u.name} (${u.phone}) ?\n\nNom, téléphone et e-mail seront anonymisés partout (compte, commandes, billets). Les montants restent pour la comptabilité. Irréversible.`)) patchUser(u, { anonymize: true }, 'Données du client effacées.'); }}>Effacer</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shownClients.length < filteredClients.length && <p className="pt-2 text-[11px] text-slate-500">{filteredClients.length - shownClients.length} autre(s) : affinez la recherche.</p>}
          </div>
        )}
      </section>

      {/* REVERSEMENTS : lecture seule, validés par l'équipe dans l'onglet Finance */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Wallet className="h-4 w-4 text-sky-700" /> Reversements en cours de validation ({pending.length})</h2>
        <p className="text-xs text-slate-600">Validés dans l'onglet <strong>Finance</strong> par le Chef d'entreprise, puis le Responsable commercial, puis l'Admin financier (transfert). L'administrateur de la plateforme ne valide pas les reversements.</p>
        {pending.length === 0 ? <p className="text-xs text-slate-500">Aucune demande en cours.</p> : (
          <ul className="divide-y divide-slate-100 text-xs">
            {pending.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-mono text-slate-500">{p.reference}</span> — <strong>{p.amountUSD.toFixed(2)} $</strong> — {p.eventTitle} — {p.organizerName}</span>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-900">{PAYOUT_STATUS_LABEL[p.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SERVICE FINANCIER : l'argent passe uniquement par Mobile Money (comptes configurés dans l'onglet Finance) */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Landmark className="h-4 w-4 text-sky-700" /> Service financier et comptes Mobile Money</h2>
        <p className="text-xs text-slate-600">Ticket Nde Biso encaisse et verse uniquement par <strong>Mobile Money</strong> (plus de compte bancaire). Les trois comptes Mobile Money de l'entreprise sont configurés par le <strong>Chef d'entreprise</strong> ou l'<strong>Admin financier</strong>, dans l'onglet <strong>Finance</strong>. {state.treasury?.momo?.configured ? <span className="font-bold text-emerald-700">Configurés.</span> : <span className="font-bold text-rose-700">Pas encore configurés : aucun transfert possible.</span>}</p>
        <form onSubmit={saveAccounts} className="grid gap-3 text-xs">
          <label className="font-bold text-slate-700">E-mail du service financier (demandes de reversement et demandes de modification)
            <input aria-label="E-mail du service financier" type="email" value={accounts.financeEmail} onChange={e => setAccounts({ ...accounts, financeEmail: e.target.value })} className={`${input} w-full`} />
          </label>
          <div><button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}><Save className="h-3.5 w-3.5" /> Enregistrer</button></div>
        </form>
      </section>

      {/* PERSONNALISATION (titres et textes du site) */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Settings className="h-4 w-4 text-sky-700" /> Personnalisation du site (logo, titres et textes)</h2>
        <div className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-rose-100 bg-rose-50/40 p-3 text-xs">
          <div className="flex items-center gap-3">
            <BrandMark logoUrl={logoPick.dataUrl || s.logoUrl} logoText={brand.logoText} brandName={brand.brandName} size={56} />
            <div className="min-w-0">
              <p className="font-bold text-slate-800">Logo de {brand.brandName || 'Ticket Nde Biso'}</p>
              <p className="text-slate-600">{logoPick.dataUrl ? `Aperçu : ${logoPick.fileName} (${logoPick.note || `${Math.round(logoPick.size / 1024)} Ko`}) — pas encore enregistré` : s.logoUrl ? 'Logo en place : en-têtes, site public, connexion, rapports et bons imprimés.' : 'Aucun logo : le sigle ci-dessous est affiché.'}</p>
              <p className="text-slate-500">N'importe quelle image (PNG, JPEG, WebP, GIF, SVG), de n'importe quelle taille : elle est adaptée automatiquement (512 px au plus, transparence conservée). Un logo carré à fond transparent donne le meilleur rendu.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${btn} cursor-pointer border-sky-300 bg-white text-sky-950`}>
              Choisir une image
              <input aria-label="Image du logo" type="file" accept="image/*" className="sr-only" onChange={e => { pickBrandLogo(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {logoPick.dataUrl && <button type="button" disabled={busy} onClick={uploadBrandLogo} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}><Save className="h-3.5 w-3.5" /> Enregistrer le logo</button>}
            {logoPick.dataUrl && <button type="button" disabled={busy} onClick={() => setLogoPick({ dataUrl: '', fileName: '', size: 0 })} className={`${btn} border-slate-300 bg-white text-slate-700`}>Annuler</button>}
            {!logoPick.dataUrl && s.logoUrl && <button type="button" disabled={busy} onClick={removeBrandLogo} className={`${btn} border-rose-300 bg-white text-rose-800`}>Retirer le logo</button>}
          </div>
        </div>
        <form onSubmit={saveBrand} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <label className="font-bold text-slate-700">Nom de la plateforme (en-tête, onglet du navigateur, billets)
            <input aria-label="Nom de la plateforme" required maxLength={60} value={brand.brandName} onChange={e => setBrand({ ...brand, brandName: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="font-bold text-slate-700">Sigle (4 caractères max., affiché si aucun logo)
            <input aria-label="Sigle du logo" maxLength={4} value={brand.logoText} onChange={e => setBrand({ ...brand, logoText: e.target.value.toUpperCase() })} className={`${input} w-full font-mono`} />
          </label>
          <label className="font-bold text-slate-700 sm:col-span-2">Titre de la page d'accueil (billetterie)
            <input aria-label="Titre de la page d'accueil" maxLength={120} value={brand.homeTitle} onChange={e => setBrand({ ...brand, homeTitle: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="font-bold text-slate-700 sm:col-span-2">Texte sous le titre
            <textarea aria-label="Texte sous le titre" rows={2} maxLength={400} value={brand.homeSubtitle} onChange={e => setBrand({ ...brand, homeSubtitle: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="font-bold text-slate-700 sm:col-span-2">Texte du bas de page (facultatif : slogan, adresse, horaires…)
            <input aria-label="Texte du bas de page" maxLength={200} value={brand.footerText} onChange={e => setBrand({ ...brand, footerText: e.target.value })} className={`${input} w-full`} />
          </label>
          <div className="space-y-2 rounded-xl border-2 border-sky-100 bg-sky-50/40 p-3 sm:col-span-2">
            <label className="flex items-center gap-2 font-bold text-slate-700">
              <input type="checkbox" checked={brand.showVisitorCounter} onChange={e => setBrand({ ...brand, showVisitorCounter: e.target.checked })} />
              Afficher le compteur de visiteurs sur la page d'accueil (aujourd'hui, cette semaine, ce mois-ci)
            </label>
            {visits && (
              <div className="space-y-1">
                <p className="text-slate-600">
                  Visiteurs uniques : <strong>{visits.stats.today}</strong> aujourd'hui · <strong>{visits.stats.week}</strong> cette semaine · <strong>{visits.stats.month}</strong> ce mois-ci
                  <span className="text-slate-500"> (heure de Kinshasa ; robots exclus ; aucune donnée personnelle conservée)</span>
                </p>
                <div className="flex h-12 items-end gap-0.5" role="img" aria-label="Visiteurs par jour sur les 30 derniers jours">
                  {visits.last30.map(d => {
                    const max = Math.max(1, ...visits.last30.map(x => x.visitors));
                    return <span key={d.day} title={`${d.day} : ${d.visitors} visiteur(s)`} className="flex-1 rounded-t bg-sky-600" style={{ height: `${Math.max(4, (d.visitors / max) * 100)}%`, opacity: d.visitors ? 1 : 0.25 }} />;
                  })}
                </div>
                <p className="text-[10px] text-slate-500">30 derniers jours, un trait par jour (survolez pour le détail).</p>
              </div>
            )}
          </div>
          <div className="sm:col-span-2"><button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Enregistrer la personnalisation</button></div>
        </form>
        {partners && (
          <div className="space-y-2 rounded-xl border-2 border-emerald-100 bg-emerald-50/40 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-slate-800">« Ils nous font confiance » (accueil) : {partners.partners.length ? `${partners.partners.length} logo(s) affiché(s)` : 'aucun logo — l\'accueil invite à devenir partenaire'}</p>
              <button type="button" onClick={loadPartners} className={`${btn} border-slate-300 bg-white text-slate-800`}>Revérifier le dossier</button>
            </div>
            <form onSubmit={addPartner} className="flex flex-wrap items-end gap-2 rounded-lg border border-emerald-200 bg-white p-2">
              <input aria-label="Nom du partenaire" required placeholder="Nom du partenaire" value={newPartner.name} onChange={e => setNewPartner({ ...newPartner, name: e.target.value })} className={`${input} w-44`} />
              <input aria-label="Site du partenaire" placeholder="https://… (facultatif)" value={newPartner.url} onChange={e => setNewPartner({ ...newPartner, url: e.target.value })} className={`${input} w-52`} />
              <label className={`${btn} cursor-pointer border-slate-300 bg-white text-slate-800`}>
                {newPartner.fileName ? `Logo : ${newPartner.fileName.slice(0, 24)}` : 'Choisir le logo'}
                <input type="file" accept="image/*" className="sr-only" onChange={e => pickLogo(e.target.files?.[0])} />
              </label>
              <button disabled={busy} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}><Plus className="h-3.5 w-3.5" /> Ajouter</button>
            </form>
            <p className="text-slate-600">Ou à la main, sans redémarrage : dossier <code className="rounded bg-white px-1 font-mono text-[11px]">{partners.dir || 'non configuré'}</code>, fichier <code className="rounded bg-white px-1 font-mono text-[11px]">partenaires.json</code> (guide : docs/PARTENAIRES-LOGOS.md).</p>
            {partners.partners.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {partners.partners.map(pt => (
                  <span key={pt.logo} className="relative inline-flex flex-col items-center gap-0.5">
                    <img src={pt.logo} alt={pt.name} title={pt.name} className="h-10 w-20 rounded-lg border border-slate-200 bg-white object-contain p-1" />
                    <button type="button" disabled={busy} onClick={() => removePartner(pt.logo, pt.name)} className="text-[10px] font-bold text-rose-700 underline">Retirer</button>
                  </span>
                ))}
              </div>
            )}
            {partners.problems.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-amber-800">{partners.problems.map(pb => <li key={pb}>{pb}</li>)}</ul>
            )}
          </div>
        )}
      </section>

      {/* PARAMÈTRES */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Settings className="h-4 w-4 text-sky-700" /> Paramètres</h2>
        <form onSubmit={saveSettings} className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          <label className="space-y-1 font-bold text-slate-700">Nom de l'organisation
            <input value={form.organizationName} onChange={e => setForm({ ...form, organizationName: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="space-y-1 font-bold text-slate-700">Téléphone
            <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="space-y-1 font-bold text-slate-700">Commission plateforme par défaut (%)
            <input inputMode="decimal" value={form.defaultCommissionPercent} onChange={e => setForm({ ...form, defaultCommissionPercent: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="space-y-1 font-bold text-slate-700">Remise manuelle maximale pour les organisateurs (%)
            <input inputMode="decimal" value={form.maxDiscountPercent} onChange={e => setForm({ ...form, maxDiscountPercent: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="space-y-1 font-bold text-slate-700">Invitations gratuites autorisées aux organisateurs (% de la capacité)
            <input inputMode="decimal" value={form.maxInvitationPercent} onChange={e => setForm({ ...form, maxInvitationPercent: e.target.value })} className={`${input} w-full`} />
          </label>
          <fieldset className="min-w-0 space-y-1 font-bold text-slate-700">
            <legend>Taux de change (pour 1 USD){s.ratesUpdatedAt ? ` — mis à jour le ${new Date(s.ratesUpdatedAt).toLocaleDateString('fr-FR')}` : ' — à confirmer'}</legend>
            <div className="flex flex-wrap gap-2">
              {(['CDF'] as const).map(k => (
                <label key={k} className="flex items-center gap-1 font-mono">{k}
                  <input aria-label={`Taux ${k}`} inputMode="decimal" value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} className={`${input} w-24`} />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="space-y-1 font-bold text-slate-700">Portiques / entrées (un par ligne)
            <textarea rows={3} value={form.gates} onChange={e => setForm({ ...form, gates: e.target.value })} className={`${input} w-full`} />
          </label>
          <fieldset className="min-w-0 md:col-span-2 grid grid-cols-1 gap-3 rounded-lg border-2 border-emerald-200 bg-emerald-50/40 p-3 md:grid-cols-2">
            <legend className="px-1 font-bold text-emerald-900">Sécurité et vie privée</legend>
            <label className="flex items-start gap-2 font-bold text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={form.require2fa} onChange={e => setForm({ ...form, require2fa: e.target.checked })} />
              <span>Double authentification obligatoire<span className="block font-normal text-slate-500">Administrateurs et organisateurs devront l'activer à leur prochaine connexion.</span></span>
            </label>
            <label className="space-y-1 font-bold text-slate-700">Conservation des données personnelles (mois après l'événement)
              <input inputMode="numeric" aria-label="Conservation des données (mois)" value={form.retentionMonths} onChange={e => setForm({ ...form, retentionMonths: e.target.value.replace(/\D/g, '') })} className={`${input} w-full`} />
              <span className="block font-normal text-slate-500">Passé ce délai, noms, téléphones et e-mails des acheteurs sont anonymisés (les montants restent pour la comptabilité). 0 = jamais ; sinon de 6 à 120.</span>
            </label>
          </fieldset>
          <fieldset className="min-w-0 md:col-span-2 space-y-2">
            <legend className="font-bold text-slate-700">Codes promotionnels</legend>
            {promos.map((p, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input aria-label="Code promo" placeholder="CODE" value={p.code} onChange={e => setPromos(promos.map((x, j) => (j === i ? { ...x, code: e.target.value.toUpperCase() } : x)))} className={`${input} w-40 font-mono`} />
                <input aria-label="Remise du code (%)" inputMode="decimal" value={String(p.percent)} onChange={e => setPromos(promos.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value) || 0 } : x)))} className={`${input} w-20`} />
                <span>%</span>
                <label className="flex items-center gap-1"><input type="checkbox" checked={p.active !== false} onChange={e => setPromos(promos.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))} /> actif</label>
                <label className="flex items-center gap-1" title="Utilisable par les clients sur la billetterie en ligne"><input type="checkbox" checked={p.online === true} onChange={e => setPromos(promos.map((x, j) => (j === i ? { ...x, online: e.target.checked } : x)))} /> en ligne</label>
                <button type="button" className={`${btn} border-slate-300 text-slate-600`} onClick={() => setPromos(promos.filter((_, j) => j !== i))}>Retirer</button>
              </div>
            ))}
            <button type="button" className={`${btn} border-slate-300 text-slate-700`} onClick={() => setPromos([...promos, { code: '', percent: 10, active: true }])}><Plus className="h-3 w-3" /> Ajouter un code</button>
          </fieldset>
          <div className="md:col-span-2">
            <button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}><Save className="h-3.5 w-3.5" /> Enregistrer les paramètres</button>
          </div>
        </form>
      </section>

      {/* SAUVEGARDES */}
      <BackupPanel onNotify={onNotify} />

      {/* JOURNAL D'ADMINISTRATION : depuis 2.13.0, onglet « Journal d'audit » (chaîné, complet, exportable). */}
      <section className={box}>
        <h2 className="text-sm font-black text-slate-900">Journal d'audit</h2>
        <p className="text-xs text-slate-600">L'historique complet, chaîné et non modifiable, se consulte dans l'onglet « Journal d'audit » (filtres, vérification d'intégrité, export).</p>
      </section>
    </div>
  );
};
