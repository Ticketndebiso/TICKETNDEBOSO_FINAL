import React, { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';
import { KeyRound, Lock, ShieldCheck, User, Users } from 'lucide-react';
import { api, ApiError, TEAM_LABEL, type ServerUser } from '../lib/api';

type TeamKey = 'ceo' | 'commercial' | 'finance';
type TeamForm = Record<TeamKey, { name: string; login: string; email: string; phone: string; region: string }>;
const emptyMember = { name: '', login: '', email: '', phone: '', region: '' };
const TEAM_HINT: Record<TeamKey, string> = {
  ceo: '1re validation de chaque reversement.',
  commercial: '2e validation ; indiquez sa région.',
  finance: '3e validation et transfert ; reçoit les demandes par e-mail.',
};

interface Props {
  /** Utilisateur connecté qui doit changer son mot de passe provisoire. */
  pendingUser?: ServerUser | null;
  notice?: string | null;
  onAuthenticated: (user: ServerUser) => void;
}

const inputClass =
  'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';

export const LoginScreen: React.FC<Props> = ({ pendingUser, notice, onAuthenticated }) => {
  const [status, setStatus] = useState<{ initialized: boolean; organizationName: string; brand?: { brandName: string; logoText: string; logoUrl?: string } } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Connexion
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  // Installation
  const [setupCode, setSetupCode] = useState('');
  const [orgName, setOrgName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [phone, setPhone] = useState('');
  const [confirm, setConfirm] = useState('');
  // Équipe de validation des reversements (créée en même temps que l'administrateur)
  const [team, setTeam] = useState<TeamForm>({ ceo: { ...emptyMember }, commercial: { ...emptyMember, region: 'Kinshasa' }, finance: { ...emptyMember } });
  const [created, setCreated] = useState<{ user: ServerUser; team: Array<{ role: TeamKey; label: string; name: string; login: string; temporaryPassword: string }> } | null>(null);
  const setMember = (k: TeamKey, f: keyof TeamForm[TeamKey], v: string) => setTeam(t => ({ ...t, [k]: { ...t[k], [f]: v } }));
  // Changement de mot de passe
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');

  useEffect(() => {
    api<{ initialized: boolean; organizationName: string; brand?: { brandName: string; logoText: string; logoUrl?: string } }>('GET', '/api/public/status')
      .then(setStatus)
      .catch(e => setError(e instanceof ApiError ? e.message : 'Serveur injoignable.'));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) {
      if (e instanceof ApiError && e.needOtp) setNeedOtp(true);
      setError(e instanceof ApiError ? e.message : 'Erreur inattendue.');
    } finally { setBusy(false); }
  };

  const title = status?.brand?.brandName || 'Ticket Nde Biso';
  useEffect(() => { document.title = `${title} — Espace professionnel`; }, [title]);

  const card = (heading: string, sub: string, body: React.ReactNode, wide = false) => (
    <div className="app-bg min-h-screen flex items-center justify-center p-4">
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'} rounded-2xl border-2 border-sky-300 bg-white p-6 shadow-xl space-y-5`}>
        <div className="flex items-center gap-3">
          <BrandMark logoUrl={status?.brand?.logoUrl} logoText={status?.brand?.logoText} brandName={status?.brand?.brandName} size={40} />
          <div>
            <h1 className="text-lg font-black text-slate-950">{heading}</h1>
            <p className="text-xs text-slate-500">{sub}</p>
          </div>
        </div>
        {notice && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{notice}</p>}
        {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
        {body}
      </div>
    </div>
  );

  if (pendingUser) {
    return card('Nouveau mot de passe', `Bonjour ${pendingUser.name} : choisissez un mot de passe personnel.`, (
      <form
        className="space-y-3"
        onSubmit={e => {
          e.preventDefault();
          if (next !== confirm) return setError('Les deux mots de passe ne correspondent pas.');
          run(async () => {
            const r = await api<{ user: ServerUser }>('POST', '/api/auth/password', { currentPassword: current, newPassword: next });
            onAuthenticated(r.user);
          });
        }}
      >
        <label className="block text-xs font-bold text-slate-700">Mot de passe provisoire
          <input id="current-password" type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-xs font-bold text-slate-700">Nouveau mot de passe
          <input id="new-password" type="password" autoComplete="new-password" required value={next} onChange={e => setNext(e.target.value)} className={inputClass} />
        </label>
        <p className="text-[11px] text-slate-500">Au moins 10 caractères, avec des lettres et des chiffres, sans votre identifiant.</p>
        <label className="block text-xs font-bold text-slate-700">Confirmer
          <input id="confirm-password" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} className={inputClass} />
        </label>
        <button disabled={busy} className="w-full rounded-xl border-2 border-slate-800 bg-slate-800 py-2.5 text-sm font-bold text-white hover:bg-slate-900 disabled:opacity-60">
          {busy ? 'Enregistrement…' : 'Enregistrer et continuer'}
        </button>
      </form>
    ));
  }

  if (!status) return card(title, 'Connexion au serveur…', <p className="text-xs text-slate-500">{error ? 'Vérifiez que le serveur est démarré.' : 'Chargement…'}</p>);

  // Installation terminée : les mots de passe provisoires de l'équipe sont affichés une seule fois.
  if (created) {
    return card('Installation terminée', 'Remettez à chaque membre de l\'équipe son identifiant et son mot de passe provisoire.', (
      <div className="space-y-4">
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Notez-les maintenant : ils ne seront plus affichés. Chaque personne choisit son mot de passe à sa première connexion (espace professionnel /pro), puis active la double authentification.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b-2 border-slate-200 text-left text-slate-500"><th className="py-1.5 pr-2">Rôle</th><th className="pr-2">Nom</th><th className="pr-2">Identifiant</th><th>Mot de passe provisoire</th></tr></thead>
            <tbody>
              {created.team.map(t => (
                <tr key={t.role} className="border-b border-slate-100">
                  <td className="py-2 pr-2 font-bold text-slate-800">{t.label}</td>
                  <td className="pr-2">{t.name}</td>
                  <td className="pr-2 font-mono">{t.login}</td>
                  <td className="font-mono font-bold text-rose-800 select-all">{t.temporaryPassword}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={() => onAuthenticated(created.user)} className="w-full rounded-xl border-2 border-slate-800 bg-slate-800 py-2.5 text-sm font-bold text-white hover:bg-slate-900">J'ai remis les mots de passe — continuer</button>
      </div>
    ), true);
  }

  if (!status.initialized) {
    const memberFields = (k: TeamKey) => (
      <fieldset key={k} className="space-y-2 rounded-xl border-2 border-slate-200 p-3">
        <legend className="px-1 text-xs font-black text-slate-900">{TEAM_LABEL[k]}</legend>
        <p className="text-[11px] text-slate-500">{TEAM_HINT[k]}</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input aria-label={`${TEAM_LABEL[k]} : nom complet`} required placeholder="Nom complet" value={team[k].name} onChange={e => setMember(k, 'name', e.target.value)} className={inputClass} />
          <input aria-label={`${TEAM_LABEL[k]} : identifiant`} required placeholder="Identifiant (ex. dg.kabila)" autoComplete="off" value={team[k].login} onChange={e => setMember(k, 'login', e.target.value)} className={inputClass} />
          <input aria-label={`${TEAM_LABEL[k]} : e-mail`} type="email" required={k === 'finance'} placeholder={k === 'finance' ? 'E-mail du service financier' : 'E-mail (facultatif)'} value={team[k].email} onChange={e => setMember(k, 'email', e.target.value)} className={inputClass} />
          {k === 'commercial'
            ? <input aria-label="Région du Responsable commercial" required placeholder="Région (ex. Kinshasa)" value={team[k].region} onChange={e => setMember(k, 'region', e.target.value)} className={inputClass} />
            : <input aria-label={`${TEAM_LABEL[k]} : téléphone`} placeholder="Téléphone (facultatif)" value={team[k].phone} onChange={e => setMember(k, 'phone', e.target.value)} className={inputClass} />}
        </div>
      </fieldset>
    );
    return card(`Installation de ${title}`, 'Premier démarrage : l\'administrateur et l\'équipe de validation des reversements.', (
      <form
        className="space-y-4"
        onSubmit={e => {
          e.preventDefault();
          if (password !== confirm) return setError('Les deux mots de passe ne correspondent pas.');
          run(async () => {
            const body = Object.fromEntries((Object.keys(team) as TeamKey[]).map(k => [k, { ...team[k], email: team[k].email || undefined, phone: team[k].phone || undefined, region: k === 'commercial' ? team[k].region : undefined }]));
            const r = await api<{ user: ServerUser; team: Array<{ role: TeamKey; label: string; name: string; login: string; temporaryPassword: string }> }>('POST', '/api/setup', { setupCode, organizationName: orgName, name: adminName, login, phone, password, team: body });
            setCreated(r);
          });
        }}
      >
        <section className="space-y-3">
          <h2 className="text-sm font-black text-slate-900">1. Administrateur de la plateforme</h2>
          <label className="block text-xs font-bold text-slate-700">Code d'installation (SETUP_CODE du serveur)
            <input id="setup-code" required value={setupCode} onChange={e => setSetupCode(e.target.value)} className={inputClass} />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">Nom de l'organisation
              <input id="setup-org" required value={orgName} onChange={e => setOrgName(e.target.value)} className={inputClass} placeholder="Ex. Ticket Nde Biso SARL" />
            </label>
            <label className="block text-xs font-bold text-slate-700">Nom de l'administrateur
              <input id="setup-name" required value={adminName} onChange={e => setAdminName(e.target.value)} className={inputClass} />
            </label>
            <label className="block text-xs font-bold text-slate-700">Identifiant
              <input id="setup-login" required autoComplete="username" value={login} onChange={e => setLogin(e.target.value)} className={inputClass} placeholder="ex. admin" />
            </label>
            <label className="block text-xs font-bold text-slate-700">Téléphone
              <input id="setup-phone" value={phone} onChange={e => setPhone(e.target.value)} className={inputClass} placeholder="+243 …" />
            </label>
            <label className="block text-xs font-bold text-slate-700">Mot de passe
              <input id="setup-password" type="password" required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className={inputClass} />
            </label>
            <label className="block text-xs font-bold text-slate-700">Confirmer le mot de passe
              <input id="setup-confirm" type="password" required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={inputClass} />
            </label>
          </div>
        </section>
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Users className="h-4 w-4 text-sky-700" /> 2. Équipe de validation des reversements (obligatoire)</h2>
          <p className="text-xs text-slate-600">Chaque reversement à un organisateur ou partenaire est confirmé par le Chef d'entreprise puis le Responsable commercial, validé en dernier par l'administrateur, puis payé par l'Admin financier : quatre personnes distinctes.</p>
          {(['ceo', 'commercial', 'finance'] as TeamKey[]).map(memberFields)}
        </section>
        <button disabled={busy} className="w-full rounded-xl border-2 border-rose-700 bg-rose-700 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-60 flex items-center justify-center gap-2">
          <ShieldCheck className="h-4 w-4" /> {busy ? 'Création…' : 'Créer l\'administrateur et l\'équipe'}
        </button>
      </form>
    ), true);
  }

  return card(title, 'Espace professionnel — organisateurs, agents, équipe financière, administration', (
    <form
      className="space-y-3"
      onSubmit={e => {
        e.preventDefault();
        run(async () => {
          const r = await api<{ user: ServerUser }>('POST', '/api/auth/login', { login, password, otp: needOtp ? otp : undefined });
          setPassword(''); setOtp('');
          onAuthenticated(r.user);
        });
      }}
    >
      <label className="block text-xs font-bold text-slate-700">
        <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> Identifiant</span>
        <input id="login-identifier" required autoComplete="username" value={login} onChange={e => setLogin(e.target.value)} className={inputClass} />
      </label>
      <label className="block text-xs font-bold text-slate-700">
        <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Mot de passe</span>
        <input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={inputClass} />
      </label>
      {needOtp && (
        <label className="block text-xs font-bold text-slate-700">
          <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Code de double authentification (6 chiffres)</span>
          <input id="login-otp" inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} className={`${inputClass} font-mono tracking-[0.4em]`} placeholder="000000" />
          <span className="font-normal text-slate-500">Ouvrez votre application d'authentification (Google Authenticator…).</span>
        </label>
      )}
      <button disabled={busy} className="w-full rounded-xl border-2 border-slate-800 bg-slate-800 py-2.5 text-sm font-bold text-white hover:bg-slate-900 disabled:opacity-60 flex items-center justify-center gap-2">
        <KeyRound className="h-4 w-4" /> {busy ? 'Connexion…' : 'Se connecter'}
      </button>
      <p className="text-[11px] text-slate-500">Compte oublié ou bloqué : demandez à l'administrateur de réinitialiser votre mot de passe.</p>
      <a href="/" className="block text-center text-xs font-bold text-rose-800 underline">← Billetterie en ligne (clients)</a>
    </form>
  ));
};
