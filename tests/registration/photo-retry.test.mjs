// Office, 12 Dec: photos given up on while the Gemini key did not work get fresh tries
// once a working key is saved. Needs TEST_MYSQL_PORT; skipped otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
const port = process.env.TEST_MYSQL_PORT;
test('photos given up on are tried again; edited, checked and noted photos are left alone', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createAutoPhoto } = await import('../../src/server/auto-photo.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `kc_photo_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    const data = { role: 'pastor', title: 'Pastor', name: 'X', gender: 'male', organization: 'United Denominations', denomination: 'THE MEGA CHURCH', photo: 'u/portrait/a.webp' };
    const seen = { autoPhotoSource: 'u/portrait/a.webp' };
    await transaction(pool, async conn => {
      const before = await readState(conn, true), after = structuredClone(before), y = after.year;
      after.registrations.push(
        { userId: 'gaveup', year: y, status: 'confirmed', data, ...seen, autoPhotoTries: 3, autoPhotoFailed: true, autoPhotoError: 'Gemini 400: API key not valid' },
        { userId: 'trying', year: y, status: 'confirmed', data, ...seen, autoPhotoTries: 2, autoPhotoError: 'Gemini 429: quota' },
        { userId: 'edited', year: y, status: 'confirmed', data, ...seen, autoPhoto: 'u/portrait/b.webp' },
        { userId: 'noted', year: y, status: 'confirmed', data, ...seen, autoPhotoNote: 'The photo looks like a woman' },
        { userId: 'lastyear', year: y - 1, status: 'confirmed', data, ...seen, autoPhotoTries: 3, autoPhotoFailed: true, autoPhotoError: 'x' });
      await persistState(conn, before, after);
    });
    const auto = createAutoPhoto({ pool, config: { photoKey: 'k' }, storage: {}, logger: { error() {} } });
    assert.equal(await auto.retryFailed(), 2);
    const state = await transaction(pool, conn => readState(conn, true));
    const by = id => state.registrations.find(r => r.userId === id);
    for (const id of ['gaveup', 'trying']) { assert.equal(by(id).autoPhotoFailed, false); assert.equal(by(id).autoPhotoTries, 0); assert.equal(by(id).autoPhotoError, ''); }
    assert.equal(by('edited').autoPhoto, 'u/portrait/b.webp');
    assert.equal(by('noted').autoPhotoNote, 'The photo looks like a woman');
    assert.equal(by('lastyear').autoPhotoFailed, true, 'only this year');
    assert.equal(await auto.retryFailed(), 0, 'nothing left to retry');
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
