// Office, 13 Dec: a chairman (his normal sign-in) on /group/ works as the office for his own group only.
// Needs TEST_MYSQL_PORT; skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
const port = process.env.TEST_MYSQL_PORT;
test('a chairman sees and changes his own group only; settings and other groups are refused', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createApi } = await import('../../src/server/api.mjs');
  const { configuration } = await import('../../src/server/config.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `kc_chair_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    for (const [id, email] of [['kw', 'kw@example.com'], ['np', 'np@example.com'], ['xp', 'xp@example.com']]) await pool.execute('INSERT INTO dr_users (id,email) VALUES (?,?)', [id, email]);
    const ud = { organization: 'United Denominations', country: 'Ghana', city: 'Accra', gender: 'male', title: 'Pastor' };
    await transaction(pool, async conn => {
      const before = await readState(conn, true), after = structuredClone(before), y = after.year;
      after.profiles.push({ id: 'kw', role: 'bishop', name: 'Kwabena Asare Asamoa', referenceId: 'B116', bishopApproved: true }, { id: 'np', role: 'pastor', name: 'Yaw New', email: 'np@example.com' }, { id: 'xp', role: 'pastor', name: 'Esi Other', email: 'xp@example.com' });
      after.registrations.push(
        { userId: 'kw', year: y, status: 'confirmed', payment: 'verified', submittedAt: '2026-12-01T10:00:00Z', data: { ...ud, role: 'bishop', title: 'Bishop', name: 'Kwabena Asare Asamoa', referenceId: 'B116' } },
        { userId: 'np', year: y, status: 'unclaimed', payment: 'verified', submittedAt: '2026-12-10T10:00:00Z', data: { ...ud, role: 'pastor', name: 'Yaw New', firstName: 'Yaw', lastName: 'New', bishopId: 'B116', phone: '+233200000001' } },
        { userId: 'xp', year: y, status: 'unclaimed', payment: 'verified', submittedAt: '2026-12-10T10:00:00Z', data: { ...ud, role: 'pastor', name: 'Esi Other', firstName: 'Esi', lastName: 'Other', bishopId: 'B69', phone: '+233200000002' } });
      await persistState(conn, before, after);
    });
    const mails = [];
    let who = { id: 'kw', email: 'kw@example.com', office: false };
    const api = createApi({ pool, config: configuration({ DB_HOST: 'localhost', DB_NAME: 'db', DB_USER: 'user', DB_PASSWORD: 'test', APP_URL: 'https://kuriakecastle.org', SESSION_SECRET: 'x'.repeat(64), ADMIN_EMAILS: 'office@example.com', SITE_ACCESS_CODE: '1234', ADMIN_ACCESS_CODE: 'admin-test-code', SMTP_HOST: 'smtp.example.com', SMTP_USER: 'user', SMTP_PASSWORD: 'test', SMTP_FROM: 'office@example.com', R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'private', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test' }), auth: { actor: async () => who }, mailer: { sendMail: async (m) => { mails.push(m); return {}; } }, fetcher: async () => ({ ok: false }) });
    const base = 'https://kuriakecastle.org/api/registration';
    let door = 'group';
    const get = path => api(new Request(`${base}/${path}`, { headers: { 'x-kc-door': door } }));
    const act = (name, payload) => api(new Request(`${base}/action`, { method: 'POST', headers: { origin: 'https://kuriakecastle.org', 'content-type': 'application/json', 'x-kc-door': door }, body: JSON.stringify({ name, payload }) }));

    const snap = await (await get('snapshot')).json();
    assert.equal(snap.office, true); assert.equal(snap.chair.group, 'UD Ghana Central');
    assert.deepEqual(snap.registrations.map(r => r.userId).sort(), ['kw', 'np'], 'his group only');
    assert.equal((await get('settings')).status, 403);
    assert.equal((await get('accounts')).status, 403);
    assert.equal((await get('accounts/removed')).status, 403);

    { const r = await act('setStatus', { userId: 'xp', status: 'confirmed' }); assert.equal(r.status, 403, await r.text()); }
    assert.equal((await act('deleteRegistration', { userId: 'np' })).status, 403, 'never deleting');
    const ok = await act('officeEdit', { userId: 'np', data: { phone: '+233200000009', firstName: 'Changed' } });
    assert.equal(ok.status, 200, await ok.clone().text());
    const state = await transaction(pool, conn => readState(conn));
    const np = state.registrations.find(r => r.userId === 'np');
    assert.equal(np.data.phone, '+233200000009'); assert.equal(np.data.firstName, 'Yaw', 'the name stays');
    assert.equal(state.audit.at(-1).actor, 'kw', 'recorded as done by the chairman');

    // Emails to his group only, signed by him, replies to him.
    const sent = await api(new Request(`${base}/communication/send`, { method: 'POST', headers: { origin: 'https://kuriakecastle.org', 'content-type': 'application/json', 'x-kc-door': door }, body: JSON.stringify({ subject: 'Meeting', message: 'See you on Sunday.', audience: 'pastors' }) }));
    assert.equal(sent.status, 200, await sent.clone().text());
    assert.deepEqual(mails.map(m => m.to), ['np@example.com'], 'not the pastor of another group');
    assert.match(mails[0].text, /Chairman, UD Ghana Central/); assert.equal(mails[0].replyTo, 'kw@example.com');
    // On his own pages he is a member as before, with a button to his group's administration.
    door = 'member';
    const own = await (await get('snapshot')).json();
    assert.equal(own.office, false); assert.equal(own.chairOf, 'UD Ghana Central'); assert.equal(own.chair, undefined);
    door = 'group';
    // Someone who is not a chairman gets nothing on the group page.
    who = { id: 'xp', email: 'xp@example.com', office: false };
    const member = await (await get('snapshot')).json();
    assert.equal(member.office, false); assert.equal(member.chair, undefined);
    assert.equal((await act('setStatus', { userId: 'np', status: 'confirmed' })).status, 400);
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
