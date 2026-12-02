import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { brandedMail } from '../../src/server/mail.mjs';
// Office, 2 Dec: no email may carry a link or a button to any page: people only reach the
// site through a link they were given. (Messages the office writes itself are its own.)
test('2 Dec: emails carry no links or buttons', async () => {
  const mail = brandedMail({ from: 'a@example.com', to: 'b@example.com', subject: 's', text: 'Hello' });
  assert.doesNotMatch(mail.html, /<a\s|href=/i, 'the frame of every email has no link');
  for (const file of ['src/server/api.mjs', 'src/server/auth.mjs', 'src/server/mail.mjs', 'src/server/support.mjs']) {
    const code = await readFile(file, 'utf8');
    assert.doesNotMatch(code, /<a\s[^>]*href|href=/i, `${file}: no link in an email`);
    const urls = (code.match(/https?:\/\/[^\s'"`)]+/g) || []).filter((u) => !/open\.er-api\.com|api\.paystack\.co|api\.telegram\.org|js\.paystack\.co/.test(u));
    assert.deepEqual(urls, [], `${file}: no web address in an email`);
  }
});
