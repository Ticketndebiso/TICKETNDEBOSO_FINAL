// src/components/SupportDesk.tsx — écran « Discussions » du Support Client TNB (et de l'administrateur) : chat en direct avec les visiteurs.
// File d'attente commune ; « Je prends la main » ; la discussion prise n'est plus lisible que de son conseiller et du visiteur ;
// historique, export (JSON, CSV, Excel) et import. Relevé toutes les 4 secondes tant que l'écran est visible.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Headphones, Lock, Mail, MessageCircle, Phone, Search, Send, Upload, UserCheck, Volume2, VolumeX } from 'lucide-react';
import { api, ApiError, ensureConfirmed, op, waNumber } from '../lib/api';

interface ChatMessage { n: number; from: 'visitor' | 'admin' | 'system'; at: string; text: string; by?: string }
interface Chat {
  id: string; at: string; name: string; email?: string; phone?: string; status: 'open' | 'closed'; unreadAdmin: number; lastAt: string; lastFrom: string;
  total: number; handlerName?: string; takenAt?: string; mine: boolean; queue: boolean; imported?: boolean; messages: ChatMessage[];
}
interface Brief { id: string; at: string; name: string; status: 'open' | 'closed'; lastAt: string; total: number; handlerName?: string }
type View = 'queue' | 'mine' | 'history' | 'others';

const btn = 'inline-flex items-center justify-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold disabled:opacity-50';
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const SOUND_KEY = 'tnb.support.son';

/** Petit « ding » (sans fichier audio) quand un nouveau message arrive dans la file. */
function ding(ctxRef: React.MutableRefObject<AudioContext | null>) {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (ctxRef.current ||= new AC());
    void ctx.resume?.();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(880, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4);
  } catch { /* son facultatif : jamais bloquant */ }
}

export const SupportDesk: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [others, setOthers] = useState<Brief[]>([]);
  const [online, setOnline] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>('queue');
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } });
  const logRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const seenQueue = useRef<Set<string> | null>(null);
  const baseTitle = useRef(typeof document !== 'undefined' ? document.title : '');

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    try {
      const r = await api<{ chats: Chat[]; others?: Brief[]; online: number }>('GET', '/api/chats');
      setChats(r.chats); setOthers(r.others || []); setOnline(r.online || 0); setError(null);
      // Nouveau message dans la file : son + titre de l'onglet du navigateur.
      const queue = r.chats.filter(c => c.queue && c.status === 'open').map(c => c.id);
      if (seenQueue.current && queue.some(id => !seenQueue.current!.has(id)) && sound) ding(audio);
      seenQueue.current = new Set(queue);
      document.title = queue.length ? `(${queue.length}) ${baseTitle.current}` : baseTitle.current;
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Serveur injoignable.'); }
    finally { setLoaded(true); }
  }, [sound]);
  useEffect(() => {
    void refresh();
    const t = setInterval(refresh, 4000);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); document.title = baseTitle.current; };
  }, [refresh]);

  const queue = useMemo(() => chats.filter(c => c.queue && c.status === 'open'), [chats]);
  const mine = useMemo(() => chats.filter(c => c.mine && c.status === 'open'), [chats]);
  const history = useMemo(() => {
    const q = query.trim().toLowerCase();
    const closed = chats.filter(c => c.mine && c.status === 'closed');
    return q ? closed.filter(c => [c.name, c.email, c.phone, ...c.messages.map(m => m.text)].some(v => String(v || '').toLowerCase().includes(q))) : closed;
  }, [chats, query]);
  const list: Chat[] = view === 'queue' ? queue : view === 'mine' ? mine : view === 'history' ? history : [];
  const current = chats.find(c => c.id === openId) || null;
  const currentOther = view === 'others' ? others.find(o => o.id === openId) || null : null;
  const unreadMine = mine.filter(c => c.unreadAdmin > 0).length;

  // Ouvrir une de mes discussions la marque comme lue ; un message reçu pendant qu'elle est ouverte aussi.
  useEffect(() => {
    if (current && current.mine && current.unreadAdmin > 0) { op('PATCH', `/api/chats/${current.id}`, { read: true }).then(refresh).catch(() => { /* réessayé au prochain relevé */ }); }
  }, [current?.id, current?.unreadAdmin, current?.mine, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [current?.id, current?.total]);

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key); setError(null); setInfo(null);
    try { await fn(); if (ok) setInfo(ok); await refresh(); }
    catch (e) { const m = e instanceof ApiError || e instanceof Error ? e.message : 'Erreur.'; await refresh(); setError(m); } // le message reste affiché après l'actualisation de la liste
    finally { setBusy(null); }
  };
  const take = (c: Chat) => run(`take-${c.id}`, async () => { await op('POST', `/api/chats/${c.id}/take`, {}); setView('mine'); setOpenId(c.id); }, 'Vous avez pris la main : seuls vous et le client voyez cette discussion.');
  const release = (id: string) => run(`rel-${id}`, async () => { await op('POST', `/api/chats/${id}/release`, {}); setOpenId(null); }, 'Discussion remise dans la file.');
  const setClosed = (c: Chat, closed: boolean) => run(`close-${c.id}`, async () => { await op('PATCH', `/api/chats/${c.id}`, { closed }); if (closed) { setView('history'); } else setView('mine'); }, closed ? 'Discussion close : elle reste dans votre historique.' : 'Discussion rouverte.');
  const reply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!current || !text.trim()) return;
    const t = text;
    await run(`chat-${current.id}`, async () => { await op('POST', `/api/chats/${current.id}/reply`, { text: t }); setText(''); });
  };
  const toggleSound = () => { const on = !sound; setSound(on); try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* stockage refusé */ } if (on) ding(audio); };

  const download = (format: 'json' | 'csv' | 'xlsx') => run(`export-${format}`, async () => {
    await ensureConfirmed();
    const res = await fetch(`/api/chats/export?format=${format}`, { headers: { 'X-Requested-With': 'kolapass' }, credentials: 'same-origin' });
    if (!res.ok) { let m = `Export impossible (${res.status}).`; try { m = (await res.json()).error || m; } catch { /* corps non JSON */ } throw new Error(m); }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `discussions-support.${format}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'Export téléchargé : il contient vos discussions seulement.');
  const importFile = (f: File | undefined) => {
    if (!f) return;
    void run('import', async () => {
      if (f.size > 5 * 1024 * 1024) throw new Error('Fichier trop gros (5 Mo au plus).');
      let data: unknown;
      try { data = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier n\'est pas un export JSON du Support Client TNB.'); }
      await ensureConfirmed();
      const r = await api<{ added: number; skipped: number; invalid: number; messages: number }>('POST', '/api/chats/import', data);
      setInfo(`${r.added} discussion(s) importée(s) (${r.messages} message(s)) — ${r.skipped} déjà présente(s), ${r.invalid} ignorée(s). Elles sont dans votre historique.`);
      if (r.added) setView('history');
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const tabBtn = (v: View, label: string, n?: number) => (
    <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { setView(v); setOpenId(null); }}
      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold ${view === v ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'}`}>
      {label}{n ? <span className={`ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full px-1.5 text-[10px] font-black ${view === v ? 'bg-amber-400 text-slate-950' : 'bg-amber-300 text-slate-950'}`}>{n}</span> : null}
    </button>
  );

  return (
    <section className="space-y-3" aria-label="Discussions avec les clients">
      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-xs">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-950"><Headphones className="h-5 w-5 text-sky-700" /> {isAdmin ? 'Chat en direct' : 'Support Client TNB — Discussions'}</h2>
          <p className="mt-1 max-w-2xl text-xs text-slate-600">
            Les nouveaux messages arrivent dans la <strong>file</strong>, visible de tout le Support. Le premier qui clique sur <strong>« Je prends la main »</strong> devient le conseiller :
            la discussion n'est alors lisible que par lui et par le client{isAdmin ? ' (vous en voyez seulement l\'existence)' : ''}.
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Mise à jour automatique toutes les 4 secondes · {online} conseiller(s) en ligne.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={toggleSound} aria-pressed={sound} className={`${btn} border-slate-300 bg-white text-slate-700`} title="Son à l'arrivée d'un nouveau message">
            {sound ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />} Son {sound ? 'activé' : 'coupé'}
          </button>
          <details className="relative">
            <summary className={`${btn} cursor-pointer list-none border-slate-800 bg-slate-800 text-white`}><Download className="h-3.5 w-3.5" /> Exporter</summary>
            <div className="absolute right-0 z-20 mt-1 w-56 space-y-1 rounded-xl border-2 border-slate-300 bg-white p-2 shadow-lg">
              <p className="px-1 text-[11px] text-slate-500">Vos discussions seulement ({chats.filter(c => c.mine).length}).</p>
              <button type="button" disabled={!!busy} onClick={() => void download('json')} className={`${btn} w-full justify-start border-slate-300 bg-white text-slate-800`}>JSON — pour réimporter</button>
              <button type="button" disabled={!!busy} onClick={() => void download('csv')} className={`${btn} w-full justify-start border-slate-300 bg-white text-slate-800`}>CSV — pour lire (Excel)</button>
              <button type="button" disabled={!!busy} onClick={() => void download('xlsx')} className={`${btn} w-full justify-start border-slate-300 bg-white text-slate-800`}>Excel (.xlsx)</button>
            </div>
          </details>
          <label className={`${btn} cursor-pointer border-emerald-700 bg-white text-emerald-800 ${busy ? 'pointer-events-none opacity-50' : ''}`}>
            <Upload className="h-3.5 w-3.5" /> Importer
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={e => importFile(e.target.files?.[0])} />
          </label>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
      {info && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">{info}</p>}

      <div role="tablist" aria-label="Discussions" className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {tabBtn('queue', 'File d\'attente', queue.length)}
        {tabBtn('mine', 'Mes discussions', unreadMine || undefined)}
        {tabBtn('history', 'Historique')}
        {isAdmin && tabBtn('others', 'Prises par les conseillers', others.filter(o => o.status === 'open').length || undefined)}
      </div>

      <div className="grid gap-3 lg:grid-cols-[19rem_1fr]">
        <div className={`min-w-0 space-y-2 ${openId ? 'hidden lg:block' : ''}`}>
          {view === 'history' && (
            <label className="relative block">
              <span className="sr-only">Rechercher dans l'historique</span>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nom, téléphone, mot du message…" className="w-full rounded-lg border-2 border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-slate-800 focus:outline-none" />
            </label>
          )}
          {loaded && view !== 'others' && !list.length && (
            <p className="rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
              {view === 'queue' ? 'Aucun message en attente. Un nouveau message apparaîtra ici (avec un son).' : view === 'mine' ? 'Aucune discussion en cours. Prenez la main depuis la file d\'attente.' : 'Aucune discussion dans votre historique.'}
            </p>
          )}
          <ul className="max-h-[32rem] space-y-1.5 overflow-y-auto">
            {list.map(c => (
              <li key={c.id}>
                <button type="button" onClick={() => setOpenId(c.id)} aria-current={openId === c.id ? 'true' : undefined}
                  className={`w-full rounded-xl border-2 p-2.5 text-left text-xs ${openId === c.id ? 'border-slate-900 bg-slate-50' : c.unreadAdmin ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
                  <span className="flex items-center justify-between gap-2">
                    <strong className="truncate text-sm text-slate-950">{c.name}</strong>
                    {c.unreadAdmin > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-slate-950">{c.unreadAdmin}</span>}
                  </span>
                  <span className="block truncate text-slate-600">{c.messages.filter(m => m.from !== 'system').at(-1)?.text}</span>
                  <span className="block text-[10px] text-slate-500">{fmt(c.lastAt)}{c.imported ? ' · importée' : ''}</span>
                </button>
              </li>
            ))}
            {view === 'others' && others.map(o => (
              <li key={o.id}>
                <button type="button" onClick={() => setOpenId(o.id)} aria-current={openId === o.id ? 'true' : undefined}
                  className={`w-full rounded-xl border-2 p-2.5 text-left text-xs ${openId === o.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'}`}>
                  <span className="flex items-center justify-between gap-2"><strong className="truncate text-sm text-slate-950">{o.name}</strong><Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Contenu privé" /></span>
                  <span className="block truncate text-slate-600">Conseiller : {o.handlerName || '—'} · {o.total} message(s)</span>
                  <span className="block text-[10px] text-slate-500">{fmt(o.lastAt)}{o.status === 'closed' ? ' · close' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          {view === 'others' && loaded && !others.length && <p className="rounded-xl border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">Aucune discussion prise en main par un conseiller.</p>}
        </div>

        <div className={`min-w-0 rounded-2xl border-2 border-slate-200 bg-white p-3 ${openId ? '' : 'hidden lg:block'}`}>
          {openId && <button type="button" onClick={() => setOpenId(null)} className="mb-2 inline-flex items-center gap-1 text-xs font-bold text-slate-600 underline lg:hidden"><ArrowLeft className="h-3.5 w-3.5" /> Retour à la liste</button>}
          {currentOther ? (
            <div className="space-y-3 py-4 text-center">
              <Lock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-black text-slate-950">{currentOther.name}</p>
              <p className="text-xs text-slate-600">Discussion de <strong>{currentOther.handlerName || 'un conseiller'}</strong> · commencée {fmt(currentOther.at)} · {currentOther.total} message(s)</p>
              <p className="mx-auto max-w-sm text-xs text-slate-500">Le contenu et les coordonnées du client ne sont visibles que de son conseiller. Si ce conseiller est absent, vous pouvez la remettre dans la file ou la clore, sans la lire.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" disabled={!!busy} onClick={() => void release(currentOther.id)} className={`${btn} border-amber-500 bg-amber-50 text-amber-900`}>Remettre dans la file</button>
                {currentOther.status === 'open' && <button type="button" disabled={!!busy} onClick={() => void run(`close-${currentOther.id}`, async () => { await op('PATCH', `/api/chats/${currentOther.id}`, { closed: true }); setOpenId(null); }, 'Discussion close.')} className={`${btn} border-slate-300 bg-white text-slate-700`}>Clore</button>}
              </div>
            </div>
          ) : !current ? (
            <p className="py-10 text-center text-sm text-slate-500">Choisissez une discussion.</p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <p className="text-sm font-black text-slate-950">{current.name} <span className="font-normal text-slate-500">· commencée {fmt(current.at)}</span></p>
                  <div className="flex flex-wrap gap-3 font-bold">
                    {current.email && <a href={`mailto:${current.email}`} className="flex items-center gap-1 underline"><Mail className="h-3.5 w-3.5" /> {current.email}</a>}
                    {current.phone && <a href={`tel:${current.phone.replace(/\s/g, '')}`} className="flex items-center gap-1 underline"><Phone className="h-3.5 w-3.5" /> {current.phone}</a>}
                    {current.phone && <a href={`https://wa.me/${waNumber(current.phone)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-emerald-800 underline"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
                  </div>
                </div>
                {current.mine && (
                  <div className="flex flex-wrap gap-2">
                    {current.status === 'open' && <button type="button" disabled={!!busy} onClick={() => void release(current.id)} className={`${btn} border-amber-500 bg-amber-50 text-amber-900`}>Libérer</button>}
                    <button type="button" disabled={!!busy} onClick={() => void setClosed(current, current.status !== 'closed')}
                      className={`${btn} ${current.status === 'closed' ? 'border-slate-300 text-slate-700' : 'border-emerald-600 bg-emerald-600 text-white'}`}>{current.status === 'closed' ? 'Rouvrir' : 'Clore'}</button>
                  </div>
                )}
              </div>
              <div ref={logRef} role="log" aria-live="polite" className="h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3 sm:h-80">
                {current.total > current.messages.length && <p className="text-center text-[11px] text-slate-500">… {current.total - current.messages.length} message(s) plus anciens non affichés (ils sont dans l'export)</p>}
                {current.messages.map(m => m.from === 'system' ? (
                  <p key={m.n} className="text-center text-[11px] italic text-slate-500">{m.text} · {hhmm(m.at)}</p>
                ) : (
                  <div key={m.n} className={`flex ${m.from === 'admin' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.from === 'admin' ? 'bg-emerald-700 text-white' : 'border-2 border-slate-200 bg-white text-slate-900'}`}>
                      <p className={`text-[11px] font-black ${m.from === 'admin' ? 'text-emerald-100' : 'text-slate-500'}`}>{m.from === 'admin' ? (m.by || 'Support') : current.name} · {hhmm(m.at)}</p>
                      <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              {current.queue ? (
                <div className="space-y-2 rounded-xl border-2 border-sky-200 bg-sky-50 p-3 text-center">
                  <p className="text-xs text-sky-900">Cette discussion attend un conseiller. Quand vous prenez la main, elle disparaît de la file des autres : seuls vous et le client la voyez.</p>
                  <button type="button" disabled={!!busy} onClick={() => void take(current)} className={`${btn} border-sky-700 bg-sky-700 px-4 py-2 text-sm text-white`}><UserCheck className="h-4 w-4" /> Je prends la main</button>
                </div>
              ) : current.mine && current.status === 'open' ? (
                <form onSubmit={reply} className="flex items-end gap-2">
                  <label className="sr-only" htmlFor="support-chat-input">Votre réponse</label>
                  <textarea id="support-chat-input" rows={2} maxLength={1000} value={text} onChange={e => setText(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }}
                    className="w-full resize-none rounded-lg border-2 border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-800 focus:outline-none" placeholder="Votre réponse (Entrée pour envoyer, Maj+Entrée pour un retour à la ligne)." />
                  <button disabled={!!busy || !text.trim()} aria-label="Envoyer la réponse" className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border-2 border-emerald-700 bg-emerald-700 px-3 text-xs font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" /> Envoyer</button>
                </form>
              ) : current.mine ? <p className="text-center text-xs text-slate-500">Discussion close. Cliquez sur « Rouvrir » pour y répondre.</p> : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
