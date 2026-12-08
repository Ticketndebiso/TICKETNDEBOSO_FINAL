import React, { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';
import { KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import { api, ApiError, type ServerUser } from '../lib/api';
import { SetupWizard, type TeamKey } from './SetupWizard';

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
  // Installation : l'assistant (SetupWizard) garde ses propres champs ; seul le résultat est conservé ici.
  const [confirm, setConfirm] = useState('');
  const [created, setCreated] = useState<{ user: ServerUser; team: Array<{ role: TeamKey; label: string; name: string; login: string; temporaryPassword: string }> } | null>(null);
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
    return card(`Installation de ${title}`, 'Premier démarrage : l\'administrateur et l\'équipe de validation des reversements, étape par étape.', (
      <SetupWizard
        serverError={error}
        busy={busy}
        onSubmit={payload => run(async () => {
          const r = await api<{ user: ServerUser; team: Array<{ role: TeamKey; label: string; name: string; login: string; temporaryPassword: string }> }>('POST', '/api/setup', payload);
          setCreated(r);
        })}
      />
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
