// server/exports.mjs — export des données (CSV et Excel), 3.10.93.
//
// Chaque jeu de données est construit À PARTIR DE LA VUE que le rôle reçoit déjà (stateFor) : un export ne donne
// jamais plus que l'écran (l'organisateur ses événements, l'équipe de validation sans billets ni acheteurs, les
// événements passés scellés restent scellés). Chaque export est tracé dans le journal d'audit (qui, quoi, combien
// de lignes). Aucun jeu ne contient de pièce justificative ni de mot de passe.
import zlib from 'node:zlib';
import { stateFor, eventPhaseOf, piecesSummary } from './kolapass.mjs';

export const MAX_EXPORT_ROWS = 100000;
const ALL = ['admin', 'organizer', 'ceo', 'commercial', 'finance'];
const PHASE = { upcoming: 'À venir', ongoing: 'En cours', past: 'Passé' };
const PAYOUT_STATUS = { pending: 'En attente du Chef d\'entreprise', ceo_approved: 'Confirmé par le Chef d\'entreprise', commercial_approved: 'Validé par le commercial', admin_approved: 'Validé par l\'administrateur', completed: 'Payé', rejected: 'Refusé' };
const PASS_STATUS = { valid: 'Valide', used: 'Utilisé', cancelled: 'Annulé', expired: 'Expiré' };
const ORDER_STATUS = { pending: 'En attente', paid: 'Payée', failed: 'Échouée', expired: 'Expirée', cancelled: 'Annulée', refund_required: 'Remboursement dû', refunded: 'Remboursée' };
const n2 = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : '');
const dt = v => (v ? String(v).replace('T', ' ').slice(0, 16) : '');
const channelOf = p => (p.isInvitation ? 'Invitation' : p.onlineSale ? (p.testPayment ? 'En ligne (test)' : 'En ligne') : 'Guichet / revendeur');

/** Période (jours à Kinshasa, UTC+1) et événement demandés. */
function filterOf(q = {}) {
  const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  const from = day(q.from), to = day(q.to);
  const t0 = from ? Date.parse(`${from}T00:00:00+01:00`) : -Infinity;
  const t1 = to ? Date.parse(`${to}T23:59:59.999+01:00`) : Infinity;
  const eventId = String(q.eventId || '').slice(0, 80);
  return { from, to, eventId, within: iso => { const t = Date.parse(iso); return !Number.isFinite(t) || (t >= t0 && t <= t1); }, ofEvent: id => !eventId || id === eventId };
}

export const DATASETS = {
  evenements: {
    label: 'Événements', roles: ALL, hint: 'Date, lieu, statut, phase, places, ventes, commission.',
    build(db, u, st, f) {
      const rows = (st.events || []).filter(e => f.ofEvent(e.id)).map(e => {
        const tiers = e.tiers || [];
        return [e.code, e.title, dt(e.eventDate), dt(e.endsAt), e.venue, e.city || '', e.category || '', e.organizerName || '', e.cancelled ? 'Annulé' : e.closed ? 'Clos' : 'Ouvert', PHASE[eventPhaseOf(e)] || '', e.sealed ? '' : tiers.reduce((s, t) => s + (t.capacity || 0), 0), e.sealed ? '' : tiers.reduce((s, t) => s + (t.sold || 0), 0), e.commissionRatePercent ?? ''];
      });
      return { headers: ['Code', 'Événement', 'Début', 'Fin', 'Lieu', 'Ville', 'Catégorie', 'Organisateur', 'État', 'Phase', 'Places', 'Vendus', 'Commission %'], rows };
    },
  },
  billets: {
    label: 'Billets et ventes', roles: ['admin', 'organizer'], hint: 'Un billet par ligne : titulaire, catégorie, prix, commission, net organisateur, canal.',
    build(db, u, st, f) {
      const rows = (st.passes || []).filter(p => f.ofEvent(p.eventId) && f.within(p.purchasedAt)).map(p => [p.passCode, p.eventTitle, p.tierName, p.holderName || '', PASS_STATUS[p.status] || p.status, channelOf(p), n2(p.pricePaidUSD), n2(p.platformFeeUSD), n2(p.netOrganizerUSD), dt(p.purchasedAt)]);
      return { headers: ['Code du billet', 'Événement', 'Catégorie', 'Titulaire', 'État', 'Canal', 'Prix payé ($)', 'Commission ($)', 'Net organisateur ($)', 'Acheté le'], rows };
    },
  },
  commandes: {
    label: 'Commandes en ligne', roles: ['admin', 'organizer'], hint: 'Référence, client, montant, mode de paiement, état.',
    build(db, u, st, f) {
      const rows = (st.orders || []).filter(o => f.ofEvent(o.eventId) && f.within(o.createdAt)).map(o => [o.reference, o.eventTitle, o.userName || '', o.tierName, o.quantity, n2(o.totalUSD), o.currency, o.method, ORDER_STATUS[o.status] || o.status, dt(o.createdAt)]);
      return { headers: ['Référence', 'Événement', 'Client', 'Catégorie', 'Quantité', 'Montant ($)', 'Devise', 'Mode', 'État', 'Créée le'], rows };
    },
  },
  scans: {
    label: 'Contrôles d\'accès (scans)', roles: ['admin', 'organizer'], hint: 'Date, billet, porte, agent, résultat.',
    build(db, u, st, f) {
      const rows = (st.logs || []).filter(l => f.ofEvent(l.eventId) && f.within(l.timestamp)).map(l => [dt(l.timestamp), l.eventTitle, l.passCode, l.holderName || '', l.tierName, l.gate || '', l.scannedBy || '', l.result, l.notes || '']);
      return { headers: ['Date', 'Événement', 'Billet', 'Titulaire', 'Catégorie', 'Porte', 'Agent', 'Résultat', 'Notes'], rows };
    },
  },
  reversements: {
    label: 'Reversements', roles: ALL, hint: 'Demandes, circuit de validation, montants, compte de destination (masqué hors Admin financier).',
    build(db, u, st, f) {
      const rows = (st.payouts || []).filter(p => f.ofEvent(p.eventId) && f.within(p.requestedAt)).map(p => [p.reference || p.id, p.eventTitle, p.organizerName || '', n2(p.amountUSD), p.paymentRail || '', p.destinationAccount || '', PAYOUT_STATUS[p.status] || p.status, p.requestedBy || '', dt(p.requestedAt), (p.approvals || []).map(a => `${a.name || a.role}`).join(' > ')]);
      return { headers: ['Référence', 'Événement', 'Organisateur', 'Montant ($)', 'Canal', 'Compte de destination', 'État', 'Demandé par', 'Demandé le', 'Validations'], rows };
    },
  },
  soldes: {
    label: 'Soldes par événement', roles: ALL, hint: 'Part de l\'organisateur encore disponible, par événement.',
    build(db, u, st, f) {
      const bal = st.balances || {};
      const rows = (st.events || []).filter(e => f.ofEvent(e.id) && bal[e.id] !== undefined).map(e => [e.code, e.title, e.organizerName || '', e.closed ? 'Clos' : 'Ouvert', n2(bal[e.id])]);
      return { headers: ['Code', 'Événement', 'Organisateur', 'État', 'Solde disponible ($)'], rows };
    },
  },
  tresorerie: {
    label: 'Trésorerie', roles: ['admin', 'ceo', 'commercial', 'finance'], hint: 'Encaissements par canal : billets, commission, part des organisateurs, reversements.',
    build(db, u, st) {
      const t = st.treasury || {};
      const line = (label, b = {}) => [label, b.tickets ?? 0, n2(b.collectedUSD), n2(b.commissionUSD), n2(b.organizersShareUSD)];
      const rows = [line('Ventes en ligne', t.online), line('Ventes au guichet', t.cash), line('Paiements de test', t.test)];
      return { headers: ['Canal', 'Billets', 'Encaissé ($)', 'Commission ($)', 'Part des organisateurs ($)'], rows };
    },
  },
  organisateurs: {
    label: 'Organisateurs et partenaires', roles: ['admin', 'ceo', 'commercial', 'finance'], hint: 'Comptes, statut de validation, formule, état des pièces justificatives (jamais leur contenu).',
    build(db, u, st) {
      const sum = piecesSummary(db);
      const rows = db.users.filter(x => x.role === 'organizer').map(x => {
        const s = sum[x.id] || { n: 0, ok: 0, refused: 0, pending: 0 };
        return [x.organizationName || '', x.name, x.accountKind === 'partner' ? 'Partenaire' : 'Organisateur', ({ approved: 'Validé', pending: 'En attente', suspended: 'Suspendu' })[x.organizerStatus || 'approved'] || x.organizerStatus, x.plan || '', x.active === false ? 'Non' : 'Oui', s.n, s.ok, s.pending, s.refused, dt(x.createdAt)];
      });
      return { headers: ['Établissement', 'Responsable', 'Type', 'Validation', 'Formule', 'Actif', 'Pièces déposées', 'Pièces conformes', 'Pièces à examiner', 'Pièces refusées', 'Créé le'], rows };
    },
  },
  messages: {
    label: 'Messages de contact et chats', roles: ['admin'], hint: 'Formulaire « Nous contacter » et conversations du chat en direct.',
    build(db, u, st, f) {
      const rows = [
        ...(db.messages || []).filter(m => f.within(m.at)).map(m => [dt(m.at), 'Formulaire', m.name, m.email || '', m.phone || '', m.message, m.handled ? 'Traité' : 'À traiter']),
        ...(db.chats || []).filter(c => f.within(c.at)).map(c => [dt(c.at), 'Chat', c.name, c.email || '', c.phone || '', (c.messages || []).map(x => `${x.from === 'admin' ? 'Support' : c.name} : ${x.text}`).join(' | '), c.status === 'closed' ? 'Clos' : (c.unreadAdmin ? 'À traiter' : 'Lu')]),
      ];
      return { headers: ['Date', 'Origine', 'Nom', 'E-mail', 'Téléphone', 'Message', 'État'], rows };
    },
  },
  comptes: {
    label: 'Comptes utilisateurs', roles: ['admin'], hint: 'Identifiant, rôle, état. Jamais de mot de passe ni de secret.',
    build(db) {
      const rows = db.users.map(x => [x.name, x.login, x.role, x.active === false ? 'Non' : 'Oui', x.totpEnabled ? 'Oui' : 'Non', dt(x.createdAt)]);
      return { headers: ['Nom', 'Identifiant', 'Rôle', 'Actif', 'Double authentification', 'Créé le'], rows };
    },
  },
};

export const exportsFor = u => Object.entries(DATASETS).filter(([, d]) => d.roles.includes(u?.role)).map(([id, d]) => ({ id, label: d.label, hint: d.hint }));

/** Construit un jeu de données pour ce rôle ; refuse les rôles non autorisés. */
export function buildExport(db, u, id, query = {}) {
  const ds = DATASETS[id];
  if (!ds) { const e = new Error('Jeu de données inconnu.'); e.status = 404; throw e; }
  if (!ds.roles.includes(u?.role) || u.active === false) { const e = new Error('Export non autorisé pour votre rôle.'); e.status = 403; throw e; }
  const f = filterOf(query);
  const st = stateFor(db, u, {});
  const out = ds.build(db, u, st, f);
  const truncated = out.rows.length > MAX_EXPORT_ROWS;
  if (truncated) out.rows.length = MAX_EXPORT_ROWS;
  return { id, label: ds.label, ...out, truncated, filters: { from: f.from, to: f.to, eventId: f.eventId } };
}

// ---------------------------------------------------------------------------
// CSV (Excel français : séparateur « ; », virgule décimale, UTF-8 avec marque d'ordre) et Excel (xlsx)
// ---------------------------------------------------------------------------
const csvCell = v => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  let s = String(v).replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // pas de formule exécutée à l'ouverture dans Excel
  return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(headers, rows) {
  return Buffer.from('﻿' + [headers, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n', 'utf8');
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameB = Buffer.from(name), raw = Buffer.from(data), comp = zlib.deflateRawSync(raw), crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0x00210000, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nameB.length, 26);
    parts.push(h, nameB, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0x00210000, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nameB.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameB);
    offset += 30 + nameB.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = i => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Classeur Excel (.xlsx) d'une seule feuille : en-tête en gras figé, colonnes dimensionnées. Les textes ne sont jamais interprétés comme formules. */
export function toXlsx(sheetName, headers, rows) {
  const widths = headers.map((h, i) => Math.min(60, Math.max(String(h).length + 2, ...rows.slice(0, 200).map(r => String(r[i] ?? '').length + 2), 8)));
  const cell = (v, r, c, style = 0) => {
    const ref = `${colName(c)}${r}`;
    if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${style}"><v>${v}</v></c>`;
    if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${style}"/>`;
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  };
  const sheetRows = [`<row r="1">${headers.map((h, c) => cell(h, 1, c, 1)).join('')}</row>`, ...rows.map((row, i) => `<row r="${i + 2}">${row.map((v, c) => cell(v, i + 2, c)).join('')}</row>`)];
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sheetRows.join('')}</sheetData></worksheet>`;
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>';
  const name = xml(String(sheetName).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Export');
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', styles],
    ['xl/worksheets/sheet1.xml', sheet],
  ]);
}
