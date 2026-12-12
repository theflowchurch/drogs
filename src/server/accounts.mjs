import { HttpError, emailAddress } from './auth.mjs';
export async function readAccounts(pool, config, url) {
  const search = (url.searchParams.get('search') || '').trim();
  const page = Number(url.searchParams.get('page') || 1);
  if (search.length > 254 || !Number.isInteger(page) || page < 1 || page > 1000000) throw new HttpError(400, 'Invalid account search or page.');
  // Matches the sign-in email, or the name/email on the profile or this year's registration (case-insensitive).
  const filter = " WHERE LOCATE(?,u.email)>0 OR LOCATE(?,LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.data,'$.name')),'')))>0 OR LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.data,'$.email')),''))>0 OR LOCATE(?,LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.data.name')),'')))>0 OR LOCATE(?,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.data.email')),''))>0";
  const joins = ' FROM dr_users u LEFT JOIN dr_profiles p ON p.id=u.id LEFT JOIN dr_registrations r ON r.user_id=u.id AND r.registration_year=(SELECT current_year FROM dr_settings WHERE id=1)';
  const term = search.toLowerCase(), params = [term, term, term, term, term];
  const [[counts]] = await pool.execute('SELECT COUNT(*) AS total'+joins+filter, params);
  const [rows] = await pool.execute(`SELECT u.id,u.email,p.data AS profile,a.signed_up_at,a.last_login_at,a.login_count,r.data AS registration${joins} LEFT JOIN dr_account_activity a ON a.user_id=u.id${filter} ORDER BY a.last_login_at DESC,u.id LIMIT 50 OFFSET ${(page - 1) * 50}`, params);
  const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
  return { total: counts.total, page, pageSize: 50, data: rows.map(r => {
    const profile = parse(r.profile), registration = parse(r.registration);
    return { id: r.id, email: registration?.data?.email || profile?.email || r.email, name: registration?.data?.name || profile?.name || '', role: profile?.role || registration?.data?.role || '',
      office: config.admins.includes(r.email), signedUpAt: r.signed_up_at ? Number(r.signed_up_at) : null,
      lastLoginAt: r.last_login_at ? Number(r.last_login_at) : null, loginCount: Number(r.login_count || 0),
      registrationStatus: registration?.status || 'not_started', registrationYear: registration?.year || null };
  }) };
}
export async function readLogins(pool, config, url) {
  const user = url.searchParams.get('user') || '', before = url.searchParams.get('before') || '';
  if (user.length > 36 || (before && !/^\d{1,20}$/.test(before))) throw new HttpError(400, 'Invalid login filter.');
  const filters = [], params = [];
  if (user) { filters.push('l.user_id=?'); params.push(user); }
  if (before) { filters.push('l.id<?'); params.push(before); }
  const [rows] = await pool.execute(`SELECT CAST(l.id AS CHAR) AS id,l.user_id AS userId,u.email,l.logged_in_at AS loggedInAt FROM dr_logins l JOIN dr_users u ON u.id=l.user_id${filters.length ? ' WHERE '+filters.join(' AND ') : ''} ORDER BY l.id DESC LIMIT 51`, params);
  return { data: rows.slice(0,50).map(r => ({...r, loggedInAt: Number(r.loggedInAt)})), nextCursor: rows.length > 50 ? rows[49].id : null };
}
// Remove one member account, or every account that is not an office member.
// Everything keyed to the user goes; roster rows that pointed at a removed
// pastor become unclaimed again so the bishop's list stays intact.
// Office, 12 Dec: nothing is fully deleted. Before an account goes, a full copy of what
// it had (profile, every year's registration, payment, photo record, password, lists it
// led, login history) is saved in dr_archive. Admin › Accounts › Removed accounts shows
// them and can bring one back. Sign-in sessions are not kept: they are only keys.
const KEPT = [['dr_users', 'id'], ['dr_profiles', 'id'], ['dr_registrations', 'user_id'], ['dr_rosters', 'bishop_id'], ['dr_media', 'owner_id'], ['dr_passwords', 'user_id'], ['dr_account_activity', 'user_id'], ['dr_logins', 'user_id']];
const GONE = [...KEPT, ['dr_sessions', 'user_id'], ['dr_login_failures', 'user_id']];
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const plain = row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v]));
export async function archiveAccount(pool, id, { reason, by }, now = Date.now()) {
  const saved = {};
  for (const [table, column] of KEPT) { const [rows] = await pool.execute(`SELECT * FROM ${table} WHERE ${column}=?`, [id]); saved[table] = rows.map(plain); }
  const [led] = await pool.execute("SELECT id FROM dr_rosters WHERE JSON_UNQUOTE(JSON_EXTRACT(data,'$.pastorId'))=?", [id]);
  saved.pastorOf = led.map(r => r.id);
  const profile = parse(saved.dr_profiles[0]?.data) || {};
  const latest = saved.dr_registrations.map(r => parse(r.data)).sort((a, b) => (b?.year || 0) - (a?.year || 0))[0];
  const email = saved.dr_users[0]?.email || '';
  await pool.execute('INSERT INTO dr_archive (user_id,email,name,role,removed_at,reason,removed_by,saved) VALUES (?,?,?,?,?,?,?,?)',
    [id, email, String(latest?.data?.name || profile.name || '').slice(0, 200), String(profile.role || latest?.data?.role || '').slice(0, 40), now, String(reason).slice(0, 200), String(by).slice(0, 320), JSON.stringify(saved)]);
}
export async function removeAccounts(pool, config, actor, body, reason = 'Deleted by the office') {
  const { user } = body || {};
  if (typeof user !== 'string' || !user || user.length > 36) throw new HttpError(400, 'Which account?');
  const [rows] = await pool.execute('SELECT id,email FROM dr_users WHERE id=?', [user]);
  const ids = rows.filter(r => !config.admins.includes(r.email) && r.id !== actor.id).map(r => r.id);
  if (!ids.length) return { removed: 0 };
  // The copy is made first; if it cannot be saved, nothing is removed.
  for (const id of ids) await archiveAccount(pool, id, { reason, by: actor.email || 'The site' });
  const marks = ids.map(() => '?').join(',');
  const run = sql => pool.execute(sql, ids);
  await run(`UPDATE dr_rosters SET data=JSON_REMOVE(data,'$.pastorId') WHERE JSON_UNQUOTE(JSON_EXTRACT(data,'$.pastorId')) IN (${marks})`);
  for (const [table, column] of GONE.slice().reverse()) await run(`DELETE FROM ${table} WHERE ${column} IN (${marks})`);
  return { removed: ids.length };
}
export async function readArchive(pool, url) {
  const search = (url.searchParams.get('search') || '').trim().toLowerCase();
  if (search.length > 254) throw new HttpError(400, 'Invalid search.');
  const [rows] = await pool.execute("SELECT id,user_id,email,name,role,removed_at,reason,removed_by,saved,restored_at,restored_by FROM dr_archive WHERE LOCATE(?,LOWER(email))>0 OR LOCATE(?,LOWER(COALESCE(name,'')))>0 ORDER BY removed_at DESC LIMIT 200", [search, search]);
  return { data: rows.map(r => {
    const saved = parse(r.saved) || {};
    const registrations = (saved.dr_registrations || []).map(x => parse(x.data)).filter(Boolean).sort((a, b) => (b.year || 0) - (a.year || 0));
    return { id: String(r.id), userId: r.user_id, email: r.email, name: r.name || '', role: r.role || '', removedAt: Number(r.removed_at), reason: r.reason, removedBy: r.removed_by,
      restoredAt: r.restored_at ? Number(r.restored_at) : null, restoredBy: r.restored_by || '',
      profile: parse(saved.dr_profiles?.[0]?.data) || null, registrations, signedUpAt: Number(saved.dr_account_activity?.[0]?.signed_up_at) || null };
  }) };
}
// Office, 12 Dec: people removed before copies were kept can be added to Removed accounts
// from a file made from a database backup. Nothing goes on the site until Bring back is pressed.
export async function importArchive(pool, actor, body, now = Date.now()) {
  if (body?.kind !== 'kuriake-removed-accounts' || !Array.isArray(body.accounts) || !body.accounts.length || body.accounts.length > 100) throw new HttpError(400, 'This is not a removed-accounts file.');
  const from = String(body.from || 'a backup').replace(/[^\w ,.()-]/g, '').slice(0, 80);
  const tables = new Map(KEPT);
  let added = 0, already = 0, onSite = 0, waiting = 0;
  for (const a of body.accounts) {
    const id = a?.userId, saved = a?.saved;
    if (typeof id !== 'string' || !/^[\w-]{1,36}$/.test(id) || !saved || typeof saved !== 'object' || Array.isArray(saved)) throw new HttpError(400, 'This file is damaged.');
    for (const [key, rows] of Object.entries(saved)) {
      if (!Array.isArray(rows)) throw new HttpError(400, 'This file is damaged.');
      if (key === 'pastorOf') { if (!rows.every(r => typeof r === 'string' && r.length <= 64)) throw new HttpError(400, 'This file is damaged.'); continue; }
      const column = tables.get(key);
      if (!column || rows.some(r => !r || typeof r !== 'object' || r[column] !== id)) throw new HttpError(400, 'This file is damaged.');
    }
    if (!saved.dr_users?.[0]?.email) throw new HttpError(400, 'This file is damaged.');
    const [[live]] = await pool.execute('SELECT id FROM dr_users WHERE id=?', [id]);
    if (live) { onSite++; continue; }
    const [[copy]] = await pool.execute('SELECT id FROM dr_archive WHERE user_id=? AND restored_at IS NULL', [id]);
    if (copy) { already++; continue; }
    const profile = parse(saved.dr_profiles?.[0]?.data) || {};
    const latest = (saved.dr_registrations || []).map(r => parse(r.data)).sort((x, y) => (y?.year || 0) - (x?.year || 0))[0];
    // Office, 12 Dec: they come back on their own accounts, but their bishop must confirm them again.
    const [made] = await pool.execute('INSERT INTO dr_archive (user_id,email,name,role,removed_at,reason,removed_by,saved) VALUES (?,?,?,?,?,?,?,?)',
      [id, String(saved.dr_users[0].email).slice(0, 320), String(latest?.data?.name || profile.name || '').slice(0, 200), String(profile.role || latest?.data?.role || '').slice(0, 40), now, `Added from ${from}`.slice(0, 200), String(actor.email || '').slice(0, 320), JSON.stringify({ ...saved, reconfirm: true })]);
    try { await restoreArchived(pool, actor, { id: String(made.insertId) }, now); added++; }
    catch (error) { if (!(error instanceof HttpError)) throw error; waiting++; }
  }
  return { added, already, onSite, waiting };
}
// Bring a removed account back: every saved row goes back as it was. A registration that
// was waiting for a bishop gets a fresh week from today, so the deadline does not take it again.
export async function restoreArchived(pool, actor, body, now = Date.now()) {
  const id = String(body?.id || '');
  if (!/^\d{1,20}$/.test(id)) throw new HttpError(400, 'Which removed account?');
  const [[row]] = await pool.execute('SELECT * FROM dr_archive WHERE id=?', [id]);
  if (!row) throw new HttpError(404, 'That removed account was not found.');
  if (row.restored_at) throw new HttpError(409, 'This account has already been brought back.');
  const saved = parse(row.saved) || {};
  if (saved.dr_users?.length) {
    const [[taken]] = await pool.execute('SELECT id FROM dr_users WHERE email=? OR id=?', [row.email, row.user_id]);
    if (taken) throw new HttpError(409, `${row.email} already has an account on the site now. Delete or change that account first, then bring this one back.`);
  } else {
    // Only a registration or record was deleted; the account itself is still there.
    const [[account]] = await pool.execute('SELECT id FROM dr_users WHERE id=?', [row.user_id]);
    if (!account) throw new HttpError(409, 'Their account has since been removed too. Bring back the account first (it is lower down this list).');
    for (const r of saved.dr_registrations || []) {
      const [[again]] = await pool.execute('SELECT 1 AS yes FROM dr_registrations WHERE user_id=? AND registration_year=?', [r.user_id, r.registration_year]);
      if (again) throw new HttpError(409, `They have registered again for ${r.registration_year}, so the deleted one cannot replace it.`);
    }
  }
  for (const [table] of KEPT) for (const original of saved[table] || []) {
    const r = { ...original };
    if (table === 'dr_registrations') {
      const data = parse(r.data);
      // From a backup (12 Dec): their bishop confirms them again, with a fresh week, as when the office sets someone back to waiting.
      if (saved.reconfirm && data?.data?.role === 'pastor' && data.status === 'confirmed') { data.status = 'unclaimed'; data.holdMatch = true; }
      if (data?.status === 'unclaimed') { data.claimWaitFrom = new Date(now).toISOString(); delete data.claimReminderAt; delete data.claimReminderQueuedAt; }
      r.data = data;
    }
    const columns = Object.keys(r).filter(c => /^\w+$/.test(c));
    const values = columns.map(c => r[c] !== null && typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c]);
    await pool.execute(`INSERT IGNORE INTO ${table} (${columns.map(c => '`' + c + '`').join(',')}) VALUES (${columns.map(() => '?').join(',')})`, values);
  }
  if (!saved.reconfirm) for (const rosterId of saved.pastorOf || []) await pool.execute("UPDATE dr_rosters SET data=JSON_SET(data,'$.pastorId',?) WHERE id=? AND JSON_EXTRACT(data,'$.pastorId') IS NULL", [row.user_id, rosterId]);
  await pool.execute('UPDATE dr_archive SET restored_at=?, restored_by=? WHERE id=?', [now, String(actor.email || '').slice(0, 320), id]);
  return { restored: 1, name: row.name, email: row.email };
}
// Changing the email someone signs in with (17 Nov). The office may do it
// directly; a member does it after proving the new address with a code. The
// email on their registration follows, so codes and notices go to the new one.
export async function changeAccountEmail(pool, config, userId, value) {
  const email = emailAddress(value);
  if (typeof userId !== 'string' || !userId || userId.length > 36) throw new HttpError(400, 'Which account?');
  const { transaction, readState, persistState } = await import('./database.mjs');
  return transaction(pool, async conn => {
    const [[user]] = await conn.execute('SELECT id,email FROM dr_users WHERE id=? FOR UPDATE', [userId]);
    if (!user) throw new HttpError(404, 'That account no longer exists.');
    if (config.admins.includes(user.email)) throw new HttpError(400, 'Office emails are changed under Office access.');
    if (user.email === email) return { email };
    const [[taken]] = await conn.execute('SELECT id FROM dr_users WHERE email=?', [email]);
    if (taken) throw new HttpError(409, 'That email address is already used by another account.');
    await conn.execute('UPDATE dr_users SET email=? WHERE id=?', [email, userId]);
    const before = await readState(conn, true), after = structuredClone(before);
    for (const r of after.registrations) if (r.userId === userId) r.data = { ...r.data, email };
    for (const p of after.profiles) if (p.id === userId) p.email = email;
    await persistState(conn, before, after);
    return { email };
  });
}
