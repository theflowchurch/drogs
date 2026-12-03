// Office, 3 Dec: what the site-wide guard (SiteGuard) needs to know about the page.
// - whose record is open (so a screenshot key says who was on screen);
// - whether a member is signed in (so a public page also carries their faint account code);
// - whether this is a private page (it blurs while the person is switched away).
// The note kept on the device is only the six-character account code, never a name or email.
let open = null;
export const setOpenRecord = (person) => { open = person ? { id: String(person.id), name: String(person.name || '') } : null; };
export const openRecord = () => open;

const HINT = 'kc-account-code';
export function rememberCode(code) {
  try { if (code) localStorage.setItem(HINT, code); else localStorage.removeItem(HINT); } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('kc-signed-in'));
}
export const signedInCode = () => { try { return localStorage.getItem(HINT) || ''; } catch { return ''; } };
export function markPrivate(on) {
  if (typeof document === 'undefined') return;
  if (on) document.documentElement.dataset.kcPrivate = '1';
  else delete document.documentElement.dataset.kcPrivate;
}
