import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { newRef, normalRef, stamp, verifyWebhook, createEmailLog } from '../../src/server/email-log.mjs';
import { brandedMail } from '../../src/server/mail.mjs';

// Office, 3 Dec: every email carries its own reference code; Resend's news is signed.
test('reference codes are easy to read off a screenshot and found however they are typed', () => {
  for (let i = 0; i < 200; i++) assert.match(newRef(), /^KC-[2-9A-HJKMNP-Z]{6}$/);
  assert.equal(normalRef('kc-7f3q2m'), 'KC-7F3Q2M');
  assert.equal(normalRef('Ref: KC 7F3Q2M'), 'KC-7F3Q2M');
  assert.equal(normalRef('KC7F3Q2M'), 'KC-7F3Q2M');
  assert.equal(normalRef('Pastor Maurice'), '');
});

test('the code sits unlabelled and faint in the top banner, and at the end of the text', () => {
  const mail = stamp(brandedMail({ from: 'a@b.c', to: 'x@y.z', subject: 'You are now in good standing for 2027', text: 'Dear Pastor Ama,' }), 'KC-7F3Q2M');
  assert.match(mail.text, /\n\n7F3Q2M$/);
  const banner = mail.html.slice(0, mail.html.indexOf('Dear Pastor'));
  assert.match(banner, />7F3Q2M<\/div>/); // in the banner, before the message
  assert.doesNotMatch(mail.html, /Ref|KC-|kc-ref/);
  assert.doesNotMatch(mail.html, /<a\s/i); // still no links in any email
  assert.equal(normalRef('7f3q2m'), 'KC-7F3Q2M'); // the office types just the six characters
});

test('only Resend (with the saved secret) can report on an email', () => {
  const secret = `whsec_${Buffer.from('a-test-signing-secret').toString('base64')}`;
  const body = JSON.stringify({ type: 'email.failed', data: { email_id: 'abc' } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac('sha256', Buffer.from('a-test-signing-secret')).update(`msg_1.${ts}.${body}`).digest('base64');
  const headers = (s, t = ts) => new Headers({ 'svix-id': 'msg_1', 'svix-timestamp': t, 'svix-signature': s });
  assert.equal(verifyWebhook(secret, headers(`v1,${sig}`), body), true);
  assert.equal(verifyWebhook(secret, headers(`v1,${sig}`), body.replace('failed', 'delivered')), false); // changed on the way
  assert.equal(verifyWebhook(secret, headers('v1,bm90LXRoZS1zaWduYXR1cmU=')), false);
  assert.equal(verifyWebhook(secret, headers(`v1,${sig}`, String(Number(ts) - 3600)), body), false); // too old to replay
  assert.equal(verifyWebhook('', headers(`v1,${sig}`), body), false); // no secret saved: nothing accepted
});

// Against a real database when one is given (as in CI and before publishing).
const port = process.env.TEST_MYSQL_PORT;
test('the log: codes kept, failed emails sent again with the same code, bounces not, codes never stored', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate } = await import('../../src/server/database.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER, password: process.env.TEST_MYSQL_PASSWORD };
  const db = `kc_emaillog_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    const sent = []; let n = 0;
    const log = createEmailLog({ pool, send: async (m) => { sent.push(m); return { messageId: `re_${++n}` }; }, logger: { error() {} } });
    const again = []; log.onRequeue((m) => again.push(m));
    const a = await log.sendMail(brandedMail({ from: 'a@b.c', to: 'maurice@example.com', subject: 'You are now in good standing for 2027', text: 'Dear Pastor Maurice,' }));
    assert.match(sent[0].text, new RegExp(`${a.ref.slice(3)}$`));
    const found = await log.search({ q: a.ref.toLowerCase() });
    assert.equal(found.rows.length, 1);
    assert.equal(found.rows[0].to_addr, 'maurice@example.com');
    // Resend: delivered, then nothing can make it look undelivered.
    await log.event('email.delivered', 're_1');
    await log.event('email.sent', 're_1');
    assert.equal((await log.search({ q: a.ref })).rows[0].status, 'arrived');
    // A failed email goes back in line with the same code, and is stamped once only.
    const b = await log.sendMail(brandedMail({ from: 'a@b.c', to: 'dennis@example.com', subject: 'You are now in good standing for 2027', text: 'Dear Pastor Dennis,' }));
    assert.deepEqual(await log.event('email.failed', 're_2'), { retried: b.ref });
    assert.equal(again[0]._ref, b.ref);
    await log.sendMail(again[0]);
    assert.equal(sent.at(-1).text.split(b.ref.slice(3)).length, 2); // stamped once only
    assert.equal((await log.search({ q: b.ref })).rows[0].status, 'sent');
    // After three more failures it stops and says so.
    for (let i = 0; i < 3; i++) { await log.event('email.failed', `re_${n}`); if (again.length > i + 1) await log.sendMail(again.at(-1)); }
    await log.event('email.failed', `re_${n}`);
    const gaveUp = (await log.search({ q: b.ref })).rows[0];
    assert.equal(gaveUp.status, 'failed');
    assert.equal(gaveUp.retries, 3);
    // A bounce (an address that does not work) is not sent again.
    const c = await log.sendMail({ from: 'a@b.c', to: 'nobody@example.com', subject: 'Pastor X has registered under you', text: 'x' });
    const before = again.length;
    await log.event('email.bounced', `re_${n}`);
    assert.equal(again.length, before);
    assert.equal((await log.search({ q: c.ref })).rows[0].status, 'bounced');
    assert.equal((await log.search({ status: 'problem' })).rows.length, 2);
    // A sign-in code is logged but its email (with the code) is never kept.
    const d = await log.sendMail({ from: 'a@b.c', to: 'x@example.com', subject: 'Your Kuriake Castle sign-in code', text: 'Your code is 123456' });
    const [[row]] = await pool.query('SELECT message FROM dr_email_log WHERE ref=?', [d.ref]);
    assert.equal(row.message, null);
    // Search by an address someone's name belongs to.
    assert.equal((await log.search({ q: 'Maurice', emails: ['maurice@example.com'] })).rows.length, 1);
    const blurred = a.ref.slice(3).replace(/F/g, 'E').replace(/Q/g, '0');
    if (blurred !== a.ref.slice(3)) { const r = await log.search({ q: blurred }); assert.equal(r.possible, true); assert.equal(r.rows[0].ref, a.ref); }
    assert.equal((await log.search({ q: 'Dennis' })).rows.length >= 1, true); // a six-letter name is still a name
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});

test('a member always sees the same code for their account, in the email codes\' letters', async () => {
  const { accountRef } = await import('../../src/registration/account-ref.mjs');
  assert.equal(accountRef('u-123'), accountRef('u-123'));
  assert.notEqual(accountRef('u-123'), accountRef('u-124'));
  const codes = new Set(Array.from({ length: 5000 }, (_, i) => accountRef(`user-${i}`)));
  assert.ok(codes.size > 4990); // practically never two accounts with one code
  for (const c of codes) assert.equal(normalRef(c), c);
});

test('the good-standing email says nothing about screenshots', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../src/server/api.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /screenshot of it/i);
});

test('a code misread off a blurred screenshot still finds its email (F/E, Q/0)', async () => {
  const { shape, codeOf } = await import('../../src/server/email-log.mjs');
  assert.equal(shape('7E302M'), shape('KC-7F3Q2M'));
  assert.notEqual(shape('7F3Q2N'.replace('N', 'X')), shape('7F3Q2M'));
  assert.equal(codeOf('kc-7f3q2m'), '7F3Q2M');
  assert.equal(codeOf('Dennis'), 'DENNIS'); // searched as a name too
  assert.equal(codeOf('Pastor Dennis'), '');
});
