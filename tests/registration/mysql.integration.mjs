import * as XLSX from 'xlsx';
import test from 'node:test';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { requestHandler } from '../../src/server/http.mjs';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import { migrate, launchReset, transaction, readState, persistState } from '../../src/server/database.mjs';
import { reconcileSubmittedState } from '../../src/registration/model.mjs';
import { createAuth } from '../../src/server/auth.mjs';
import { createStorage } from '../../src/server/storage.mjs';
import { configuration } from '../../src/server/config.mjs';
import { createHash } from 'node:crypto';
import { createApi } from '../../src/server/api.mjs';

test('MySQL + private R2 transport: real persistence, authentication, scope, rollback and concurrent matching', { timeout: 180000 }, async () => {
  if (!process.env.TEST_MYSQL_PORT) throw Error('Set TEST_MYSQL_PORT for an isolated local MySQL/MariaDB test server.');
  const db = `drogs_test_${Date.now()}`;
  const options = { host: '127.0.0.1', port: Number(process.env.TEST_MYSQL_PORT), user: process.env.TEST_MYSQL_USER || 'root', password: process.env.TEST_MYSQL_PASSWORD || '' };
  const root = await mysql.createConnection(options);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...options, database: db, connectionLimit: 5 });
  const mediaDir = await mkdtemp(`${tmpdir()}/drogs-mysql-test-`);
  const mails = [], objects = new Map();
  let failStorage = false;
  const testEnv = { DB_HOST: 'localhost', DB_NAME: 'x', DB_USER: 'x', DB_PASSWORD: 'x', APP_URL: 'https://drogs.dagministry.org', SESSION_SECRET: 't'.repeat(64),
    ADMIN_EMAILS: 'office@example.com,browser-office@example.com', SITE_ACCESS_CODE: '1234', ADMIN_ACCESS_CODE: 'admin-test-code',
    SMTP_HOST: 'smtp.example.com', SMTP_USER: 'u', SMTP_PASSWORD: 'p', SMTP_FROM: 'no-reply@example.com', TELEGRAM_BOT_TOKEN: 'test-token', TELEGRAM_CHAT_ID: '-100',
    R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'test-private', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test',
    BOOTSTRAP_TOKEN_SHA256: createHash('sha256').update('test-bootstrap-token').digest('hex') };
  const config = configuration(testEnv);
  const mailer = { sendMail: async mail => { mails.push(mail); await writeFile(`${mediaDir}/mail.json`, JSON.stringify(mails), { mode: 0o600 }); } };
  const auth = createAuth({ pool, config, mailer });
  const telegram = [];
  const client = new S3Client({ region: 'auto', endpoint: `https://${config.r2.account}.r2.cloudflarestorage.com`, credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
    requestChecksumCalculation: 'WHEN_REQUIRED', requestHandler: { handle: async request => {
      if (failStorage) { const e = Error('The request signature we calculated does not match'); e.name = 'SignatureDoesNotMatch'; throw e; }
      if (request.method === 'PUT') {
        objects.set(request.path, request.body);
        await writeFile(`${mediaDir}/${Buffer.from(request.path).toString('hex')}`, request.body);
      }
      if (request.method === 'DELETE') objects.delete(request.path);
      return { response: { statusCode: 200, headers: {}, body: Readable.from(request.method === 'GET' && objects.has(request.path) ? [objects.get(request.path)] : []) } };
    } } });
  const storage = createStorage({ pool, config, client });
  const api = createApi({ pool, config, auth, storage, mailer, fetcher: async (url, init) => { telegram.push({ url, body: init.body }); return { ok: true }; } });
  async function call(path, cookie = '', body, options = {}) {
    const response = await api(new Request(`${config.origin}/api/registration/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { origin: config.origin, cookie, 'content-type': 'application/json', ...options.headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...options }));
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  async function login(email) {
    assert.equal((await call('auth/request', '', { email })).status, 200);
    const token = mails.filter(m => m.to === email).at(-1).text.match(/code is (\d{6})/)[1];
    const result = await call('auth/verify', '', { email, token });
    assert.equal(result.status, 200);
    assert.equal((await call('auth/verify', '', { email, token })).status, 401, 'code cannot be reused');
    return result;
  }
  const image = await sharp({ create: { width: 60, height: 80, channels: 3, background: 'red' } }).png().toBuffer();
  async function upload(who, kind = 'portrait') {
    const receipt = kind === 'receipt' ? await sharp(Buffer.from('<svg width="600" height="800" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="30" y="100" font-size="30">Transfer successful</text><text x="30" y="180" font-size="28">GHS 300.00</text><text x="30" y="260" font-size="28">Reference TEST-123456</text></svg>')).png().toBuffer() : image;
    const result = await call(`upload?kind=${kind}`, who.cookie, undefined, { method: 'POST', headers: { origin: config.origin, cookie: who.cookie, 'content-type': 'image/png' }, body: receipt });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    return result.data.path;
  }
  const profile = (photo, role = 'bishop') => ({ role, firstName: role === 'bishop' ? 'Test' : 'John', lastName: role === 'bishop' ? 'Bishop' : 'Doe', phone: '+233201234567', dob: '1990-01-01', country: 'Ghana', city: 'Accra', organization: 'First Love', denomination: 'First Love Church', photo, gender: 'male', church: "Grace", yearAppointed: "2010", yearOrdained: "2014", yearConsecrated: "2020", photoConfirmed: true, consentedAt: '2026-09-29T08:00:00.000Z', bishopId: 'B1', bishopFirstName: 'Test', bishopLastName: 'Bishop' });
  try {
    await migrate(pool); await migrate(pool); // Idempotent, preserves existing records.
    // Email and password (17 Nov): sign up, sign in, wrong password, no second account, reset by code.
    {
      const email = 'password-member@example.com';
      assert.equal((await call('auth/signup', '', { email, password: 'short' })).status, 400);
      const made = await call('auth/signup', '', { email, password: 'first password 1' });
      assert.equal(made.status, 200); assert.ok(made.cookie);
      assert.equal((await call('auth/signup', '', { email, password: 'another password' })).status, 409, 'an email cannot be claimed twice');
      assert.equal((await call('auth/login', '', { email, password: 'wrong password!' })).status, 401);
      assert.equal((await call('auth/login', '', { email, password: 'first password 1' })).status, 200);
      assert.equal((await call('auth/request', '', { email, mode: 'reset' })).status, 200);
      const token = mails.at(-1).text.match(/code is (\d{6})/)[1];
      assert.equal((await call('auth/reset', '', { email, token, password: 'second password 2' })).status, 200);
      assert.equal((await call('auth/login', '', { email, password: 'first password 1' })).status, 401, 'the old password stops working');
      assert.equal((await call('auth/login', '', { email, password: 'second password 2' })).status, 200);
      assert.equal((await call('auth/request', '', { email: 'nobody-here@example.com', mode: 'reset' })).status, 404);
      // 17 Nov: five wrong passwords lock the account until the password is reset.
      for (let i = 1; i <= 4; i++) { const r = await call('auth/login', '', { email, password: 'not the password' }); assert.equal(r.status, 401); assert.match(r.data.error, new RegExp(`${5 - i} tr(y|ies) left`)); }
      const fifth = await call('auth/login', '', { email, password: 'not the password' });
      assert.equal(fifth.status, 423); assert.match(fifth.data.error, /wrong password 5 times[\s\S]*reset your password/);
      assert.equal((await call('auth/login', '', { email, password: 'second password 2' })).status, 423, 'even the right password waits for a reset');
      // Three wrong reset codes: contact the office.
      await pool.query('DELETE FROM dr_rate_limits');
      assert.equal((await call('auth/request', '', { email, mode: 'reset' })).status, 200);
      const good = mails.filter(m => m.to === email).at(-1).text.match(/code is (\d{6})/)[1], bad = good === '000000' ? '111111' : '000000';
      assert.equal((await call('auth/reset', '', { email, token: bad, password: 'third password 3' })).status, 401);
      assert.equal((await call('auth/reset', '', { email, token: bad, password: 'third password 3' })).status, 401);
      const third = await call('auth/reset', '', { email, token: bad, password: 'third password 3' });
      assert.equal(third.status, 429); assert.match(third.data.error, /3 times[\s\S]*contact the office/);
      assert.equal((await call('auth/reset', '', { email, token: good, password: 'third password 3' })).status, 429, 'that code no longer works');
      // A fresh code, entered correctly, sets the password and unlocks the account.
      await pool.query('DELETE FROM dr_rate_limits');
      assert.equal((await call('auth/request', '', { email, mode: 'reset' })).status, 200);
      const fresh = mails.filter(m => m.to === email).at(-1).text.match(/code is (\d{6})/)[1];
      assert.equal((await call('auth/reset', '', { email, token: fresh, password: 'third password 3' })).status, 200);
      const member = await call('auth/login', '', { email, password: 'third password 3' });
      assert.equal(member.status, 200, 'unlocked by the reset');
      // 17 Nov: a member changes their sign-in email: password, then a code sent to the new address.
      const moved = 'moved-member@example.com';
      assert.equal((await call('account/email-request', member.cookie, { email: moved, password: 'not my password' })).status, 401);
      assert.equal((await call('auth/signup', '', { email: 'taken-member@example.com', password: 'taken password 1' })).status, 200);
      assert.equal((await call('account/email-request', member.cookie, { email: 'taken-member@example.com', password: 'third password 3' })).status, 409, 'an address already in use is refused');
      assert.equal((await call('account/email-request', member.cookie, { email: moved, password: 'third password 3' })).status, 200);
      const changeCode = mails.filter(m => m.to === moved).at(-1).text.match(/is (\d{6})/)[1];
      assert.equal((await call('account/email-confirm', member.cookie, { email: moved, token: changeCode === '000000' ? '111111' : '000000' })).status, 401);
      assert.equal((await call('account/email-confirm', member.cookie, { email: moved, token: changeCode })).status, 200);
      assert.equal((await call('auth/login', '', { email: moved, password: 'third password 3' })).status, 200, 'signs in with the new email');
      assert.equal((await call('auth/login', '', { email, password: 'third password 3' })).status, 401, 'the old email no longer works');
      // Someone who cannot sign in can still reach the office from the sign-in page.
      const help = await call('support-public', '', { message: 'I did not get my reset code.', contact: 'locked-out@example.com' });
      assert.equal(help.status, 200);
      assert.ok(mails.some(m => m.to === config.support && /did not get my reset code/.test(m.text) && m.replyTo === 'locked-out@example.com'));
      assert.equal((await call('support-public', '', { message: 'No email given' })).status, 400, 'an email for the reply is required');
    }
    const published = await call('references');
    assert.equal(published.status, 200);
    assert.match(published.data.rosterVersion, /^[a-f0-9]{64}$/);
    assert.ok(published.data.referencePeople.length > 5000);
    assert.ok(published.data.referencePeople.every(p => !['phone', 'email', 'dob', 'dobKeys', '_officeFields'].some(key => key in p)), 'current public roster never includes server contact records');
    assert.ok(!published.data.referencePeople.some(p => ['P3860', 'P3468'].includes(p.id)), 'legacy-only records stay excluded');
    const publicDirectory = (await call('public-directory')).data;
    assert.equal(publicDirectory.rosterVersion, published.data.rosterVersion);
    assert.ok(Number.isInteger(publicDirectory.photoProgress.missing));
    assert.ok(Number.isInteger(publicDirectory.photoProgress.added));
    assert.ok(!('missingIds' in publicDirectory.photoProgress) && !('replaceIds' in publicDirectory.photoProgress), 'public photo totals never publish individual office review lists');
    assert.equal((await call('snapshot')).status, 401);
    assert.ok([401, 404].includes((await call('auth/access', '', { code: '1234', office: false })).status), 'the site-code login is gone');
    const visitorAccess = { status: 404 };
    assert.equal((await call('auth/office-code', '', { code: 'wrong' })).status, 401);
    assert.equal((await call('auth/office-code', '', { code: 'admin-test-code' })).status, 200);
    assert.equal((await call('auth/request', '', { email: 'stranger@example.com', mode: 'office' })).status, 403, 'unapproved emails are told they have no access');
    assert.equal((await call('auth/request', '', { email: 'office@example.com', mode: 'office' })).status, 200);
    const officeToken = mails.at(-1).text.match(/code is (\d{6})/)[1];
    assert.equal((await call('auth/verify', '', { email: 'office@example.com', token: '000000', mode: 'office' })).status, 401, 'the office always needs the emailed code');
    const officeAccess = await call('auth/verify', '', { email: 'office@example.com', token: officeToken, mode: 'office' });
    assert.equal(officeAccess.status, 200); assert.equal(officeAccess.data.office, true);
    const office = officeAccess, bishop = await login('bishop@example.com'), pastor = await login('pastor@example.com'), stranger = await login('stranger@example.com');
    assert.equal(office.data.office, true);
    assert.equal(bishop.data.office, false);
    // One browser can hold a member session and an office session at once: each door has its own cookie.
    const extra = await login('extra@example.com');
    assert.match(office.cookie, /^kc_office=o\./); assert.match(extra.cookie, /^drogs_session=/);
    const both = `${extra.cookie}; ${office.cookie}`;
    const door = (d) => ({ headers: { origin: config.origin, cookie: both, 'content-type': 'application/json', 'x-kc-door': d } }); // options.headers replaces the helper's headers
    assert.equal((await call('auth/me', both, undefined, door('member'))).data.email, 'extra@example.com');
    assert.equal((await call('auth/me', both, undefined, door('office'))).data.office, true);
    assert.equal((await call('auth/signout', both, {}, door('member'))).status, 200);
    assert.equal((await call('auth/me', both, undefined, door('office'))).data.office, true, 'signing out as a member leaves the office signed in');
    assert.equal((await call('auth/me', both, undefined, door('member'))).data, null);
    const bishopPhoto = await upload(bishop), pastorPhoto = await upload(pastor);
    assert.equal(objects.size, 2);
    // 22 Nov: everyone pays before submitting, in every country (Ghana too).
    assert.equal((await call('action', bishop.cookie, { name: 'save', payload: profile(bishopPhoto) })).status, 200);
    assert.equal((await call('action', bishop.cookie, { name: 'submit', payload: profile(bishopPhoto) })).status, 400, 'a registration in Ghana cannot skip the payment either');
    const bishopReceipt = await upload(bishop, 'receipt');
    assert.equal((await call('action', bishop.cookie, { name: 'payment', payload: { proof: bishopReceipt, nonrefundable: true, transactionId: 'TX-TEST-B001' } })).status, 200);
    let r = await call('action', bishop.cookie, { name: 'submit', payload: { ...profile(bishopPhoto), office: true } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal((await call('action', bishop.cookie, { name: 'approveBishop', payload: { userId: bishop.data.id, office: true } })).status, 400);
    // Asking for a resubmission emails the reasons to the address the bishop registered with.
    assert.equal((await call('action', office.cookie, { name: 'reviewBishop', payload: { userId: bishop.data.id, decision: 'resubmit', note: '• Your photo does not meet the official attire requirement.' } })).status, 200);
    assert.equal(mails.at(-1).to, 'bishop@example.com');
    assert.match(mails.at(-1).subject, /Action required: your Bishop registration is not confirmed yet/);
    assert.match(mails.at(-1).text, /Photo Requirement[\s\S]*Red jacket[\s\S]*Blessings/);
    assert.ok(mails.at(-1).attachments?.some(a => a.cid === 'required'), 'the required attire example is embedded when the photo is the problem');
    assert.match(mails.at(-1).html, /cid:required/);
    assert.equal((await call('action', office.cookie, { name: 'approveBishop', payload: { userId: bishop.data.id, referenceId: 'B1' } })).status, 200);
    // 17 Nov: the Order pages. Open until a password is saved; then password, sign-in, good standing.
    assert.equal((await call('order-access')).data.step, 'ok', 'no password saved yet: the pages stay open');
    assert.equal((await call('settings', office.cookie, { values: { ORDER_ACCESS_CODE: 'order-pass-123' } })).status, 200);
    assert.equal((await call('order-access')).data.step, 'code');
    assert.equal((await call('auth/order-code', '', { code: 'admin-test-code' })).status, 401, 'the office code is not the Order pages password');
    const passed = await call('auth/order-code', '', { code: 'order-pass-123' });
    assert.equal(passed.status, 200); assert.match(passed.cookie, /^kc_order=\d+\.[a-f0-9]+$/);
    assert.equal((await call('order-access', passed.cookie)).data.step, 'signin', 'the password alone is not enough');
    assert.equal((await call('order-access', `${passed.cookie}; ${stranger.cookie}`)).data.step, 'standing', 'signed in but not registered');
    assert.equal((await call('order-access', `${passed.cookie}; ${bishop.cookie}`)).data.status, 'payment', 'confirmed but the fee not yet confirmed: not in good standing (19 Nov)');
    assert.equal((await call('action', office.cookie, { name: 'markPaid', payload: { userId: bishop.data.id, paid: true, note: 'Cash at the office' } })).status, 200);
    assert.equal((await call('order-access', `${passed.cookie}; ${bishop.cookie}`)).data.step, 'ok', 'a confirmed bishop gets in');
    {
      // 19 Nov: a bishop chooses their Order groups and brings a new denomination
      // with its logo; it goes public 5 minutes after they save (22 Nov).
      const logo = await upload(bishop, 'logo');
      const changed = await call('action', bishop.cookie, { name: 'update', payload: { church: "Grace", yearAppointed: "2010", yearOrdained: "2014", yearConsecrated: "2020", photoConfirmed: true, organization: 'United Denominations', denomination: 'Grace City Church Test', newDenomination: 'Grace City Church Test', newDenominationGroup: 'UD Ghana', newDenominationLogo: logo, orderGroups: [{ slug: 'ud-ghana-central', role: '' }, { slug: 'flow', role: 'Treasurer' }] } });
      assert.equal(changed.status, 200, JSON.stringify(changed.data));
      const wait = (await call('public-directory')).data;
      assert.ok(!(wait.catalog.denominations['United Denominations'] || []).includes('Grace City Church Test'), 'not public for 5 minutes');
      assert.equal(await api.applyDue(Date.now() + 6 * 60000), 1, 'applied once the 5 minutes are up');
      const live = (await call('public-directory?fresh=1')).data;
      assert.ok(live.catalog.denominations['United Denominations'].includes('Grace City Church Test'), 'on everyone\'s list');
      assert.ok(live.catalog.groups['UD Ghana'].denominations.includes('Grace City Church Test'));
      assert.equal(live.catalog.added['Grace City Church Test'].logo, logo);
      assert.deepEqual(live.orderChoices.B1, [{ slug: 'ud-ghana-central', role: '' }, { slug: 'flow', role: 'Treasurer' }]);
      assert.equal(live.overrides.B1.denomination, 'Grace City Church Test', 'the record follows');
      const media = await api(new Request(`${config.origin}/api/registration/media/blob?path=${encodeURIComponent(logo)}`, { headers: { origin: config.origin } }));
      assert.equal(media.status, 200, 'the logo is public');
    }
    assert.equal((await call('order-access', bishop.cookie)).data.step, 'code', 'a member still needs the password');
    assert.equal((await call('order-access', 'kc_order=9999999999999.0000; ' + bishop.cookie)).data.step, 'code', 'a forged pass is refused');
    {
      // The page itself: the server sends people to /access/ until every step is done.
      const gate = requestHandler({ origin: config.origin, api, nextHandler: (req, res) => { res.writeHead(200); res.end('page'); } });
      const visit = (path, cookie = '') => new Promise(resolve => {
        const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, writeHead(code, h = {}) { this.code = code; Object.assign(this.headers, Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]))); }, end(body) { resolve({ code: this.code || 200, location: this.headers.location, body }); } };
        gate({ method: 'GET', url: path, headers: { host: 'kuriakecastle.org', cookie } }, res);
      });
      const away = await visit('/orderofbishopsingoodstanding/ud-ghana-central/');
      assert.equal(away.code, 302); assert.equal(away.location, '/access/?next=%2Forderofbishopsingoodstanding%2Fud-ghana-central%2F');
      assert.equal((await visit('/orderofpastorsingoodstanding/')).code, 302);
      assert.equal((await visit('/councils/')).code, 302);
      assert.equal((await visit('/orderofbishopsingoodstanding/signup/')).body, 'page', 'the sign-up page stays open');
      assert.equal((await visit('/registerofbishopsingoodstanding/')).body, 'page', 'the public Register is not affected');
      assert.equal((await visit('/orderofbishopsingoodstanding/', `${passed.cookie}; ${bishop.cookie}`)).body, 'page', 'in good standing: the page opens');
    }
    assert.equal((await call('settings', office.cookie, { values: { ORDER_ACCESS_CODE: '' } })).status, 200);
    // The office changes a mistyped sign-in email directly.
    assert.equal((await call('accounts/email', bishop.cookie, { user: stranger.data.id, email: 'fixed@example.com' })).status, 403);
    assert.equal((await call('accounts/email', office.cookie, { user: stranger.data.id, email: 'fixed@example.com' })).status, 200);
    assert.equal((await call('auth/me', stranger.cookie)).data.email, 'fixed@example.com', 'their session continues under the new address');
    assert.equal((await call('accounts/email', office.cookie, { user: office.data.id, email: 'x@example.com' })).status, 400, 'office emails are changed under Office access');
    assert.equal((await call('accounts/email', office.cookie, { user: stranger.data.id, email: 'stranger@example.com' })).status, 200);
    assert.equal((await call('action', pastor.cookie, { name: 'save', payload: profile(bishopPhoto, 'pastor') })).status, 400, 'cannot save another account photo');
    assert.equal((await call('action', pastor.cookie, { name: 'save', payload: profile(pastorPhoto, 'pastor') })).status, 200);
    assert.equal((await call('action', pastor.cookie, { name: 'submit', payload: { ...profile(pastorPhoto, 'pastor'), country: 'United States' } })).status, 400, 'international registration cannot bypass the required payment receipt');
    assert.equal((await call('upload?kind=receipt', pastor.cookie, undefined, { method: 'POST', headers: { origin: config.origin, cookie: pastor.cookie, 'content-type': 'image/png' }, body: image })).status, 400, 'blank images cannot be uploaded as payment receipts');
    assert.equal((await call(`media?path=${pastorPhoto}`, bishop.cookie)).status, 403, 'draft stays private');
    const earlyReceipt = await upload(pastor, 'receipt');
    assert.equal((await call('action', pastor.cookie, { name: 'payment', payload: { proof: earlyReceipt, nonrefundable: true, transactionId: 'TX-TEST-0000' } })).status, 200);
    assert.equal((await call('action', pastor.cookie, { name: 'submit', payload: profile(pastorPhoto, 'pastor') })).status, 200);
    assert.equal((await call(`media?path=${pastorPhoto}`, bishop.cookie)).status, 200);
    assert.equal((await call(`media?path=${pastorPhoto}`, stranger.cookie)).status, 403);
    const unclaimed = await call('snapshot', pastor.cookie);
    assert.equal(unclaimed.data.rosterVersion, published.data.rosterVersion, 'signed-in and public clients follow the same submitted roster');
    assert.equal(unclaimed.data.registrations[0].status, 'unclaimed');
    // 17 Nov: the bishop the pastor named is emailed and sees them under To do.
    await new Promise(r => setTimeout(r, 100));
    const told = mails.filter(m => m.to === 'bishop@example.com' && /registered under you/.test(m.subject));
    assert.equal(told.length, 1, 'the bishop is emailed once');
    assert.match(told[0].text, /^Dear Bishop Abednego,[\s\S]*John Doe[\s\S]*supervising bishop[\s\S]*sign in to your Kuriake Castle account[\s\S]*Confirm Pastor[\s\S]*Not My Pastor/);
    assert.doesNotMatch(told[0].text + told[0].html, /https?:\/\/|href=/, 'no link or button in the email (2 Dec)');
    assert.ok((await call('snapshot', bishop.cookie)).data.registrations.some(r => r.userId === pastor.data.id && r.status === 'unclaimed'), 'the waiting pastor is on the bishop account');
    assert.equal((await call('action', bishop.cookie, { name: 'addRoster', payload: { rows: [{ name: 'Valid Person', dob: '01/01/1990' }, { name: '' }] } })).status, 400);
    assert.equal((await call('snapshot', bishop.cookie)).data.rosters.length, 0, 'failed bulk write rolled back');
    const concurrent = await Promise.all([1, 2].map(() => call('action', bishop.cookie, { name: 'addRoster', payload: { rows: [{ name: 'John Doe', dob: '01/01/1990' }] } })));
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 200], 'a duplicate row is skipped, not an error');
    assert.equal((await call('snapshot', bishop.cookie)).data.rosters.length, 1, 'concurrent identical uploads leave one row');
    assert.equal((await call('snapshot', pastor.cookie)).data.registrations[0].status, 'confirmed');
    const receipt = await upload(pastor, 'receipt');
    assert.equal((await call('action', pastor.cookie, { name: 'payment', payload: { proof: receipt, nonrefundable: true, transactionId: 'TX-TEST-0001' } })).status, 200);
    assert.equal((await call(`media?path=${receipt}`, bishop.cookie)).status, 403);
    assert.equal((await call('snapshot', bishop.cookie)).data.registrations.find(r => r.userId === pastor.data.id).proof, undefined);
    // Anyone may load a confirmed member's portrait for the public directory, but never a receipt.
    assert.equal((await call(`media?path=${pastorPhoto}`)).status, 403, 'not public while the office checks the receipt (19 Nov)');
    assert.equal((await call(`media?path=${receipt}`)).status, 403, 'receipts stay private');
    const media = await call(`media?path=${receipt}`, office.cookie);
    assert.equal(media.status, 200);
    assert.match(media.data.url, /r2\.cloudflarestorage\.com/);
    assert.match(media.data.url, /X-Amz-Signature=/);
    const [[saved]] = await pool.query('SELECT photo_key,proof_key,data FROM dr_registrations WHERE user_id=?', [pastor.data.id]);
    assert.equal(saved.photo_key, pastorPhoto); assert.equal(saved.proof_key, receipt);
    assert.doesNotMatch(saved.photo_key, /^https:/, 'database stores permanent keys, not expiring URLs');
    assert.equal((await call('action', office.cookie, { name: 'reviewPayment', payload: { userId: pastor.data.id, result: 'verified' } })).status, 200);
    assert.equal((await call(`media?path=${pastorPhoto}`)).status, 200, 'public directory portrait without a session once in good standing');
    await new Promise(r => setTimeout(r, 100));
    // 19 Nov: confirmed by the bishop and payment confirmed: the pastor is told, once, with the bishop's own title.
    const standingMails = mails.filter(m => /You are now in good standing/.test(m.subject));
    assert.equal(standingMails.filter(m => m.to === 'pastor@example.com').length, 1, 'the pastor is told once they are in good standing');
    assert.match(standingMails.find(m => m.to === 'pastor@example.com').text, /has confirmed you, and the office has confirmed your payment/);
    assert.equal(standingMails.filter(m => m.to === 'bishop@example.com').length, 1, 'a bishop who paid with a receipt is told once (22 Nov: everyone pays before submitting)');
    // 17 Nov: a pastor may change their bishop on their profile; they wait again and the new bishop (not yet registered) is emailed at the address we hold.
    const changed = await call('action', pastor.cookie, { name: 'update', payload: { ...profile(pastorPhoto, 'pastor'), bishopId: 'B2', bishopFirstName: 'Abraham Nii Ayi', bishopLastName: 'Aryee' } });
    assert.equal(changed.status, 200);
    assert.equal((await call('snapshot', pastor.cookie)).data.registrations[0].status, 'unclaimed', 'waits for the new bishop');
    await new Promise(r => setTimeout(r, 100));
    assert.ok(mails.some(m => m.to === 'reverendab@gmail.com' && /registered under you/.test(m.subject) && /register as a bishop/i.test(m.text)), 'the new bishop is emailed and asked to register');
    assert.equal((await call('action', office.cookie, { name: 'openYear', payload: { year: 2028 } })).status, 200);
    assert.equal((await call('snapshot', pastor.cookie)).data.registrations[0].payment, 'verified');
    assert.equal((await call('auth/signout', pastor.cookie, {})).status, 200);
    assert.equal((await call('snapshot', pastor.cookie)).status, 401);
    assert.equal((await call('auth/request', '', { email: 'locked@example.com' })).status, 200);
    const code = mails.at(-1).text.match(/code is (\d{6})/)[1];
    const wrong = code === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) assert.equal((await call('auth/verify', '', { email: 'locked@example.com', token: wrong })).status, 401);
    assert.equal((await call('auth/verify', '', { email: 'locked@example.com', token: code })).status, 401, 'locked after five failures');
    assert.equal((await call('auth/request', '', { email: 'locked@example.com' })).status, 429);
    assert.equal((await call('accounts', bishop.cookie)).status, 403);
    assert.equal((await call('logins', bishop.cookie)).status, 403);
    assert.equal((await call('accounts')).status, 401);
    const accounts = await call('accounts?search=office%40example.com', office.cookie);
    assert.equal(accounts.status, 200);
    assert.equal(accounts.data.total, 1);
    assert.ok(accounts.data.data[0].signedUpAt);
    assert.ok(accounts.data.data[0].lastLoginAt);
    assert.equal(accounts.data.data[0].loginCount, 2, 'the admin-code sign-in and the code sign-in count; failed code reuse does not');
    const logins = await call(`logins?user=${accounts.data.data[0].id}`, office.cookie);
    assert.equal(logins.data.data.length, 2, "admin-code and code sign-ins");
    assert.equal(logins.data.data[0].email, 'office@example.com');
    assert.equal(JSON.stringify(logins.data).includes('token'), false);
    // Application API keys are a separate, read-only identity from admin cookies.
    assert.equal((await call('keys', bishop.cookie)).status, 403);
    assert.equal((await call('keys', bishop.cookie, { name: 'Forbidden', scopes: ['registrations:read'] })).status, 403);
    assert.equal((await call('keys', office.cookie, { name: 'Delete', scopes: ['registrations:delete'] })).status, 400);
    const issued = await call('keys', office.cookie, { name: 'Directory integration', scopes: ['registrations:read', 'rosters:read', 'photos:read'], days: 30 });
    assert.equal(issued.status, 201, JSON.stringify(issued.data));
    const apiToken = issued.data.token;
    assert.match(apiToken, /^drogs_live_[A-Za-z0-9_-]{43}$/);
    const [[storedKey]] = await pool.execute('SELECT token_hash FROM dr_api_keys WHERE id=?', [issued.data.key.id]);
    assert.notEqual(storedKey.token_hash, apiToken);
    const listedKeys = await call('keys', office.cookie);
    assert.equal(JSON.stringify(listedKeys.data).includes(apiToken), false);
    async function external(path, token = apiToken, method = 'GET') {
      const response = await api(new Request(`${config.origin}/api/v1/${path}`, { method, headers: { authorization: `Bearer ${token}` } }));
      return { status: response.status, data: await response.json() };
    }
    const page1 = await external('registrations?year=2027&limit=1');
    assert.equal(page1.status, 200); assert.equal(page1.data.data.length, 1); assert.ok(page1.data.nextCursor);
    const page2 = await external(`registrations?year=2027&limit=1&after=${page1.data.nextCursor}`);
    assert.notEqual(page1.data.data[0].userId, page2.data.data[0].userId);
    assert.equal(page1.data.data[0].dob, undefined);
    assert.equal(page1.data.data[0].proof, undefined);
    assert.equal((await external('rosters?year=2027')).data.data.length, 1);
    assert.equal((await external(`photos?path=${pastorPhoto}`)).status, 200);
    assert.equal((await external(`photos?path=${receipt}`)).status, 404);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await external('registrations', apiToken, method)).status, 405);
    assert.equal((await external('registrations', 'invalid-key')).status, 401);
    assert.equal((await call('action', '', { name: 'openYear', payload: { year: 2029 } }, { headers: { origin: config.origin, authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' } })).status, 401);
    const all = await call('keys', office.cookie, { name: 'Complete backend', scopes: ['backend:read'] });
    assert.equal(all.status, 201);
    const full = await external('backend/registrations', all.data.token);
    assert.equal(full.status, 200);
    assert.ok(full.data.data.some(r => r.proof === receipt), 'Full payment receipt reference included');
    for (const resource of ['rosters', 'profiles', 'users', 'history', 'media', 'keys', 'settings', 'reference', 'accounts', 'logins']) {
      const result = await external(`backend/${resource}`, all.data.token);
      assert.equal(result.status, 200, resource);
      assert.equal(JSON.stringify(result.data).includes(storedKey.token_hash), false);
      assert.equal(JSON.stringify(result.data).includes(all.data.token), false);
    }
    assert.equal((await external(`backend/media-url?path=${receipt}`, all.data.token)).status, 200);
    assert.equal((await external('backend/registrations', apiToken)).status, 403);
    assert.equal((await external('backend/sessions', all.data.token)).status, 404);
    const fullPage = await external('backend/registrations?limit=1', all.data.token);
    assert.ok(fullPage.data.nextCursor);
    const nextFullPage = await external(`backend/registrations?limit=1&after=${encodeURIComponent(fullPage.data.nextCursor)}`, all.data.token);
    assert.notDeepEqual(fullPage.data.data, nextFullPage.data.data);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'])
      assert.equal((await external('backend/registrations', all.data.token, method)).status, 405);
    const limited = await call('keys', office.cookie, { name: 'Limited', scopes: ['registrations:read'] });
    assert.equal((await external('rosters', limited.data.token)).status, 403);
    await pool.execute('UPDATE dr_api_keys SET expires_at=? WHERE id=?', [Date.now() - 1000, limited.data.key.id]);
    assert.equal((await external('registrations', limited.data.token)).status, 401);
    assert.equal((await call('keys/revoke', bishop.cookie, { id: issued.data.key.id })).status, 403);
    assert.equal((await call('keys/revoke', office.cookie, { id: issued.data.key.id })).status, 200);
    assert.equal((await external('registrations')).status, 401);
    // An agent key writes through the same state and media paths as the office.
    const manager = await call('keys', office.cookie, { name: 'CLI manager', scopes: ['backend:read','backend:write'] });
    assert.equal(manager.status, 201);
    async function manage(path, method='GET', data, token=manager.data.token, type='application/json', extra={}) {
      const response=await api(new Request(`${config.origin}/api/v1/${path}`, { method, headers:{authorization:`Bearer ${token}`,'content-type':type,...extra}, ...(data===undefined?{}:{body:type==='application/json'?JSON.stringify(data):data}) }));
      return {status:response.status,data:await response.json(),etag:response.headers.get('etag')};
    }
    const firstBishop=published.data.referencePeople.find(p=>p.role==='bishop'&&p.organization==='First Love');
    const udBishop=published.data.referencePeople.find(p=>p.role==='bishop'&&p.organization==='United Denominations');
    assert.equal((await manage('people','POST',{fields:{name:'Forbidden New Person',role:'pastor'},bishopId:firstBishop.id},all.data.token)).status,403,'old read keys cannot gain write access');
    const beforeManagement=(await manage('photo-progress')).data;
    const added=await manage('people','POST',{fields:{name:'API Integration Pastor',role:'pastor',gender:'female'},bishopId:firstBishop.id});
    assert.equal(added.status,201,JSON.stringify(added.data));const personId=added.data.person.id;
    assert.equal(added.data.photoProgress.missing,beforeManagement.missing+1);
    const photoOnly=await call('keys',office.cookie,{name:'Photo-only agent',scopes:['photos:write']});
    assert.equal((await manage(`people/${personId}`,'PATCH',{fields:{name:'Not Allowed'}},photoOnly.data.token)).status,403);
    const uploaded=await manage(`people/${personId}/photo`,'PUT',image,photoOnly.data.token,'image/png');
    assert.equal(uploaded.status,201,JSON.stringify(uploaded.data));assert.equal(uploaded.data.photoProgress.missing,beforeManagement.missing);
    let publicView=(await call('public-directory')).data;
    assert.equal(publicView.overrides[personId].photo,uploaded.data.person.photo,'API portrait is immediately public');
    assert.equal((await call('snapshot',office.cookie)).data.extraReferences.find(p=>p.id===personId).photo,uploaded.data.person.photo,'admin sees the same portrait');
    assert.equal((await call('action',office.cookie,{name:'reviewPhoto',payload:{referenceId:personId,status:'replace',codes:['BG']}})).status,200);
    const flagged=(await manage('photo-progress')).data;
    const unchanged=await manage(`people/${personId}/photo`,'PUT',image,photoOnly.data.token,'image/png');
    assert.equal(unchanged.data.unchanged,true,'resending the same image does not falsely complete its replacement task');
    assert.equal(unchanged.data.photoProgress.replace,flagged.replace);
    const different=await sharp({create:{width:60,height:80,channels:3,background:'green'}}).png().toBuffer();
    const replaced=await manage(`people/${personId}/photo`,'PUT',different,photoOnly.data.token,'image/png');
    assert.equal(replaced.status,201);assert.equal(replaced.data.photoProgress.replace,flagged.replace-1);
    const original=await manage(`people/${personId}`);
    const edited=await manage(`people/${personId}`,'PATCH',{fields:{name:'API Corrected Pastor',city:'Kumasi',dob:'05/09/1990'},bishopId:udBishop.id},manager.data.token,'application/json',{'if-match':original.etag});
    assert.equal(edited.status,200,JSON.stringify(edited.data));assert.equal(edited.data.person.bishop,udBishop.name);
    assert.equal((await manage(`people/${personId}`,'PATCH',{fields:{city:'Stale city'}},manager.data.token,'application/json',{'if-match':original.etag})).status,409,'stale edits are rejected');
    publicView=(await call('public-directory')).data;assert.equal(publicView.extraReferences.find(p=>p.id===personId).name,'API Corrected Pastor');
    const redacted=(await manage(`people/${personId}`,'GET',undefined,photoOnly.data.token)).data.person;assert.equal(redacted.dob,undefined);assert.equal(redacted.phone,undefined);assert.equal(redacted.registration,undefined,'photo-only keys never receive private registration records');
    assert.ok(!('dob' in publicView.extraReferences.find(p=>p.id===personId)),'birthdays never become public');
    const preview=await manage('people/import','POST',{bishopId:udBishop.id,allowNew:true,rows:[{name:'API Sheet Pastor',dob:'2000-01-01'}]});
    assert.equal(preview.status,200);assert.equal(preview.data.dryRun,true);
    assert.equal((await manage('people?search=API%20Sheet%20Pastor')).data.total,0,'preview never writes');
    const badBatch=await manage('people/import','POST',{bishopId:udBishop.id,allowNew:true,dryRun:false,rows:[{name:'API Atomic Pastor'},{name:'Invalid'}]});
    assert.equal(badBatch.status,400);assert.equal((await manage('people?search=API%20Atomic%20Pastor')).data.total,0,'invalid imports write no partial rows');
    const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['Name','Rank','DOB'],[udBishop.name,'Bishop',''],['API Sheet Pastor','Pastor','2000-01-01']]),'Pastors');
    const sheet=await manage(`people/import?bishopId=${udBishop.id}&dryRun=false&allowNew=true`,'POST',XLSX.write(workbook,{type:'buffer',bookType:'xlsx'}),manager.data.token,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    assert.equal(sheet.status,200,JSON.stringify(sheet.data));assert.equal(sheet.data.created,1);assert.equal(sheet.data.skipped.length,1);
    assert.equal((await manage(`people/${personId}`,'DELETE')).status,200);assert.equal((await manage(`people/${personId}`)).status,404);
    publicView=(await call('public-directory')).data;assert.equal(publicView.overrides[personId].deleted,true);
    assert.equal((await manage(`people/${personId}/restore`,'POST',{})).status,200);
    const snap=(await call('snapshot',office.cookie)).data;assert.ok(snap.audit.some(a=>a.target===personId&&a.apiKeyId===manager.data.key.id),'mutations retain the issuing key attribution');
    assert.equal((await manage(`people/${personId}`,'PATCH',{fields:{photo:receipt}})).status,400,'receipts cannot be made public portraits');
    await call('keys/revoke',office.cookie,{id:photoOnly.data.key.id});
    assert.equal((await manage('people','GET',undefined,photoOnly.data.token)).status,401);
    // When object storage rejects the credentials the image is kept in MySQL and still served.
    failStorage = true;
    const fallback = await upload(bishop, 'receipt');
    failStorage = false;
    assert.ok(fallback.startsWith('db/'), 'fallback keys are marked');
    const fallbackUrl = await call(`media?path=${encodeURIComponent(fallback)}`, bishop.cookie);
    assert.equal(fallbackUrl.status, 200); assert.match(fallbackUrl.data.url, /\/api\/registration\/media\/blob\?path=/);
    const blob = await api(new Request(`${config.origin}/api/registration/media/blob?path=${encodeURIComponent(fallback)}`, { headers: { cookie: bishop.cookie } }));
    assert.equal(blob.status, 200); assert.equal(blob.headers.get('content-type'), 'image/webp'); assert.ok((await blob.arrayBuffer()).byteLength > 20, "the stored image is returned");
    assert.equal((await api(new Request(`${config.origin}/api/registration/media/blob?path=${encodeURIComponent(fallback)}`, { headers: { cookie: stranger.cookie } }))).status, 403, 'strangers cannot read a stored image');

    assert.equal((await call('paystack/verify', bishop.cookie, { reference: 'abc123' })).status, 503, 'Paystack answers "not switched on" until its keys are saved');

    assert.equal((await call('settings/telegram-test', bishop.cookie, {})).status, 403);
    // First-time setup: one secret, one use.
    assert.equal((await call('settings/bootstrap', '', { token: 'wrong', values: { SMTP_FROM: 'x@example.com' } })).status, 403);
    assert.equal((await call('settings/bootstrap', '', { token: 'test-bootstrap-token', values: { SMTP_FROM: 'Kuriake Castle <setup@example.com>' } })).status, 200);
    assert.equal(config.from, 'Kuriake Castle <setup@example.com>');
    assert.equal((await call('settings/bootstrap', '', { token: 'test-bootstrap-token', values: { SMTP_FROM: 'again@example.com' } })).status, 410, 'the setup token works once');
    await call('settings', office.cookie, { values: { SMTP_FROM: ' ' } });
    // Office-managed settings override the environment and apply immediately.
    assert.equal((await call('settings', bishop.cookie)).status, 403);
    const before = await call('settings', office.cookie); assert.equal(before.status, 200);
    assert.equal(before.data.settings.find(s => s.key === 'RESEND_API_KEY').set, false);
    assert.equal((await call('settings', office.cookie, { values: { NOT_A_SETTING: 'x' } })).status, 400);
    const savedSettings = await call('settings', office.cookie, { values: { RESEND_API_KEY: 're_test_key', SMTP_FROM: 'Kuriake Castle <no-reply@notifications.kuriakecastle.org>' } });
    assert.equal(savedSettings.status, 200); assert.equal(savedSettings.data.settings.find(s => s.key === 'RESEND_API_KEY').set, true);
    assert.equal(config.smtp.host, 'smtp.resend.com', 'the live config now points at Resend');
    assert.equal(config.from, 'Kuriake Castle <no-reply@notifications.kuriakecastle.org>');
    assert.equal((await call('settings', office.cookie, { values: { RESEND_API_KEY: ' ' } })).status, 200);
    assert.notEqual(config.smtp.host, 'smtp.resend.com', 'clearing a setting restores the environment value');

    // "Any issues?" reports reach the office by email, with a Telegram heads-up.
    assert.equal((await call('support', '', { message: 'Cannot upload my receipt.' })).status, 401);
    assert.equal((await call('support', bishop.cookie, { message: 'no' })).status, 400);
    assert.equal((await call('support', bishop.cookie, { message: 'The receipt upload rejects my screenshot.' })).status, 200);
    assert.equal(mails.at(-1).to, config.support, 'the Kuriake Castle support address is emailed');
    assert.match(mails.at(-1).text, /rejects my screenshot/);
    assert.equal(mails.at(-1).replyTo, 'bishop@example.com');
    assert.match(telegram.at(-1).url, /api\.telegram\.org\/bottest-token\/sendMessage/);
    assert.match(telegram.at(-1).body, /rejects my screenshot/);
    for (let i = 0; i < 5; i++) await call('support', bishop.cookie, { message: 'Another report about the same thing.' });
    assert.equal((await call('support', bishop.cookie, { message: 'Another report about the same thing.' })).status, 429, 'reports are rate limited');

    // Sign-in is only for registered members: unknown addresses get nothing, not even a code.
    const sent = mails.length;
    assert.equal((await call('auth/request', '', { email: 'nobody@example.com', mode: 'signin' })).status, 404);
    assert.equal((await call('auth/request', '', { email: 'stranger@example.com', mode: 'signin' })).status, 404, 'an account without a profile or registration is not a member');
    assert.equal(mails.length, sent, 'no code is emailed to an unrecognised address');
    assert.equal((await call('auth/verify', '', { email: 'nobody@example.com', token: '', mode: 'signin' })).status, 404);
    await pool.execute('DELETE FROM dr_rate_limits'); // the bishop requested a code less than a minute ago
    const signin = await call('auth/request', '', { email: 'bishop@example.com', mode: 'signin' });
    assert.equal(signin.status, 200);
    assert.equal(signin.data.codeRequired, true, 'sign-in always needs the emailed code');
    assert.equal((await call('auth/verify', '', { email: 'bishop@example.com', token: mails.at(-1).text.match(/code is (\d{6})/)[1], mode: 'signin' })).status, 200);
    // Paused sign-up: strangers are turned away at the first step; members still get codes.
    await pool.execute('DELETE FROM dr_rate_limits'); // the one-code-a-minute rule is not what is under test here
    assert.equal((await call('action', office.cookie, { name: 'setSignup', payload: { closed: true, notice: 'Registration has closed for this cycle.' } })).status, 200);
    const paused = await call('auth/request', '', { email: 'newcomer@example.com', mode: 'signup' });
    assert.equal(paused.status, 403); assert.match(paused.data.error, /closed for this cycle/);
    assert.equal((await call('auth/request', '', { email: 'bishop@example.com', mode: 'signup' })).status, 200, 'an existing member is unaffected');
    assert.equal((await call('public-directory')).data.signup.closed, true);
    assert.equal((await call('auth/request', '', { email: 'appointee@example.com', mode: 'signup', entrance: 'appointments' })).status, 200, 'the appointments door is still open');
    assert.equal((await call('action', office.cookie, { name: 'setSignup', payload: { scope: 'appointments', closed: true, notice: 'No appointments right now.' } })).status, 200);
    assert.equal((await call('auth/request', '', { email: 'appointee2@example.com', mode: 'signup', entrance: 'appointments' })).status, 403);
    assert.equal((await call('action', office.cookie, { name: 'setSignup', payload: { scope: 'appointments', closed: false } })).status, 200);
    assert.equal((await call('action', office.cookie, { name: 'setSignup', payload: { closed: false } })).status, 200);
    // Office emails are bishops too: they may register and sign in as members.
    await pool.execute('DELETE FROM dr_rate_limits');
    assert.equal((await call('auth/request', '', { email: config.admins[0], mode: 'signup' })).status, 200, 'an office email can start a member registration');
    const asMember = await call('auth/verify', '', { email: config.admins[0], token: mails.at(-1).text.match(/code is (\d{6})/)[1] });
    assert.equal(asMember.status, 200); assert.equal(asMember.data.office, false, 'signed in through the member door, an office email is an ordinary member');
    assert.equal((await call('auth/me', asMember.cookie)).data.office, false);
    assert.equal((await call('action', asMember.cookie, { name: 'setSignup', payload: { closed: true } })).status, 400, 'no office powers on a member session');
    assert.equal((await call('auth/me', office.cookie)).data.office, true, 'the office door still carries office powers');
    // Broadcasts: office only; one personalised email per recipient.
    assert.equal((await call('communication/send', bishop.cookie, { subject: 'Hello', message: 'Test' })).status, 403);
    const mailsBefore = mails.length;
    const broadcast = await call('communication/send', office.cookie, { subject: 'Convention dates', message: 'Please note the dates.', audience: 'bishops' });
    assert.equal(broadcast.status, 200);
    assert.ok(broadcast.data.sent >= 1);
    assert.equal(mails.length, mailsBefore + broadcast.data.sent);
    assert.match(mails.at(-1).text, /^Dear /);
    assert.equal(mails.at(-1).subject, 'Convention dates');
    // The office can remove member accounts; office members and non-office callers cannot.
    assert.equal((await call('accounts/remove', bishop.cookie, { user: 'x' })).status, 403);
    const strangerId = (await call('accounts?search=stranger%40example.com', office.cookie)).data.data[0].id;
    assert.equal((await call('accounts/remove', office.cookie, { user: strangerId })).data.removed, 1);
    assert.equal((await call('accounts?search=stranger%40example.com', office.cookie)).data.total, 0);
    assert.equal((await call('auth/me', stranger.cookie)).data, null, 'removed account is signed out');
    const officeId = (await call('accounts?search=office%40example.com', office.cookie)).data.data[0].id;
    assert.equal((await call('accounts/remove', office.cookie, { user: officeId })).data.removed, 0);
    // The source cleanup really deletes retired profile/list records in MySQL,
    // while leaving authentication accounts and uploaded media alone.
    const retired = { id: extra.data.id, name: 'Russell Amoah Konadu', role: 'pastor', referenceId: 'P3860' };
    await pool.execute('INSERT INTO dr_profiles (id,data) VALUES (?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)', [retired.id, JSON.stringify(retired)]);
    const currentPeople = JSON.parse(await readFile(new URL('../../src/registration/reference-people.json', import.meta.url), 'utf8'));
    await transaction(pool, async conn => {
      const before = await readState(conn, true);
      await persistState(conn, before, reconcileSubmittedState(before, currentPeople).state);
    });
    assert.equal((await pool.execute('SELECT id FROM dr_profiles WHERE id=?', [retired.id]))[0].length, 0);
    assert.equal((await pool.execute('SELECT id FROM dr_users WHERE id=?', [retired.id]))[0].length, 1, 'authentication is preserved');
    // One-time launch reset: people and their records go; structure, settings and office accounts stay; never runs twice.
    assert.equal((await call('action', office.cookie, { name: 'setFees', payload: { bishop: 120, pastor: 60 } })).status, 200);
    const [[stateBefore]] = await pool.query('SELECT data FROM dr_state WHERE id=1');
    assert.equal(await launchReset(pool, config), true);
    for (const table of ['dr_registrations', 'dr_rosters', 'dr_profiles', 'dr_audit', 'dr_media']) assert.equal((await pool.query(`SELECT COUNT(*) AS n FROM ${table}`))[0][0].n, 0, `${table} cleared`);
    const [users] = await pool.query('SELECT email FROM dr_users');
    assert.ok(users.length > 0 && users.every(u => config.admins.includes(u.email)), 'only office accounts remain');
    assert.ok(users.some(u => u.email === 'office@example.com'), 'the signed-in office account is kept');
    const [[stateAfter]] = await pool.query('SELECT data FROM dr_state WHERE id=1'); assert.deepEqual(stateAfter.data, stateBefore.data, 'office structure untouched');
    assert.equal((await call('auth/me', office.cookie)).data.office, true, 'the office stays signed in');
    assert.equal(await launchReset(pool, config), false, 'runs once only');
    if (process.env.TEST_BROWSER === '1') {
      // The browser must complete the actual receipt workflow; it cannot skip
      // the payment step now that a paid or submitted receipt is required.
      await writeFile(`${mediaDir}/browser-receipt.png`, await sharp(Buffer.from('<svg width="700" height="900" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g fill="black" font-family="sans-serif"><text x="40" y="90" font-size="32">TEST TRANSFER RECEIPT</text><text x="40" y="180" font-size="30">Transfer successful</text><text x="40" y="270" font-size="28">Amount: GHS 1560.00</text><text x="40" y="360" font-size="28">Date: 2026-11-03</text><text x="40" y="450" font-size="28">Recipient: Kuriake Castle</text><text x="40" y="540" font-size="26">Reference: BROWSER-TRANSFER-001</text></g></svg>')).png().toBuffer());
      const { default: next } = await import('next');
      config.origin = 'http://127.0.0.1:4208'; config.secure = false;
      const app = next({ dev: false, hostname: '127.0.0.1', port: 4208 });
      await app.prepare();
      const server = createServer(requestHandler({ origin: config.origin, api, nextHandler: app.getRequestHandler() }));
      await new Promise(resolve => server.listen(4208, '127.0.0.1', resolve));
      try {
        const { stdout } = await promisify(execFile)(process.env.TEST_PYTHON || 'python3', ['tests/registration/mysql-browser.py'], {
          env: { ...process.env, TEST_MEDIA_DIR: mediaDir }, timeout: 100000,
        });
    console.log(stdout.trim());
      } finally { await new Promise(resolve => server.close(resolve)); await app.close(); }
    }
  } finally {
    await rm(mediaDir, { recursive: true, force: true });
    client.destroy(); await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end();
  }
});
