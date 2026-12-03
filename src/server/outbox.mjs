import { randomUUID } from 'node:crypto';
// Emails waiting to be sent (office, 29 Nov). Resend has a daily limit (and a
// per-second one). An email it refuses for that reason is not lost: it waits in
// dr_outbox and goes out later, oldest first, once Resend takes emails again.
// Sign-in and email-change codes are never kept back ({ now: true }): a code is
// only useful at once, so the person sees the error and tries again.
const HOUR = 3600000, MINUTE = 60000;
export function isLimitError(error) {
  if (!error) return false;
  if (error.status === 429 || /quota|rate.?limit/i.test(error.code || '')) return true;
  const text = String(error.message || error.response || '');
  if (/daily (email )?(sending )?(quota|limit)|quota|rate.?limit|too many requests/i.test(text)) return true;
  // SMTP: a temporary refusal that names a limit.
  return [421, 450, 451, 452, 454].includes(Number(error.responseCode)) && /limit|quota|rate|too many/i.test(text);
}
// A daily limit is tried again hourly until it lifts; a per-second one in a minute.
const daily = (error) => /daily|quota/i.test(`${error?.code || ''} ${error?.message || ''}`);
export const retryAt = (error, now = Date.now()) => now + (daily(error) ? HOUR : MINUTE);

// Attachments read from disk keep their path; attached bytes are kept as base64.
export const pack = (message) => JSON.stringify({ ...message, attachments: (message.attachments || []).map((a) => (a.content ? { ...a, content: Buffer.from(a.content).toString('base64'), base64: true } : a)) });
export const unpack = (text) => { const m = JSON.parse(text); return { ...m, attachments: (m.attachments || []).map(({ base64, ...a }) => (base64 ? { ...a, content: Buffer.from(a.content, 'base64') } : a)) }; };

export function createOutbox({ pool, send, logger = console }) {
  const handlers = new Map();
  let limitedUntil = 0, flushing = false;
  async function keep(message, { kind = null, ref = null } = {}, error = null, now = Date.now()) {
    const next = error ? retryAt(error, now) : Math.max(limitedUntil, now + MINUTE);
    await pool.execute('INSERT INTO dr_outbox (id,created_at,next_at,tries,kind,ref,last_error,message) VALUES (?,?,?,?,?,?,?,?)',
      [randomUUID(), now, next, error ? 1 : 0, kind, ref == null ? null : JSON.stringify(ref), error ? String(error.message || error).slice(0, 500) : null, pack(message)]);
    return { queued: true };
  }
  // Send now; if the limit is reached, keep it for later and report { queued: true }.
  async function sendMail(message, options = {}) {
    if (options.now) return send(message);
    if (Date.now() < limitedUntil) return keep(message, options); // the limit is known to be reached: wait in line
    try { return await send(message); }
    catch (error) {
      if (!isLimitError(error)) throw error;
      limitedUntil = retryAt(error);
      logger.error?.('Email limit reached; the email will be sent later:', error.message);
      return keep(message, options, error);
    }
  }
  // Send what is due, oldest first; stop at the first refusal for the limit.
  async function flush(now = Date.now()) {
    if (flushing || now < limitedUntil) return { sent: 0 };
    flushing = true;
    let sent = 0;
    try {
      const [rows] = await pool.query('SELECT * FROM dr_outbox WHERE next_at<=? ORDER BY created_at LIMIT 100', [now]);
      for (const row of rows) {
        try { await send(unpack(row.message)); }
        catch (error) {
          if (isLimitError(error)) {
            limitedUntil = retryAt(error, now);
            await pool.execute('UPDATE dr_outbox SET next_at=?, last_error=? WHERE next_at<=?', [limitedUntil, String(error.message).slice(0, 500), now]);
            break;
          }
          // Anything else (a bad address, say): tried again hourly, given up after a day.
          if (row.tries + 1 >= 24) { await pool.execute('DELETE FROM dr_outbox WHERE id=?', [row.id]); logger.error?.('Gave up on a waiting email:', error.message); }
          else await pool.execute('UPDATE dr_outbox SET next_at=?, tries=tries+1, last_error=? WHERE id=?', [now + HOUR, String(error.message).slice(0, 500), row.id]);
          continue;
        }
        await pool.execute('DELETE FROM dr_outbox WHERE id=?', [row.id]);
        sent++;
        const done = row.kind && handlers.get(row.kind);
        if (done) await Promise.resolve(done(row.ref ? JSON.parse(row.ref) : null)).catch((e) => logger.error?.('After sending a waiting email:', e?.message || e));
      }
    } finally { flushing = false; }
    if (sent) logger.log?.(`Waiting emails sent: ${sent}`);
    return { sent };
  }
  async function waiting() {
    const [[row]] = await pool.query('SELECT COUNT(*) AS n, MIN(next_at) AS next FROM dr_outbox');
    return { count: Number(row?.n || 0), nextTry: row?.next ? new Date(Math.max(Number(row.next), Date.now())).toISOString() : '' };
  }
  // Something to do once a kept email has really gone (the pastor's reminder, say).
  const onSent = (kind, fn) => handlers.set(kind, fn);
  // An email Resend accepted but could not deliver goes back in line (office, 3 Dec).
  const later = (message) => keep(message);
  return { sendMail, flush, waiting, onSent, later };
}
