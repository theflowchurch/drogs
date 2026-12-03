import { createHash } from 'node:crypto';
// Who looked at whose details (office, 3 Dec, after an edited screenshot went round).
// A line each time a signed-in person opens someone's record, and each time a screenshot
// key (Print Screen; Cmd+Shift+3/4/5 on a Mac) reaches the page on a computer. Phones give
// websites no sign of a screenshot, so on a phone only the opening is recorded. A screenshot
// key also sends the office a Telegram message, when Telegram is set up.
export const WHAT = { opened: 'opened', screenshot: 'screenshot key' };
const SAME_VIEW_MS = 10 * 60000, TELL_EVERY_MS = 2 * 60000, KEEP_MS = 400 * 86400000;
const clip = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));

// "iPhone · Safari", "Windows · Chrome": enough to match a screenshot's look, nothing more.
export function deviceOf(agent = '') {
  const a = String(agent);
  const system = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Windows/.test(a) ? 'Windows' : /Mac OS X|Macintosh/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(a) ? 'Edge' : /OPR\/|Opera/.test(a) ? 'Opera' : /SamsungBrowser/.test(a) ? 'Samsung Internet' : /CriOS|Chrome\//.test(a) ? 'Chrome' : /FxiOS|Firefox\//.test(a) ? 'Firefox' : /Safari\//.test(a) ? 'Safari' : 'other browser';
  return `${system} · ${browser}`;
}

export function createViewLog({ pool, config = {}, fetcher = fetch, logger = console, now = () => Date.now() }) {
  const told = new Map(); // viewer → when the office was last told (no flood of messages)
  async function tell(text) {
    if (!config.telegram) return false;
    try {
      const response = await fetcher(`https://api.telegram.org/bot${config.telegram.token}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: config.telegram.chat, text, disable_web_page_preview: true }),
      });
      if (!response.ok) throw Error(`status ${response.status}`);
      return true;
    } catch (error) { logger.error?.('Telegram (screenshot key) failed', { type: error.name }); return false; }
  }
  // actor: who is signed in. input: { what, person, personName, page }. who: the viewer's name.
  async function record(actor, input = {}, { agent = '', ip = '', who = '', code = '' } = {}) {
    const what = input.what === 'screenshot' ? WHAT.screenshot : WHAT.opened;
    const person = clip(input.person, 64);
    if (what === WHAT.opened && !person) return { ignored: true };
    const at = now();
    if (what === WHAT.opened) {
      const [[seen]] = await pool.query('SELECT id FROM dr_view_log WHERE viewer_id=? AND person_id=? AND what=? AND viewed_at>? LIMIT 1', [actor.id, person, what, at - SAME_VIEW_MS]);
      if (seen) return { kept: true };
    }
    const ipHash = ip ? createHash('sha256').update(`${config.secret || ''}:${ip}`).digest('hex').slice(0, 16) : null;
    const device = deviceOf(agent);
    await pool.execute('INSERT INTO dr_view_log (viewed_at,viewer_id,viewer_email,office,what,person_id,person_name,page,device,ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [at, actor.id, clip(actor.email, 320) || '', actor.office ? 1 : 0, what, person, clip(input.personName, 200), clip(input.page, 300), device, ipHash]);
    let messaged = false;
    if (what === WHAT.screenshot && at - (told.get(actor.id) || 0) > TELL_EVERY_MS) {
      told.set(actor.id, at);
      const when = new Date(at).toISOString().replace('T', ' ').slice(0, 16);
      messaged = await tell(`Screenshot key pressed on the website\n${who ? `${who} · ` : ''}${actor.email}${actor.office ? ' (office)' : ''}${code ? `\nAccount code: ${code}` : ''}\nPage: ${input.page || '?'}${input.personName ? `\nLooking at: ${input.personName}` : ''}\n${device} · ${when} GMT\n\nPhones do not show screenshots to websites; this was a computer.`);
    }
    return { ok: true, messaged };
  }
  const shape = (r) => ({ ...r, viewed_at: Number(r.viewed_at), office: Boolean(r.office) });
  async function forPerson(person, limit = 100) {
    const [rows] = await pool.query('SELECT id,viewed_at,viewer_id,viewer_email,office,what,device,page FROM dr_view_log WHERE person_id=? ORDER BY viewed_at DESC LIMIT ?', [String(person), Math.min(Number(limit) || 100, 500)]);
    return rows.map(shape);
  }
  // The office's list: everything, or screenshot keys only; by words in a name, email or page.
  async function recent({ q = '', what = '', viewers = [], limit = 300 } = {}) {
    const where = [], args = [];
    if (what === 'screenshot') { where.push('what=?'); args.push(WHAT.screenshot); }
    const text = String(q).trim().toLowerCase();
    if (text) {
      const either = ['LOWER(viewer_email) LIKE ?', 'LOWER(person_name) LIKE ?', 'LOWER(page) LIKE ?', 'person_id=?'];
      args.push(`%${text}%`, `%${text}%`, `%${text}%`, String(q).trim());
      if (viewers.length) { either.push(`viewer_id IN (${viewers.map(() => '?').join(',')})`); args.push(...viewers); }
      where.push(`(${either.join(' OR ')})`);
    }
    const [rows] = await pool.query(`SELECT id,viewed_at,viewer_id,viewer_email,office,what,person_id,person_name,page,device FROM dr_view_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY viewed_at DESC LIMIT ${Math.min(Number(limit) || 300, 1000)}`, args);
    const [[counts]] = await pool.query('SELECT COUNT(*) AS total, SUM(what=?) AS screenshots FROM dr_view_log WHERE viewed_at>?', [WHAT.screenshot, now() - 7 * 86400000]);
    return { rows: rows.map(shape), counts: { week: Number(counts.total || 0), screenshots: Number(counts.screenshots || 0) } };
  }
  const forget = () => pool.execute('DELETE FROM dr_view_log WHERE viewed_at<?', [now() - KEEP_MS]);
  return { record, forPerson, recent, forget, telegram: () => Boolean(config.telegram) };
}
