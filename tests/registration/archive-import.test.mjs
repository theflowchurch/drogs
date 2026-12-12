// Office, 12 Dec: people removed before copies were kept are added to Removed accounts from
// a file made from a database backup, then brought back. Needs TEST_MYSQL_PORT; skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { migrate } from '../../src/server/database.mjs';
import { importArchive, readArchive, restoreArchived } from '../../src/server/accounts.mjs';

const saved = id => ({
  dr_users: [{ id, email: `${id}@example.com` }],
  dr_profiles: [{ id, data: JSON.stringify({ id, name: `Pastor ${id}`, role: 'pastor' }) }],
  dr_registrations: [{ user_id: id, registration_year: 2027, photo_key: null, data: JSON.stringify({ userId: id, year: 2027, status: 'confirmed', payment: 'verified', data: { name: `Pastor ${id}`, role: 'pastor', bishopId: 'B1' } }) }],
  dr_rosters: [], dr_media: [], dr_passwords: [{ user_id: id, password_hash: 'hash', updated_at: 1 }],
  dr_account_activity: [], dr_logins: [], pastorOf: ['r1'],
});

test('removed accounts can be added from a backup file and brought back', { skip: !process.env.TEST_MYSQL_PORT && 'no test database' }, async () => {
  const options = { host: '127.0.0.1', port: Number(process.env.TEST_MYSQL_PORT), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `drogs_import_${Date.now()}`, root = await mysql.createConnection(options);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...options, database: db, connectionLimit: 2 });
  try {
    await migrate(pool);
    await pool.execute('INSERT INTO dr_rosters VALUES (?,?,?,?)', ['r1', 'bishop', 2027, JSON.stringify({ name: 'Pastor p1' })]);
    await pool.execute('INSERT INTO dr_users VALUES (?,?)', ['p3', 'p3@example.com']);
    const file = { kind: 'kuriake-removed-accounts', from: 'the backup of 10 December 2026', accounts: [{ userId: 'p1', saved: saved('p1') }, { userId: 'p2', saved: saved('p2') }, { userId: 'p3', saved: saved('p3') }] };
    const office = { email: 'office@example.com' };

    // p3 is still on the site, so is not added; the others are listed, not yet on the site.
    assert.deepEqual(await importArchive(pool, office, file, 5), { added: 2, already: 0, onSite: 1 });
    assert.equal((await pool.query('SELECT COUNT(*) n FROM dr_users'))[0][0].n, 1);
    const list = (await readArchive(pool, new URL('http://x/'))).data;
    assert.deepEqual(list.map(p => p.name).sort(), ['Pastor p1', 'Pastor p2']);
    assert.equal(list[0].reason, 'Added from the backup of 10 December 2026'); assert.equal(list[0].removedBy, 'office@example.com');
    // The same file again adds no one twice.
    assert.deepEqual(await importArchive(pool, office, file), { added: 0, already: 2, onSite: 1 });

    const p1 = list.find(p => p.name === 'Pastor p1');
    await restoreArchived(pool, office, { id: p1.id }, Date.parse('2026-12-12T10:00:00Z'));
    const [[reg]] = await pool.query('SELECT data FROM dr_registrations WHERE user_id="p1"');
    assert.equal((typeof reg.data === "string" ? JSON.parse(reg.data) : reg.data).status, 'confirmed', 'confirmed and paid as they were');
    const [[roster]] = await pool.query('SELECT data FROM dr_rosters WHERE id="r1"');
    assert.equal((typeof roster.data === "string" ? JSON.parse(roster.data) : roster.data).pastorId, 'p1', 'linked to the bishop again');

    // Anything that is not a clean file is refused and nothing is added.
    await assert.rejects(importArchive(pool, office, { kind: 'x', accounts: [] }), /not a removed-accounts file/);
    const bad = saved('p9'); bad.dr_registrations[0].user_id = 'someone-else';
    await assert.rejects(importArchive(pool, office, { ...file, accounts: [{ userId: 'p9', saved: bad }] }), /damaged/);
    await assert.rejects(importArchive(pool, office, { ...file, accounts: [{ userId: 'p9', saved: { ...saved('p9'), dr_config: [] } }] }), /damaged/);
    assert.equal((await pool.query("SELECT COUNT(*) n FROM dr_archive WHERE user_id='p9'"))[0][0].n, 0);
  } finally {
    await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end();
  }
});
