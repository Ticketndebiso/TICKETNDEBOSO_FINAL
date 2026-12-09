// src/components/SupportChat.tsx — chat en direct avec le support Ticket Nde Biso (page « Nous contacter »).
// Le visiteur n'a pas de compte : le serveur lui remet un jeton secret, gardé dans ce navigateur (localStorage) pour
// retrouver sa conversation à son retour. Les réponses sont relevées toutes les 4 s tant que l'onglet est visible.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Loader2, RotateCcw, Send } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { getCaptchaProof } from '../lib/captcha';

interface ChatMsg { n: number; from: 'visitor' | 'admin' | 'system'; at: string; text: string; by?: string }
/** État de la conversation vu du client : en attente d'un conseiller, ou prénom de son conseiller. */
interface Presence { waiting: boolean; handler?: string; online: number }
interface Saved { id: string; token: string; name: string }
const KEY = 'tnb-support-chat';
const POLL_MS = 4000;
const MAX = 1000;

const load = (): Saved | null => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.id && v.token ? v : null; } catch { return null; }
};
const save = (v: Saved | null) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* stockage indisponible : la conversation vit tant que la page reste ouverte */ } };
const hour = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const SupportChat: React.FC<{ hours?: string }> = ({ hours }) => {
  const [chat, setChat] = useState<Saved | null>(() => load());
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', email: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [presence, setPresence] = useState<Presence | null>(null);
  const sinceRef = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);
  const input = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';

  const merge = useCallback((incoming: ChatMsg[]) => {
    if (!incoming.length) return;
    setMsgs(old => {
      const seen = new Set(old.map(m => m.n));
      const add = incoming.filter(m => !seen.has(m.n));
      return add.length ? [...old, ...add].sort((a, b) => a.n - b.n) : old;
    });
    sinceRef.current = Math.max(sinceRef.current, ...incoming.map(m => m.n + 1));
  }, []);

  const reset = useCallback(() => { save(null); setChat(null); setMsgs([]); sinceRef.current = 0; setError(null); setText(''); }, []);

  // Relevé des réponses du support.
  useEffect(() => {
    if (!chat) return;
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await api<{ messages: ChatMsg[] } & Presence>('POST', `/api/public/chat/${chat.id}/poll`, { token: chat.token, since: sinceRef.current });
        if (stop) return;
        setOffline(false); merge(r.messages); setPresence({ waiting: r.waiting, handler: r.handler, online: r.online });
      } catch (e) {
        if (stop) return;
        if (e instanceof ApiError && e.status === 404) { reset(); setError('Cette conversation a expiré : démarrez-en une nouvelle.'); }
        else if (e instanceof ApiError && e.status === 429) { /* trop de relevés : on réessaie au prochain tour */ }
        else setOffline(true);
      }
    };
    void tick();
    const t = setInterval(tick, POLL_MS);
    const onVisible = () => { if (!document.hidden) void tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [chat, merge, reset]);

  // Fait défiler la conversation (dans son cadre seulement, pas toute la page).
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length]);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await api<{ id: string; token: string; chat: { messages: ChatMsg[] } & Presence }>('POST', '/api/public/chat', { name: form.name, phone: form.phone, email: form.email, website: form.website, text, captcha: await getCaptchaProof() });
      if (!r.id) { setText(''); return; } // champ piège : rien n'a été ouvert
      const saved = { id: r.id, token: r.token, name: form.name };
      save(saved); sinceRef.current = 0; setMsgs([]); setChat(saved); merge(r.chat.messages); setPresence({ waiting: r.chat.waiting, handler: r.chat.handler, online: r.chat.online }); setText('');
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Serveur injoignable.'); }
    finally { setBusy(false); }
  };

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chat || !text.trim() || busy) return;
    setBusy(true); setError(null);
    try {
      await api('POST', `/api/public/chat/${chat.id}/send`, { token: chat.token, text });
      setText('');
      const r = await api<{ messages: ChatMsg[] }>('POST', `/api/public/chat/${chat.id}/poll`, { token: chat.token, since: sinceRef.current });
      merge(r.messages);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) { reset(); setError('Cette conversation a expiré : démarrez-en une nouvelle.'); }
      else setError(err instanceof ApiError ? err.message : 'Serveur injoignable.');
    } finally { setBusy(false); }
  };

  const lastReal = [...msgs].reverse().find(m => m.from !== 'system');
  const lastFromSupport = !!lastReal && lastReal.from === 'admin';

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Headphones className="h-4 w-4" /></span>
        <div>
          <p className="text-sm font-black text-slate-950">Chat en direct avec le support TNB</p>
          <p className="text-xs text-slate-600">{hours ? `Réponse en direct : ${hours}. En dehors, laissez votre message : nous vous répondons dès l'ouverture.` : 'Posez votre question : le support vous répond ici même, dès qu\'il est disponible.'}</p>
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}

      {!chat ? (
        <form onSubmit={start} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">Votre nom<input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={input} /></label>
            <label className="block text-xs font-bold text-slate-700">Téléphone ou e-mail <span className="font-normal text-slate-500">(facultatif)</span>
              <input autoComplete="tel" maxLength={120} value={form.phone || form.email} onChange={e => { const v = e.target.value; setForm(f => (v.includes('@') ? { ...f, email: v, phone: '' } : { ...f, phone: v, email: '' })); }} className={input} placeholder="Pour vous recontacter si besoin" />
            </label>
          </div>
          <label className="block text-xs font-bold text-slate-700">Votre question
            <textarea required rows={4} maxLength={MAX} value={text} onChange={e => setText(e.target.value)} className={input} placeholder="Ex. : j'ai payé mais je n'ai pas reçu mon billet." />
          </label>
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={e => setForm(f => ({ ...f, website: e.target.value }))} className="hidden" />
          <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-emerald-700 bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {busy ? 'Ouverture…' : 'Démarrer la conversation'}
          </button>
          <p className="text-[11px] text-slate-500">N'envoyez jamais de mot de passe ni de code de paiement : le support ne vous les demandera jamais.</p>
        </form>
      ) : (
        <div className="space-y-3">
          <div ref={logRef} role="log" aria-live="polite" aria-label="Conversation avec le support" className="h-72 space-y-2 overflow-y-auto rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 sm:h-80">
            {msgs.map(m => m.from === 'system' ? (
              <p key={m.n} className="text-center text-[11px] italic text-slate-500">{m.text}</p>
            ) : (
              <div key={m.n} className={`flex ${m.from === 'visitor' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.from === 'visitor' ? 'rounded-br-sm bg-slate-900 text-white' : 'rounded-bl-sm border-2 border-emerald-200 bg-white text-slate-900'}`}>
                  {m.from === 'admin' && <p className="text-[11px] font-black text-emerald-700">{m.by && m.by !== 'Support' ? `${m.by} · Support Client TNB` : 'Support Client TNB'}</p>}
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <p className={`mt-0.5 text-right text-[10px] ${m.from === 'visitor' ? 'text-slate-300' : 'text-slate-500'}`}>{hour(m.at)}</p>
                </div>
              </div>
            ))}
            {!msgs.length && <p className="py-6 text-center text-xs text-slate-500"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Chargement de la conversation…</p>}
            {msgs.length > 0 && !lastFromSupport && <p className="text-center text-[11px] text-slate-500">{presence?.waiting ? 'Votre message est dans la file : un conseiller va le prendre en charge.' : 'Le support a bien reçu votre message ; la réponse s\'affichera ici.'}</p>}
          </div>
          {presence && (
            <p role="status" className={`rounded-xl border px-3 py-1.5 text-center text-[11px] font-semibold ${presence.waiting ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>
              {presence.waiting
                ? (presence.online > 0 ? `${presence.online} conseiller(s) en ligne : l'un d'eux va prendre votre discussion.` : 'Aucun conseiller en ligne pour le moment : laissez votre message, nous vous répondons dès que possible.')
                : `Vous discutez avec ${presence.handler || 'un conseiller'} (Support Client TNB). Seul ce conseiller voit votre discussion.`}
            </p>
          )}
          {offline && <p role="status" className="text-center text-[11px] font-semibold text-amber-800">Connexion perdue : nouvel essai automatique…</p>}
          <form onSubmit={send} className="flex items-end gap-2">
            <label className="sr-only" htmlFor="chat-input">Votre message</label>
            <textarea id="chat-input" rows={2} maxLength={MAX} value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
              className={`${input} resize-none`} placeholder="Écrivez votre message (Entrée pour envoyer)" />
            <button disabled={busy || !text.trim()} aria-label="Envoyer" className="inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-emerald-700 bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"><Send className="h-4 w-4" /></button>
          </form>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 underline"><RotateCcw className="h-3 w-3" /> Terminer et démarrer une autre conversation</button>
        </div>
      )}
    </div>
  );
};
