// server/visits.mjs — compteur de visiteurs du site public (jour, semaine, mois), heure de Kinshasa.
//
// Aucune donnée personnelle : ni adresse IP, ni cookie, ni identifiant. Le navigateur garde seulement les
// périodes pour lesquelles il a déjà été compté (« 2026-10-13 », « 2026-W42 », « 2026-10 ») et les renvoie ;
// le serveur compte un visiteur dans chaque période qui a changé depuis. Résultat : des visiteurs uniques
// par jour, par semaine (lundi → dimanche) et par mois, à l'appareil près.
//
// Les comptes sont gardés en mémoire et enregistrés dans la base toutes les 30 secondes (clé « visits »).
// Garde-fous : robots ignorés, au plus MAX_PER_IP_PER_DAY nouveaux visiteurs par adresse et par jour
// (adresse tenue en mémoire seulement, effacée chaque jour).

export const TZ = 'Africa/Kinshasa';
export const MAX_PER_IP_PER_DAY = 50;
const KEEP = { days: 400, weeks: 110, months: 36 };
const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|httpclient|headless|lighthouse|facebookexternalhit|whatsapp/i;

/** Clés des périodes en cours (heure de Kinshasa). */
export function periodKeys(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  // Semaine ISO 8601 (lundi → dimanche, semaine 1 = celle du premier jeudi).
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const isoYear = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(isoYear, 0, 1)) / 86_400_000 + 1) / 7);
  return { day, week: `${isoYear}-W${String(week).padStart(2, '0')}`, month: `${parts.year}-${parts.month}` };
}

export const isBot = ua => !ua || BOT.test(String(ua));

/** Quelles périodes comptent ce visiteur ? `seen` = clés renvoyées par son navigateur. */
export function newPeriods(seen, keys) {
  const s = seen && typeof seen === 'object' ? seen : {};
  return { day: s.day !== keys.day, week: s.week !== keys.week, month: s.month !== keys.month };
}

/** Ajoute des comptes { days: {clé: n}, weeks: {…}, months: {…} } à la base, et efface les plus anciens. */
export function addVisits(d, pending) {
  const v = d.visits && typeof d.visits === 'object' ? d.visits : {};
  const next = { days: { ...(v.days || {}) }, weeks: { ...(v.weeks || {}) }, months: { ...(v.months || {}) } };
  for (const kind of ['days', 'weeks', 'months']) {
    for (const [k, n] of Object.entries(pending[kind] || {})) next[kind][k] = (next[kind][k] || 0) + n;
    const keys = Object.keys(next[kind]).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP[kind]))) delete next[kind][k];
  }
  d.visits = next;
}

/** Chiffres des périodes en cours (base + comptes pas encore enregistrés). */
export function visitStats(db, pending, now = Date.now()) {
  const k = periodKeys(now);
  const get = (kind, key) => ((db.visits?.[kind] || {})[key] || 0) + ((pending?.[kind] || {})[key] || 0);
  return { today: get('days', k.day), week: get('weeks', k.week), month: get('months', k.month) };
}

/** Compteur : à créer une fois par serveur. */
export function createVisitCounter(store) {
  let pending = { days: {}, weeks: {}, months: {} };
  let perIp = new Map();
  let ipDay = '';
  return {
    /** Enregistre une visite ; renvoie les clés à garder dans le navigateur. */
    record({ ip, ua, seen, now = Date.now() }) {
      const keys = periodKeys(now);
      if (isBot(ua)) return { keys, counted: false };
      const fresh = newPeriods(seen, keys);
      if (!fresh.day && !fresh.week && !fresh.month) return { keys, counted: false };
      if (ipDay !== keys.day) { perIp = new Map(); ipDay = keys.day; }
      const n = perIp.get(ip) || 0;
      if (n >= MAX_PER_IP_PER_DAY) return { keys, counted: false };
      perIp.set(ip, n + 1);
      if (fresh.day) pending.days[keys.day] = (pending.days[keys.day] || 0) + 1;
      if (fresh.week) pending.weeks[keys.week] = (pending.weeks[keys.week] || 0) + 1;
      if (fresh.month) pending.months[keys.month] = (pending.months[keys.month] || 0) + 1;
      return { keys, counted: true };
    },
    stats(now = Date.now()) { return visitStats(store.read(), pending, now); },
    /** Visiteurs par jour sur les n derniers jours (du plus ancien au plus récent). */
    lastDays(n, now = Date.now()) {
      const db = store.read();
      return Array.from({ length: n }, (_, i) => {
        const day = periodKeys(now - (n - 1 - i) * 86_400_000).day;
        return { day, visitors: ((db.visits?.days || {})[day] || 0) + (pending.days[day] || 0) };
      });
    },
    hasPending() { return Object.values(pending).some(o => Object.keys(o).length); },
    /** Écrit les comptes en attente dans la base (tâche de fond, arrêt du serveur). */
    async flush() {
      if (!this.hasPending()) return;
      const batch = pending;
      pending = { days: {}, weeks: {}, months: {} };
      try { await store.write(d => { addVisits(d, batch); }); } catch (e) {
        // Stockage indisponible : les comptes reviennent en attente.
        for (const kind of Object.keys(batch)) for (const [k, n] of Object.entries(batch[kind])) pending[kind][k] = (pending[kind][k] || 0) + n;
        throw e;
      }
    },
  };
}
