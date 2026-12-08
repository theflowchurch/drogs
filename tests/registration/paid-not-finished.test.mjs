import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction } from '../../src/registration/model.mjs';

// Office, 8 Dec (Bishop Morrison Addo): paid with Paystack but never came back to the site,
// so the payment was never recorded and the sign-up stayed unfinished.
const office = { id: 'o1', email: 'office@example.com', office: true };
const bishop = { id: 'bm', email: 'morrison@example.com' };
const refs = [{ id: 'B1', role: 'bishop', name: 'Morrison Addo', organization: 'United Denominations', denomination: 'Lighthouse Chapel International', city: 'Asamankese', country: 'Ghana' }];
const details = { role: 'bishop', name: 'Morrison Addo', firstName: 'Morrison', lastName: 'Addo', organization: 'United Denominations', denomination: 'Lighthouse Chapel International', country: 'Ghana', city: 'Asamankese', gender: 'male', dob: '1977-04-01', church: 'Asamankese', yearAppointed: '2010', yearOrdained: '2014', yearConsecrated: '2020', photo: 'bm/p.jpg', email: bishop.email, phone: '+233242957984', referenceId: 'B1' };

test('the office marks an unfinished sign-up paid and finishes it for them; they are confirmed as their own Submit would', () => {
  let s = applyAction(emptyState(), bishop, 'save', details, undefined, refs);
  assert.equal(s.registrations[0].status, 'draft');
  assert.throws(() => applyAction(s, office, 'officeSubmit', { userId: 'bm' }, undefined, refs), /payment is not in/);
  assert.throws(() => applyAction(s, bishop, 'officeSubmit', { userId: 'bm' }, undefined, refs), /Office access/);
  s = applyAction(s, office, 'markPaid', { userId: 'bm', paid: true, note: 'Paystack receipt sent by email' }, undefined, refs);
  assert.equal(s.registrations[0].payment, 'verified');
  s = applyAction(s, office, 'officeSubmit', { userId: 'bm' }, undefined, refs);
  const r = s.registrations[0];
  assert.equal(r.status, 'confirmed', 'a listed bishop is confirmed at once');
  assert.equal(r.submittedByOffice, 'o1');
  assert.ok(r.data.consentedAt);
  assert.throws(() => applyAction(s, office, 'officeSubmit', { userId: 'bm' }, undefined, refs), /not finished/);
});

test('a Paystack payment recorded by the server on an unfinished sign-up lets the office finish it', () => {
  let s = applyAction(emptyState(), bishop, 'save', details, undefined, refs);
  s = applyAction(s, bishop, 'recordPaystack', { reference: 'KC-1', amount: 117000, currency: 'GHS', expectedMinor: 117000 }, undefined, refs);
  assert.equal(s.registrations[0].payment, 'verified');
  s = applyAction(s, office, 'officeSubmit', { userId: 'bm' }, undefined, refs);
  assert.equal(s.registrations[0].status, 'confirmed');
  assert.equal(s.registrations[0].paymentMethod, 'paystack');
});

// Against a real database when one is given (as in CI and before publishing).
const port = process.env.TEST_MYSQL_PORT;
test('every 10 minutes, an unrecorded Paystack checkout is checked with Paystack and recorded once confirmed', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate, transaction, readState, persistState } = await import('../../src/server/database.mjs');
  const { createApi } = await import('../../src/server/api.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER, password: process.env.TEST_MYSQL_PASSWORD };
  const db = `kc_paystack_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    await pool.execute('INSERT INTO dr_users (id,email) VALUES (?,?)', ['bm', bishop.email]).catch(async () => pool.execute('INSERT INTO dr_users (id,email,created_at) VALUES (?,?,?)', ['bm', bishop.email, new Date()]));
    await transaction(pool, async (conn) => {
      const before = await readState(conn, true);
      const after = applyAction(before, bishop, 'save', details, undefined, refs);
      after.registrations[0].paystackQuotes = [{ userId: 'bm', role: 'bishop', year: after.year, usd: 100, rate: 11.7, amount: 117000, currency: 'GHS', expiresAt: Date.now() - 3600000, reference: 'KC-paid' }];
      await persistState(conn, before, after);
    });
    const asked = [];
    const fetcher = async (url) => {
      asked.push(url);
      const year = (await transaction(pool, (c) => readState(c))).year;
      const data = { status: 'success', amount: 117000, currency: 'GHS', reference: 'KC-paid', customer: { email: bishop.email }, metadata: { registrationUser: 'bm', registrationYear: year, quoteReference: 'KC-paid', custom_fields: [{ variable_name: 'registration', value: `${year} bishop` }] } };
      return { ok: true, json: async () => ({ status: true, data }) };
    };
    const api = createApi({ pool, config: { paystack: 'sk_test_x', admins: [], from: 'a@b.c' }, auth: { actor: async () => null }, mailer: { sendMail: async () => { throw Error('no email may be sent'); } }, fetcher });
    await api.sweepDeadlines();
    assert.ok(asked.some((u) => u.endsWith('/transaction/verify/KC-paid')));
    const r = (await transaction(pool, (c) => readState(c))).registrations[0];
    assert.equal(r.payment, 'verified');
    assert.equal(r.paystackReference, 'KC-paid');
    assert.equal(r.status, 'draft', 'still for the office (or them) to finish');
    const n = asked.length;
    await api.sweepDeadlines();
    assert.equal(asked.length, n, 'not asked again within 10 minutes');
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});
