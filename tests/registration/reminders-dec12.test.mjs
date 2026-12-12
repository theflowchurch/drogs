// Office, 12 Dec: one reminder to pastors waiting for their bishop and to their bishops;
// a weekly "please check your details" to members whose church or bishop does not fit.
import test from 'node:test';
import assert from 'node:assert/strict';
const port = process.env.TEST_MYSQL_PORT;
test('one-time confirm reminders, and weekly details reminders until put right', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createApi } = await import('../../src/server/api.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `kc_remind_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    // On the live site the 2 Dec once-only notice was done long ago.
    await pool.execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?)', ['NOTICE_ONE_WEEK_2026_12_02', '2026-12-02T20:00:00.000Z', 0]);
    for (const [id, email] of [['b1', 'bishop@example.com'], ['p1', 'ama@example.com'], ['p2', 'kofi@example.com']]) await pool.execute('INSERT INTO dr_users (id,email) VALUES (?,?)', [id, email]);
    const day = 86400000, t0 = Date.now();
    const church = { organization: 'United Denominations', denomination: 'THE MEGA CHURCH', country: 'Ghana', city: 'Accra' };
    await transaction(pool, async conn => {
      const before = await readState(conn, true), after = structuredClone(before), y = after.year;
      const iso = t => new Date(t).toISOString();
      after.profiles.push({ id: 'b1', role: 'bishop', name: 'Kwame Testbishop', email: 'bishop@example.com', bishopApproved: true }, { id: 'p1', role: 'pastor', name: 'Ama Testpastor' }, { id: 'p2', role: 'pastor', name: 'Kofi Testpastor' });
      after.registrations.push(
        { userId: 'b1', year: y, status: 'confirmed', payment: 'verified', submittedAt: iso(t0 - 5 * day), data: { ...church, role: 'bishop', title: 'Bishop', name: 'Kwame Testbishop', email: 'bishop@example.com' } },
        { userId: 'p1', year: y, status: 'unclaimed', payment: 'verified', submittedAt: iso(t0 - 2 * day), data: { ...church, role: 'pastor', title: 'Pastor', name: 'Ama Testpastor', bishopId: 'b1' } },
        { userId: 'p2', year: y, status: 'confirmed', payment: 'verified', submittedAt: iso(t0 - 9 * day), data: { ...church, denomination: 'NO SUCH CHURCH ANYWHERE', role: 'pastor', title: 'Pastor', name: 'Kofi Testpastor', bishopId: 'b1' } });
      // A deadline for their denomination in 3 days, before their bishop's week is up.
      after.deadline = { ...(after.deadline || {}), scheduled: [{ kind: 'denomination', name: 'THE MEGA CHURCH', date: iso(t0 + 3 * day).slice(0, 10), by: 'o' }] };
      await persistState(conn, before, after);
    });
    const groupDay = new Date(t0 + 3 * day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const mails = [];
    const api = createApi({ pool, config: { admins: [], from: 'a@b.c' }, auth: { actor: async () => null }, mailer: { sendMail: async m => { mails.push(m); return {}; } }, fetcher: async () => ({ ok: false }) });
    await api.sweepDeadlines(t0);
    const to = who => mails.filter(m => String(m.to).includes(who)).map(m => m.subject);
    assert.equal(to('ama@').length, 1); assert.equal(to('ama@')[0], `Reminder: your bishop must confirm you by ${groupDay}`);
    assert.match(mails.find(m => String(m.to).includes('ama@')).text, /taken off the directory/);
    assert.equal(to('bishop@').length, 1); assert.equal(to('bishop@')[0], `Reminder: please confirm Pastor Ama Testpastor by ${groupDay}`);
    assert.match(mails.find(m => String(m.to).includes('bishop@')).text, /Dear Bishop Kwame/);
    assert.deepEqual(to('kofi@'), ['Please check your details on Kuriake Castle']);
    assert.doesNotMatch(mails.find(m => String(m.to).includes('kofi@')).text, /structure/i);

    // Later the same day, and a few days on: nobody is emailed again.
    mails.length = 0;
    await api.sweepDeadlines(t0 + 2 * 3600000);
    await api.sweepDeadlines(t0 + 3 * day);
    assert.deepEqual(mails.map(m => m.subject), []);
    // A week on, still not put right: the details reminder again (and only that).
    await api.sweepDeadlines(t0 + 7 * day + 3600000);
    assert.deepEqual(to('kofi@'), ['Please check your details on Kuriake Castle']);
    // Put right: no more.
    await transaction(pool, async conn => { const before = await readState(conn, true), after = structuredClone(before); after.registrations.find(r => r.userId === 'p2').data.denomination = 'THE MEGA CHURCH'; await persistState(conn, before, after); });
    mails.length = 0;
    await api.sweepDeadlines(t0 + 15 * day);
    assert.deepEqual(to('kofi@'), []);
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});

test('several copies of the site sweeping at the same moment send each email once', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createApi } = await import('../../src/server/api.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `kc_lock_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pools = [0, 1, 2, 3].map(() => mysql.createPool({ ...o, database: db, connectionLimit: 3 }));
  try {
    await migrate(pools[0]);
    await pools[0].execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?)', ['NOTICE_ONE_WEEK_2026_12_02', '2026-12-02T20:00:00.000Z', 0]);
    for (const [id, email] of [['b1', 'bishop@example.com'], ['p1', 'ama@example.com']]) await pools[0].execute('INSERT INTO dr_users (id,email) VALUES (?,?)', [id, email]);
    const t0 = Date.now(), day = 86400000, iso = t => new Date(t).toISOString();
    const church = { organization: 'United Denominations', denomination: 'THE MEGA CHURCH', country: 'Ghana', city: 'Accra' };
    await transaction(pools[0], async conn => {
      const before = await readState(conn, true), after = structuredClone(before), y = after.year;
      after.profiles.push({ id: 'b1', role: 'bishop', name: 'Kwame Testbishop', email: 'bishop@example.com', bishopApproved: true }, { id: 'p1', role: 'pastor', name: 'Ama Testpastor' });
      after.registrations.push({ userId: 'b1', year: y, status: 'confirmed', payment: 'verified', submittedAt: iso(t0 - 5 * day), data: { ...church, role: 'bishop', title: 'Bishop', name: 'Kwame Testbishop', email: 'bishop@example.com' } },
        { userId: 'p1', year: y, status: 'unclaimed', payment: 'verified', submittedAt: iso(t0 - 2 * day), data: { ...church, role: 'pastor', title: 'Pastor', name: 'Ama Testpastor', bishopId: 'b1' } });
      await persistState(conn, before, after);
    });
    const mails = [];
    const apis = pools.map(pool => createApi({ pool, config: { admins: [], from: 'a@b.c' }, auth: { actor: async () => null }, mailer: { sendMail: async m => { mails.push(m); await new Promise(r => setTimeout(r, 20)); return {}; } }, fetcher: async () => ({ ok: false }) }));
    await Promise.all(apis.map(api => api.sweepDeadlines(t0)));
    await Promise.all(apis.map(api => api.sweepDeadlines(t0 + 60000)));
    assert.equal(mails.filter(m => String(m.to).includes('ama@')).length, 1);
    assert.equal(mails.filter(m => String(m.to).includes('bishop@')).length, 1);
  } finally { for (const p of pools) await p.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
