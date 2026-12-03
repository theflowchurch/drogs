// Office, 2 Dec: a receipt from a money-transfer app (or Mobile Money) is confirmed
// automatically, like a Paystack payment, when everything on it agrees:
//  1. an amount on the receipt matches the commitment, in any currency, at the exchange
//     rate they were given when they signed up;
//  2. (the date is not used: many receipts from Ghana have none, office 3 Dec);
//  3. the transaction number they typed is long enough to be a real one and was never
//     used before; and the same receipt was never sent before by someone else.
// Anything that does not agree waits for the office, with the reasons shown in Admin.
// The receipt is read on our own server (OCR); its text is never stored.

const SYMBOLS = [['GH₵', 'GHS'], ['GH¢', 'GHS'], ['GHC', 'GHS'], ['₵', 'GHS'], ['¢', 'GHS'], ['US$', 'USD'], ['$', 'USD'], ['£', 'GBP'], ['€', 'EUR'], ['₦', 'NGN'], ['C$', 'CAD'], ['A$', 'AUD'], ['R ', 'ZAR']];
const CODES = ['GHS', 'USD', 'GBP', 'EUR', 'NGN', 'CAD', 'AUD', 'ZAR', 'KES', 'CHF', 'XOF', 'XAF', 'UGX', 'TZS', 'ZMW', 'SLE', 'LRD', 'GMD', 'INR', 'CNY', 'JPY', 'SEK', 'NOK', 'DKK', 'PLN'];
const num = (s) => Number(String(s).replace(/[,\s](?=\d{3}\b)/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/[^\d.]/g, ''));
const NUMBER = String.raw`(\d{1,3}(?:[,\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;

// Every amount with a currency on the receipt.
export function receiptAmounts(text = '') {
  const out = [];
  const t = String(text).replace(/ /g, ' ');
  for (const [sym, code] of SYMBOLS) {
    const esc = sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const m of t.matchAll(new RegExp(`${esc}\\s?${NUMBER}`, 'g'))) out.push({ currency: code, value: num(m[1]) });
  }
  for (const code of CODES) {
    for (const m of t.matchAll(new RegExp(`\\b${code}\\b\\s?:?\\s?${NUMBER}`, 'gi'))) out.push({ currency: code, value: num(m[1]) });
    for (const m of t.matchAll(new RegExp(`${NUMBER}\\s?${code}\\b`, 'gi'))) out.push({ currency: code, value: num(m[1]) });
  }
  return out.filter((a) => a.value > 0);
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const day = (y, m, d) => { const t = Date.UTC(y < 100 ? 2000 + y : y, m, d); const x = new Date(t); return x.getUTCMonth() === m && x.getUTCDate() === d ? t : null; };
// Every date on the receipt (both readings of 02/12/2026, as apps differ).
export function receiptDates(text = '') {
  const t = String(text), out = [];
  const add = (v) => { if (v != null) out.push(v); };
  for (const m of t.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) add(day(+m[1], +m[2] - 1, +m[3]));
  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) { add(day(+m[3], +m[2] - 1, +m[1])); add(day(+m[3], +m[1] - 1, +m[2])); }
  for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/g)) { const mo = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()]; if (mo != null) add(day(+m[3], mo, +m[1])); }
  for (const m of t.matchAll(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g)) { const mo = MONTHS[m[1].slice(0, 4).toLowerCase()] ?? MONTHS[m[1].slice(0, 3).toLowerCase()]; if (mo != null) add(day(+m[3], mo, +m[2])); }
  return out;
}
const squash = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Office, 3 Dec: signs in a picture's hidden information that an AI tool made it (ChatGPT
// and other image generators label their pictures; Content Credentials / C2PA, IPTC
// "trainedAlgorithmicMedia"). A screenshot or a re-saved picture loses this, so no sign
// proves nothing; a sign is a strong reason for the office to look.
const AI_SIGNS = [[/trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia/i, 'labelled as made by AI'], [/openai|chatgpt|gpt-4o|gpt-image|dall[·.\-\s]?e/i, 'made with ChatGPT / OpenAI'],
  [/midjourney/i, 'made with Midjourney'], [/stable.?diffusion|stability\.ai/i, 'made with Stable Diffusion'], [/adobe firefly/i, 'made with Adobe Firefly'], [/google.{0,20}(imagen|gemini)|synthid/i, 'made with Google AI'], [/grok\.com|xai\.com/i, 'made with Grok']];
export function aiImageSigns(bytes) {
  if (!bytes?.length) return '';
  const text = Buffer.from(bytes.subarray(0, 4 * 1024 * 1024)).toString('latin1');
  for (const [pattern, words] of AI_SIGNS) if (pattern.test(text)) return words;
  return '';
}
export const MIN_TRANSACTION_CHARS = 8;

// usd: the commitment in US dollars. rates: units per US dollar (open.er-api.com).
// startedAt: when their registration came in. sentAt: when they sent the receipt.
// used: whether this transaction number or this same receipt was sent before.
// Office, 3 Dec: the amount is checked at the rate they were given when they signed up
// (ratesThen); today's rate is used only for a registration from before that rate was kept.
export const keptRates = (rates) => rates ? Object.fromEntries(CODES.filter((c) => Number(rates[c]) > 0).map((c) => [c, Number(rates[c])])) : null;
export function checkReceipt({ text = '', transactionId = '', usd = 0, rates = null, ratesThen = null, startedAt, sentAt = Date.now(), usedBefore = false, sameReceiptBefore = false, aiSigns = '' }) {
  const problems = [];
  const amounts = receiptAmounts(text);
  const matches = (a) => [ratesThen || rates].some((table) => {
    const rate = a.currency === 'USD' ? 1 : Number(table?.[a.currency]);
    if (!rate) return false;
    const inUsd = a.value / rate;
    return inUsd >= usd * 0.95 && inUsd <= usd * 1.15; // rate movements and transfer fees
  });
  if (!usd || !amounts.some(matches)) problems.push(amounts.length ? `The amount on the receipt does not match the $${usd} commitment.` : 'No amount could be read on the receipt.');
  // Office, 3 Dec: the date is not used (many receipts from Ghana have none); the amount at
  // their sign-up rate and the transaction number decide.
  const id = squash(transactionId);
  if (id.length < MIN_TRANSACTION_CHARS) problems.push(`The transaction number is too short (${id.length} characters; at least ${MIN_TRANSACTION_CHARS}).`);
  if (usedBefore) problems.push('This transaction number was used before.');
  if (sameReceiptBefore) problems.push('This same receipt was sent before by someone else.');
  if (aiSigns) problems.push(`The receipt picture carries signs that it was made by an AI tool (${aiSigns}).`);
  return { ok: problems.length === 0, problems };
}
