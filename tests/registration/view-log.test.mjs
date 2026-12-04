import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceOf, createViewLog } from '../../src/server/view-log.mjs';

// Office, 3 Dec: who looked at whose details; screenshot keys tell the office.
test('a device is named plainly', () => {
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'iPhone · Safari');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'), 'Windows · Chrome');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0'), 'Windows · Edge');
});

test('nothing in the site says screenshots are blocked or prevented', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['../../src/components/SiteGuard.jsx', '../../src/registration/ViewLog.jsx']) {
    const text = (await readFile(new URL(f, import.meta.url), 'utf8')).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    assert.doesNotMatch(text, /screenshots? (are|is) (blocked|prevented)|prevent(s|ed)? screenshots?|block(s|ed)? screenshots?/i);
  }
});

const port = process.env.TEST_MYSQL_PORT;
test('opening a record is listed once in ten minutes; a screenshot key messages the office', { skip: !port && 'no test database' }, async () => {
  const mysql = (await import('mysql2/promise')).default;
  const { migrate } = await import('../../src/server/database.mjs');
  const o = { host: '127.0.0.1', port: Number(port), user: process.env.TEST_MYSQL_USER, password: process.env.TEST_MYSQL_PASSWORD };
  const db = `kc_viewlog_${Date.now()}`, root = await mysql.createConnection(o);
  await root.query(`CREATE DATABASE ${db}`);
  const pool = mysql.createPool({ ...o, database: db });
  try {
    await migrate(pool);
    let t = Date.UTC(2026, 11, 3, 10, 0);
    const sent = [];
    const log = createViewLog({ pool, config: { secret: 's', telegram: { token: 'x', chat: '1' } }, now: () => t, logger: { error() {} },
      fetcher: async (url, init) => { sent.push(JSON.parse(init.body).text); return { ok: true }; } });
    const bishop = { id: 'u-glen', email: 'glen@example.com', office: false };
    await log.record(bishop, { what: 'opened', person: 'p-1', personName: 'Pastor Maurice' }, { agent: 'iPhone Safari/1' });
    t += 60000; await log.record(bishop, { what: 'opened', person: 'p-1', personName: 'Pastor Maurice' });
    assert.equal((await log.forPerson('p-1')).length, 1); // the same record again within ten minutes
    t += 11 * 60000; await log.record(bishop, { what: 'opened', person: 'p-1', personName: 'Pastor Maurice' });
    assert.equal((await log.forPerson('p-1')).length, 2);
    await log.record(bishop, { what: 'screenshot', person: 'p-1', personName: 'Pastor Maurice', page: '/orderofpastorsingoodstanding/signup/' }, { agent: 'Windows Chrome/131', who: 'Bishop Glen', code: 'W39YKK' });
    assert.equal(sent.length, 1);
    assert.match(sent[0], /Bishop Glen · glen@example\.com/);
    assert.match(sent[0], /W39YKK/);
    assert.match(sent[0], /Looking at: Pastor Maurice/);
    t += 30000; await log.record(bishop, { what: 'screenshot', page: '/x' });
    assert.equal(sent.length, 1); // no flood of messages
    const all = await log.recent({ what: 'screenshot' });
    assert.equal(all.rows.length, 2);
    assert.equal(all.counts.screenshots, 2);
    assert.equal((await log.recent({ q: 'maurice' })).rows.length, 3);
    assert.equal((await log.record(bishop, { what: 'opened' })).ignored, true); // nothing opened, nothing kept
  } finally { await pool.end(); await root.query(`DROP DATABASE ${db}`); await root.end(); }
});

// Office, 4 Dec: an OpenAI key pasted into the Gemini box (or the other way) is flagged.
test('photo keys in the wrong box are flagged', async () => {
  const { describeSettings } = await import('../../src/server/settings.mjs');
  const flag = (stored) => Object.fromEntries(describeSettings(stored).filter((s) => s.key.endsWith('_API_KEY') && s.set).map((s) => [s.key, Boolean(s.invalid)]));
  assert.deepEqual(flag({ OPENAI_API_KEY: 'sk-proj-abc_DEF-123', GEMINI_API_KEY: 'AIzaSyB-abc_123' }), { OPENAI_API_KEY: false, GEMINI_API_KEY: false });
  assert.deepEqual(flag({ GEMINI_API_KEY: 'sk-proj-abc_DEF-123' }), { GEMINI_API_KEY: true });
  assert.deepEqual(flag({ OPENAI_API_KEY: 'AIzaSyB-abc_123' }), { OPENAI_API_KEY: true });
});
