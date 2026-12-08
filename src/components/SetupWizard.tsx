// src/components/SetupWizard.tsx — assistant d'installation en étapes (3.10.93).
// Premier démarrage : l'administrateur et l'équipe de validation des reversements (trois personnes distinctes de l'administrateur).
// Six étapes : Démarrage → Administrateur → Chef d'entreprise → Responsable commercial → Admin financier → Vérification.
// Chaque étape est contrôlée avant de passer à la suivante ; le serveur refait les mêmes contrôles (source de vérité).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BadgeCheck, Briefcase, Check, Eye, EyeOff, KeyRound, MapPin, ShieldCheck, Wallet } from 'lucide-react';
import { TEAM_LABEL } from '../lib/api';

export type TeamKey = 'ceo' | 'commercial' | 'finance';
export interface Member { name: string; login: string; email: string; phone: string; region: string }
export interface SetupPayload {
  setupCode: string; organizationName: string; name: string; login: string; phone: string; password: string;
  team: Record<TeamKey, { name: string; login: string; email?: string; phone?: string; region?: string }>;
}

const MEMBER_KEYS: TeamKey[] = ['ceo', 'commercial', 'finance'];
const LOGIN_RE = /^[a-z0-9._@+-]{3,60}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const emptyMember: Member = { name: '', login: '', email: '', phone: '', region: '' };

interface StepDef { id: string; label: string; short: string; icon: React.ReactNode; title: string; hint: string }
const STEPS: StepDef[] = [
  { id: 'start', label: 'Démarrage', short: 'Démarrage', icon: <KeyRound className="h-4 w-4" />, title: 'Démarrage', hint: 'Le code d\'installation prouve que vous avez la main sur le serveur (variable SETUP_CODE).' },
  { id: 'admin', label: 'Administrateur', short: 'Admin', icon: <ShieldCheck className="h-4 w-4" />, title: 'Administrateur de la plateforme', hint: 'Le compte qui validera en dernier chaque reversement et gère toute la plateforme.' },
  { id: 'ceo', label: 'Chef d\'entreprise', short: 'Chef', icon: <Briefcase className="h-4 w-4" />, title: TEAM_LABEL.ceo, hint: '1re validation de chaque reversement.' },
  { id: 'commercial', label: 'Responsable commercial', short: 'Commercial', icon: <MapPin className="h-4 w-4" />, title: TEAM_LABEL.commercial, hint: '2e validation ; indiquez sa région.' },
  { id: 'finance', label: 'Admin financier', short: 'Finance', icon: <Wallet className="h-4 w-4" />, title: TEAM_LABEL.finance, hint: '3e validation et transfert ; reçoit les demandes par e-mail.' },
  { id: 'review', label: 'Vérification', short: 'Vérifier', icon: <BadgeCheck className="h-4 w-4" />, title: 'Vérifiez, puis créez', hint: 'Relisez les informations. Les mots de passe provisoires de l\'équipe s\'afficheront une seule fois.' },
];
const LAST = STEPS.length - 1;

const inputClass = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-slate-800 focus:outline-none';
const labelClass = 'block text-xs font-bold text-slate-700';

/** Les règles de mot de passe du serveur (server/auth.mjs : passwordProblem), affichées en direct. */
function passwordRules(password: string, login: string) {
  const id = login.split('@')[0].toLowerCase();
  return [
    { ok: password.length >= 10, text: 'Au moins 10 caractères' },
    { ok: /[A-Za-zÀ-ÿ]/.test(password) && /\d/.test(password), text: 'Des lettres et au moins un chiffre' },
    { ok: !(id.length >= 3 && password.toLowerCase().includes(id)), text: 'Sans votre identifiant' },
  ];
}

interface Props {
  /** Erreur renvoyée par le serveur à la création (affichée par l'écran parent). */
  serverError: string | null;
  busy: boolean;
  onSubmit: (payload: SetupPayload) => void;
}

export const SetupWizard: React.FC<Props> = ({ serverError, busy, onSubmit }) => {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0); // étape la plus avancée déjà validée (on peut revenir en arrière librement)
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPwd, setShowPwd] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [orgName, setOrgName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [login, setLogin] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [team, setTeam] = useState<Record<TeamKey, Member>>({ ceo: { ...emptyMember }, commercial: { ...emptyMember, region: 'Kinshasa' }, finance: { ...emptyMember } });
  const panel = useRef<HTMLDivElement>(null);
  const setMember = (k: TeamKey, f: keyof Member, v: string) => setTeam(t => ({ ...t, [k]: { ...t[k], [f]: v } }));

  // Identifiants en minuscules, sans espaces : comme le serveur.
  const norm = (s: string) => s.trim().toLowerCase();
  const loginsOf = (except?: TeamKey) => [norm(login), ...MEMBER_KEYS.filter(k => k !== except).map(k => norm(team[k].login))].filter(Boolean);

  /** Problème de l'étape donnée, ou null. */
  const problem = (i: number): string | null => {
    if (i === 0) {
      if (!setupCode.trim()) return 'Saisissez le code d\'installation (SETUP_CODE du serveur).';
      if (orgName.trim().length < 2) return 'Indiquez le nom de l\'organisation.';
    }
    if (i === 1) {
      if (adminName.trim().length < 3) return 'Indiquez le nom complet de l\'administrateur.';
      if (!LOGIN_RE.test(norm(login))) return 'Identifiant invalide : 3 à 60 caractères (lettres, chiffres, . _ @ + -).';
      if (/^\+?\d[\d\s]{6,}$/.test(login.trim())) return 'L\'identifiant ne peut pas être un numéro de téléphone.';
      const bad = passwordRules(password, login).find(r => !r.ok);
      if (bad) return `Mot de passe : ${bad.text.toLowerCase()}.`;
      if (password !== confirm) return 'Les deux mots de passe ne correspondent pas.';
    }
    if (i >= 2 && i <= 4) {
      const k = MEMBER_KEYS[i - 2];
      const m = team[k];
      if (m.name.trim().length < 3) return `${TEAM_LABEL[k]} : indiquez le nom complet.`;
      const l = norm(m.login);
      if (!LOGIN_RE.test(l)) return `${TEAM_LABEL[k]} : identifiant invalide (3 à 60 caractères : lettres, chiffres, . _ @ + -).`;
      if (loginsOf(k).includes(l)) return `${TEAM_LABEL[k]} : cet identifiant est déjà pris par une autre des quatre personnes.`;
      if (m.email.trim() && !EMAIL_RE.test(m.email.trim())) return `${TEAM_LABEL[k]} : adresse e-mail invalide.`;
      if (k === 'finance' && !m.email.trim()) return `${TEAM_LABEL[k]} : l'e-mail est obligatoire (les demandes de reversement y sont envoyées).`;
      if (k === 'commercial' && m.region.trim().length < 2) return `${TEAM_LABEL[k]} : indiquez sa région (ex. Kinshasa).`;
    }
    return null;
  };

  const goTo = (i: number) => { setLocalError(null); setStep(i); };
  const next = () => {
    const p = problem(step);
    if (p) return setLocalError(p);
    setLocalError(null);
    setReached(r => Math.max(r, step + 1));
    setStep(s => Math.min(LAST, s + 1));
  };
  const submit = () => {
    for (let i = 0; i < LAST; i++) {
      const p = problem(i);
      if (p) { setStep(i); return setLocalError(p); }
    }
    onSubmit({
      setupCode: setupCode.trim(), organizationName: orgName.trim(), name: adminName.trim(), login: norm(login), phone: phone.trim(), password,
      team: Object.fromEntries(MEMBER_KEYS.map(k => [k, { name: team[k].name.trim(), login: norm(team[k].login), email: team[k].email.trim() || undefined, phone: team[k].phone.trim() || undefined, region: k === 'commercial' ? team[k].region.trim() : undefined }])) as SetupPayload['team'],
    });
  };

  // Code refusé par le serveur : retour à la première étape.
  useEffect(() => { if (serverError && /code d'installation/i.test(serverError)) setStep(0); }, [serverError]);
  // À chaque étape : on remonte en haut du panneau et on met le curseur dans le premier champ.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    el.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
  }, [step]);

  const rules = useMemo(() => passwordRules(password, login), [password, login]);
  const cur = STEPS[step];
  const pct = Math.round((step / LAST) * 100);

  // ---------- Éléments d'affichage ----------
  const stepper = (
    <nav aria-label="Étapes de l'installation" className="space-y-2">
      <ol className="flex items-start justify-between gap-1">
        {STEPS.map((s, i) => {
          const here = i === step;
          const done = i < reached && !here; // étape déjà validée
          const open = i <= reached; // étape déjà atteinte : on peut y revenir
          return (
            <li key={s.id} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center" aria-current={here ? 'step' : undefined}>
              <button
                type="button"
                disabled={!open || busy}
                onClick={() => goTo(i)}
                aria-label={`Étape ${i + 1} : ${s.label}${done ? ' (terminée)' : ''}`}
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-black transition-colors ${here ? 'border-rose-700 bg-rose-700 text-white shadow' : done ? 'border-emerald-600 bg-emerald-600 text-white' : open ? 'border-slate-400 bg-white text-slate-700 hover:border-slate-800' : 'border-slate-200 bg-slate-50 text-slate-400'}`}
              >
                {done ? <Check className="h-4 w-4" /> : s.icon}
              </button>
              <span className={`hidden text-[11px] font-bold leading-tight sm:block ${here ? 'text-rose-800' : done ? 'text-emerald-700' : 'text-slate-500'}`}>{s.short}</span>
            </li>
          );
        })}
      </ol>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Avancement de l'installation">
        <div className="h-full rounded-full bg-gradient-to-r from-rose-600 to-sky-600 transition-all duration-300" style={{ width: `${Math.max(6, pct)}%` }} />
      </div>
      <p className="text-center text-[11px] font-bold text-slate-500">Étape {step + 1} sur {STEPS.length} — {cur.label}</p>
    </nav>
  );

  /** Le circuit d'un reversement : on voit où se place la personne que l'on est en train d'ajouter. */
  const chain = (active: TeamKey | 'admin') => {
    const nodes: Array<{ id: TeamKey | 'admin'; label: string }> = [
      { id: 'ceo', label: 'Chef d\'entreprise' }, { id: 'commercial', label: 'Resp. commercial' }, { id: 'admin', label: 'Administrateur' }, { id: 'finance', label: 'Admin financier' },
    ];
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-2.5" aria-label="Circuit de validation d'un reversement">
        <p className="mb-1.5 text-[11px] font-bold text-sky-900">Circuit de validation d'un reversement</p>
        <ol className="flex flex-wrap items-center gap-1 text-[11px] font-bold">
          {nodes.map((n, i) => (
            <React.Fragment key={n.id}>
              <li className={`rounded-full border px-2 py-0.5 ${n.id === active ? 'border-rose-700 bg-rose-700 text-white' : 'border-slate-300 bg-white text-slate-600'}`}>{i + 1}. {n.label}</li>
              {i < nodes.length - 1 && <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden />}
            </React.Fragment>
          ))}
        </ol>
      </div>
    );
  };

  const field = (id: string, label: string, el: React.ReactNode) => <label htmlFor={id} className={labelClass}>{label}{el}</label>;

  const memberStep = (k: TeamKey) => {
    const m = team[k];
    return (
      <div className="space-y-3">
        {chain(k)}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field(`setup-${k}-name`, 'Nom complet', <input id={`setup-${k}-name`} value={m.name} onChange={e => setMember(k, 'name', e.target.value)} className={inputClass} autoComplete="off" />)}
          {field(`setup-${k}-login`, 'Identifiant de connexion', <input id={`setup-${k}-login`} value={m.login} onChange={e => setMember(k, 'login', e.target.value)} className={inputClass} autoComplete="off" autoCapitalize="none" placeholder={k === 'ceo' ? 'ex. dg.kabila' : k === 'commercial' ? 'ex. com.kinshasa' : 'ex. fin.tnb'} />)}
          {field(`setup-${k}-email`, k === 'finance' ? 'E-mail du service financier' : 'E-mail (facultatif)', <input id={`setup-${k}-email`} type="email" value={m.email} onChange={e => setMember(k, 'email', e.target.value)} className={inputClass} autoComplete="off" />)}
          {k === 'commercial'
            ? field(`setup-${k}-region`, 'Région couverte', <input id={`setup-${k}-region`} value={m.region} onChange={e => setMember(k, 'region', e.target.value)} className={inputClass} placeholder="ex. Kinshasa" />)
            : field(`setup-${k}-phone`, 'Téléphone (facultatif)', <input id={`setup-${k}-phone`} inputMode="tel" value={m.phone} onChange={e => setMember(k, 'phone', e.target.value)} className={inputClass} placeholder="+243 …" />)}
        </div>
        <p className="text-[11px] text-slate-500">Un mot de passe provisoire sera généré et affiché à la fin : la personne le remplace à sa première connexion, puis active la double authentification.</p>
      </div>
    );
  };

  const recap = (label: string, goStep: number, lines: Array<[string, string]>) => (
    <div className="rounded-xl border-2 border-slate-200 p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-black text-slate-900">{label}</h3>
        <button type="button" onClick={() => goTo(goStep)} className="rounded-lg border border-slate-300 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:border-slate-800">Modifier</button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        {lines.filter(([, v]) => v).map(([k, v]) => (<React.Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="break-words font-semibold text-slate-900">{v}</dd></React.Fragment>))}
      </dl>
    </div>
  );

  let body: React.ReactNode = null;
  if (step === 0) {
    body = (
      <div className="space-y-3">
        {field('setup-code', 'Code d\'installation', <input id="setup-code" value={setupCode} onChange={e => setSetupCode(e.target.value)} className={`${inputClass} font-mono`} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="SETUP_CODE du serveur" />)}
        {field('setup-org', 'Nom de l\'organisation', <input id="setup-org" value={orgName} onChange={e => setOrgName(e.target.value)} className={inputClass} placeholder="Ex. Ticket Nde Biso SARL" autoComplete="organization" />)}
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">Ce que vous allez créer : <b>1 administrateur</b> et <b>3 membres de l'équipe de validation</b> (chef d'entreprise, responsable commercial, admin financier) — quatre personnes distinctes.</p>
      </div>
    );
  } else if (step === 1) {
    body = (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {field('setup-name', 'Nom complet', <input id="setup-name" value={adminName} onChange={e => setAdminName(e.target.value)} className={inputClass} autoComplete="name" />)}
          {field('setup-login', 'Identifiant de connexion', <input id="setup-login" value={login} onChange={e => setLogin(e.target.value)} className={inputClass} autoComplete="username" autoCapitalize="none" placeholder="ex. admin" />)}
          {field('setup-phone', 'Téléphone (facultatif)', <input id="setup-phone" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} className={inputClass} placeholder="+243 …" autoComplete="tel" />)}
          <span className="hidden sm:block" />
          {field('setup-password', 'Mot de passe', (
            <span className="relative block">
              <input id="setup-password" type={showPwd ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} className={`${inputClass} pr-10`} autoComplete="new-password" />
              <button type="button" onClick={() => setShowPwd(v => !v)} aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-900">{showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </span>
          ))}
          {field('setup-confirm', 'Confirmer le mot de passe', <input id="setup-confirm" type={showPwd ? 'text' : 'password'} value={confirm} onChange={e => setConfirm(e.target.value)} className={inputClass} autoComplete="new-password" />)}
        </div>
        <ul className="grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-3" aria-label="Règles du mot de passe">
          {rules.map(r => (
            <li key={r.text} className={`flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold ${password ? (r.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800') : 'bg-slate-50 text-slate-500'}`}>
              <Check className={`h-3 w-3 shrink-0 ${password && r.ok ? 'opacity-100' : 'opacity-30'}`} /> {r.text}
            </li>
          ))}
        </ul>
        {chain('admin')}
      </div>
    );
  } else if (step >= 2 && step <= 4) {
    body = memberStep(MEMBER_KEYS[step - 2]);
  } else {
    body = (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {recap('Démarrage', 0, [['Organisation', orgName.trim()], ['Code', '••••••••']])}
          {recap('Administrateur', 1, [['Nom', adminName.trim()], ['Identifiant', norm(login)], ['Téléphone', phone.trim()], ['Mot de passe', '•'.repeat(Math.min(12, password.length))]])}
          {MEMBER_KEYS.map((k, i) => (
            <React.Fragment key={k}>
              {recap(TEAM_LABEL[k], 2 + i, [['Nom', team[k].name.trim()], ['Identifiant', norm(team[k].login)], ['E-mail', team[k].email.trim()], ...(k === 'commercial' ? [['Région', team[k].region.trim()] as [string, string]] : [['Téléphone', team[k].phone.trim()] as [string, string]])])}
            </React.Fragment>
          ))}
        </div>
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Après la création, notez les trois mots de passe provisoires : ils ne seront plus affichés.</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={e => { e.preventDefault(); if (busy) return; if (step === LAST) submit(); else next(); }}
    >
      {stepper}
      <section ref={panel} className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="setup-step-title">
        <div>
          <h2 id="setup-step-title" className="text-base font-black text-slate-950">{cur.title}</h2>
          <p className="text-xs text-slate-500">{cur.hint}</p>
        </div>
        {body}
        {localError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{localError}</p>}
      </section>
      <div className="flex items-center justify-between gap-3">
        <button type="button" disabled={step === 0 || busy} onClick={() => goTo(step - 1)} className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:border-slate-800 disabled:invisible">
          <ArrowRight className="h-4 w-4 rotate-180" /> Retour
        </button>
        {step < LAST ? (
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-900">
            Continuer <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl border-2 border-rose-700 bg-rose-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-60">
            <ShieldCheck className="h-4 w-4 shrink-0" /> {busy ? 'Création…' : (<><span className="sm:hidden">Créer</span><span className="hidden sm:inline">Créer l'administrateur et l'équipe</span></>)}
          </button>
        )}
      </div>
    </form>
  );
};
