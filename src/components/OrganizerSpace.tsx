// src/components/OrganizerSpace.tsx — espace de l'organisateur :
// 1. écran d'accueil obligatoire : lire et accepter le contrat de billetterie et l'accord de partenariat,
//    puis renseigner ses coordonnées de transfert (reversements) ;
// 2. sur son tableau de bord : statut du compte (validé par l'administrateur), coordonnées, documents.
import React, { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Clock, FileText, Handshake, Loader2, LogOut, Pin, ShieldAlert, Wallet, X } from 'lucide-react';
import { api, ApiError, payoutLabel, type PayoutInfo, type Plan, type ServerUser } from '../lib/api';
import { DEFAULT_PLANS } from './PublicSite';
import { loadDocuments, type OrganizerDocuments } from '../content/documents';
import { MarkdownView } from './MarkdownView';

const OPERATORS = ['M-Pesa', 'Orange Money', 'Airtel Money', 'Afrimoney'];
const input = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** Coordonnées de transfert (Mobile Money ou banque). */
export const PayoutForm: React.FC<{ current?: PayoutInfo; onSaved: (u: ServerUser) => void; onCancel?: () => void }> = ({ current, onSaved, onCancel }) => {
  const [f, setF] = useState({
    method: current?.method || 'mobile', operator: current?.operator || OPERATORS[0], bankName: current?.bankName || '',
    accountNumber: current?.method === 'mobile' && current.accountNumber ? `0${current.accountNumber.slice(3)}` : current?.accountNumber || '',
    accountName: current?.accountName || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(x => ({ ...x, [k]: e.target.value }));
  return (
    <form className="space-y-3" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError(null);
      try { onSaved((await api<{ user: ServerUser }>('PUT', '/api/organizer/payout', f)).user); }
      catch (err) { setError(err instanceof ApiError ? err.message : 'Erreur inattendue.'); }
      finally { setBusy(false); }
    }}>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold" role="radiogroup" aria-label="Type de compte">
        {([['mobile', 'Mobile Money'], ['bank', 'Compte bancaire']] as const).map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={f.method === id} onClick={() => setF(x => ({ ...x, method: id }))} className={`rounded-lg py-1.5 ${f.method === id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500'}`}>{label}</button>
        ))}
      </div>
      {f.method === 'mobile' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">Opérateur
            <select value={f.operator} onChange={set('operator')} className={input}>{OPERATORS.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <label className="block text-xs font-bold text-slate-700">Numéro Mobile Money
            <input required inputMode="tel" value={f.accountNumber} onChange={set('accountNumber')} className={`${input} font-mono`} placeholder="0812345678" />
          </label>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">Banque
            <input required value={f.bankName} onChange={set('bankName')} className={input} placeholder="Ex. Rawbank" />
          </label>
          <label className="block text-xs font-bold text-slate-700">Numéro de compte / IBAN
            <input required value={f.accountNumber} onChange={set('accountNumber')} className={`${input} font-mono`} />
          </label>
        </div>
      )}
      <label className="block text-xs font-bold text-slate-700">Nom du titulaire du compte
        <input required value={f.accountName} onChange={set('accountName')} className={input} placeholder="Exactement comme chez l'opérateur ou la banque" />
      </label>
      <p className="text-[11px] text-slate-500">Vos reversements partent uniquement vers ces coordonnées. Toute modification est revérifiée par l'Admin financier avant le prochain reversement{current ? ' et vous demande de confirmer votre identité' : ''}.</p>
      {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
      <div className="flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="flex-1 rounded-xl border-2 border-slate-300 py-2 text-sm font-bold text-slate-700">Annuler</button>}
        <button disabled={busy} className="flex-1 rounded-xl border-2 border-slate-900 bg-slate-900 py-2 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Enregistrement…' : 'Enregistrer mes coordonnées'}</button>
      </div>
    </form>
  );
};

/** Écran d'accueil obligatoire : contrat + partenariat, puis coordonnées de transfert. */
export const OrganizerOnboarding: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; onLogout: () => void }> = ({ user, onUserChange, onLogout }) => {
  const [docs, setDocs] = useState<OrganizerDocuments | null>(null);
  const [tab, setTab] = useState<'contract' | 'partnership'>('contract');
  const [read, setRead] = useState({ contract: false, partnership: false });
  const [accept, setAccept] = useState({ contract: false, partnership: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { loadDocuments().then(setDocs).catch(e => setError(e instanceof ApiError ? e.message : 'Serveur injoignable.')); }, []);
  const step = user.onboarding?.documentsAccepted ? 2 : 1;
  // Document assez court pour tenir sans défilement : considéré comme lu.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) { el.scrollTop = 0; if (el.scrollHeight <= el.clientHeight + 40) setRead(r => ({ ...r, [tab]: true })); }
  }, [tab, docs]);

  return (
    <div className="min-h-screen bg-sky-50 p-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700">Bienvenue, {user.name}</p>
            <h1 className="text-xl font-black text-slate-950">Activez votre espace organisateur</h1>
          </div>
          <button type="button" onClick={onLogout} className="flex items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"><LogOut className="h-3.5 w-3.5" /> Se déconnecter</button>
        </header>
        <ol className="grid grid-cols-2 gap-2 text-xs font-bold">
          {['1. Contrat et partenariat', '2. Coordonnées de transfert'].map((t, i) => (
            <li key={t} className={`rounded-xl border-2 px-3 py-2 ${step === i + 1 ? 'border-slate-900 bg-slate-900 text-white' : step > i + 1 ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-500'}`}>{step > i + 1 ? '✓ ' : ''}{t}</li>
          ))}
        </ol>

        {step === 1 ? (
          <section className="space-y-3 rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-700">Avant toute autre chose, lisez entièrement nos deux documents (ils resteront ensuite épinglés sur votre écran d'accueil, et ne sont accessibles qu'aux organisateurs). Ils fixent nos engagements réciproques : commission selon la formule, encaissements, reversements, remboursements, données des participants.</p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'contract'} onClick={() => setTab('contract')} className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 ${tab === 'contract' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500'}`}><FileText className="h-4 w-4" /> Contrat {read.contract && '✓'}</button>
              <button type="button" role="tab" aria-selected={tab === 'partnership'} onClick={() => setTab('partnership')} className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 ${tab === 'partnership' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500'}`}><Handshake className="h-4 w-4" /> Partenariat {read.partnership && '✓'}</button>
            </div>
            {!docs && !error && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement des documents…</p>}
            {docs && (
              <div
                ref={box}
                tabIndex={0}
                aria-label={tab === 'contract' ? 'Contrat de billetterie' : 'Accord de partenariat'}
                className="max-h-[55vh] overflow-y-auto rounded-2xl border-2 border-slate-200 p-4"
                onScroll={e => {
                  const el = e.currentTarget;
                  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) setRead(r => ({ ...r, [tab]: true }));
                }}
              >
                <MarkdownView source={tab === 'contract' ? docs.contract : docs.partnership} />
              </div>
            )}
            {docs && !(read.contract && read.partnership) && <p className="text-[11px] font-semibold text-amber-800">Faites défiler chaque document jusqu'au bout pour pouvoir l'accepter.</p>}
            <label className={`flex items-start gap-2 text-sm ${read.contract ? 'text-slate-800' : 'text-slate-400'}`}>
              <input type="checkbox" disabled={!read.contract} checked={accept.contract} onChange={e => setAccept(a => ({ ...a, contract: e.target.checked }))} className="mt-1" />
              <span>J'ai lu et j'accepte le <strong>contrat de prestation de billetterie</strong>.</span>
            </label>
            <label className={`flex items-start gap-2 text-sm ${read.partnership ? 'text-slate-800' : 'text-slate-400'}`}>
              <input type="checkbox" disabled={!read.partnership} checked={accept.partnership} onChange={e => setAccept(a => ({ ...a, partnership: e.target.checked }))} className="mt-1" />
              <span>J'ai lu et j'accepte l'<strong>accord de partenariat</strong>.</span>
            </label>
            {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
            <button
              type="button" disabled={busy || !docs || !accept.contract || !accept.partnership}
              onClick={async () => {
                setBusy(true); setError(null);
                try { onUserChange((await api<{ user: ServerUser }>('POST', '/api/organizer/documents', { version: docs!.version, contract: true, partnership: true })).user); }
                catch (e) { setError(e instanceof ApiError ? e.message : 'Erreur inattendue.'); if (e instanceof ApiError && e.status === 409) loadDocuments().then(setDocs).catch(() => {}); }
                finally { setBusy(false); }
              }}
              className="w-full rounded-xl border-2 border-rose-700 bg-rose-700 py-2.5 text-sm font-bold text-white disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
            >
              {busy ? 'Enregistrement…' : 'J\'accepte et je continue'}
            </button>
            <p className="text-[11px] text-slate-500">Votre acceptation (date, version des documents) est enregistrée et visible par l'administrateur.</p>
          </section>
        ) : (
          <section className="space-y-3 rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-black text-slate-950"><Wallet className="h-5 w-5 text-rose-700" /> Où vous verser l'argent de vos ventes ?</h2>
            <p className="text-sm text-slate-700">Les sommes encaissées en ligne pour vos événements vous sont reversées sur demande (contrat, article 7). Indiquez le compte Mobile Money ou bancaire qui les recevra.</p>
            <PayoutForm current={user.payoutInfo} onSaved={onUserChange} />
          </section>
        )}
      </div>
    </div>
  );
};

/**
 * Documents épinglés en tête de l'écran d'accueil de l'organisateur : contrat de billetterie et accord de
 * partenariat, toujours à portée de main (lecture dans la page). Ils ne sont visibles nulle part ailleurs :
 * ni sur le site public, ni dans le code de l'application (le serveur les remet aux seuls organisateurs).
 */
export const PinnedDocuments: React.FC<{ user: ServerUser }> = ({ user }) => {
  const [docs, setDocs] = useState<OrganizerDocuments | null>(null);
  const [open, setOpen] = useState<null | 'contract' | 'partnership'>(null);
  const [error, setError] = useState<string | null>(null);
  const show = (which: 'contract' | 'partnership') => {
    setOpen(o => (o === which ? null : which));
    if (!docs) loadDocuments().then(setDocs).catch(e => setError(e instanceof ApiError ? e.message : 'Serveur injoignable.'));
  };
  const accepted = user.contractVersion
    ? `Lu et accepté le ${fmt(user.contractAcceptedAt)} (version ${user.contractVersion})`
    : 'Contrat signé avec l\'administration';
  const tile = (which: 'contract' | 'partnership', title: string, icon: React.ReactNode) => (
    <button type="button" onClick={() => show(which)} aria-expanded={open === which}
      className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition ${open === which ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900 hover:border-slate-800'}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${open === which ? 'bg-white/15' : 'bg-rose-50 text-rose-700'}`}>{icon}</span>
      <span>
        <span className="block text-sm font-black">{title}</span>
        <span className={`block text-xs ${open === which ? 'text-slate-300' : 'text-emerald-700'}`}>{accepted}</span>
        <span className={`block text-xs font-bold ${open === which ? 'text-rose-200' : 'text-rose-800'}`}>{open === which ? 'Fermer' : 'Ouvrir et relire'}</span>
      </span>
    </button>
  );
  return (
    <section aria-labelledby="docs-epingles" className="space-y-3 rounded-2xl border-2 border-slate-900 bg-slate-50 p-4">
      <h2 id="docs-epingles" className="flex items-center gap-2 text-sm font-black text-slate-950"><Pin className="h-4 w-4 text-rose-700" /> Documents épinglés</h2>
      <p className="text-xs text-slate-600">Vos engagements avec Ticket Nde Biso. Ils restent ici, à votre disposition. Ces documents vous sont personnels : ne les diffusez pas.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {tile('contract', 'Contrat de billetterie', <FileText className="h-5 w-5" />)}
        {tile('partnership', 'Accord de partenariat', <Handshake className="h-5 w-5" />)}
      </div>
      {open && (
        <div className="relative rounded-xl border-2 border-slate-200 bg-white">
          <button type="button" onClick={() => setOpen(null)} aria-label="Fermer le document" className="absolute right-2 top-2 rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          <div className="max-h-[60vh] overflow-y-auto p-4 pr-10" tabIndex={0} aria-label={open === 'contract' ? 'Contrat de billetterie' : 'Accord de partenariat'}>
            {error ? <p role="alert" className="text-sm font-semibold text-rose-800">{error}</p>
              : !docs ? <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>
                : <MarkdownView source={open === 'contract' ? docs.contract : docs.partnership} />}
          </div>
        </div>
      )}
    </section>
  );
};

/** Sur le tableau de bord de l'organisateur : documents épinglés, statut du compte, coordonnées de transfert. */
export const OrganizerAccountPanel: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; plans?: Plan[] }> = ({ user, onUserChange, plans = [] }) => {
  const list = plans.length ? plans : DEFAULT_PLANS;
  const requested = list.find(p => p.id === user.requestedPlan);
  const assigned = list.find(p => p.id === user.plan);
  const [editing, setEditing] = useState(false);
  const status = user.organizerStatus || 'approved';
  const banner = status === 'pending'
    ? { cls: 'border-amber-300 bg-amber-50 text-amber-950', icon: <Clock className="h-5 w-5" />, title: 'Compte en attente de validation', text: 'Notre équipe vérifie votre inscription. Vous pouvez déjà préparer vos événements : ils seront publiés automatiquement dès la validation de votre compte, avec la formule (commission) que l\'administrateur vous attribuera selon votre type d\'événements.' }
    : status === 'suspended'
      ? { cls: 'border-rose-300 bg-rose-50 text-rose-950', icon: <ShieldAlert className="h-5 w-5" />, title: 'Compte suspendu', text: `${user.organizerReason ? `Motif : ${user.organizerReason}. ` : ''}Vos événements ne sont plus en vente. Contactez l\'administrateur.` }
      : null;
  return (
    <div className="space-y-3">
      <PinnedDocuments user={user} />
      {banner && (
        <div className={`flex items-start gap-3 rounded-2xl border-2 p-4 ${banner.cls}`}>
          {banner.icon}
          <div><p className="font-black">{banner.title}</p><p className="text-sm">{banner.text}</p></div>
        </div>
      )}
      <section className="space-y-1 rounded-2xl border-2 border-sky-200 bg-white p-4 text-sm">
        <h2 className="text-sm font-black text-slate-950">Votre formule</h2>
        <p className="text-slate-700">Type d'événements déclaré : <strong>{requested?.name || 'non précisé'}</strong></p>
        <p className="text-slate-700">Commission : {assigned
          ? <><strong>{assigned.name}</strong> — <span className="font-mono font-black text-rose-800">{assigned.percent.toLocaleString('fr-FR')} %</span></>
          : status === 'pending' ? <strong>fixée par l'administrateur à la validation de votre compte</strong> : <strong>commission par défaut de la plateforme</strong>}</p>
        <p className="text-xs text-slate-500">La formule est attribuée par l'administrateur ; vous publiez vos événements vous-même une fois votre compte validé.</p>
      </section>
      <section className="space-y-2 rounded-2xl border-2 border-sky-200 bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-950"><Wallet className="h-4 w-4 text-rose-700" /> Coordonnées de transfert</h2>
        {editing ? (
          <PayoutForm current={user.payoutInfo} onSaved={u => { onUserChange(u); setEditing(false); }} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <p className="font-mono text-sm text-slate-800">{payoutLabel(user.payoutInfo) || 'Pas encore renseignées.'}</p>
            {!user.payoutInfo ? <p className="text-xs text-slate-500">Une fois renseignées et vérifiées par l'Admin financier, vos reversements partiront uniquement vers ces coordonnées.</p> : user.payoutInfo.verifiedAt
              ? <p className="flex items-center gap-1 text-xs font-bold text-emerald-700"><BadgeCheck className="h-4 w-4" /> Vérifiées par l'Admin financier le {fmt(user.payoutInfo.verifiedAt)}</p>
              : <p className="flex items-center gap-1 text-xs font-bold text-amber-800"><Clock className="h-4 w-4" /> En attente de vérification : reversements possibles après vérification.</p>}
            <button type="button" onClick={() => setEditing(true)} className="rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-slate-800">{user.payoutInfo ? 'Modifier' : 'Renseigner'}</button>
          </>
        )}
      </section>
    </div>
  );
};
