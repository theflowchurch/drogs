import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { isLimitError, pack, unpack } from './outbox.mjs';
// Office, 3 Dec (an edited screenshot of a "good standing" email went round): every email
// the site sends carries its own reference code at the foot ("Ref: KC-7F3Q2M"), and is
// recorded here: who it went to, what it was, when, and whether it arrived. The office
// types a code into Admin › Emails and sees exactly whose email a screenshot came from.
// Resend tells us (webhook, or reading Resend's list) when an email failed; a failed
// email is sent again, up to three times. A bounce (an address that does not work) is not.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L: easy to read off a screenshot
export const newRef = () => `KC-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`;
export const REF_PATTERN = /\bKC-?([2-9A-HJKMNP-Z]{6})\b/i;
export const normalRef = (text) => { const t = String(text || '').toUpperCase().replace(/[\s·]/g, ''); const m = t.match(/KC-?([2-9A-HJKMNP-Z]{6})/) || t.match(/^([2-9A-HJKMNP-Z]{6})$/); return m ? `KC-${m[1]}` : ''; };
// What the office typed, as a code (six letters or digits, with or without "KC-"), or ''.
export const codeOf = (text) => (/^\s*(KC-?)?[A-Z0-9]{6}\s*$/i.test(text || '') ? String(text).trim().toUpperCase().replace(/^KC-?/, '') : '');
const ALIKE = ['EF', 'QO0D', 'B8', 'S5', 'Z2', 'G6', 'MNW', 'UV', 'HK', 'PR', 'T7', 'YV', 'CG', 'X4', 'A4', 'J3', 'I1L'];
// Two codes that look the same on a blurred screenshot have the same shape.
export const shape = (code) => [...String(code).toUpperCase().replace(/^KC-?/, '')].map((c) => ALIKE.find((g) => g.includes(c))?.[0] || c).join('');
const DAY = 86400000, KEEP_BODY = 14 * DAY, MAX_RETRIES = 3;
// Sign-in, reset and email-change codes are never kept: only that a code was sent.
const isPrivate = (m) => Boolean(m._private) || /\bcode\b/i.test(m.subject || '');
// Office, 3 Dec: the code is not labelled and not where anyone looks: six faint characters
// in the corner of the dark banner at the top (in nearly every screenshot), and the last
// line of the plain-text version. The log keeps it as KC-XXXXXX.
export const shortRef = (ref) => String(ref).replace(/^KC-/, '');
export function stamp(message, ref) {
  const code = shortRef(ref);
  const mark = `<div style="text-align:right;font:11px/1 Menlo,Consolas,monospace;letter-spacing:2px;color:#3b5c7a;margin-top:6px">${code}</div>`;
  return {
    ...message,
    text: message.text ? `${message.text}\n\n${code}` : message.text,
    html: message.html ? (message.html.includes('<!--kc-ref-->') ? message.html.replace('<!--kc-ref-->', mark) : `${message.html}<p style="font-size:10px;color:#c9ced8">${code}</p>`) : message.html,
  };
}
// What Resend says happened, in the office's words. Later news never goes backwards.
export const STATUS = { sent: 'sent', delivered: 'arrived', delivery_delayed: 'delayed', bounced: 'bounced', complained: 'marked as spam', failed: 'failed', suppressed: 'blocked by Resend', canceled: 'cancelled' };
const RANK = { waiting: 0, sent: 1, delayed: 2, arrived: 3, 'marked as spam': 4, bounced: 4, failed: 4, 'blocked by Resend': 4, cancelled: 4, 'not sent': 4, 'sending again': 0 };
const FINAL_BAD = new Set(['bounced', 'failed', 'blocked by Resend', 'not sent']);

// Resend signs each webhook (Svix): "v1,<base64 HMAC-SHA256 of id.timestamp.body>".
export function verifyWebhook(secret, headers, body, now = Date.now()) {
  const id = headers.get('svix-id'), ts = headers.get('svix-timestamp'), sigs = headers.get('svix-signature');
  if (!secret || !id || !ts || !sigs) return false;
  if (!Number(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64');
  const expected = Buffer.from(createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64'));
  return sigs.split(' ').some((s) => { const [v, sig] = s.split(','); const got = Buffer.from(sig || ''); return v === 'v1' && got.length === expected.length && timingSafeEqual(got, expected); });
}

export function createEmailLog({ pool, send, resendKey = () => '', fetcher = fetch, logger = console }) {
  let requeue = null; // set by the outbox: a failed email goes back in line
  const now = () => Date.now();
  async function upsert(ref, message, fields) {
    const to = (Array.isArray(message.to) ? message.to.join(', ') : String(message.to || '')).slice(0, 320);
    const body = isPrivate(message) ? null : pack({ ...message, _ref: ref });
    await pool.execute(`INSERT INTO dr_email_log (ref,created_at,updated_at,to_addr,subject,provider_id,status,detail,tries,message) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE updated_at=VALUES(updated_at), provider_id=COALESCE(VALUES(provider_id),provider_id), status=VALUES(status), detail=VALUES(detail), tries=tries+VALUES(tries)`,
      [ref, now(), now(), to, String(message.subject || '').slice(0, 300), fields.providerId || null, fields.status, fields.detail ? String(fields.detail).slice(0, 500) : null, fields.tries ?? 1, body]);
  }
  // Every email goes through here. The same email sent again keeps its code.
  async function sendMail(message) {
    message._ref ||= newRef(); // kept on the message, so an email waiting in the outbox keeps its code
    const ref = message._ref;
    const { _ref, _private, ...clean } = message;
    let result;
    try { result = await send(stamp(clean, ref)); }
    catch (error) {
      await upsert(ref, message, isLimitError(error) ? { status: 'waiting', detail: 'Waiting: the daily sending limit was reached.', tries: 0 } : { status: 'not sent', detail: error?.message || String(error) }).catch((e) => logger.error?.('Email log:', e.message));
      throw error;
    }
    await upsert(ref, message, { status: 'sent', providerId: result?.messageId || null, detail: null }).catch((e) => logger.error?.('Email log:', e.message));
    return { ...result, ref };
  }
  // News from Resend about one email.
  async function event(type, providerId, at = now()) {
    const status = STATUS[String(type).replace(/^email\./, '')];
    if (!status || !providerId) return { ignored: true };
    const [[row]] = await pool.query('SELECT * FROM dr_email_log WHERE provider_id=?', [providerId]);
    if (!row) return { unknown: true };
    if (row.status === status || (RANK[status] ?? 0) < (RANK[row.status] ?? 0)) return { kept: row.status };
    if (status === 'failed' && row.message && row.retries < MAX_RETRIES && requeue) {
      const message = unpack(row.message);
      await pool.execute('UPDATE dr_email_log SET status=?, detail=?, retries=retries+1, updated_at=? WHERE ref=?', ['sending again', `Resend could not deliver it; sending again (try ${row.retries + 2} of ${MAX_RETRIES + 1}).`, at, row.ref]);
      await requeue(message);
      return { retried: row.ref };
    }
    const detail = status === 'failed' ? (row.message ? 'Resend could not deliver it. Tried again three times.' : 'Resend could not deliver it. (A code is not sent again; the person can ask for a new one.)')
      : status === 'bounced' ? 'The address does not accept email (wrong or closed address). Not sent again.'
      : status === 'blocked by Resend' ? 'Resend would not send to this address because it bounced before.' : null;
    await pool.execute('UPDATE dr_email_log SET status=?, detail=?, updated_at=? WHERE ref=?', [status, detail, at, row.ref]);
    return { status };
  }
  // Without a webhook: read Resend's own list of recent emails (needs a full-access key).
  let blocked = '';
  async function sync({ days = 3 } = {}) {
    const key = resendKey();
    if (!key || blocked === key) return { skipped: true };
    const since = new Date(now() - days * DAY).toISOString().replace('T', ' ');
    let after = '', seen = 0, changed = 0;
    for (let page = 0; page < 50; page++) {
      const response = await fetcher(`https://api.resend.com/emails?limit=100${after ? `&after=${after}` : ''}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { if (response.status === 401 || response.status === 403) blocked = key; return { error: body.message || `status ${response.status}` }; }
      for (const e of body.data || []) { seen++; if (e.last_event && !(await event(e.last_event, e.id)).kept) changed++; }
      const last = (body.data || []).at(-1);
      if (!body.has_more || !last || String(last.created_at) < since) break;
      after = last.id;
    }
    return { seen, changed };
  }
  // The office's search: a code from a screenshot, an email address, a name's address, or
  // words of the subject. A code read off a blurred screenshot can be a letter out (F/E,
  // Q/O/0, B/8…): codes that differ only by look-alike characters are possible matches.
  async function search({ q = '', status = '', limit = 200, emails = [] } = {}) {
    const text = q.trim(), code = codeOf(text), where = [], args = [];
    let possible = false;
    const either = [];
    if (code) {
      const [all] = await pool.query('SELECT ref FROM dr_email_log');
      const exact = all.some((r) => r.ref === `KC-${code}`);
      const refs = exact ? [`KC-${code}`] : all.map((r) => r.ref).filter((ref) => shape(ref) === shape(code));
      possible = !exact && refs.length > 0;
      if (refs.length) { either.push(`ref IN (${refs.map(() => '?').join(',')})`); args.push(...refs); }
    }
    // A six-letter word may be a name as well as a code ("Dennis"): both are searched.
    if (text && !(code && /\d|^KC/i.test(text))) {
      const like = `%${text.toLowerCase()}%`;
      either.push('LOWER(to_addr) LIKE ?', 'LOWER(subject) LIKE ?'); args.push(like, like);
      if (emails.length) { either.push(`LOWER(to_addr) IN (${emails.map(() => '?').join(',')})`); args.push(...emails.map((e) => e.toLowerCase())); }
    }
    if (text) where.push(either.length ? `(${either.join(' OR ')})` : '1=0');
    if (status === 'problem') where.push(`status IN (${[...FINAL_BAD, 'marked as spam'].map(() => '?').join(',')})`), args.push(...FINAL_BAD, 'marked as spam');
    else if (status === 'waiting') where.push("status IN ('waiting','sending again','delayed')");
    const [rows] = await pool.query(`SELECT ref,created_at,updated_at,to_addr,subject,status,detail,tries,retries FROM dr_email_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ${Math.min(Number(limit) || 200, 500)}`, args);
    const [[counts]] = await pool.query(`SELECT COUNT(*) AS total, SUM(status='arrived') AS arrived, SUM(status IN ('bounced','failed','blocked by Resend','not sent','marked as spam')) AS problems FROM dr_email_log`);
    return { code, possible, rows: rows.map((r) => ({ ...r, created_at: Number(r.created_at), updated_at: Number(r.updated_at) })), counts: { total: Number(counts.total || 0), arrived: Number(counts.arrived || 0), problems: Number(counts.problems || 0) } };
  }
  // Kept emails are forgotten after 14 days; the line in the log stays.
  const forget = () => pool.execute('UPDATE dr_email_log SET message=NULL WHERE message IS NOT NULL AND created_at<?', [now() - KEEP_BODY]);
  return { sendMail, event, sync, search, forget, onRequeue: (fn) => { requeue = fn; }, syncBlocked: () => Boolean(blocked && blocked === resendKey()) };
}
