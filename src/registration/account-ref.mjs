// Office, 3 Dec: a signed-in member sees their own reference code at the foot of every
// page in their account. A screenshot taken there carries it, and Admin › Emails tells
// the office whose account it is. Always the same code for the same account; the same
// letters as the email codes (no 0/O, 1/I/L), so it reads cleanly off a screenshot.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function accountRef(userId) {
  const s = `account:${userId || ''}`;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  let n = 4294967296 * (2097151 & h2) + (h1 >>> 0), out = '';
  for (let i = 0; i < 6; i++) { out += LETTERS[n % LETTERS.length]; n = Math.floor(n / LETTERS.length); }
  return `KC-${out}`;
}
