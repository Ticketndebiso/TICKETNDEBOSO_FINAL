// server/notify.mjs — envoi des codes de vérification : SMS (téléphone) et e-mail.
//
// VERIFICATION      on (défaut en exploitation) | console (codes affichés dans le journal du serveur : essais) | off
// SMS_PROVIDER      africastalking | webhook
//   africastalking  AT_USERNAME, AT_API_KEY, AT_SENDER_ID (facultatif, nom d'expéditeur validé), AT_ENV=sandbox (essais)
//   webhook         SMS_WEBHOOK_URL (POST JSON { to, message }), SMS_WEBHOOK_TOKEN (en-tête Authorization: Bearer)
//                   → pour brancher n'importe quel agrégateur SMS local (Orange, Vodacom, Airtel, passerelle maison)
// SMTP_HOST, SMTP_PORT (587 par défaut), SMTP_SECURE (starttls | ssl | none), SMTP_USER, SMTP_PASSWORD,
// MAIL_FROM (ex. « Ticket Nde Biso <no-reply@mondomaine.cd> »)
//
// Client SMTP intégré (aucune dépendance) : EHLO, STARTTLS ou TLS direct, AUTH PLAIN, message UTF-8 en base64.
import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';
import crypto from 'node:crypto';

export class NotifyError extends Error {}

const clean = s => String(s ?? '').replace(/[\r\n]+/g, ' ').trim();
const addressOf = from => (/<([^>]+)>/.exec(from)?.[1] || from).trim();

/** Envoi d'un e-mail texte par SMTP. */
export async function smtpSend({ host, port = 587, secure = 'starttls', user, pass, from, to, subject, text, timeoutMs = 15000, rejectUnauthorized = true }) {
  if (!host) throw new NotifyError('SMTP_HOST manquant.');
  const rcpt = clean(to);
  if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(rcpt)) throw new NotifyError('Adresse du destinataire invalide.');
  const fromAddr = addressOf(clean(from));
  let socket = await new Promise((resolve, reject) => {
    const s = secure === 'ssl'
      ? tls.connect({ host, port, ...(net.isIP(host) ? {} : { servername: host }), rejectUnauthorized }, () => resolve(s))
      : net.connect({ host, port }, () => resolve(s));
    s.once('error', reject);
    s.setTimeout(timeoutMs, () => s.destroy(new NotifyError('Délai dépassé avec le serveur SMTP.')));
  });
  let buf = '';
  let waiting = null;
  const onData = d => { buf += d.toString('utf8'); pump(); };
  const onError = e => { if (waiting) { const w = waiting; waiting = null; w.reject(e); } };
  function attach(s) { s.on('data', onData); s.on('error', onError); s.setTimeout(timeoutMs, () => s.destroy(new NotifyError('Délai dépassé avec le serveur SMTP.'))); }
  function pump() {
    if (!waiting) return;
    // Réponse complète : dernière ligne « 250 texte » (et non « 250-texte »).
    const lines = buf.split('\r\n');
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
        const reply = lines.slice(0, i + 1).join('\n');
        buf = lines.slice(i + 1).join('\r\n');
        const w = waiting; waiting = null;
        w.resolve({ code: Number(lines[i].slice(0, 3)), text: reply });
        return;
      }
    }
  }
  const read = () => new Promise((resolve, reject) => { waiting = { resolve, reject }; pump(); });
  const expect = async (codes, what) => {
    const r = await read();
    if (!codes.includes(r.code)) throw new NotifyError(`SMTP : ${what} refusé (${r.text.slice(0, 200)})`);
    return r;
  };
  const cmd = async (line, codes, what) => { socket.write(`${line}\r\n`); return expect(codes, what); };
  attach(socket);
  try {
    await expect([220], 'connexion');
    const helo = clean(os.hostname()).replace(/[^A-Za-z0-9.-]/g, '') || 'ticketndebiso';
    let ehlo = await cmd(`EHLO ${helo}`, [250], 'EHLO');
    if (secure === 'starttls') {
      if (!/STARTTLS/i.test(ehlo.text)) throw new NotifyError('Le serveur SMTP ne propose pas STARTTLS (SMTP_SECURE=ssl ou none ?).');
      await cmd('STARTTLS', [220], 'STARTTLS');
      socket.removeListener('data', onData);
      socket = await new Promise((resolve, reject) => {
        const t = tls.connect({ socket, ...(net.isIP(host) ? {} : { servername: host }), rejectUnauthorized }, () => resolve(t));
        t.once('error', reject);
      });
      attach(socket);
      ehlo = await cmd(`EHLO ${helo}`, [250], 'EHLO');
    }
    if (user) {
      const token = Buffer.from(`\0${user}\0${pass ?? ''}`, 'utf8').toString('base64');
      await cmd(`AUTH PLAIN ${token}`, [235], 'authentification');
    }
    await cmd(`MAIL FROM:<${fromAddr}>`, [250], 'expéditeur');
    await cmd(`RCPT TO:<${rcpt}>`, [250, 251], 'destinataire');
    await cmd('DATA', [354], 'DATA');
    const b64 = s => Buffer.from(s, 'utf8').toString('base64');
    const body = b64(String(text)).replace(/.{1,76}/g, '$&\r\n');
    const domain = fromAddr.split('@')[1] || 'localhost';
    const message = [
      `From: ${clean(from)}`,
      `To: <${rcpt}>`,
      `Subject: =?UTF-8?B?${b64(clean(subject))}?=`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      `Message-ID: <${crypto.randomUUID()}@${domain}>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      body,
    ].join('\r\n');
    socket.write(`${message}\r\n.\r\n`);
    await expect([250], 'envoi du message');
    socket.write('QUIT\r\n');
  } finally {
    setTimeout(() => socket.destroy(), 200).unref?.();
  }
}

/** SMS par Africa's Talking (présent en RDC). */
async function africasTalking(env, to, message) {
  const base = env.AT_API_URL || (env.AT_ENV === 'sandbox' ? 'https://api.sandbox.africastalking.com' : 'https://api.africastalking.com');
  const form = new URLSearchParams({ username: env.AT_USERNAME, to, message });
  if (env.AT_SENDER_ID) form.set('from', env.AT_SENDER_ID);
  const r = await fetch(`${base}/version1/messaging`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(15000),
    headers: { apiKey: env.AT_API_KEY, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  const json = await r.json().catch(() => null);
  const rec = json?.SMSMessageData?.Recipients?.[0];
  if (!r.ok || !rec || !(rec.statusCode === 100 || rec.statusCode === 101 || rec.statusCode === 102 || rec.status === 'Success')) {
    throw new NotifyError(`SMS non envoyé (${rec?.status || json?.SMSMessageData?.Message || `HTTP ${r.status}`}).`);
  }
}

/** SMS par une adresse web de votre agrégateur (POST JSON { to, message }). */
async function smsWebhook(env, to, message) {
  const r = await fetch(env.SMS_WEBHOOK_URL, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(env.SMS_WEBHOOK_TOKEN ? { Authorization: `Bearer ${env.SMS_WEBHOOK_TOKEN}` } : {}) },
    body: JSON.stringify({ to, message }),
  });
  if (!r.ok) throw new NotifyError(`SMS non envoyé (HTTP ${r.status}).`);
}

/**
 * @returns {{ mode: 'on'|'console'|'off', problems: string[], sms: (to, text) => Promise<void>, mail: (to, subject, text) => Promise<void>, describe: string }}
 */
export function createNotifier(env = process.env, { strict = false, log = console } = {}) {
  const smsConfigured = env.SMS_PROVIDER === 'africastalking' ? !!(env.AT_USERNAME && env.AT_API_KEY)
    : env.SMS_PROVIDER === 'webhook' ? /^https:\/\//.test(env.SMS_WEBHOOK_URL || '') || (!strict && /^http:\/\//.test(env.SMS_WEBHOOK_URL || '')) : false;
  const mailConfigured = !!(env.SMTP_HOST && env.MAIL_FROM);
  let mode = String(env.VERIFICATION || '').toLowerCase();
  if (!['on', 'console', 'off'].includes(mode)) mode = strict || (smsConfigured && mailConfigured) ? 'on' : 'console';
  const problems = [];
  if (mode === 'on') {
    if (!smsConfigured) problems.push('SMS : choisissez SMS_PROVIDER=africastalking (AT_USERNAME, AT_API_KEY) ou SMS_PROVIDER=webhook (SMS_WEBHOOK_URL en https) : le code OTP vérifie le numéro de téléphone.');
    if (!mailConfigured) problems.push('E-mail : SMTP_HOST et MAIL_FROM obligatoires (SMTP_USER, SMTP_PASSWORD selon votre messagerie).');
  }
  if (strict && mode === 'console') problems.push('VERIFICATION=console est interdit en exploitation (les codes et liens s\'afficheraient dans le journal).');
  const sms = async (to, text) => {
    if (mode === 'console') { log.log?.(`[VÉRIFICATION — MODE TEST] SMS pour ${to} : ${text}`); return; }
    if (env.SMS_PROVIDER === 'africastalking') return africasTalking(env, to, text);
    if (env.SMS_PROVIDER === 'webhook') return smsWebhook(env, to, text);
    throw new NotifyError('Envoi de SMS non configuré.');
  };
  const mail = async (to, subject, text) => {
    if (mode === 'console') { log.log?.(`[VÉRIFICATION — MODE TEST] E-mail pour ${to} : ${subject} — ${text}`); return; }
    return smtpSend({
      host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || (env.SMTP_SECURE === 'ssl' ? 465 : 587),
      secure: ['ssl', 'none', 'starttls'].includes(env.SMTP_SECURE) ? env.SMTP_SECURE : 'starttls',
      user: env.SMTP_USER, pass: env.SMTP_PASSWORD, from: env.MAIL_FROM, to, subject, text,
    });
  };
  const describe = mode === 'off' ? 'désactivée' : mode === 'console' ? 'MODE TEST (codes et liens affichés dans ce journal)' : `SMS ${env.SMS_PROVIDER}, e-mail ${env.SMTP_HOST}`;
  // E-mails de service (demandes de reversement au service financier) : possibles dès que SMTP est configuré,
  // même si la vérification des comptes est désactivée.
  const mailReady = mode === 'console' || mailConfigured;
  return { mode, problems, sms, mail, describe, mailReady };
}
