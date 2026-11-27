// server/tracking.mjs — suivi des modifications de la base en mémoire (transactions).
//
// La base de travail est un objet en mémoire que les règles métier modifient directement. Pour l'enregistrer
// vite et sûrement, chaque modification passe par un « proxy » qui note :
//   - QUOI a changé : l'enregistrement touché (billet, commande, compte…) ou la valeur de tête (réglages,
//     version…), afin de n'écrire sur le disque / dans MySQL que ces lignes-là (et non toute la base) ;
//   - COMMENT revenir en arrière : si une opération échoue à mi-chemin (erreur métier, bogue), toutes ses
//     modifications sont annulées (rollback) : la base n'est jamais laissée à moitié modifiée.
//
// Collections : listes d'enregistrements identifiés par une clé (`id`, `tokenHash`). Les nouveaux
// enregistrements sont ajoutés en tête (`unshift`, collections « front ») ou en fin (`push`, « back »).

const RAW = Symbol('raw');
const LOOKUP = Symbol('lookup');
const isObj = v => v !== null && typeof v === 'object';

/** Valeur brute (sans proxy), en profondeur pour les nouvelles valeurs (aucun proxy ne doit entrer dans la base). */
function unwrapDeep(v, seen = new Set()) {
  if (!isObj(v)) return v;
  const raw = v[RAW];
  if (raw) return raw; // déjà dans la base : l'arbre brut ne contient pas de proxy
  if (seen.has(v)) return v;
  seen.add(v);
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (isObj(x)) v[i] = unwrapDeep(x, seen); } } else {
    for (const k of Object.keys(v)) { const x = v[k]; if (isObj(x)) v[k] = unwrapDeep(x, seen); }
  }
  return v;
}
export const unwrap = v => (isObj(v) && v[RAW]) || v;

const MUTATORS = new Set(['push', 'unshift', 'splice', 'pop', 'shift', 'sort', 'reverse', 'fill', 'copyWithin', 'removeWhere']);

/**
 * @param db           base brute (objet)
 * @param collections  { nom: { key: 'id', dir: 'front' | 'back' } }
 * @param onDirty      appelé quand une modification est faite hors transaction (pour programmer l'enregistrement)
 */
export function createTracker(db, collections, { onDirty = () => {}, indexes = { passes: ['passCode'] } } = {}) {
  const proxies = new WeakMap(); // objet brut → proxy
  const ctxOf = new WeakMap();   // objet brut → { name, rec } (enregistrement) ou { meta: clé }
  // Modifications en attente d'enregistrement.
  let dirty = emptyDirty();
  function emptyDirty() { return { meta: new Set(), rows: new Map(), added: new Map(), removed: new Map(), rebuild: new Set() }; }
  // Membres actuels de chaque collection (clé → enregistrement brut).
  const members = {};
  for (const name of Object.keys(collections)) members[name] = indexOf(name);
  function indexOf(name) {
    const m = new Map();
    const key = collections[name].key;
    for (const r of db[name] || []) if (isObj(r)) m.set(String(r[key]), r);
    return m;
  }
  let undo = null; // journal d'annulation de la transaction en cours (null : hors transaction)

  // 3.10.93 : insertion en tête DIFFÉRÉE (collections « deferFront », ex. le journal des scans : 100 000 lignes). Insérer en tête d'un
  // grand tableau coûte ≈ 0,2 ms (tout le tableau est déplacé) : à chaque scan, c'était le premier poste de la requête. Les nouveaux
  // éléments attendent dans `heads` (plus récent d'abord) et sont placés d'un seul coup, par lot : dès que quelqu'un LIT la liste
  // (accesseur sur la base, ou proxy de la collection), ou au plus tard 20 ms plus tard. Les lectures voient donc toujours la liste
  // complète et dans l'ordre ; l'enregistrement (markAdded, take) ne dépend pas de la position physique.
  const deferred = new Set(Object.keys(collections).filter(n => collections[n].deferFront && collections[n].dir === 'front'));
  const heads = {};
  const rawArr = {};
  const flushTimers = {};
  function flushHead(name) {
    const h = heads[name];
    if (!h || !h.length) return;
    heads[name] = [];
    const arr = rawArr[name];
    // Par tranches (l'étalement d'un très grand lot dépasse la pile d'appels), de la plus ancienne à la plus récente.
    for (let end = h.length; end > 0; end -= 4000) arr.unshift(...h.slice(Math.max(0, end - 4000), end));
  }
  function installDeferred(name) {
    const desc = Object.getOwnPropertyDescriptor(db, name);
    if (desc && desc.get) return;
    heads[name] = [];
    rawArr[name] = Array.isArray(db[name]) ? db[name] : [];
    Object.defineProperty(db, name, {
      enumerable: true, configurable: true,
      get() { flushHead(name); return rawArr[name]; },
      set(v) { heads[name] = []; rawArr[name] = v; },
    });
  }
  for (const name of deferred) installDeferred(name);
  const arrOf = name => (deferred.has(name) ? rawArr[name] : db[name]);

  // Index secondaires (ex. code du billet → billet) : recherche instantanée au portique, quelle que soit la
  // taille de la base. Clé en majuscules (les codes se comparent sans tenir compte de la casse).
  const idx = {};
  const norm = v => (v === undefined || v === null ? null : String(v).toUpperCase());
  function buildIndex(name) {
    if (!indexes[name]) return;
    idx[name] = {};
    for (const f of indexes[name]) {
      const m = new Map();
      for (const r of db[name] || []) if (isObj(r)) { const k = norm(r[f]); if (k !== null) m.set(k, r); }
      idx[name][f] = m;
    }
  }
  for (const name of Object.keys(indexes)) if (collections[name]) buildIndex(name);
  function indexAdd(name, rec) { const ix = idx[name]; if (!ix) return; for (const f of Object.keys(ix)) { const k = norm(rec[f]); if (k !== null) ix[f].set(k, rec); } }
  function indexDel(name, rec) { const ix = idx[name]; if (!ix) return; for (const f of Object.keys(ix)) { const k = norm(rec[f]); if (k !== null && ix[f].get(k) === rec) ix[f].delete(k); } }
  /** Champ indexé modifié directement sur l'enregistrement. */
  function indexField(t, k, oldV, newV) {
    const ctx = ctxOf.get(t);
    if (!ctx || ctx.meta !== undefined || ctx.rec !== t) return;
    const m = idx[ctx.name]?.[k];
    if (!m) return;
    const o = norm(oldV); if (o !== null && m.get(o) === t) m.delete(o);
    const n = norm(newV); if (n !== null && members[ctx.name].get(keyOf(ctx.name, t)) === t) m.set(n, t);
  }
  /** Recherche par champ indexé (ou par clé de la collection). */
  function lookup(name, field, value) {
    if (field === collections[name]?.key) return members[name].get(String(value));
    const m = idx[name]?.[field];
    if (!m) return undefined;
    return m.get(norm(value));
  }

  const keyOf = (name, rec) => String(rec[collections[name].key]);
  function setOf(map, name) { let s = map.get(name); if (!s) { s = new Set(); map.set(name, s); } return s; }
  function touched() { if (!undo) onDirty(); }
  function markRec(ctx) {
    if (ctx.meta !== undefined) dirty.meta.add(ctx.meta);
    else setOf(dirty.rows, ctx.name).add(keyOf(ctx.name, ctx.rec));
    touched();
  }
  function markAdded(name, items) {
    const m = members[name];
    const added = setOf(dirty.added, name);
    const removed = dirty.removed.get(name);
    for (const it of items) {
      if (!isObj(it)) continue;
      const k = keyOf(name, it);
      m.set(k, it); added.add(k); removed?.delete(k);
      indexAdd(name, it);
    }
    touched();
  }
  function markRemoved(name, items) {
    const m = members[name];
    const removed = setOf(dirty.removed, name);
    for (const it of items) {
      if (!isObj(it)) continue;
      const k = keyOf(name, it);
      if (m.get(k) === it) { m.delete(k); removed.add(k); dirty.added.get(name)?.delete(k); indexDel(name, it); }
    }
    touched();
  }
  function markRebuild(name) {
    // Liste remplacée ou réordonnée : réécrite en entier au prochain enregistrement.
    dirty.rebuild.add(name);
    const before = members[name];
    members[name] = indexOf(name);
    const removed = setOf(dirty.removed, name);
    for (const k of before.keys()) if (!members[name].has(k)) removed.add(k);
    for (const k of members[name].keys()) removed.delete(k); // supprimé puis remis (restauration)
    buildIndex(name);
    touched();
  }

  function wrap(v, ctx) {
    if (!isObj(v)) return v;
    let p = proxies.get(v);
    if (p) return p;
    if (!ctxOf.has(v)) ctxOf.set(v, ctx);
    p = new Proxy(v, objectHandler);
    proxies.set(v, p);
    return p;
  }
  const objectHandler = {
    get(t, k, receiver) {
      if (k === RAW) return t;
      const v = Reflect.get(t, k, receiver);
      return isObj(v) ? wrap(v, ctxOf.get(t)) : v;
    },
    set(t, k, v) {
      const nv = unwrapDeep(v);
      const had = Object.prototype.hasOwnProperty.call(t, k);
      const old = t[k];
      if (had && old === nv) return true;
      if (undo) undo.push(() => { if (had) t[k] = old; else delete t[k]; indexField(t, k, nv, old); });
      t[k] = nv;
      indexField(t, k, old, nv);
      markRec(ctxOf.get(t));
      return true;
    },
    deleteProperty(t, k) {
      if (!Object.prototype.hasOwnProperty.call(t, k)) return true;
      const old = t[k];
      if (undo) undo.push(() => { t[k] = old; indexField(t, k, undefined, old); });
      delete t[k];
      indexField(t, k, old, undefined);
      markRec(ctxOf.get(t));
      return true;
    },
    defineProperty(t, k, d) {
      // Rare (Object.defineProperty) : traité comme une affectation.
      return objectHandler.set(t, k, d.value);
    },
  };

  // Listes d'enregistrements (collections) : méthodes de modification interceptées en bloc.
  const collectionProxies = new Map();
  function collection(name) {
    const arr = arrOf(name);
    let entry = collectionProxies.get(name);
    if (entry && entry.arr === arr) return entry.proxy;
    const wrapRec = r => (isObj(r) ? wrap(r, { name, rec: r }) : r);
    const methods = {
      push(...items) { items = items.map(x => unwrapDeep(x)); const n = arr.push(...items); if (undo) { const len = n - items.length; undo.push(() => { arr.length = len; markRebuild(name); }); } markAdded(name, items); return n; },
      unshift(...items) {
        items = items.map(x => unwrapDeep(x));
        const k = items.length;
        let n;
        if (deferred.has(name)) {
          heads[name].unshift(...items);
          n = arr.length + heads[name].length;
          if (!flushTimers[name]) { flushTimers[name] = setTimeout(() => { flushTimers[name] = null; flushHead(name); }, 20); flushTimers[name].unref?.(); }
          if (undo) undo.push(() => { const h = heads[name]; const take = Math.min(k, h.length); h.splice(0, take); if (k > take) arr.splice(0, k - take); markRebuild(name); });
        } else {
          n = arr.unshift(...items);
          if (undo) undo.push(() => { arr.splice(0, k); markRebuild(name); });
        }
        markAdded(name, items);
        return n;
      },
      splice(start, count, ...items) {
        items = items.map(x => unwrapDeep(x));
        const removedItems = arguments.length < 2 ? arr.splice(start) : arr.splice(start, count, ...items);
        if (undo) { const s = start < 0 ? Math.max(arr.length + removedItems.length - items.length + start, 0) : Math.min(start, arr.length); undo.push(() => { arr.splice(s, items.length, ...removedItems); markRebuild(name); }); }
        markRemoved(name, removedItems); markAdded(name, items);
        return removedItems.map(wrapRec);
      },
      pop() { const r = arr.pop(); if (r !== undefined) { if (undo) undo.push(() => { arr.push(r); markRebuild(name); }); markRemoved(name, [r]); } return wrapRec(r); },
      /** Retrait en bloc (archivage) : une seule passe, enregistré comme suppressions (pas de réécriture complète). */
      removeWhere(fn) {
        const keep = []; const gone = [];
        for (const r of arr) (fn(r) ? gone : keep).push(r);
        if (!gone.length) return 0;
        const before = arr.slice();
        arr.length = 0;
        for (const r of keep) arr.push(r);
        if (undo) undo.push(() => { arr.length = 0; for (const r of before) arr.push(r); markRebuild(name); });
        markRemoved(name, gone);
        return gone.length;
      },
      shift() { const r = arr.shift(); if (r !== undefined) { if (undo) undo.push(() => { arr.unshift(r); markRebuild(name); }); markRemoved(name, [r]); } return wrapRec(r); },
    };
    for (const m of ['sort', 'reverse', 'fill', 'copyWithin']) {
      methods[m] = function (...args) {
        const before = arr.slice();
        if (m === 'sort' && typeof args[0] === 'function') { const cmp = args[0]; args[0] = (a, b) => cmp(wrapRec(a), wrapRec(b)); }
        if (m === 'fill') args[0] = unwrapDeep(args[0]);
        Array.prototype[m].apply(arr, args);
        if (undo) undo.push(() => { arr.length = 0; for (const x of before) arr.push(x); markRebuild(name); });
        markRebuild(name);
        return proxy;
      };
    }
    // Recherches en lecture seule : parcours direct de la liste brute (rapide), résultat enveloppé.
    // Le prédicat reçoit l'élément brut : il ne doit rien modifier (les tests le contrôlent).
    const readers = {
      find: (fn, self) => wrapRec(arr.find(fn, self)),
      findLast: (fn, self) => wrapRec(arr.findLast(fn, self)),
      filter: (fn, self) => arr.filter(fn, self).map(wrapRec),
      findIndex: (fn, self) => arr.findIndex(fn, self),
      findLastIndex: (fn, self) => arr.findLastIndex(fn, self),
      some: (fn, self) => arr.some(fn, self),
      every: (fn, self) => arr.every(fn, self),
      indexOf: (x, from) => arr.indexOf(unwrap(x), from),
      lastIndexOf: (x, ...rest) => arr.lastIndexOf(unwrap(x), ...rest),
      includes: (x, from) => arr.includes(unwrap(x), from),
    };
    const proxy = new Proxy(arr, {
      get(t, k, receiver) {
        if (k === RAW) { if (deferred.has(name)) flushHead(name); return t; }
        if (deferred.has(name) && heads[name].length) {
          if (k === 'length') return t.length + heads[name].length;
          if (k !== 'unshift') flushHead(name);
        }
        if (typeof k === 'string') {
          if (MUTATORS.has(k)) return methods[k];
          if (Object.prototype.hasOwnProperty.call(readers, k)) { if (deferred.has(name)) flushHead(name); return readers[k]; }
          const c = k.charCodeAt(0);
          if (c >= 48 && c <= 57) return wrapRec(t[k]); // index
        }
        return Reflect.get(t, k, receiver); // length, find, filter… (appelées sur le proxy : éléments enveloppés)
      },
      set(t, k, v) {
        if (k === 'length' && deferred.has(name) && heads[name].length && Number.isInteger(v) && v >= heads[name].length && v <= t.length + heads[name].length) {
          // Coupe des plus anciens (fin de liste) : les éléments en attente en tête ne bougent pas.
          const cutAt = v - heads[name].length;
          const cut = t.slice(cutAt);
          t.length = cutAt;
          if (undo) undo.push(() => { for (const x of cut) t.push(x); markRebuild(name); });
          markRemoved(name, cut);
          return true;
        }
        if (deferred.has(name)) flushHead(name);
        if (k === 'length' && Number.isInteger(v) && v >= 0 && v <= t.length) {
          // Liste raccourcie (les plus anciens en fin de liste) : simple suppression des éléments retirés.
          const cut = t.slice(v);
          t.length = v;
          if (undo) undo.push(() => { for (const x of cut) t.push(x); markRebuild(name); });
          markRemoved(name, cut);
          return true;
        }
        const old = t[k];
        const had = Object.prototype.hasOwnProperty.call(t, k);
        if (undo) undo.push(() => { if (had) t[k] = old; else delete t[k]; markRebuild(name); });
        t[k] = unwrapDeep(v);
        markRebuild(name);
        return true;
      },
      deleteProperty(t, k) {
        const old = t[k];
        if (undo) undo.push(() => { t[k] = old; markRebuild(name); });
        delete t[k];
        markRebuild(name);
        return true;
      },
    });
    collectionProxies.set(name, { arr, proxy });
    return proxy;
  }

  const root = new Proxy(db, {
    get(t, k) {
      if (k === RAW) return t;
      if (k === LOOKUP) return (name, field, value) => { const r = lookup(name, field, value); return isObj(r) ? wrap(r, { name, rec: r }) : r; };
      const v = deferred.has(k) ? rawArr[k] : t[k];
      if (collections[k] && Array.isArray(v)) return collection(k);
      return isObj(v) ? wrap(v, { meta: k }) : v;
    },
    set(t, k, v) {
      const had = Object.prototype.hasOwnProperty.call(t, k);
      const old = t[k];
      const nv = unwrapDeep(v);
      if (had && old === nv) return true;
      if (undo) undo.push(() => { if (had) t[k] = old; else delete t[k]; after(k); });
      t[k] = nv;
      after(k);
      return true;
    },
    deleteProperty(t, k) {
      if (!Object.prototype.hasOwnProperty.call(t, k)) return true;
      const old = t[k];
      if (undo) undo.push(() => { t[k] = old; after(k); });
      delete t[k];
      after(k);
      return true;
    },
  });
  function after(k) {
    if (deferred.has(k)) installDeferred(k);
    if (collections[k]) { if (!Array.isArray(db[k])) db[k] = []; markRebuild(k); } else { dirty.meta.add(k); touched(); }
  }

  return {
    root,
    /** Début d'une transaction. */
    begin() { undo = []; },
    /** Fin réussie. */
    commit() { undo = null; },
    /** Échec : toutes les modifications de la transaction sont annulées, dans l'ordre inverse. */
    rollback() {
      const log = undo || [];
      undo = null;
      for (let i = log.length - 1; i >= 0; i--) log[i]();
    },
    /** Y a-t-il des modifications à enregistrer ? */
    hasDirty() { return dirty.meta.size > 0 || dirty.rows.size > 0 || dirty.added.size > 0 || dirty.removed.size > 0 || dirty.rebuild.size > 0; },
    /**
     * Prend les modifications en attente, sous forme sérialisable :
     *   meta     { clé: valeur }                      valeurs de tête modifiées
     *   rebuild  { collection: [enregistrements] }    collections à réécrire en entier (ordre de la liste)
     *   added    { collection: [enregistrements] }    nouveaux enregistrements, dans l'ordre de la liste
     *   changed  { collection: [enregistrements] }    enregistrements modifiés
     *   removed  { collection: [clés] }               enregistrements supprimés
     */
    take() {
      const d = dirty;
      dirty = emptyDirty();
      const out = { meta: {}, rebuild: {}, added: {}, changed: {}, removed: {} };
      for (const k of d.meta) if (!collections[k]) out.meta[k] = db[k];
      for (const name of d.rebuild) out.rebuild[name] = db[name]; // (accesseur : vide l'insertion différée)
      for (const name of Object.keys(collections)) {
        if (d.rebuild.has(name)) { const r = [...(d.removed.get(name) || [])].filter(k => !members[name].has(k)); if (r.length) out.removed[name] = r; continue; }
        const m = members[name];
        const addedKeys = d.added.get(name);
        if (addedKeys?.size) {
          // Ordre de la liste : les ajouts sont en tête (front) ou en fin (back) : parcours depuis ce bout.
          const defer = deferred.has(name);
          const arr = defer ? rawArr[name] : db[name];
          const hd = defer ? heads[name] : [];
          const total = arr.length + hd.length;
          const at = i => (i < hd.length ? hd[i] : arr[i - hd.length]); // liste virtuelle : éléments en attente puis liste
          const found = [];
          const want = new Set([...addedKeys].filter(k => m.has(k)));
          const front = collections[name].dir === 'front';
          // Les ajouts doivent occuper les `want.size` premières (front) ou dernières (back) places.
          for (let i = 0; i < Math.min(total, want.size); i++) {
            const r = at(front ? i : total - 1 - i);
            if (isObj(r) && want.has(keyOf(name, r))) found.push(r);
          }
          if (found.length < want.size) { // ajoutés ailleurs qu'au bout attendu : réécriture complète
            if (defer) flushHead(name);
            out.rebuild[name] = arr;
            const r = d.removed.get(name); if (r?.size) out.removed[name] = [...r];
            continue;
          }
          out.added[name] = front ? found : found.reverse();
        }
        const rows = d.rows.get(name);
        if (rows?.size) {
          const ch = [];
          for (const k of rows) { if (addedKeys?.has(k)) continue; const r = m.get(k); if (r) ch.push(r); }
          if (ch.length) out.changed[name] = ch;
        }
        const rem = d.removed.get(name);
        if (rem?.size) out.removed[name] = [...rem].filter(k => !m.has(k));
        if (out.removed[name] && !out.removed[name].length) delete out.removed[name];
      }
      return out;
    },
    /** Remet des modifications non enregistrées (échec d'écriture) : elles seront reprises au prochain essai. */
    restore(delta) {
      for (const k of Object.keys(delta.meta)) dirty.meta.add(k);
      for (const name of Object.keys(delta.rebuild)) dirty.rebuild.add(name);
      for (const [name, recs] of Object.entries(delta.added)) for (const r of recs) setOf(dirty.added, name).add(keyOf(name, r));
      for (const [name, recs] of Object.entries(delta.changed)) for (const r of recs) setOf(dirty.rows, name).add(keyOf(name, r));
      for (const [name, keys] of Object.entries(delta.removed)) for (const k of keys) if (!members[name].has(k)) setOf(dirty.removed, name).add(k);
    },
    /** Tout est à réécrire (restauration d'une sauvegarde, première écriture). */
    markAll() { for (const k of Object.keys(db)) after(k); },
  };
}

/**
 * Recherche d'un enregistrement par champ indexé (code du billet…) ou par clé : instantanée dans une
 * transaction ; ailleurs (lecture directe de la base), parcours de la liste.
 */
export function findBy(db, name, field, value) {
  const fn = isObj(db) ? db[LOOKUP] : undefined;
  if (typeof fn === 'function') return fn(name, field, value);
  const v = String(value).toUpperCase();
  return (db[name] || []).find(r => String(r[field] ?? '').toUpperCase() === v);
}

/** Nombre de lignes d'un lot de modifications (journal, statistiques). */
export function deltaSize(d) {
  let n = Object.keys(d.meta).length;
  for (const part of ['rebuild', 'added', 'changed', 'removed']) for (const v of Object.values(d[part])) n += v.length;
  return n;
}
