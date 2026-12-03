import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutbox, isLimitError } from '../../src/server/outbox.mjs';
// A small stand-in for the dr_outbox table: just the statements the outbox uses.
function fakePool() {
  const rows = [];
  const run = async (sql, a = []) => {
    if (sql.startsWith('INSERT INTO dr_outbox')) { const [id, created_at, next_at, tries, kind, ref, last_error, message] = a; rows.push({ id, created_at, next_at, tries, kind, ref, last_error, message }); return [{}]; }
    if (sql.startsWith('SELECT * FROM dr_outbox')) return [rows.filter((r) => r.next_at <= a[0]).sort((x, y) => x.created_at - y.created_at).slice(0, 100).map((r) => ({ ...r }))];
    if (sql.startsWith('SELECT COUNT')) return [[{ n: rows.length, next: rows.length ? Math.min(...rows.map((r) => r.next_at)) : null }]];
    if (sql.startsWith('DELETE FROM dr_outbox')) { const i = rows.findIndex((r) => r.id === a[0]); if (i >= 0) rows.splice(i, 1); return [{}]; }
    if (sql.includes('WHERE next_at<=?')) { for (const r of rows) if (r.next_at <= a[2]) Object.assign(r, { next_at: a[0], last_error: a[1] }); return [{}]; }
    if (sql.includes('WHERE id=?')) { const r = rows.find((x) => x.id === a[3]); if (r) Object.assign(r, { next_at: a[0], tries: r.tries + 1, last_error: a[2] }); return [{}]; }
    throw Error(`unexpected SQL: ${sql}`);
  };
  return { rows, query: run, execute: run };
}
const limit = () => Object.assign(Error('You have reached your daily email sending quota.'), { status: 429, code: 'daily_quota_exceeded' });

test('29 Nov: emails refused for the daily limit wait and go out later, oldest first; codes never wait', async () => {
  assert.ok(isLimitError(limit()));
  assert.ok(!isLimitError(Object.assign(Error('Invalid `to` field'), { status: 422 })));
  const pool = fakePool(), delivered = [];
  let full = true;
  const outbox = createOutbox({ pool, send: async (m) => { if (full) throw limit(); delivered.push(m.subject); return { messageId: 'x' }; }, logger: {} });
  assert.deepEqual(await outbox.sendMail({ subject: 'first', attachments: [{ filename: 'a.txt', content: Buffer.from('hi') }] }), { queued: true });
  assert.deepEqual(await outbox.sendMail({ subject: 'second' }), { queued: true }, 'the limit is known: straight to the waiting list');
  await assert.rejects(outbox.sendMail({ subject: 'sign-in code' }, { now: true }), /quota/, 'a code fails at once instead');
  assert.equal((await outbox.waiting()).count, 2);
  // Still refused an hour later: nothing lost.
  await outbox.flush(Date.now() + 3600001);
  assert.equal((await outbox.waiting()).count, 2);
  // The next day the limit has lifted.
  full = false;
  let reminded = null;
  outbox.onSent('claimReminder', (ref) => { reminded = ref; });
  await outbox.sendMail({ subject: 'third' }).catch(() => {});
  pool.rows.find((r) => r.message.includes('second')).kind = 'claimReminder';
  pool.rows.find((r) => r.message.includes('second')).ref = JSON.stringify({ userId: 'u1', year: 2027 });
  await outbox.flush(Date.now() + 2 * 86400000);
  assert.deepEqual(delivered.slice(0, 2), ['first', 'second'], 'oldest first');
  assert.ok(delivered.includes('third'));
  assert.equal((await outbox.waiting()).count, 0);
  assert.deepEqual(reminded, { userId: 'u1', year: 2027 }, 'what waited on it is told once it has gone');
});
test('29 Nov: a pastor is not removed while their reminder waits for the email limit', async () => {
  const { claimDeadlines } = await import('../../src/registration/model.mjs');
  const day = 86400000, start = Date.parse('2026-11-01T00:00:00Z');
  const r = { userId: 'p', year: 2026, status: 'unclaimed', submittedAt: new Date(start).toISOString(), data: { role: 'pastor' } };
  const state = (x) => ({ year: 2026, registrations: [{ ...r, ...x }] });
  const at = start + 15 * day;
  assert.equal(claimDeadlines(state({}), at).expire.length, 1, 'as before: removed after two weeks');
  assert.equal(claimDeadlines(state({ claimReminderQueuedAt: new Date(start + 7 * day).toISOString() }), at).expire.length, 0, 'reminder still waiting');
  assert.equal(claimDeadlines(state({ claimReminderQueuedAt: new Date(start + 7 * day).toISOString() }), start + 7.5 * day).remind.length, 0, 'not queued twice');
  const late = { claimReminderQueuedAt: new Date(start + 7 * day).toISOString(), claimReminderAt: new Date(at - day / 2).toISOString() };
  assert.equal(claimDeadlines(state(late), at).expire.length, 0, 'a day after a late reminder');
  assert.equal(claimDeadlines(state(late), at + day).expire.length, 1);
});
test('2 Dec: the group face search reads which photo matches (or none)', async () => {
  const { sameFaceAmong } = await import('../../src/server/auto-photo.mjs');
  const sharp = (await import('sharp')).default;
  const img = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer();
  const reply = (text) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
  assert.equal(await sameFaceAmong({ fetcher: reply('{"match": 3}'), key: 'k', a: img, others: [img, img, img, img] }), 2);
  assert.equal(await sameFaceAmong({ fetcher: reply('{"match": 0}'), key: 'k', a: img, others: [img, img] }), -1);
  assert.equal(await sameFaceAmong({ fetcher: reply('{"match": 9}'), key: 'k', a: img, others: [img, img] }), -1, 'a number out of range is no match');
});
test('3 Dec: with an OpenAI key the photo work goes to OpenAI: checks as JSON, the uniform edit with the person first', async () => {
  const { samePersonPhotos, editPortrait, isOpenAI } = await import('../../src/server/auto-photo.mjs');
  const sharp = (await import('sharp')).default;
  const img = await sharp({ create: { width: 40, height: 50, channels: 3, background: '#ccc' } }).png().toBuffer();
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push({ url, auth: opts.headers.authorization, body: opts.body });
    if (url.endsWith('/chat/completions')) return { ok: true, json: async () => ({ choices: [{ message: { content: '{"same": true}' } }] }) };
    return { ok: true, json: async () => ({ data: [{ b64_json: img.toString('base64') }] }) };
  };
  assert.ok(isOpenAI('sk-proj-abc') && !isOpenAI('AIzaSyX'));
  assert.equal(await samePersonPhotos({ fetcher, key: 'sk-test', a: img, b: img }), true);
  assert.equal(calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(calls[0].auth, 'Bearer sk-test');
  const sent = JSON.parse(calls[0].body);
  assert.equal(sent.response_format.type, 'json_object');
  assert.equal(sent.messages[0].content.filter((c) => c.type === 'image_url').length, 2);
  const edited = await editPortrait({ fetcher, key: 'sk-test', photo: img, group: 'pastor-male-ud' });
  assert.ok(edited.length > 0, 'the edited picture comes back');
  assert.equal(calls[1].url, 'https://api.openai.com/v1/images/edits');
  assert.equal(calls[1].body.get('model'), 'gpt-image-1');
  assert.match(calls[1].body.get('prompt'), /Image 1 is the PHOTO OF THE PERSON/);
  assert.ok(calls[1].body.getAll('image[]').length >= 2, 'the person and the uniform examples');
});
