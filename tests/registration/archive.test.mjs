// Office, 12 Dec: removed accounts are kept and can be brought back. Needs a throwaway
// MySQL/MariaDB (TEST_MYSQL_PORT); skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { migrate, transaction, readState, persistState } from '../../src/server/database.mjs';
import { removeAccounts, readArchive, restoreArchived } from '../../src/server/accounts.mjs';

test('a removed account is kept with all its details and can be brought back', { skip: !process.env.TEST_MYSQL_PORT && 'no test database' }, async () => {
  const options = { host: '127.0.0.1', port: Number(process.env.TEST_MYSQL_PORT), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `drogs_archive_${Date.now()}`, root = await mysql.createConnection(options);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...options, database: db, connectionLimit: 2 });
  try {
    await migrate(pool);
    const reg = { userId: 'u1', year: 2027, status: 'unclaimed', submittedAt: '2026-12-01T00:00:00Z', claimWaitFrom: '2026-12-02T00:00:00Z', claimReminderAt: '2026-12-06T00:00:00Z', payment: 'verified', data: { name: 'Isaac Affum', role: 'pastor', phone: '+233200000000', dateOfBirth: '1980-01-01', bishopId: 'B55' } };
    await pool.execute('INSERT INTO dr_users VALUES (?,?)', ['u1', 'isaac@example.com']);
    await pool.execute('INSERT INTO dr_profiles VALUES (?,?)', ['u1', JSON.stringify({ id: 'u1', name: 'Isaac Affum', role: 'pastor', email: 'isaac@example.com' })]);
    await pool.execute('INSERT INTO dr_registrations (user_id,registration_year,photo_key,data) VALUES (?,?,?,?)', ['u1', 2027, 'p/u1.jpg', JSON.stringify(reg)]);
    await pool.execute('INSERT INTO dr_media VALUES (?,?,?,?,?,?)', ['p/u1.jpg', 'u1', 'portrait', 'image/jpeg', 100, 1]);
    await pool.execute('INSERT INTO dr_passwords VALUES (?,?,?)', ['u1', 'hash', 1]);
    await pool.execute('INSERT INTO dr_account_activity VALUES (?,?,?,?)', ['u1', 5, 6, 2]);
    await pool.execute('INSERT INTO dr_rosters VALUES (?,?,?,?)', ['r1', 'bishop', 2027, JSON.stringify({ name: 'Isaac', pastorId: 'u1' })]);
    await pool.execute('INSERT INTO dr_sessions VALUES (?,?,?)', ['t'.repeat(64), 'u1', 9]);

    assert.deepEqual(await removeAccounts(pool, { admins: [] }, { id: '', email: 'The site' }, { user: 'u1' }, 'Their bishop did not confirm them within a week'), { removed: 1 });
    for (const t of ['dr_users', 'dr_profiles', 'dr_registrations', 'dr_media', 'dr_passwords', 'dr_sessions']) assert.equal((await pool.query(`SELECT COUNT(*) n FROM ${t}`))[0][0].n, 0, t);

    const { data: [kept] } = await readArchive(pool, new URL('http://x/?search=affum'));
    assert.equal(kept.name, 'Isaac Affum'); assert.equal(kept.email, 'isaac@example.com'); assert.equal(kept.reason, 'Their bishop did not confirm them within a week');
    assert.equal(kept.registrations[0].data.phone, '+233200000000'); assert.equal(kept.registrations[0].payment, 'verified');

    const now = Date.parse('2026-12-12T10:00:00Z');
    assert.equal((await restoreArchived(pool, { email: 'office@example.com' }, { id: kept.id }, now)).restored, 1);
    const [[back]] = await pool.query('SELECT data FROM dr_registrations WHERE user_id="u1"');
    const data = typeof back.data === 'string' ? JSON.parse(back.data) : back.data;
    assert.equal(data.data.name, 'Isaac Affum'); assert.equal(data.payment, 'verified');
    assert.equal(data.claimWaitFrom, '2026-12-12T10:00:00.000Z', 'a fresh week for the bishop'); assert.equal(data.claimReminderAt, undefined);
    assert.equal((await pool.query('SELECT email FROM dr_users'))[0][0].email, 'isaac@example.com');
    assert.equal((await pool.query('SELECT COUNT(*) n FROM dr_passwords'))[0][0].n, 1);
    assert.equal((await pool.query('SELECT COUNT(*) n FROM dr_media'))[0][0].n, 1);
    const [[roster]] = await pool.query('SELECT data FROM dr_rosters WHERE id="r1"');
    assert.equal((typeof roster.data === 'string' ? JSON.parse(roster.data) : roster.data).pastorId, 'u1');
    // The copy stays, marked as brought back; it cannot be brought back twice.
    assert.ok((await readArchive(pool, new URL('http://x/'))).data[0].restoredAt);
    await assert.rejects(restoreArchived(pool, { email: 'o' }, { id: kept.id }), /already been brought back/);

    // If someone has since signed up again with that email, the office is told, nothing is overwritten.
    await removeAccounts(pool, { admins: [] }, { id: 'o', email: 'office@example.com' }, { user: 'u1' });
    await pool.execute('INSERT INTO dr_users VALUES (?,?)', ['u2', 'isaac@example.com']);
    const second = (await readArchive(pool, new URL('http://x/'))).data[0];
    assert.equal(second.reason, 'Deleted by the office'); assert.equal(second.removedBy, 'office@example.com');
    await assert.rejects(restoreArchived(pool, { email: 'o' }, { id: second.id }), /already has an account/);

    // A registration the office deletes (account stays) is kept too, and can come back.
    await pool.execute('DELETE FROM dr_users'); await pool.execute('INSERT INTO dr_users VALUES (?,?)', ['u3', 'ama@example.com']);
    await pool.execute('INSERT INTO dr_registrations (user_id,registration_year,data) VALUES (?,?,?)', ['u3', 2027, JSON.stringify({ userId: 'u3', year: 2027, status: 'confirmed', data: { name: 'Ama Mensah', role: 'pastor' } })]);
    await transaction(pool, async conn => { const before = await readState(conn, true); const after = structuredClone(before); after.registrations = after.registrations.filter(r => r.userId !== 'u3'); await persistState(conn, before, after); });
    assert.equal((await pool.query('SELECT COUNT(*) n FROM dr_registrations'))[0][0].n, 0);
    const third = (await readArchive(pool, new URL('http://x/?search=ama'))).data[0];
    assert.equal(third.name, 'Ama Mensah'); assert.equal(third.reason, '2027 registration deleted'); assert.equal(third.registrations[0].status, 'confirmed');
    await restoreArchived(pool, { email: 'o' }, { id: third.id });
    assert.equal((await pool.query('SELECT COUNT(*) n FROM dr_registrations WHERE user_id="u3"'))[0][0].n, 1);
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
