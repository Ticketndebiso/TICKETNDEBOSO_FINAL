import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Save, Settings, Users, Wallet } from 'lucide-react';
import { api, ApiError, op, type ServerState, type ServerUser, type PromoCode } from '../lib/api';
import type { UserRole } from '../types';
import { BackupPanel } from './BackupPanel';

interface Props {
  state: ServerState;
  currentUser: ServerUser;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const ROLE_LABEL: Record<UserRole, string> = { admin: 'Administrateur', organizer: 'Organisateur', agent: 'Agent de contrôle' };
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
  const [nu, setNu] = useState({ name: '', login: '', phone: '', role: 'agent' as UserRole });
  const createUser = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await api<{ user: ServerUser; temporaryPassword: string }>('POST', '/api/users', nu);
      setCredential({ name: r.user.name, login: r.user.login, password: r.temporaryPassword });
      setNu({ name: '', login: '', phone: '', role: nu.role });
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
    defaultCommissionPercent: String(s.defaultCommissionPercent ?? 10),
    maxDiscountPercent: String(s.maxDiscountPercent ?? 20),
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
  useEffect(() => { loadPartners(); }, []);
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
      gates: form.gates.split('\n').map(g => g.trim()).filter(Boolean),
      require2fa: form.require2fa,
      retentionMonths: n(form.retentionMonths),
      promoCodes: promos.filter(p => p.code.trim()),
      rates: { CDF: n(form.CDF), XOF: n(form.XOF), EUR: n(form.EUR) },
    }), 'Paramètres enregistrés.');
  };

  // ----- Reversements -----
  const pending = state.payouts.filter(p => p.status === 'pending');
  const staff = state.users.filter(u => u.role !== 'client');
  const clients = state.users.filter(u => u.role === 'client');
  const [clientQuery, setClientQuery] = useState('');
  const q = clientQuery.trim().toLowerCase();
  const filteredClients = q ? clients.filter(u => `${u.name} ${u.phone} ${u.email || ''} ${u.login}`.toLowerCase().includes(q)) : clients;
  const shownClients = filteredClients.slice(0, 200);
  const decide = (id: string, status: 'completed' | 'rejected') => {
    const value = window.prompt(status === 'completed' ? 'Référence du transfert (Mobile Money / banque) :' : 'Motif du refus :');
    if (!value) return;
    run(() => op('PATCH', `/api/payouts/${id}`, status === 'completed' ? { status, reference: value } : { status, reason: value }),
      status === 'completed' ? 'Reversement marqué payé.' : 'Reversement refusé.');
  };

  const now = Date.now();

  return (
    <div className="space-y-6">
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
            <option value="organizer">Organisateur</option>
            <option value="admin">Administrateur</option>
          </select>
          <button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}><Plus className="h-3.5 w-3.5" /> Créer le compte</button>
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

      {/* REVERSEMENTS */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Wallet className="h-4 w-4 text-sky-700" /> Reversements à traiter ({pending.length})</h2>
        {pending.length === 0 ? <p className="text-xs text-slate-500">Aucune demande en attente.</p> : (
          <ul className="divide-y divide-slate-100 text-xs">
            {pending.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{p.amountUSD.toFixed(2)} $</strong> — {p.eventTitle} — {p.organizerName} → {p.paymentRail} {p.destinationAccount}
                  {(p as any).availableAtRequestUSD !== undefined && <span className="block text-[11px] text-slate-500">Solde reversable au moment de la demande : {(p as any).availableAtRequestUSD.toFixed(2)} $ (ventes en ligne et ventes de l'administration, net de commission)</span>}
                </span>
                <span className="space-x-1">
                  <button className={`${btn} border-emerald-600 bg-emerald-600 text-white`} disabled={busy} onClick={() => decide(p.id, 'completed')}>Marquer payé</button>
                  <button className={`${btn} border-rose-400 text-rose-800`} disabled={busy} onClick={() => decide(p.id, 'rejected')}>Refuser</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* PERSONNALISATION (titres et textes du site) */}
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Settings className="h-4 w-4 text-sky-700" /> Personnalisation du site (titres et textes)</h2>
        <form onSubmit={saveBrand} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <label className="font-bold text-slate-700">Nom de la plateforme (en-tête, onglet du navigateur, billets)
            <input aria-label="Nom de la plateforme" required maxLength={60} value={brand.brandName} onChange={e => setBrand({ ...brand, brandName: e.target.value })} className={`${input} w-full`} />
          </label>
          <label className="font-bold text-slate-700">Sigle du logo (4 caractères max.)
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
              <p className="font-bold text-slate-800">Logos des partenaires (accueil) : {partners.partners.length ? `${partners.partners.length} affiché(s)` : 'section masquée (aucun logo)'}</p>
              <button type="button" onClick={loadPartners} className={`${btn} border-slate-300 bg-white text-slate-800`}>Revérifier le dossier</button>
            </div>
            <p className="text-slate-600">Ajout et retrait à la main, sans redémarrage : dossier <code className="rounded bg-white px-1 font-mono text-[11px]">{partners.dir || 'non configuré'}</code>, fichier <code className="rounded bg-white px-1 font-mono text-[11px]">partenaires.json</code> (guide : docs/PARTENAIRES-LOGOS.md).</p>
            {partners.partners.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {partners.partners.map(pt => <img key={pt.logo} src={pt.logo} alt={pt.name} title={pt.name} className="h-10 w-20 rounded-lg border border-slate-200 bg-white object-contain p-1" />)}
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
          <fieldset className="min-w-0 space-y-1 font-bold text-slate-700">
            <legend>Taux de change (pour 1 USD){s.ratesUpdatedAt ? ` — mis à jour le ${new Date(s.ratesUpdatedAt).toLocaleDateString('fr-FR')}` : ' — à confirmer'}</legend>
            <div className="flex flex-wrap gap-2">
              {(['CDF', 'XOF', 'EUR'] as const).map(k => (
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

      {/* JOURNAL D'ADMINISTRATION */}
      <section className={box}>
        <h2 className="text-sm font-black text-slate-900">Journal d'administration (500 dernières actions)</h2>
        <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
          {state.audit.map(a => (
            <li key={a.id} className="py-1.5"><span className="font-mono text-slate-500">{new Date(a.at).toLocaleString('fr-FR')}</span> — <strong>{a.userName}</strong> : {a.action} <span className="text-slate-500">{a.details}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
};
