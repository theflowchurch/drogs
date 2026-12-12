// Office, 12 Dec: receipts waiting for the office are checked once more with the new rules.
import test from 'node:test';
import assert from 'node:assert/strict';
const port = process.env.TEST_MYSQL_PORT;
test('a waiting Mobile Money receipt is confirmed on the one-time re-check; others stay for the office', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createApi } = await import('../../src/server/api.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const db = `kc_recheck_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    await pool.execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?)', ['NOTICE_ONE_WEEK_2026_12_02', '2026-12-02T20:00:00.000Z', 0]);
    await pool.execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?)', ['NOTICE_CONFIRM_REMINDER_2026_12_12', '2026-12-01T00:00:00.000Z', 0]);
    const iso = new Date().toISOString();
    const pending = (id, extra) => ({ userId: id, year: 0, status: 'draft', payment: 'pending', amount: 20, quoteRates: { GHS: 11 }, proof: `db/${id}.jpg`, transactionId: `MP2612${id.toUpperCase()}9918`, createdAt: iso, paymentSubmittedAt: iso, receiptProblems: ['The receipt could not be read clearly enough to check it automatically.'], data: { role: 'pastor', name: id }, ...extra });
    await transaction(pool, async conn => {
      const before = await readState(conn, true), after = structuredClone(before);
      after.registrations.push({ ...pending('grace'), year: after.year }, { ...pending('kofi'), year: after.year }, { ...pending('ama'), year: after.year, paymentReviewedAt: iso });
      await persistState(conn, before, after);
    });
    const texts = { 'db/grace.jpg': 'You have sent GHS 242.00 to KURIAKE CASTLE LBG. Fee: GHS 2.42. Tax: GHS 0.00. Message KC-2027-5B5C7A Your Balance is GHS 7.24.', 'db/kofi.jpg': 'You have sent GHS 50.00 to KURIAKE CASTLE LBG.', 'db/ama.jpg': 'You have sent GHS 242.00 to KURIAKE CASTLE LBG.' };
    const { classifyReceipt } = await import('../../src/server/receipt-check.mjs');
    const storage = { receiptReport: async key => ({ ...classifyReceipt({ text: texts[key], confidence: 80 }), text: texts[key], aiSigns: '' }), bytes: async () => null };
    const api = createApi({ pool, storage, config: { admins: [], from: 'a@b.c' }, auth: { actor: async () => null }, mailer: { sendMail: async () => ({}) }, fetcher: async () => ({ ok: false }) });
    await api.sweepDeadlines();
    const regs = (await transaction(pool, c => readState(c, true))).registrations;
    const of = id => regs.find(r => r.userId === id);
    assert.equal(of('grace').payment, 'verified'); assert.ok(of('grace').paymentAutoVerified);
    assert.equal(of('kofi').payment, 'pending', 'wrong amount: still for the office');
    assert.match(of('kofi').receiptProblems.join(' '), /amount/);
    assert.equal(of('ama').payment, 'pending', 'the office already decided: left alone');
    const [[done]] = await pool.query('SELECT value FROM dr_config WHERE name=?', ['RECHECK_RECEIPTS_2026_12_12']);
    assert.deepEqual(JSON.parse(done.value), { checked: 2, confirmed: 1 });
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
