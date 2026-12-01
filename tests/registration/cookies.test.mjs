import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { requestHandler } from '../../src/server/http.mjs';
// 1 Dec: the office sign-in answers with two cookies (the session, and clearing the
// shut-out mark). Merged into one header the browser kept neither, so Admin said
// "Please sign in again" straight after the access code.
test('1 Dec: two cookies in one reply reach the browser as two cookies', async () => {
  const api = async () => { const h = new Headers({ 'Content-Type': 'application/json' }); h.append('Set-Cookie', 'kc_office=o.abc; HttpOnly; Path=/; Max-Age=43200'); h.append('Set-Cookie', 'kc_sv=; HttpOnly; Path=/; Max-Age=0'); return new Response('{"ok":true}', { status: 200, headers: h }); };
  const server = createServer(requestHandler({ origin: 'http://localhost', api, nextHandler: () => {} }));
  await new Promise((r) => server.listen(0, r));
  try {
    const res = await fetch(`http://localhost:${server.address().port}/api/registration/auth/office-code`, { method: 'POST', headers: { origin: 'http://localhost' }, body: '{}' });
    assert.deepEqual(res.headers.getSetCookie(), ['kc_office=o.abc; HttpOnly; Path=/; Max-Age=43200', 'kc_sv=; HttpOnly; Path=/; Max-Age=0']);
  } finally { server.close(); }
});
