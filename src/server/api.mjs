import { denominationSite, churchHref } from '../registration/denomination-sites.mjs';
import { fellowshipByPath } from '../registration/fellowship.mjs';
import { readBody, jsonBody } from './api-body.mjs';
import { createManagementApi } from './management-api.mjs';
import { readAccounts, readLogins, removeAccounts, changeAccountEmail, readArchive, restoreArchived, importArchive } from './accounts.mjs';
import { createKeyService } from './api-keys.mjs';
import { createSupport } from './support.mjs';
import { applySettings, bootstrapSettings, describeSettings, officeMembers, readSettings, writeSettings } from './settings.mjs';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { paymentJson, createQuote, readQuote, checkoutReturnUrl, validateQuotedPayment } from './paystack.mjs';
import { fileURLToPath } from 'node:url';
import { brandedMail } from './mail.mjs';
import { ENQUIRY_KINDS } from '../registration/castle-events.mjs';
import { createAutoPhoto, testGeminiKey } from './auto-photo.mjs';
import { chairGroupFor, chairPayload, chairView, groupScope, isTestEmail, applyAction, visibleState, publicRoll, attireExample, publicOverlay, officeRemoved, broadcastRecipients, BROADCAST_AUDIENCES, signupOf, pauseFor, SIGNUP_PAUSED, feesOf, bishopKeyed, titleFor, inGoodStanding, claimDeadlines, claimDeadline, applyDueChanges, structureConflicts, catalogOf, directoryPeople, earlierConfirmDates, isArchbishop, newBishopWaiting, blockMatch, BLOCKED, normalName } from '../registration/model.mjs';
import { canonicalPersonName } from '../registration/name-corrections.mjs';
import { transaction, readState, persistState } from './database.mjs';
import { verifyWebhook, codeOf, shape } from './email-log.mjs';
import { createViewLog } from './view-log.mjs';
import { accountRef } from '../registration/account-ref.mjs';
import { HttpError, emailAddress, sessionCookie, officeDoor, groupDoor, rateLimit, digest, checkPassword } from './auth.mjs';
import { randomInt } from 'node:crypto';
import { assertOwnedMedia, assignedPortrait, canReadMedia } from './storage.mjs';
import { photoProgress, photoProgressGroups } from '../registration/photo-progress.mjs';
import { paymentReady } from '../registration/manual-payments.mjs';
// The roster the browser gets has no contact details; the server merges them back for its own use (office views, broadcasts, matching).
const contacts = JSON.parse(await readFile(new URL('../../data/reference-contacts.json', import.meta.url), 'utf8'));
const rosterFile = await readFile(new URL('../registration/reference-people.json', import.meta.url), 'utf8');
const referencePeople = JSON.parse(rosterFile);
const rosterVersion = createHash('sha256').update(rosterFile).digest('hex');
// A handover waiting for this bishop to accept (office, 13 Dec).
const chairOfferFor = (state, id) => {
  const h = (state.chairHandovers || []).find(x => x.status === 'waiting' && x.to === id);
  return h ? { id: h.id, group: h.group, fromName: state.profiles.find(p => p.id === h.from)?.name || '' } : null;
};
const chairRosterVersion = (group) => `${rosterVersion}.chair.${createHash('sha256').update(group).digest('hex').slice(0, 12)}`;
const people = referencePeople.map(p => ({ ...p, ...(contacts[p.id] || {}) }));
const references = people.filter(p => p.role === 'bishop');
export { readBody } from './api-body.mjs';
// The smallest acceptable charge for this member's commitment, in the
// transaction currency's minor unit. GHS uses the same indicative USD rate the
// member saw, minus a 3% margin for the provider's own conversion.
// ponytail: fetched per verification; cache it if Paystack volume grows.
async function paystackMinimum(state, actor, currency, fetcher) {
  const r = state.registrations.find(r => r.userId === actor.id && r.year === state.year);
  const usd = r?.amount || 0;
  if (currency === 'USD') return usd * 100;
  if (currency !== 'GHS') throw new HttpError(400, 'Only GHS or USD payments are accepted.');
  const rates = await paymentJson(fetcher, 'https://open.er-api.com/v6/latest/USD');
  const rate = Number(rates?.rates?.GHS);
  if (!Number.isFinite(rate) || rate <= 0) throw new HttpError(503, 'The exchange rate is unavailable; please try again shortly.');
  return Math.floor(usd * rate * 0.97 * 100);
}
const json = (value, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
// Office, 24 Nov: a blocked person's browser is shut out of the whole site with no
// explanation (the web server answers every page with "Service Unavailable").
export const BLOCK_COOKIE = 'kc_sv';
const blockedResponse = (config) => new Response('Service Unavailable', { status: 503, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store',
  'Set-Cookie': `${BLOCK_COOKIE}=1; HttpOnly; SameSite=Lax; Path=/; Max-Age=315360000${config.secure ? '; Secure' : ''}` } });
export function createApi({ pool, config, auth, storage, mailer, outbox = null, emailLog = null, fetcher = fetch, logger = console }) {
  let publicCache = { at: 0, value: null };
  // Office, 13 Dec: group chairmen. Their emails may use the office door (at /group/); once
  // signed in, each does the office's everyday work for his own group only.
  // A handover offered: the bishop asked is emailed; accepted: the office is told.
  async function tellChair(state, name) {
    const h = (state.chairHandovers || []).filter(x => name === 'offerChair' ? x.status === 'waiting' : x.status === 'accepted').sort((a, b) => String(b.decidedAt || b.at).localeCompare(String(a.decidedAt || a.at)))[0];
    if (!h) return;
    const nameOf = id => state.profiles.find(p => p.id === id)?.name || 'a bishop';
    if (name === 'offerChair') {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [h.to]);
      if (!u?.email) return;
      const text = `Bishop ${nameOf(h.from)} would like you to take over as chairman of ${h.group} on Kuriake Castle.\n\nPlease sign in to Kuriake Castle and choose Accept or Decline on your page.`;
      await mailer.sendMail(brandedMail({ from: config.from, to: u.email, subject: `You are asked to be chairman of ${h.group}`, text: `Dear Bishop,\n\n${text}\n\nKuriake Castle`, html: `<p style="margin:0 0 12px">Dear Bishop,</p><p style="margin:0 0 12px">Bishop ${esc(nameOf(h.from))} would like you to take over as chairman of <b>${esc(h.group)}</b> on Kuriake Castle.</p><p style="margin:0 0 18px">Please sign in to Kuriake Castle and choose <b>Accept</b> or <b>Decline</b> on your page.</p><p style="margin:0">Kuriake Castle</p>` }));
    } else for (const to of config.admins) {
      await mailer.sendMail(brandedMail({ from: config.from, to, subject: `New chairman of ${h.group}: Bishop ${nameOf(h.to)}`, text: `Bishop ${nameOf(h.to)} has accepted the handover from Bishop ${nameOf(h.from)} and is now chairman of ${h.group} on Kuriake Castle. They now have the group's office access; Bishop ${nameOf(h.from)} no longer has it.\n\nKuriake Castle`, html: `<p style="margin:0 0 12px">Bishop ${esc(nameOf(h.to))} has accepted the handover from Bishop ${esc(nameOf(h.from))} and is now chairman of <b>${esc(h.group)}</b> on Kuriake Castle.</p><p style="margin:0 0 18px">They now have the group's office access; Bishop ${esc(nameOf(h.from))} no longer has it.</p><p style="margin:0">Kuriake Castle</p>` }));
    }
  }
  // What a chairman may reach. Anything else (settings, accounts, emails, keys, ...) is refused.
  const CHAIR_PATHS = new Set(['/api/registration/auth/me', '/api/registration/auth/signout', '/api/registration/snapshot', '/api/registration/action', '/api/registration/upload', '/api/registration/references', '/api/registration/views', '/api/registration/support']); // Office, 13 Dec: chairmen do not send emails.
  const chairMayUse = (path, method) => path.startsWith('/api/registration/media') || (CHAIR_PATHS.has(path) && !(path === '/api/registration/views' && method === 'GET'));
  let paymentRate = { at: 0, value: 0 };
  const keys = createKeyService({ pool, config, storage });
  const management = createManagementApi({ pool, config, storage, keys, people, invalidate: () => { publicCache.at = 0; } });
  const support = createSupport({ config, mailer, fetcher, logger });
  const viewLog = createViewLog({ pool, config, fetcher, logger }); // who looked at whose details (office, 3 Dec)
  const autoPhoto = createAutoPhoto({ pool, config, storage, references: people, fetcher, logger });
  // The email a bishop gets when a pastor registers under them; the same pastor
  // also waits under "To do" on the bishop's account until confirmed.
  async function notifyBishop({ pastor, to, bishopName, bishopUser, bishopTitle = 'Bishop', unregistered = false }) {
    let address = to;
    if (!address && bishopUser) { const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [bishopUser]); address = u?.email || ''; }
    if (!address) return;
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // Office, 2 Dec: no links or buttons in any email; people use the link they were given.
    const who = `${pastor.title || 'Pastor'} ${pastor.name}`.trim();
    const where = [pastor.city, pastor.country].filter(Boolean).join(', ');
    const dear = `${bishopTitle} ${String(bishopName).trim().split(/\s+/)[0] || ''}`.trim();
    const intro = `${who}${where ? `, based in ${where},` : ''} has registered on Kuriake Castle and identified you as their supervising bishop.`;
    const ask = unregistered ? 'Please register as a bishop on Kuriake Castle, using the link you were given, to review and confirm whether this pastor is under your oversight.' : 'Please sign in to your Kuriake Castle account to review and confirm whether this pastor is under your oversight.';
    const choose = 'If you recognise this pastor, select Confirm Pastor. If the pastor is not under your oversight, select Not My Pastor.';
    await mailer.sendMail(brandedMail({ from: config.from, to: address, subject: `${who} has registered under you`,
      text: `Dear ${dear},\n\n${intro}\n\n${ask}\n\n${choose}\n\nThank you for helping us maintain accurate pastoral records.\n\nKuriake Castle`,
      html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px"><b>${esc(who)}</b>${where ? `, based in ${esc(where)},` : ''} has registered on Kuriake Castle and identified you as their supervising bishop.</p><p style="margin:0 0 18px">${esc(ask)}</p><p style="margin:0 0 12px">If you recognise this pastor, select <b>Confirm Pastor</b>. If the pastor is not under your oversight, select <b>Not My Pastor</b>.</p><p style="margin:0 0 12px">Thank you for helping us maintain accurate pastoral records.</p><p style="margin:0">Kuriake Castle</p>` }));
  }

  // Office, 4 Dec: pastors moving between bishops. The bishop asked for his pastors is told
  // to sign in and answer; each pastor moved is told who their bishop is now; the bishop who
  // asked hears what was decided. No links or buttons (2 Dec).
  async function tellMoves(state, detail) {
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const userEmail = async (id) => {
      const reg = state.registrations.find(r => r.userId === id && r.year === state.year);
      if (reg?.data?.email) return reg.testAccount ? '' : reg.data.email;
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [id]);
      return u?.email || '';
    };
    const pastorEmail = async (id) => {
      if (id.startsWith('new:')) return userEmail(id.slice(4));
      const userId = state.profiles.find(p => p.referenceId === id)?.id || state.registrations.find(r => r.year === state.year && r.data?.referenceId === id)?.userId;
      const viaAccount = userId ? await userEmail(userId) : '';
      return viaAccount || people.find(p => p.id === id)?.email || '';
    };
    const titled = (key, name) => `${people.find(p => p.id === key)?.title || 'Bishop'} ${name}`.trim();
    const send = (to, subject, paragraphs) => mailer.sendMail(brandedMail({ from: config.from, to, subject,
      text: `${paragraphs.join('\n\n')}\n\nKuriake Castle`,
      html: `${paragraphs.map(p => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}<p style="margin:0">Kuriake Castle</p>` }))
      .catch(error => logger.error?.('pastor-move email failed:', error?.message || error));
    // A request: the pastors' bishop, once for all the pastors asked for.
    const byBishop = new Map();
    for (const r of detail.requested || []) if (r.fromAccount) byBishop.set(r.fromAccount, [...(byBishop.get(r.fromAccount) || []), r]);
    for (const [account, list] of byBishop) {
      const to = await userEmail(account);
      const asker = state.transfers?.find(t => t.id === list[0].id);
      if (!to || !asker) continue;
      const names = list.map(r => r.name).join('\n');
      await send(to, `${titled(asker.toKey, asker.toName)} has asked for ${list.length === 1 ? 'one of your pastors' : `${list.length} of your pastors`}`, [
        `Dear ${titled(list[0].fromKey, list[0].fromName).split(' ').slice(0, 2).join(' ')},`,
        `${titled(asker.toKey, asker.toName)} has asked for ${list.length === 1 ? 'this pastor, who is' : 'these pastors, who are'} under you on Kuriake Castle, to be moved under them:\n${names}`,
        'Please sign in to your Kuriake Castle account and agree or decline each one in your To do list. If you do not answer within 7 days, the office will decide.',
      ]);
    }
    // Each pastor moved.
    for (const m of detail.moved || []) {
      const to = await pastorEmail(m.id);
      if (to) await send(to, `Your bishop is now ${titled(m.toKey, m.to)}`, [`Dear ${m.name},`, `On Kuriake Castle you are now under ${titled(m.toKey, m.to)}${m.from ? ` (before: ${m.from})` : ''}.`, 'If this is not right, please contact the office.']);
    }
    // The bishop who asked: what was decided.
    const answered = new Map();
    for (const m of [...(detail.moved || []).filter(m => m.toAccount).map(m => ({ ...m, ok: true })), ...(detail.declined || []).filter(d => d.toAccount)]) answered.set(m.toAccount, [...(answered.get(m.toAccount) || []), m]);
    for (const [account, list] of answered) {
      const to = await userEmail(account);
      if (!to) continue;
      const yes = list.filter(m => m.ok).map(m => m.name), no = list.filter(m => !m.ok).map(m => m.name);
      await send(to, 'Your request for pastors has been answered', [
        ...(yes.length ? [`Now under you:\n${yes.join('\n')}`] : []),
        ...(no.length ? [`Declined (they stay with their bishop):\n${no.join('\n')}`] : []),
      ]);
    }
  }

  // Office, 22 Nov: a new bishop (not on our records) has signed up. The office and
  // every Archbishop in good standing are emailed to sign in and confirm them.
  async function notifyNewBishop({ bishop, archbishops }) {
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const who = `${bishop.name}`.trim();
    const church = [bishop.denomination, [bishop.city, bishop.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    const send = (to, dear) => mailer.sendMail(brandedMail({ from: config.from, to, subject: `New bishop to confirm: ${who}`,
      text: `Dear ${dear},\n\n${who}${church ? ` (${church})` : ''} has registered on Kuriake Castle as a bishop. They are not on our records yet, so they need to be confirmed.\n\nPlease sign in to Kuriake Castle to review and confirm them.\n\nIf they are not a bishop, select Not a bishop and give the reason.\n\nKuriake Castle`,
      html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px"><b>${esc(who)}</b>${church ? ` (${esc(church)})` : ''} has registered on Kuriake Castle as a bishop. They are not on our records yet, so they need to be confirmed.</p><p style="margin:0 0 18px">Please sign in to Kuriake Castle to review and confirm them.</p><p style="margin:0">If they are not a bishop, select <b>Not a bishop</b> and give the reason.</p>` }))
      .catch(error => logger.error?.('new-bishop email failed:', error?.message || error));
    await send(config.admins.join(','), 'Office');
    for (const a of archbishops) if (a.email) await send(a.email, `Archbishop ${String(a.name).trim().split(/\s+/)[0] || ''}`.trim());
  }
  // A pastor's bishop with their own title (office, 19 Nov): Mother, Episcopal Sister or Bishop.
  function titledBishop(state, r) {
    const bishop = bishopKeyed(state, r.data.bishopId);
    const reg = bishop && state.registrations.find(x => x.userId === bishop.id && x.year === state.year);
    const ref = people.find(p => p.id === (bishop?.referenceId || r.data.bishopId) && p.role === 'bishop');
    const name = canonicalPersonName(ref?.id, ref?.name || reg?.data?.name || bishop?.name || r.data.bishopName || '');
    const title = ref?.title || (reg?.data ? titleFor(reg.data) : 'Bishop');
    return name ? `${title} ${name}` : '';
  }
  // "You are now in good standing" (office, 19 Nov). Pastors: once confirmed by their
  // bishop and their payment is confirmed, whichever comes last. Bishops: only when
  // they paid by receipt and the office has confirmed it (Paystack is instant).
  function standingMail(state, r, to) {
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const pastor = r.data.role !== 'bishop';
    const dear = `${titleFor(r.data)} ${String(r.data.name || '').trim().split(/\s+/)[0] || ''}`.trim();
    const bishop = pastor ? titledBishop(state, r) : '';
    const first = pastor
      ? `${bishop || 'Your bishop'} has confirmed you${r.paymentMethod === 'paystack' ? '' : ', and the office has confirmed your payment'}.`
      : 'The office has checked your receipt and confirmed your payment.';
    const second = `You are now in good standing for ${state.year} and appear on the Roll of Good Standing.`;
    return brandedMail({ from: config.from, to, subject: `You are now in good standing for ${state.year}`,
      text: `Dear ${dear},\n\n${first}\n\n${second}\n\nThank you for your commitment.\n\nKuriake Castle`,
      html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(first)}</p><p style="margin:0 0 18px;padding:12px 14px;background:#ecf7ef;border:1px solid #9fd3ad;border-radius:8px;color:#14532d"><b>${esc(second)}</b></p><p style="margin:0 0 12px">Thank you for your commitment.</p><p style="margin:0">Kuriake Castle</p>` });
  }
  // Who has just come into good standing and should be told (once a year each).
  function newlyStanding(before, after) {
    const was = new Map(before.registrations.filter(r => r.year === before.year).map(r => [r.userId, r]));
    return after.registrations.filter(r => r.year === after.year && !r.standingMailAt && inGoodStanding(r) && !inGoodStanding(was.get(r.userId))
      && (r.data.role !== 'bishop' || (r.paymentMethod && r.paymentMethod !== 'paystack' && r.proof)));
  }
  async function tellStanding(state, list) {
    for (const r of list) {
      try {
        const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
        const to = u?.email || r.data.email;
        if (to) await mailer.sendMail(standingMail(state, r, to));
      } catch (error) { logger.error?.('good-standing email failed:', error?.message || error); }
    }
  }
  handle.standingMail = standingMail;
  handle.deadlineMail = (...a) => deadlineMail(...a); // for tests and previews
  handle.notifyBishop = (...a) => notifyBishop(...a);
  handle.notifyNewBishop = (...a) => notifyNewBishop(...a);

  // The bishop's deadline (office, 19 Nov; one week). Run by the server:
  // after a week the waiting pastor is reminded to speak to their bishop; when the two
  // weeks pass, their registration and account are removed and they are told.
  const longDay = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  function deadlineMail(kind, { to, name, title, bishop, deadline, test = false }) {
    // TEST (office, 21 Nov): a test account's deadline is 30 minutes, so the time is given too, in GMT.
    const when = iso => test ? `${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} GMT on ${longDay(iso)}` : longDay(iso); // times in GMT (office, 22 Nov)
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const dear = `${title || 'Pastor'} ${String(name || '').trim().split(/\s+/)[0] || ''}`.trim();
    const byBishop = bishop ? `your bishop, ${bishop},` : 'your bishop';
    if (kind === 'reminder') {
      const lines = [`Your registration on Kuriake Castle is still waiting for ${byBishop} to confirm you.`,
        `Your bishop must confirm you by ${when(deadline)}. If you are not confirmed by then, your registration and account will be removed.`,
        'Please speak to your bishop and ask them to sign in to Kuriake Castle and confirm you. If you named the wrong bishop, sign in and change your bishop on your profile.'];
      return brandedMail({ from: config.from, to, subject: `Reminder: your bishop must confirm you by ${when(deadline)}`,
        text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nKuriake Castle`,
        html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 12px;padding:12px 14px;background:#fff7e6;border:1px solid #f1c56b;border-radius:8px;color:#5c3d00"><b>Your bishop must confirm you by ${esc(when(deadline))}.</b> If you are not confirmed by then, your registration and account will be removed.</p><p style="margin:0 0 18px">${esc(lines[2])}</p><p style="margin:0">Kuriake Castle</p>` });
    }
    // Office, 12 Dec: their group's deadline (UD Ghana Central, 14 Dec) comes before their week.
    if (kind === 'groupReminder') {
      const lines = [`Your registration on Kuriake Castle is still waiting for ${byBishop} to confirm you.`,
        `Your bishop must confirm you by ${when(deadline)}. If you are not confirmed by then, you will not be in good standing and will be taken off the directory.`,
        'Please speak to your bishop and ask them to sign in to Kuriake Castle and confirm you. If you named the wrong bishop, sign in and change your bishop on your profile.'];
      return brandedMail({ from: config.from, to, subject: `Reminder: your bishop must confirm you by ${when(deadline)}`,
        text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nKuriake Castle`,
        html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 12px;padding:12px 14px;background:#fff7e6;border:1px solid #f1c56b;border-radius:8px;color:#5c3d00"><b>Your bishop must confirm you by ${esc(when(deadline))}.</b> If you are not confirmed by then, you will not be in good standing and will be taken off the directory.</p><p style="margin:0 0 18px">${esc(lines[2])}</p><p style="margin:0">Kuriake Castle</p>` });
    }
    // Office, 2 Dec (evening): one week again; every pastor still waiting is told their date.
    if (kind === 'oneweek') {
      const lines = [`Your registration on Kuriake Castle is still waiting for ${byBishop} to confirm you.`,
        `Bishops now have one week to confirm their pastors, so your bishop must confirm you by ${when(deadline)}. If you are not confirmed by then, your registration and account will be removed.`,
        'Please speak to your bishop and ask them to sign in to Kuriake Castle and confirm you. If you named the wrong bishop, sign in and change your bishop on your profile.'];
      return brandedMail({ from: config.from, to, subject: `Your bishop must confirm you by ${when(deadline)}`,
        text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nKuriake Castle`,
        html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 12px;padding:12px 14px;background:#fff7e6;border:1px solid #f1c56b;border-radius:8px;color:#5c3d00"><b>Your bishop must confirm you by ${esc(when(deadline))}.</b> Bishops now have one week to confirm their pastors. If you are not confirmed by then, your registration and account will be removed.</p><p style="margin:0 0 18px">${esc(lines[2])}</p><p style="margin:0">Kuriake Castle</p>` });
    }
    // Office, 2 Dec: bishops have two weeks again; every pastor still waiting is told their new date.
    if (kind === 'extended') {
      const lines = [`Your registration on Kuriake Castle is still waiting for ${byBishop} to confirm you.`,
        `Good news: bishops now have two weeks to confirm their pastors, so your bishop has until ${when(deadline)} to confirm you.`,
        'Please speak to your bishop and ask them to sign in to Kuriake Castle and confirm you. If you named the wrong bishop, sign in and change your bishop on your profile.'];
      return brandedMail({ from: config.from, to, subject: `More time: your bishop now has until ${when(deadline)} to confirm you`,
        text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nKuriake Castle`,
        html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 12px;padding:12px 14px;background:#ecfdf3;border:1px solid #9bd8b4;border-radius:8px;color:#14532d"><b>Your bishop now has until ${esc(when(deadline))} to confirm you.</b> Bishops have two weeks to confirm their pastors.</p><p style="margin:0 0 18px">${esc(lines[2])}</p><p style="margin:0">Kuriake Castle</p>` });
    }
    const lines = [`Your registration on Kuriake Castle was not confirmed by ${byBishop} within ${test ? '30 minutes' : 'one week'}, so your registration and account have been removed.`,
      'If you are still a pastor under this bishop, or under another bishop, please speak to them first and then create a new account and register again.'];
    return brandedMail({ from: config.from, to, subject: 'Your Kuriake Castle account has been removed',
      text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nIf you think this is a mistake, please contact the office.\n\nKuriake Castle`,
      html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 18px">${esc(lines[1])}</p><p style="margin:0 0 12px">If you think this is a mistake, please contact the office.</p><p style="margin:0">Kuriake Castle</p>` });
  }
  // A code, or the office's test, goes out at once or fails with the reason; never kept back (29 Nov).
  const sendNow = message => mailer.sendMail(message, { now: true });
  // Exchange rates per US dollar, fetched at most every 6 hours.
  let ratesCache = null;
  async function todaysRates() {
    if (ratesCache && Date.now() - ratesCache.at < 6 * 3600000) return ratesCache.rates;
    const rates = await paymentJson(fetcher, 'https://open.er-api.com/v6/latest/USD').then((x) => x?.rates || null).catch(() => null);
    if (rates) ratesCache = { at: Date.now(), rates };
    return rates || ratesCache?.rates || null;
  }
  async function markReminder(userId, year, field, now = Date.now()) {
    await transaction(pool, async conn => { const before = await readState(conn, true); const after = structuredClone(before); const x = after.registrations.find(y => y.userId === userId && y.year === year); if (x && !x[field]) { x[field] = new Date(now).toISOString(); await persistState(conn, before, after); } });
  }
  outbox?.onSent('claimReminder', ref => ref && markReminder(ref.userId, ref.year, 'claimReminderAt'));
  // Office, 2 Dec: once, every pastor already waiting for their bishop when bishops got two
  // weeks again is emailed their new date. The first run notes the time, so only those
  // who were waiting then are told; each is marked once their email has gone (or is waiting).
  // Office, 2 Dec (evening): back to one week; the same once-only email with the new date.
  const NOTICE = 'NOTICE_ONE_WEEK_2026_12_02';
  async function noticeTwoWeeks(state, now = Date.now()) {
    let [[row]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [NOTICE]);
    if (!row) { await pool.execute('INSERT IGNORE INTO dr_config (name,value,updated_at) VALUES (?,?,?)', [NOTICE, new Date(now).toISOString(), now]); [[row]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [NOTICE]); }
    const since = Date.parse(row.value);
    const told = new Set();
    const due = state.registrations.filter(r => r.year === state.year && r.data?.role === 'pastor' && r.status === 'unclaimed' && !r.manual && !r.testAccount && !r.oneWeekNoticeAt
      && Date.parse(r.submittedAt || r.createdAt || '') < since && Date.parse(claimDeadline(r)) > now);
    for (const r of due) {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
      try { if (u?.email) await mailer.sendMail(deadlineMail('oneweek', { to: u.email, name: r.data.name, title: titleFor(r.data), bishop: titledBishop(state, r), deadline: claimDeadline(r) })); }
      catch (error) { console.error('two-week notice failed for one pastor:', error?.message || error); continue; }
      await markReminder(r.userId, r.year, 'oneWeekNoticeAt', now);
      await markReminder(r.userId, r.year, 'claimReminderAt', now); // this email is their reminder too
      told.add(r.userId);
    }
    return told;
  }
  // Office, 12 Dec: one reminder, once, to every pastor still waiting for their bishop and
  // to every bishop who has pastors waiting, with the date. Like the 2 Dec notice: the
  // first run notes the time, so only those waiting then are told, each once.
  const CONFIRM_NOTICE = 'NOTICE_CONFIRM_REMINDER_2026_12_12';
  const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const p12 = 'margin:0 0 12px', box = 'margin:0 0 12px;padding:12px 14px;background:#fff7e6;border:1px solid #f1c56b;border-radius:8px;color:#5c3d00';
  function bishopWaitingMail({ to, dear, pastors }) {
    const one = pastors.length === 1;
    const first = one ? `${pastors[0].name} has registered on Kuriake Castle and is waiting for you to confirm them.` : `These pastors have registered on Kuriake Castle and are waiting for you to confirm them:`;
    const list = one ? [] : pastors.map(p => `${p.name} (by ${longDay(p.deadline)})`);
    const date = one ? `Please confirm them by ${longDay(pastors[0].deadline)}.` : 'Please confirm each pastor by the date shown.';
    const after = 'Any pastor not confirmed by their date will not be in good standing and will be taken off the directory.';
    const how = 'Please sign in to Kuriake Castle and select Confirm Pastor for each pastor under your oversight, or Not My Pastor if they are not.';
    return brandedMail({ from: config.from, to, subject: one ? `Reminder: please confirm ${pastors[0].name} by ${longDay(pastors[0].deadline)}` : `Reminder: ${pastors.length} pastors are waiting for you to confirm them`,
      text: `Dear ${dear},\n\n${first}\n${list.map(l => `- ${l}`).join('\n')}${list.length ? '\n' : ''}\n${date} ${after}\n\n${how}\n\nKuriake Castle`,
      html: `<p style="${p12}">Dear ${esc(dear)},</p><p style="${p12}">${esc(first)}</p>${list.length ? `<ul style="${p12}">${list.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<p style="${box}"><b>${esc(date)}</b> ${esc(after)}</p><p style="margin:0 0 18px">${esc(how)}</p><p style="margin:0">Kuriake Castle</p>` });
  }
  // The earlier dates for pastors waiting (a deadline for everyone, their group or their
  // denomination, office 12 Dec). Worked out again only when something has changed.
  let earlierCache = { key: '', map: new Map() };
  function groupDates(state, now = Date.now()) {
    const key = `${JSON.stringify(state.deadline || null)}|${(state.audit || []).length}|${(state.registrations || []).length}|${Math.floor(now / 3600000)}`;
    if (earlierCache.key !== key) earlierCache = { key, map: new Map([...earlierConfirmDates(state, people.filter(p => !p.unclaimed), now)].map(([k, v]) => [k, v.at])) };
    return earlierCache.map;
  }
  async function noticeConfirm(state, now = Date.now()) {
    let [[row]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [CONFIRM_NOTICE]);
    if (!row) { await pool.execute('INSERT IGNORE INTO dr_config (name,value,updated_at) VALUES (?,?,?)', [CONFIRM_NOTICE, new Date(now).toISOString(), now]); [[row]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [CONFIRM_NOTICE]); }
    const since = Date.parse(row.value);
    const waiting = state.registrations.filter(r => r.year === state.year && r.data?.role === 'pastor' && r.status === 'unclaimed' && !r.manual && !r.testAccount
      && Date.parse(r.submittedAt || r.createdAt || '') < since && Date.parse(claimDeadline(r)) > now);
    const told = new Set(), dates = groupDates(state, now);
    const dateOf = r => { const g = dates.get(r.userId); return g && g < claimDeadline(r) ? g : claimDeadline(r); };
    for (const r of waiting.filter(r => !r.confirmNoticeAt)) {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
      const group = dates.get(r.userId), early = group && group < claimDeadline(r);
      try { if (u?.email) await mailer.sendMail(deadlineMail(early ? 'groupReminder' : 'reminder', { to: u.email, name: r.data.name, title: titleFor(r.data), bishop: titledBishop(state, r), deadline: early ? group : claimDeadline(r) })); }
      catch (error) { console.error('confirm reminder failed for one pastor:', error?.message || error); continue; }
      await markReminder(r.userId, r.year, 'confirmNoticeAt', now);
      await markReminder(r.userId, r.year, 'claimReminderAt', now); // this email is their reminder too
      told.add(r.userId);
    }
    // Bishops: each told once, with every pastor of theirs who was waiting then.
    const BISHOPS = `${CONFIRM_NOTICE}_BISHOPS`;
    const [[sent]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [BISHOPS]);
    const done = new Set(sent ? JSON.parse(sent.value) : []);
    const byBishop = new Map();
    for (const r of waiting) {
      if (!r.data.bishopId) continue;
      const bishop = bishopKeyed(state, r.data.bishopId);
      const key = bishop?.id || r.data.bishopId;
      if (done.has(key)) continue;
      if (!byBishop.has(key)) byBishop.set(key, { bishop, ref: r.data.bishopId, pastors: [] });
      byBishop.get(key).pastors.push({ name: `${titleFor(r.data)} ${r.data.name}`.trim(), deadline: dateOf(r) });
    }
    for (const [key, { bishop, ref, pastors }] of byBishop) {
      const reg = bishop && state.registrations.find(x => x.userId === bishop.id && x.year === state.year);
      const listed = people.find(p => p.id === (bishop?.referenceId || ref) && p.role === 'bishop');
      let to = '';
      if (bishop) { const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [bishop.id]); to = u?.email || reg?.data?.email || bishop.email || ''; }
      else to = listed?.email || '';
      const name = canonicalPersonName(listed?.id, listed?.name || reg?.data?.name || bishop?.name || '');
      const dear = `${listed?.title || (reg?.data ? titleFor(reg.data) : 'Bishop')} ${String(name).trim().split(/\s+/)[0] || ''}`.trim();
      pastors.sort((a, b) => a.deadline.localeCompare(b.deadline));
      try { if (to) await mailer.sendMail(bishopWaitingMail({ to, dear, pastors })); }
      catch (error) { console.error('confirm reminder failed for one bishop:', error?.message || error); continue; }
      done.add(key);
      await pool.execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value=VALUES(value),updated_at=VALUES(updated_at)', [BISHOPS, JSON.stringify([...done]), now]);
    }
    return told;
  }
  // Office, 12 Dec: a member whose church or bishop does not fit the denomination structure
  // (what Admin shows in red) is asked every week to check their details, until they are
  // put right. The email does not mention the structure. Checked once an hour.
  let detailsCheckedAt = 0;
  const WEEK = 7 * 86400000;
  function detailsMail({ to, dear }) {
    const lines = ['Something in the details you filled in on Kuriake Castle is not correct.',
      'Please sign in to Kuriake Castle, open your profile and check your details carefully, especially your church (denomination) and your bishop. Correct anything that is wrong and save.',
      'If you have checked and everything is right, please contact the office using the "Any issues?" button on the site.'];
    return brandedMail({ from: config.from, to, subject: 'Please check your details on Kuriake Castle',
      text: `Dear ${dear},\n\n${lines.join('\n\n')}\n\nKuriake Castle`,
      html: `<p style="${p12}">Dear ${esc(dear)},</p><p style="${box}"><b>${esc(lines[0])}</b></p><p style="${p12}">${esc(lines[1])}</p><p style="margin:0 0 18px">${esc(lines[2])}</p><p style="margin:0">Kuriake Castle</p>` });
  }
  async function remindDetails(state, now = Date.now()) {
    if (now - detailsCheckedAt < 3600000) return 0;
    detailsCheckedAt = now;
    const everyone = directoryPeople({ ...state, hidden: [] }, people.filter(p => !p.unclaimed));
    const byId = new Map(everyone.map(p => [p.id, p]));
    const due = new Map();
    for (const c of structureConflicts(catalogOf(state), everyone)) {
      if (!['unknown-denomination', 'pastor-bishop-group'].includes(c.kind)) continue; // only what members can change themselves
      const r = byId.get(c.id)?.registration;
      if (!r || r.year !== state.year || r.status === 'draft' || r.testAccount) continue;
      if (r.detailsReminderAt && now - Date.parse(r.detailsReminderAt) < WEEK) continue;
      due.set(r.userId, r);
    }
    let sent = 0;
    for (const r of due.values()) {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
      if (!u?.email) continue;
      const dear = `${titleFor(r.data) || 'Pastor'} ${String(r.data.name || '').trim().split(/\s+/)[0] || ''}`.trim();
      try { await mailer.sendMail(detailsMail({ to: u.email, dear })); }
      catch (error) { console.error('details reminder failed for one member:', error?.message || error); continue; }
      await transaction(pool, async conn => { const before = await readState(conn, true); const after = structuredClone(before); const x = after.registrations.find(y => y.userId === r.userId && y.year === r.year); if (x) { x.detailsReminderAt = new Date(now).toISOString(); await persistState(conn, before, after); } });
      sent++;
    }
    if (sent) console.log(`Details reminder: ${sent} sent`);
    return sent;
  }
  // Who is told about a sign-up just submitted (or a pastor who just changed bishop):
  // a new bishop's Archbishops (newBishop), and a pastor's bishop (newPastor, 17 Nov).
  function submitNotices(after, userId, submitted) {
    let newBishop = null, newPastor = null;
    const r = after.registrations.find(x => x.userId === userId && x.year === after.year);
    if (!r || r.status === 'draft') return { newBishop, newPastor };
    if (submitted && !r.testAccount && newBishopWaiting(after, r)) newBishop = { bishop: r.data, archbishops: after.profiles.filter(p => isArchbishop(after, p.id)).map(p => { const reg = after.registrations.find(x => x.userId === p.id && x.year === after.year); return { name: reg?.data?.name || p.name, email: reg?.data?.email || p.email || '' }; }) };
    if (r.data?.role === 'pastor' && r.status === 'unclaimed' && r.data.bishopId) {
      const bishop = bishopKeyed(after, r.data.bishopId);
      const bishopReg = bishop && after.registrations.find(x => x.userId === bishop.id && x.year === after.year);
      // A bishop on our list who has not registered yet is emailed at the address we hold for them.
      const listed = !bishop && people.find(p => p.id === r.data.bishopId && p.role === 'bishop');
      const listedRef = people.find(p => p.id === (bishop?.referenceId || r.data.bishopId) && p.role === 'bishop');
      if (bishop) newPastor = { test: Boolean(r.testAccount), pastor: r.data, to: bishopReg?.data?.email || bishop.email || '', bishopName: canonicalPersonName(listedRef?.id, listedRef?.name || bishopReg?.data?.name || bishop.name || ''), bishopTitle: listedRef?.title || (bishopReg?.data ? titleFor(bishopReg.data) : 'Bishop'), bishopUser: bishop.id };
      else if (listed?.email) newPastor = { test: Boolean(r.testAccount), pastor: r.data, to: listed.email, bishopName: canonicalPersonName(listed.id, listed.name), bishopTitle: listed.title || 'Bishop', bishopUser: '', unregistered: true };
    }
    // Finished for them with a detail missing (8 Dec): they are asked to fill it in.
    const missing = submitted && r.missingAtFinish ? { userId, name: r.data?.name || '', title: titleFor(r.data || {}), to: r.data?.email || '', problem: r.missingAtFinish } : null;
    return { newBishop, newPastor, missing };
  }
  async function tellMissing({ userId, name, title, to, problem }) {
    const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [userId]);
    to = u?.email || to;
    if (!to) return;
    const esc = v => String(v || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const dear = `${title || ''} ${String(name || '').trim().split(/\s+/)[0] || ''}`.trim();
    const lines = ['Thank you: your payment has been received and your registration on Kuriake Castle is complete.',
      'One detail is still missing from your registration. Please sign in to Kuriake Castle and complete it on your profile:'];
    await mailer.sendMail(brandedMail({ from: config.from, to, subject: 'Your registration is complete: one detail to fill in',
      text: `Dear ${dear},\n\n${lines[0]}\n\n${lines[1]}\n${problem}\n\nKuriake Castle`,
      html: `<p style="margin:0 0 12px">Dear ${esc(dear)},</p><p style="margin:0 0 12px">${esc(lines[0])}</p><p style="margin:0 0 12px">${esc(lines[1])}</p><p style="margin:0 0 18px;padding:12px 14px;background:#fff7e6;border:1px solid #f1c56b;border-radius:8px;color:#5c3d00"><b>${esc(problem)}</b></p><p style="margin:0">Kuriake Castle</p>` }));
  }
  function sendSubmitNotices({ newBishop, newPastor, missing }) {
    if (missing) tellMissing(missing).catch(error => logger.error?.('missing-detail email failed:', error?.message || error));
    // TEST (office, 21 Nov): a test pastor's bishop is not emailed; only the pastor gets emails.
    if (newBishop) notifyNewBishop(newBishop).catch(() => {});
    if (newPastor && !newPastor.test) notifyBishop(newPastor).catch(error => logger.error?.('new-pastor email failed:', error?.message || error));
  }
  // A Paystack payment is recorded once Paystack confirms it belongs to this person and this
  // year's registration (the page they return to after paying, or the check below).
  async function recordPaystackFor(actor, reference) {
    const result = await paymentJson(fetcher, `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${config.paystack}` } });
    const tx = result?.data;
    if (!result?.status || tx?.status !== 'success') throw new HttpError(400, 'This payment has not been confirmed yet.');
    // The payment has to belong to this person and this registration, not merely exist.
    if (String(tx.customer?.email || '').toLowerCase() !== actor.email.toLowerCase()) throw new HttpError(400, 'This payment was made under a different email address.');
    const metadata = typeof tx.metadata === 'string' ? JSON.parse(tx.metadata || '{}') : tx.metadata;
    const tag = (metadata?.custom_fields || []).find(f => f.variable_name === 'registration')?.value;
    const snapshot = await transaction(pool, conn => readState(conn));
    const saved = snapshot.registrations.find(r => r.userId === actor.id && r.year === snapshot.year);
    const storedQuote = saved?.paystackQuotes?.find(q => q.reference === reference);
    // Old Inline v1 payments can still be verified after deployment. New
    // hosted payments must match their frozen amount exactly, with no margin.
    if (!storedQuote && metadata?.quoteReference) throw new HttpError(400, 'This checkout does not belong to this registration.');
    const legacyMinimum = storedQuote ? null : await paystackMinimum(snapshot, actor, tx.currency, fetcher);
    await transaction(pool, async conn => {
      const before = await readState(conn, true);
      if (!String(tag || '').startsWith(`${before.year} `)) throw new HttpError(400, 'This payment is not for this year’s registration.');
      const current = before.registrations.find(r => r.userId === actor.id && r.year === before.year);
      if (current?.payment === 'verified' && current.paystackReference === reference) return;
      const quote = current?.paystackQuotes?.find(q => q.reference === reference);
      if (storedQuote && !quote) throw new HttpError(400, 'This checkout is no longer available. Contact the office.');
      if (quote) validateQuotedPayment(tx, quote, actor, before.year, reference);
      let after;
      try { after = applyAction(before, actor, 'recordPaystack', { reference, amount: tx.amount, currency: tx.currency, expectedMinor: quote?.amount ?? legacyMinimum }); }
      catch (error) { throw new HttpError(400, error.message); }
      await persistState(conn, before, after);
    });
  }
  // Office, 8 Dec (Bishop Morrison Addo): someone who paid but never came back to the site had
  // no payment recorded. Every 10 minutes, checkouts started in the last 30 days that are
  // still unpaid are checked with Paystack, and a confirmed one is recorded. No emails.
  let paystackSweptAt = 0;
  async function sweepPaystack(now = Date.now()) {
    if (!config.paystack || now - paystackSweptAt < 10 * 60000) return 0;
    paystackSweptAt = now;
    const state = await transaction(pool, conn => readState(conn));
    let recorded = 0, asked = 0;
    for (const r of state.registrations.filter(x => x.year === state.year && x.payment !== 'verified' && x.status !== 'denied' && x.paystackQuotes?.length)) {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
      if (!u?.email) continue;
      for (const q of [...r.paystackQuotes].reverse().filter(q => q.reference && (!q.expiresAt || now - q.expiresAt < 30 * 86400000))) {
        if (++asked > 40) return recorded; // a few at a time; the rest next time
        try { await recordPaystackFor({ id: r.userId, email: u.email }, q.reference); recorded++; publicCache.at = 0; break; }
        catch { /* not paid, or not this person's: left as it is */ }
      }
    }
    return recorded;
  }
  // Office, 8 Dec: once a payment has come through, an unfinished sign-up is finished
  // automatically. Half an hour's grace first, so someone still on the page can press
  // Submit themselves; a sign-up that cannot be finished is retried once they change it.
  async function finishPaid(now = Date.now()) {
    const state = await transaction(pool, conn => readState(conn));
    const ago = t => now - (Date.parse(t || '') || 0) >= 30 * 60000;
    const due = state.registrations.filter(r => r.year === state.year && r.status === 'draft' && r.payment === 'verified'
      && ago(r.updatedAt) && ago(r.paymentReviewedAt) && !(r.finishTriedAt && r.finishTriedAt >= (r.updatedAt || '')));
    for (const r of due) {
      const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [r.userId]);
      let notices = null, standing = [], after = null;
      await transaction(pool, async conn => {
        const before = await readState(conn, true);
        const cur = before.registrations.find(x => x.userId === r.userId && x.year === before.year);
        if (cur?.status !== 'draft' || cur.payment !== 'verified') return;
        after = applyAction(before, { id: r.userId, email: u?.email || r.data?.email || '' }, 'autoFinish', { userId: r.userId }, undefined, people);
        standing = newlyStanding(before, after);
        for (const x of standing) x.standingMailAt = new Date().toISOString();
        await persistState(conn, before, after);
        notices = submitNotices(after, r.userId, true);
      }).catch(error => console.error('finishing a paid sign-up failed:', error?.message || error));
      if (notices) { sendSubmitNotices(notices); publicCache.at = 0; autoPhoto.queue(); }
      if (standing.length) tellStanding(after, standing).catch(() => {});
    }
  }
  // Office, 12 Dec: once, every receipt still waiting for the office is read again and checked
  // with today's rules; those that pass are confirmed, as a new receipt would be.
  const RECHECK = 'RECHECK_RECEIPTS_2026_12_12';
  async function recheckReceipts() {
    const [[done]] = await pool.query('SELECT value FROM dr_config WHERE name=?', [RECHECK]);
    if (done) return null;
    const state = await transaction(pool, conn => readState(conn));
    const waiting = state.registrations.filter(r => r.year === state.year && r.payment === 'pending' && r.proof && !r.paymentReviewedAt && !r.receiptRecheckedAt);
    let confirmed = 0, checked = 0, failed = 0;
    for (const r of waiting) {
      let report;
      try { report = await storage.receiptReport(r.proof); }
      catch (error) { if (error?.status === 400) continue; failed++; continue; } // unreadable: left for the office; busy: tried again next minute
      const rates = await todaysRates();
      let standing = [], after = null;
      await transaction(pool, async conn => {
        const before = await readState(conn, true);
        const cur = before.registrations.find(x => x.userId === r.userId && x.year === before.year);
        if (!cur || cur.payment !== 'pending' || cur.paymentReviewedAt) return;
        after = applyAction(before, { id: 'system', email: '' }, 'recheckReceipt', { userId: r.userId, receiptText: report.text || '', receiptAi: report.aiSigns || '', receiptCheck: { verdict: report.verdict, reason: report.reason }, rates }, undefined, people);
        standing = newlyStanding(before, after);
        for (const x of standing) x.standingMailAt = new Date().toISOString();
        await persistState(conn, before, after);
      }).catch(error => console.error('receipt re-check failed for one:', error?.message || error));
      checked++;
      if (after?.registrations.find(x => x.userId === r.userId && x.year === after.year)?.payment === 'verified') confirmed++;
      if (standing.length) tellStanding(after, standing).catch(() => {});
    }
    if (!failed) await pool.execute('INSERT IGNORE INTO dr_config (name,value,updated_at) VALUES (?,?,?)', [RECHECK, JSON.stringify({ checked, confirmed }), Date.now()]);
    publicCache.at = 0;
    console.log(`Receipt re-check: ${checked} checked, ${confirmed} confirmed`);
    return { checked, confirmed };
  }
  // Office, 12 Dec: a new Gemini key was saved before the site knew to try again; once,
  // every photo it gave up on with the old key is tried again. Again on 13 Dec, after the
  // checking model was changed (Google stopped gemini-2.5-flash for new keys).
  const RETRY_PHOTOS = 'RETRY_PHOTOS_2026_12_13';
  async function retryPhotosOnce() {
    await applySettings(config, pool).catch(() => {});
    if (!config.photoKey) return;
    const [claim] = await pool.execute('INSERT IGNORE INTO dr_config (name,value,updated_at) VALUES (?,?,?)', [RETRY_PHOTOS, new Date().toISOString(), Date.now()]);
    if (!claim.affectedRows) return;
    const count = await autoPhoto.retryFailed();
    console.log(`Photos tried again with the new Gemini key: ${count}`);
    if (count) autoPhoto.queue();
  }
  async function sweepDeadlines(now = Date.now()) {
    await sweepPaystack(now).catch(error => console.error('Paystack check failed:', error?.message || error));
    await recheckReceipts().catch(error => console.error('receipt re-check failed:', error?.message || error));
    await finishPaid(now).catch(error => console.error('finishing paid sign-ups failed:', error?.message || error));
    const state = await transaction(pool, conn => readState(conn, true));
    const { remind, expire } = claimDeadlines(state, now);
    const told = await noticeTwoWeeks(state, now).catch(error => { console.error('one-week notice failed:', error?.message || error); return new Set(); });
    for (const id of await noticeConfirm(state, now).catch(error => { console.error('confirm reminder failed:', error?.message || error); return new Set(); })) told.add(id);
    await remindDetails(state, now).catch(error => console.error('details reminder failed:', error?.message || error));
    await retryPhotosOnce().catch(error => console.error('photo retry failed:', error?.message || error));
    await autoPhoto.faceCheckStep().catch(error => console.error('face check failed:', error?.message || error));
    const emailOf = async id => { const [[u]] = await pool.execute('SELECT email FROM dr_users WHERE id=?', [id]); return u?.email || ''; };
    const early = groupDates(state, now);
    const who = r => ({ name: r.data.name, title: titleFor(r.data), bishop: titledBishop(state, r), deadline: early.get(r.userId) || claimDeadline(r), test: Boolean(r.testAccount) });
    let reminded = 0, removed = 0;
    for (const r of remind) {
      if (told.has(r.userId)) continue; // just told their date
      const to = await emailOf(r.userId);
      let kept = false;
      try { if (to) kept = Boolean((await mailer.sendMail(deadlineMail(early.has(r.userId) ? 'groupReminder' : 'reminder', { to, ...who(r) }), { kind: 'claimReminder', ref: { userId: r.userId, year: r.year } }))?.queued); }
      catch (error) { console.error('deadline reminder failed:', error?.message || error); continue; }
      // Kept back by the email limit (29 Nov): noted as waiting; marked sent when it goes.
      await markReminder(r.userId, r.year, kept ? 'claimReminderQueuedAt' : 'claimReminderAt', now);
      reminded++;
    }
    for (const r of expire) {
      const to = await emailOf(r.userId);
      // Still waiting at the moment of removal (a bishop may have just confirmed).
      const current = (await transaction(pool, conn => readState(conn, true))).registrations.find(y => y.userId === r.userId && y.year === r.year);
      if (current?.status !== 'unclaimed') continue;
      await removeAccounts(pool, config, { id: '', email: 'The site' }, { user: r.userId }, 'Their bishop did not confirm them within a week');
      try { if (to) await mailer.sendMail(deadlineMail('removed', { to, ...who(r) })); } catch (error) { console.error('removal email failed:', error?.message || error); }
      removed++;
    }
    if (reminded || removed) console.log(`Bishop deadline: ${reminded} reminded, ${removed} removed`);
    return { reminded, removed };
  }
  // Office, 19 Nov: members' saved changes go public 30 minutes later. Checked every minute.
  async function applyDue(now = Date.now()) {
    const n = await transaction(pool, async conn => {
      const before = await readState(conn, true);
      if (!before.registrations.some(r => r.publicAt && Date.parse(r.publicAt) <= now)) return 0;
      const after = structuredClone(before);
      const count = applyDueChanges(after, now, people);
      if (count) await persistState(conn, before, after);
      return count;
    });
    if (n) { publicCache.at = 0; console.log(`Saved changes now public: ${n}`); }
    return n;
  }
  handle.applyDue = applyDue;
  // Office, 12 Dec: the live site runs several copies of itself, and each one ran this every
  // minute, so a once-only email went out up to four times. Now only the copy holding the
  // database lock runs it; the others skip that minute.
  handle.sweepDeadlines = async (now = Date.now()) => {
    if (typeof pool.getConnection !== 'function') return sweepDeadlines(now);
    const conn = await pool.getConnection();
    try {
      const [[row]] = await conn.query("SELECT GET_LOCK(CONCAT(DATABASE(), '.kc_deadline_sweep'), 0) AS got");
      if (Number(row?.got) !== 1) return { skipped: true };
      try { return await sweepDeadlines(now); }
      finally { await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '.kc_deadline_sweep'))").catch(() => {}); }
    } finally { conn.release(); }
  };
  handle.autoPhotos = autoPhoto;
  handle.deadlineMail = deadlineMail;

  // The Order of Bishops / Pastors pages and Councils (office, 17 Nov). Step 1: the
  // Order pages password (a signed cookie, 12 hours; changing the password ends
  // them). Step 2: signed in. Step 3: in good standing this year (or the office).
  // With no password saved the pages stay open, as before.
  const ORDER_COOKIE = 'kc_order', ORDER_MS = 12 * 3600000;
  const orderSig = exp => digest(config.secret, `order:${exp}:${digest(config.secret, `order-code:${config.orderCode}`)}`);
  const orderCookie = request => (request.headers.get('cookie') || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${ORDER_COOKIE}=`))?.slice(ORDER_COOKIE.length + 1) || '';
  function orderPassed(request) {
    const [exp, sig] = orderCookie(request).split('.');
    if (!exp || !sig || Number(exp) <= Date.now()) return false;
    const a = Buffer.from(sig), b = Buffer.from(orderSig(exp));
    return a.length === b.length && timingSafeEqual(a, b);
  }
  async function orderAccess(request) {
    await applySettings(config, pool);
    if (!config.orderCode) return { step: 'ok', open: true };
    if (!orderPassed(request)) return { step: 'code' };
    const who = await auth.actor(request);
    if (!who) return { step: 'signin' };
    if (who.office) return { step: 'ok' };
    const [[row]] = await pool.execute('SELECT r.data FROM dr_registrations r JOIN dr_settings s ON s.id=1 AND r.registration_year=s.current_year WHERE r.user_id=?', [who.id]);
    const reg = row ? (typeof row.data === 'string' ? JSON.parse(row.data) : row.data) : null;
    if (inGoodStanding(reg)) return { step: 'ok' };
    return { step: 'standing', status: reg?.status === 'confirmed' ? 'payment' : reg?.status || 'none', role: reg?.data?.role || '' };
  }
  // The published list of records without the people the office deleted or hid
  // (office, 29 Nov), with its own version so browsers and caches never mix the two.
  let publicRosterCache = null;
  async function publicRoster(state) {
    if (!state && publicRosterCache && Date.now() - publicRosterCache.at < 30000) return publicRosterCache;
    state ||= pool ? await transaction(pool, conn => readState(conn)) : {}; // no database only in tests
    const removed = officeRemoved(state);
    const key = [...removed].sort().join(',');
    if (publicRosterCache?.key !== key) publicRosterCache = { key, version: removed.size ? `${rosterVersion}.${createHash('sha256').update(key).digest('hex').slice(0, 16)}` : rosterVersion, people: referencePeople.filter(p => !removed.has(p.id)) };
    publicRosterCache.at = Date.now();
    return publicRosterCache;
  }
  handle.orderAccess = orderAccess;
  return handle;
  async function handle(request) {
    try {
      const url = new URL(request.url), path = url.pathname.replace(/\/$/, ''), method = request.method;
      await applySettings(config, pool);
      if (path.startsWith('/api/v1/')) {
        const managed = await management(request);
        return managed || json(await keys.read(request));
      }
      // Resend's news about each email (office, 3 Dec): signed with the webhook secret saved in
      // Admin › Settings, so nobody else can mark an email as failed. Comes from Resend, not a browser.
      if (path === '/api/registration/email-events' && method === 'POST') {
        const body = await readBody(request, 256 * 1024).then((b) => b.toString('utf8'));
        if (!emailLog || !verifyWebhook(config.resendWebhookSecret, request.headers, body)) throw new HttpError(401, 'Not signed.');
        const event = JSON.parse(body || '{}');
        return json(await emailLog.event(event.type, event.data?.email_id));
      }
      if (!['GET', 'POST'].includes(method)) throw new HttpError(405, 'Method not allowed.');
      if (method === 'POST' && request.headers.get('origin') !== url.origin)
        throw new HttpError(403, 'Open the form on the configured website before continuing.');
      if (request.headers.get('sec-fetch-site') === 'cross-site') throw new HttpError(403, 'Cross-site requests are not allowed.');
      if (path === '/api/registration/order-access' && method === 'GET') return json(await orderAccess(request));
      if (path === '/api/registration/auth/order-code' && method === 'POST') {
        const { code } = await jsonBody(request);
        await rateLimit(pool, config, `order-code:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'all'}`, 20, 600000);
        if (!config.orderCode) return json({ ok: true, open: true });
        const a = Buffer.from(digest(config.secret, `order-try:${String(code || '')}`)), b = Buffer.from(digest(config.secret, `order-try:${config.orderCode}`));
        if (typeof code !== 'string' || !timingSafeEqual(a, b)) throw new HttpError(401, 'That password is not correct.');
        const exp = String(Date.now() + ORDER_MS);
        return json({ ok: true }, 200, { 'Set-Cookie': `${ORDER_COOKIE}=${exp}.${orderSig(exp)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ORDER_MS / 1000}${config.secure ? '; Secure' : ''}` });
      }
      if (path === '/api/registration/auth/office-code' && method === 'POST') {
        const { code } = await jsonBody(request);
        // Already signed in at the office on this browser ("Keep me signed in", 1 Dec): the
        // access code opens the door and that session carries on, rather than a short new one.
        const current = await auth.actor(request);
        if (current?.office) {
          await auth.checkOfficeCode(code);
          const kept = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
          kept.append('Set-Cookie', `${BLOCK_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${config.secure ? '; Secure' : ''}`);
          return new Response(JSON.stringify({ ok: true, actor: current }), { status: 200, headers: kept });
        }
        const session = await auth.officeSignIn(code);
        await auth.signOut(request);
        // The office's own browser is never shut out (26 Nov): signing in clears the mark.
        const headers = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
        headers.append('Set-Cookie', sessionCookie(config, session.token, session.maxAge, true));
        headers.append('Set-Cookie', `${BLOCK_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${config.secure ? '; Secure' : ''}`);
        return new Response(JSON.stringify({ ok: true, actor: session.actor }), { status: 200, headers });
      }
      // Members: email and password (17 Nov). The emailed code is only for a reset.
      if (path === '/api/registration/auth/signup' && method === 'POST') {
        const { email, password, entrance, remember } = await jsonBody(request);
        const address = emailAddress(email);
        if (blockMatch(await transaction(pool, conn => readState(conn)), { email: address }).block) return blockedResponse(config);
        const pause = pauseFor(await transaction(pool, conn => readState(conn)), entrance);
        if (pause.closed) throw new HttpError(403, pause.notice || SIGNUP_PAUSED);
        const session = await auth.signupWithPassword(address, password, remember === true);
        await auth.signOut(request);
        return json(session.actor, 200, { 'Set-Cookie': sessionCookie(config, session.token, session.maxAge, false) });
      }
      if (path === '/api/registration/auth/login' && method === 'POST') {
        const { email, password, remember } = await jsonBody(request);
        if (blockMatch(await transaction(pool, conn => readState(conn)), { email: emailAddress(email) }).block) return blockedResponse(config);
        const session = await auth.loginWithPassword(emailAddress(email), password, remember === true);
        await auth.signOut(request);
        return json(session.actor, 200, { 'Set-Cookie': sessionCookie(config, session.token, session.maxAge, false) });
      }
      if (path === '/api/registration/auth/reset' && method === 'POST') {
        const { email, token, password, remember } = await jsonBody(request);
        const session = await auth.resetPassword(emailAddress(email), token, password, remember === true);
        await auth.signOut(request);
        return json(session.actor, 200, { 'Set-Cookie': sessionCookie(config, session.token, session.maxAge, false) });
      }
      if (path === '/api/registration/auth/request' && method === 'POST') {
        const { email, mode, entrance, church } = await jsonBody(request);
        const address = emailAddress(email);
        if (mode !== 'office' && blockMatch(await transaction(pool, conn => readState(conn)), { email: address }).block) return blockedResponse(config);
        if (!['signin', 'office', 'reset'].includes(mode)) {
          // Paused sign-up turns new people away at the first step; existing accounts still sign in.
          const [[known]] = await pool.execute('SELECT 1 FROM dr_users WHERE email=?', [address]);
          if (!known) {
            const pause = pauseFor(await transaction(pool, conn => readState(conn)), entrance);
            if (pause.closed) throw new HttpError(403, pause.notice || SIGNUP_PAUSED);
          }
        }
        // A church site's code email carries the church's name and its own address;
        // the bishops' sign-up (fellowship.mjs) carries its own name and never the castle's.
        const fellowship = mode !== 'office' && typeof church === 'string' ? fellowshipByPath(church) : null;
        const site = fellowship || (mode !== 'office' && typeof church === 'string' ? denominationSite(church) : null);
        await auth.requestCode(address, fellowship ? `${url.origin}${fellowship.signup}` : site ? churchHref(church, 'signup', url.origin) : url.origin, ['signin', 'office', 'reset'].includes(mode) ? mode : 'signup', site?.name, Boolean(fellowship));
        return json({ ok: true, codeRequired: true });
      }
      if (path === '/api/registration/references' && method === 'GET') {
        // Only the contact-free published sheet data, never the server's
        // contact-enriched matching records. No account is needed to read it.
        // The office gets every record; everyone else never sees the people the
        // office deleted or hid (office, 29 Nov).
        const asked = url.searchParams.get('version');
        const who = await auth.actor(request);
        // A chairman gets the records of his own group only (office, 13 Dec).
        if (who && !who.office && groupDoor(request)) {
          const st = await transaction(pool, conn => readState(conn));
          const chair = chairGroupFor(st, who.id);
          if (chair) {
            const scope = groupScope(st, people, chair.group);
            return json({ rosterVersion: chairRosterVersion(chair.group), referencePeople: referencePeople.filter(p => scope.records.has(p.id)) }, 200, { 'Cache-Control': 'no-store' });
          }
        }
        if (who?.office)
          return json({ rosterVersion, referencePeople }, 200, asked === rosterVersion ? { 'Cache-Control': 'private, max-age=31536000, immutable' } : { 'Cache-Control': 'no-store' });
        const pub = await publicRoster();
        return json({ rosterVersion: pub.version, referencePeople: pub.people }, 200, asked === pub.version ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : { 'Cache-Control': 'no-store' });
      }
      if (path === '/api/registration/public-directory' && method === 'GET') {
        // Open to everyone: the roll carries no contact details. Cached briefly and
        // rate limited so the public page cannot be used to hammer the database.
        await rateLimit(pool, config, `public-directory:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'all'}`, 120, 60000);
        if (!publicCache.value || Date.now() - publicCache.at > 30000) {
          const state = await transaction(pool, conn => readState(conn));
          // Aggregate totals use the same saved state as the office Photo tasks
          // tab, including draft uploads. Individual review lists stay private.
          const progress = photoProgress(state, people);
          const { missingIds, replaceIds, ...photoTotals } = progress;
          publicCache = { at: Date.now(), value: { rosterVersion: (await publicRoster(state)).version, source: config.publicDirectory, photos: config.publicPhotos, photoProgress: photoTotals, photoGroups: photoProgressGroups(state, people, progress), roll: publicRoll(state, people), ...publicOverlay(state, people) } };
        }
        return json(publicCache.value, 200, { 'Cache-Control': 'public, max-age=30' });
      }
      if (path === '/api/registration/auth/verify' && method === 'POST') {
        const { email, token, mode, remember } = await jsonBody(request);
        const session = await auth.verifyCode(emailAddress(email), token, ['signin', 'office'].includes(mode) ? mode : 'signup', remember === true);
        await auth.signOut(request);
        return json(session.actor, 200, { 'Set-Cookie': sessionCookie(config, session.token, session.maxAge, mode === 'office') });
      }
      if (path === '/api/registration/auth/signout' && method === 'POST') {
        await auth.signOut(request);
        return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(config, '', 0, officeDoor(request)) });
      }
      // "Contact the office" from the sign-in pages (17 Nov): someone who cannot sign
      // in (no reset code, locked) can still reach the office. They give an email.
      if (path === '/api/registration/support-public' && method === 'POST') {
        const body = await jsonBody(request);
        const contact = emailAddress(body?.contact);
        await rateLimit(pool, config, `support-public:${contact}`, 5, 600000);
        await rateLimit(pool, config, `support-public:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'all'}`, 10, 600000);
        return json(await support({ id: 'not signed in', email: contact, office: false }, { ...body, contact }));
      }
      // Enquiries from Kuriake Castle's own pages (office, 19 Nov): weddings, conferences and the rest,
      // emailed to the office's address with the event in the subject; the reply goes to the person.
      if (path === '/api/registration/enquiry' && method === 'POST') {
        const body = await jsonBody(request);
        const name = String(body?.name || '').trim().slice(0, 120), kind = String(body?.kind || '').trim();
        const contact = emailAddress(body?.email);
        const message = String(body?.message || '').trim();
        if (name.length < 2) throw new HttpError(400, 'Please give your name.');
        if (!ENQUIRY_KINDS.includes(kind)) throw new HttpError(400, 'Please choose what your enquiry is about.');
        if (message.length < 5) throw new HttpError(400, 'Please tell us a little about your enquiry.');
        if (message.length > 4000) throw new HttpError(400, 'Please shorten your message to 4,000 characters.');
        await rateLimit(pool, config, `enquiry:${contact}`, 5, 3600000);
        await rateLimit(pool, config, `enquiry:${request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'all'}`, 10, 3600000);
        const line = (label, value) => (String(value || '').trim() ? `${label}: ${String(value).trim().slice(0, 200)}\n` : '');
        const text = `New enquiry from the Kuriake Castle website\n\n${line('Enquiry', kind)}${line('Name', name)}${line('Email', contact)}${line('Phone', body?.phone)}${line('Organisation or church', body?.organisation)}${line('Preferred date', body?.date)}${line('Expected guests', body?.guests)}\n${message}\n\nReceived ${new Date().toISOString()}. Reply to this email to answer ${name}.`;
        await mailer.sendMail(brandedMail({ from: config.from, to: config.support || config.admins.join(','), replyTo: contact, subject: `Enquiry: ${kind} — ${name}`, text }));
        return json({ ok: true });
      }
      if (path === '/api/registration/settings/bootstrap' && method === 'POST') {
        await bootstrapSettings(config, pool, await jsonBody(request));
        await applySettings(config, pool);
        return json({ ok: true });
      }
      let actor = await auth.actor(request);
      if (actor && !actor.office) {
        const st = await transaction(pool, conn => readState(conn));
        if (st.profiles.some(p => p.id === actor.id && p.blocked) || blockMatch(st, { email: actor.email }).block) return blockedResponse(config);
        // A chairman on the group page (/group/, with his own sign-in) works as the office for his own group.
        const chair = groupDoor(request) ? chairGroupFor(st, actor.id) : null;
        if (chair) actor = { ...actor, office: true, chair: chair.group };
      }
      if (actor?.chair && !chairMayUse(path, method)) throw new HttpError(403, 'Only the office can do this. Please contact the office.');
      if (path === '/api/registration/auth/me' && method === 'GET') return json(actor);
      // Portraits on the public directory may be fetched without a session; the media route checks each one.
      if (!actor && !path.startsWith('/api/registration/media')) throw new HttpError(401, 'Please sign in again.');
      if (['/api/registration/accounts', '/api/registration/logins'].includes(path) && method === 'GET') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        return json(await (path.endsWith('/accounts') ? readAccounts : readLogins)(pool, config, url));
      }
      // The office changes someone's sign-in email (e.g. they mistyped it at sign-up).
      if (path === '/api/registration/accounts/email' && method === 'POST') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        const { user, email } = await jsonBody(request);
        const done = await changeAccountEmail(pool, config, user, email);
        publicCache.at = 0;
        return json({ ok: true, ...done });
      }
      // A member changes their own sign-in email: password, then a code sent to the new address.
      if (path === '/api/registration/account/email-request' && method === 'POST') {
        const { email, password } = await jsonBody(request);
        const next = emailAddress(email);
        await rateLimit(pool, config, `email-change:${actor.id}`, 5, 3600000);
        const [[pw]] = await pool.execute('SELECT password_hash FROM dr_passwords WHERE user_id=?', [actor.id]);
        if (pw && !(await checkPassword(String(password || ''), pw.password_hash))) throw new HttpError(401, 'Your current password is not correct.');
        if (next === actor.email) throw new HttpError(400, 'That is already your email address.');
        const [[taken]] = await pool.execute('SELECT id FROM dr_users WHERE email=?', [next]);
        if (taken) throw new HttpError(409, 'That email address is already used by another account.');
        const key = `chg:${digest(config.secret, `email-change:${actor.id}:${next}`).slice(0, 40)}`, token = String(randomInt(0, 1000000)).padStart(6, '0');
        await pool.execute('INSERT INTO dr_otp (email,code_hash,expires_at,attempts) VALUES (?,?,?,0) ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),expires_at=VALUES(expires_at),attempts=0', [key, digest(config.secret, `otp:${key}:${token}`), Date.now() + 600000]);
        try {
          await sendNow(brandedMail({ from: config.from, to: next, subject: 'Confirm your new Kuriake Castle email',
            text: `Your code to confirm this email address for your Kuriake Castle account is ${token}. It expires in 10 minutes.\n\nIf you did not ask to change your email, you can ignore this message.`,
            html: `<p style="margin:0 0 6px;color:#6a7283">Your code to confirm this email address</p><p style="margin:0 0 18px;font:700 36px/1 -apple-system,Arial,sans-serif;letter-spacing:6px;color:#13324c">${token}</p><p style="margin:0 0 12px">It expires in 10 minutes. Enter it on your Kuriake Castle profile.</p><p style="margin:0;color:#6a7283;font-size:13px">If you did not ask to change your email, you can ignore this message.</p>` }));
        } catch (error) { throw new HttpError(503, `The code could not be sent to that address. Check it is typed correctly, or contact the office. (${String(error?.message || '').slice(0, 120)})`); }
        return json({ ok: true });
      }
      if (path === '/api/registration/account/email-confirm' && method === 'POST') {
        const { email, token } = await jsonBody(request);
        const next = emailAddress(email);
        const key = `chg:${digest(config.secret, `email-change:${actor.id}:${next}`).slice(0, 40)}`;
        const [[otp]] = await pool.execute('SELECT * FROM dr_otp WHERE email=?', [key]);
        if (!otp || Number(otp.expires_at) <= Date.now()) throw new HttpError(401, 'That code has expired. Please send a new code.');
        if (otp.attempts >= 3) throw new HttpError(429, 'That code was entered incorrectly 3 times. Please send a new code, or contact the office.');
        const a = Buffer.from(otp.code_hash, 'hex'), b = Buffer.from(digest(config.secret, `otp:${key}:${String(token || '')}`), 'hex');
        if (a.length !== b.length || !timingSafeEqual(a, b)) { await pool.execute('UPDATE dr_otp SET attempts=attempts+1 WHERE email=?', [key]); throw new HttpError(401, 'That code is not correct. Please check the email and try again.'); }
        await pool.execute('DELETE FROM dr_otp WHERE email=?', [key]);
        const done = await changeAccountEmail(pool, config, actor.id, next);
        publicCache.at = 0;
        return json({ ok: true, ...done });
      }
      if (path === '/api/registration/accounts/removed' && method === 'GET') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        return json(await readArchive(pool, url));
      }
      if (path === '/api/registration/accounts/removed/import' && method === 'POST') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        return json(await importArchive(pool, actor, await jsonBody(request)));
      }
      if (path === '/api/registration/accounts/bring-back' && method === 'POST') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        const done = await restoreArchived(pool, actor, await jsonBody(request));
        publicCache.at = 0;
        return json(done);
      }
      if (path === '/api/registration/accounts/remove' && method === 'POST') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        return json(await removeAccounts(pool, config, actor, await jsonBody(request)));
      }
      if (path === '/api/registration/support' && method === 'POST') {
        await rateLimit(pool, config, `support:${actor.id}`, 5, 600000);
        return json(await support(actor, await jsonBody(request)));
      }
      if (path === '/api/registration/settings' && method === 'GET') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        return json({ settings: describeSettings(await readSettings(pool)), admins: officeMembers(config) });
      }
      if (path === '/api/registration/settings' && method === 'POST') {
        const values = (await jsonBody(request)).values;
        await writeSettings(pool, values, actor, config);
        await applySettings(config, pool);
        // A new Gemini key: photos waiting, and those given up on before, are edited straight away.
        if (values?.GEMINI_API_KEY?.trim()) { await autoPhoto.retryFailed().catch(error => console.error('photo retry failed:', error?.message || error)); autoPhoto.queue(); }
        return json({ settings: describeSettings(await readSettings(pool)), admins: officeMembers(config) });
      }
      if (path === '/api/registration/settings/email-test' && method === 'POST') {
        // The office sees exactly why sign-in codes cannot be sent (the provider's own words).
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        try {
          await sendNow({ from: config.from, to: actor.email, subject: 'Kuriake Castle test email', text: `Email sending works. Sent at ${new Date().toISOString()}.` });
        } catch (error) {
          throw new HttpError(400, `The email service refused: ${String(error?.response || error?.message || error).slice(0, 300)}. From address in use: ${config.from || '(none)'}`);
        }
        return json({ ok: true, to: actor.email, from: config.from });
      }
      if (path === '/api/registration/settings/gemini-test' && method === 'POST') {
        // The office sees Google's own answer, and how the automatic photos are going.
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        await applySettings(config, pool);
        const state = await transaction(pool, conn => readState(conn));
        const mine = state.registrations.filter(r => r.year === state.year);
        const counts = { edited: mine.filter(r => r.autoPhoto).length, notEdited: mine.filter(r => r.autoPhotoNote).length, failed: mine.filter(r => r.autoPhotoError).length, lastError: mine.map(r => r.autoPhotoError).filter(Boolean).at(-1) || '' };
        // Office, 4 Dec: a Gemini key pasted but not yet saved is the one tested; else the saved one.
        const body = await jsonBody(request).catch(() => ({}));
        const typed = String(body?.key || '').trim().slice(0, 400);
        const key = typed || config.photoKey;
        const service = 'Google Gemini';
        if (/^sk-/.test(key)) throw new HttpError(400, 'That is an OpenAI key. Photos now use Gemini only: paste a Gemini key from Google AI Studio.');
        try { await testGeminiKey({ fetcher, key }); }
        catch (error) { throw new HttpError(400, `${service} refused${typed ? ' the key you pasted' : ' the saved key'}: ${String(error?.message || error).replace(/^Gemini \d+: /, '').slice(0, 300)} · Photos so far: ${counts.edited} edited, ${counts.failed} failed${counts.lastError ? ` (last problem: ${counts.lastError})` : ''}.`); }
        if (!typed) { await autoPhoto.retryFailed().catch(() => 0); autoPhoto.queue(); } // the saved key works: anything given up on is tried again
        return json({ ok: true, service, unsaved: Boolean(typed), ...counts });
      }
      if (path === '/api/registration/settings/telegram-test' && method === 'POST') {
        // The office checks the Telegram link right after pasting the token and chat ID.
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        if (!config.telegram) throw new HttpError(400, 'Save the Telegram bot token and chat ID first.');
        const response = await fetcher(`https://api.telegram.org/bot${config.telegram.token}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: config.telegram.chat, text: `Kuriake Castle is connected. Website issue reports will appear here.\nTest sent by ${actor.email} at ${new Date().toISOString()}` }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) throw new HttpError(400, `Telegram refused the message: ${result.description || `status ${response.status}`}. Check the token, that the bot is an admin of the channel, and the chat ID (channels start with -100).`);
        return json({ ok: true, chat: result.result?.chat?.title || config.telegram.chat });
      }
      // Admin › Emails (office, 3 Dec): every email sent, its reference code and whether it arrived.
      // Who looked at whose details (office, 3 Dec). The page reports an opened record or a
      // screenshot key; the office reads the list (all, or one person's record).
      if (path === '/api/registration/views' && method === 'POST') {
        await rateLimit(pool, config, `views:${actor.id}`, 240, 60000);
        const body = await jsonBody(request);
        let who = '', code = '';
        if (body?.what === 'screenshot') {
          const st = await transaction(pool, conn => readState(conn));
          const r = st.registrations.filter((x) => x.userId === actor.id).sort((a, b) => b.year - a.year)[0];
          who = r?.data ? `${titleFor(r.data)} ${r.data.name || ''}`.trim() : (st.profiles.find((x) => x.id === actor.id)?.name || '');
          code = actor.office ? '' : accountRef(actor.id).replace(/^KC-/, '');
        }
        const done = await viewLog.record(actor, { what: body?.what, person: body?.person, personName: body?.personName, page: body?.page }, { agent: request.headers.get('user-agent') || '', ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '', who, code });
        if (Math.random() < 0.01) viewLog.forget().catch(() => {});
        return json({ ok: Boolean(done) });
      }
      if (path === '/api/registration/views' && method === 'GET') {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        const state = await transaction(pool, conn => readState(conn));
        const names = new Map();
        for (const p of state.profiles) if (p.name) names.set(p.id, p.name);
        for (const r of [...state.registrations].sort((a, b) => a.year - b.year)) if (r.data?.name) names.set(r.userId, `${titleFor(r.data)} ${r.data.name}`.trim());
        const named = (rows) => rows.map((r) => ({ ...r, viewer_name: names.get(r.viewer_id) || '' }));
        const person = url.searchParams.get('person');
        if (person) return json({ rows: named(await viewLog.forPerson(person)) });
        const q = url.searchParams.get('q') || '';
        const words = normalName(q);
        const viewers = words && words.length > 2 ? [...names].filter(([, n]) => normalName(n).includes(words)).map(([id]) => id).slice(0, 300) : [];
        const found = await viewLog.recent({ q, what: url.searchParams.get('what') || '', viewers });
        return json({ ...found, rows: named(found.rows), telegram: viewLog.telegram() });
      }
      if (path === '/api/registration/email-log' && ['GET', 'POST'].includes(method)) {
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        if (!emailLog) throw new HttpError(503, 'The email log works on the live site.');
        const synced = method === 'POST' ? await emailLog.sync().catch((error) => ({ error: error.message })) : null;
        const state = await transaction(pool, conn => readState(conn));
        const names = new Map();
        for (const r of state.registrations) if (r.data?.email) names.set(String(r.data.email).toLowerCase(), `${titleFor(r.data)} ${r.data.name || ''}`.trim());
        for (const p of state.profiles) if (p.email && p.name && !names.has(String(p.email).toLowerCase())) names.set(String(p.email).toLowerCase(), p.name);
        const q = url.searchParams.get('q') || '';
        const words = normalName(q);
        const emails = words && words.length > 2 ? [...names].filter(([, n]) => normalName(n).includes(words)).map(([e]) => e).slice(0, 200) : [];
        const found = await emailLog.search({ q, status: url.searchParams.get('status') || '', emails });
        // A code from a screenshot of someone's account pages (office, 3 Dec): whose account it is.
        const code = codeOf(q);
        let account = null;
        if (code) {
          const p = state.profiles.find((x) => accountRef(x.id) === `KC-${code}`) || state.profiles.find((x) => shape(accountRef(x.id)) === shape(code));
          if (p) { const r = state.registrations.filter((x) => x.userId === p.id).sort((a, b) => b.year - a.year)[0]; account = { name: r?.data ? `${titleFor(r.data)} ${r.data.name || ''}`.trim() : (p.name || ''), email: r?.data?.email || p.email || '', role: r?.data?.role || p.role || '' }; }
        }
        return json({ ...found, account, rows: found.rows.map((r) => ({ ...r, name: names.get(String(r.to_addr).toLowerCase()) || '' })), webhook: Boolean(config.resendWebhookSecret), readingResend: !emailLog.syncBlocked(), synced });
      }
      if (path === '/api/registration/keys' && method === 'GET') return json(await keys.list(actor));
      if (path === '/api/registration/keys' && method === 'POST') return json(await keys.issue(actor, await jsonBody(request)), 201);
      if (path === '/api/registration/keys/revoke' && method === 'POST') return json(await keys.revoke(actor, (await jsonBody(request)).id));
      if (path === '/api/registration/snapshot' && method === 'GET') {
        const state = await transaction(pool, conn => readState(conn));
        let view = visibleState(state, actor, references, people);
        if (actor.chair) view = chairView(view, state, people, { group: actor.chair }, actor.id);
        const early = groupDates(state);
        if (early.size) view.registrations = view.registrations.map(r => early.has(r.userId) ? { ...r, confirmBy: { at: early.get(r.userId) } } : r);
        if (!actor.office) {
          // Payment evidence is available only to its owner and the office.
          view.registrations = view.registrations.map(r => r.userId === actor.id ? r : { ...r, proof: undefined });
        }
        return json({ ...view, rosterVersion: actor.chair ? chairRosterVersion(actor.chair) : actor.office ? rosterVersion : (await publicRoster(state)).version, ...(actor.office && !actor.chair ? { photoProgress: photoProgress(state, people), emailsWaiting: outbox ? await outbox.waiting().catch(() => null) : null } : {}), office: actor.office, ...(actor.office ? {} : { chairOffer: chairOfferFor(state, actor.id), chairOf: chairGroupFor(state, actor.id)?.group || null }), payment: config.momo, paystackKey: config.paystackPublic, publicDirectory: config.publicDirectory, publicPhotos: config.publicPhotos });
      }
      if (path === '/api/registration/communication/send' && method === 'POST') {
        // A broadcast from the office to everyone, all bishops, all pastors, or chosen people.
        if (!actor.office) throw new HttpError(403, 'Office access required.');
        if (!mailer) throw new HttpError(503, 'Email is not set up yet. Add the Resend key in Settings first.');
        const { subject, message, audience = 'all', ids = [] } = await jsonBody(request);
        const subj = String(subject || '').trim().slice(0, 200), text = String(message || '').trim();
        if (!subj || !text) throw new HttpError(400, 'Enter a subject and a message.');
        if (!BROADCAST_AUDIENCES.includes(audience)) throw new HttpError(400, 'Choose who should receive it.');
        await rateLimit(pool, config, `broadcast:${actor.id}`, 20, 3600000);
        const state = await transaction(pool, conn => readState(conn));
        let targets = broadcastRecipients(state, audience, Array.isArray(ids) ? ids.map(String) : [], people);
        // A chairman writes to his own group only, and signs it himself (office, 13 Dec).
        let signOff = 'Kuriake Castle Office';
        if (actor.chair) {
          const scope = groupScope(state, people, actor.chair);
          targets = targets.filter(t => t.original ? scope.records.has(t.id) : scope.users.has(t.id) && t.id !== actor.id);
          const me = state.profiles.find(p => p.id === actor.id);
          signOff = `${me?.name ? `Bishop ${me.name}` : 'The chairman'}\nChairman, ${actor.chair}\nKuriake Castle`;
        }
        if (!targets.length) throw new HttpError(400, 'Nobody matches that audience yet.');
        // Each person gets their own email. Big audiences (the original data runs to
        // thousands) are delivered in the background so the request returns at once;
        // the audit entry is written when delivery finishes either way.
        const deliver = async () => {
          let sent = 0, waiting = 0; const failed = [];
          for (const t of targets) {
            try { const r = await mailer.sendMail(brandedMail({ from: config.from, to: t.email, ...(actor.chair ? { replyTo: actor.email } : {}), subject: subj, text: `Dear ${t.name.split(' ')[0]},\n\n${text}\n\n${signOff}` })); if (r?.queued) waiting++; else sent++; }
            catch (error) { failed.push(t.email); logger.error('broadcast failed for', t.email, error.message); }
          }
          await transaction(pool, async conn => {
            const before = await readState(conn, true);
            await persistState(conn, before, applyAction(before, actor, 'broadcast', { subject: subj, audience, recipients: sent, waiting, failed: failed.length }, undefined, people));
          }).catch(error => logger.error('broadcast audit failed', error.message));
          return { sent, waiting, failed };
        };
        if (targets.length > 50) { deliver().catch(error => logger.error('broadcast failed', error.message)); return json({ queued: targets.length }); }
        return json(await deliver());
      }
      if (path === '/api/registration/action' && method === 'POST') {
        await rateLimit(pool, config, `action:${actor.id}`, 120, 60000);
        const { name, payload = {} } = await jsonBody(request);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new HttpError(400, 'Invalid action data.');
        if (name === 'recordPaystack') throw new HttpError(400, 'Payments are recorded after Paystack confirms them.');
        if (name === 'autoFinish' || name === 'recheckReceipt') throw new HttpError(400, 'Unknown action.');
        // Read the receipt before taking the global state lock: OCR can take a
        // few seconds, and must not block unrelated registrations.
        // The day's exchange rates go with a registration once, for its receipt check (2 Dec).
        delete payload.quoteRates;
        if (['save', 'submit'].includes(name)) payload.quoteRates = await todaysRates();
        if (name === 'payment') {
          await assertOwnedMedia(pool, actor, payload.proof, 'receipt');
          const report = await storage.receiptReport(payload.proof);
          // For the automatic check (2 Dec), set here only, never taken from the browser.
          payload.receiptText = report.text || '';
          payload.receiptAi = report.aiSigns || '';
          payload.receiptCheck = { verdict: report.verdict, reason: report.reason };
          const bytes = await storage.bytes(payload.proof).catch(() => null);
          payload.proofHash = bytes ? createHash('sha256').update(bytes).digest('hex') : '';
          payload.rates = await todaysRates();
        } else { delete payload.receiptText; delete payload.receiptAi; delete payload.proofHash; delete payload.rates; }
        let reviewed = null, newPastor = null, newBishop = null, missing = null, standing = [], standingState = null;
        try { await transaction(pool, async conn => {
          const before = await readState(conn, true);
          if (['save', 'submit', 'update'].includes(name) && payload.photo && !assignedPortrait(before, actor, payload.photo)) await assertOwnedMedia(conn, actor, payload.photo, 'portrait');
          if (name === 'payment') {
            await assertOwnedMedia(conn, actor, payload.proof, 'receipt');
          }
          // Office, 22 Nov: everyone pays before submitting, in every country (Ghana too);
          // only a test account has no payment step.
          if (name === 'submit' && !isTestEmail(before, actor.email)) {
            const registration = before.registrations.find(r => r.userId === actor.id && r.year === before.year);
            if (!paymentReady(registration)) throw new HttpError(400, 'Upload and submit your payment receipt before continuing.');
          }
          if (name === 'approveBishop' && payload.referenceId && !references.some(r => r.id === payload.referenceId))
            throw new HttpError(400, 'Choose a listed bishop reference.');
          let after, acting = payload;
          if (actor.chair) {
            const chair = chairGroupFor(before, actor.id);
            if (chair?.group !== actor.chair) throw new HttpError(403, 'You are no longer the chairman of this group.');
            try { acting = chairPayload(before, people, chair, name, payload); } catch (error) { throw new HttpError(403, error.message); }
          }
          // A handover is the chairman's own step, not the office's.
          const by = actor.chair && ['offerChair', 'cancelChair'].includes(name) ? { ...actor, office: false } : actor;
          try { after = applyAction(before, by, name, acting, undefined, people); }
          catch (error) { if (error?.code === BLOCKED) throw error; throw new HttpError(400, error.message); }
          standing = newlyStanding(before, after);
          for (const r of standing) r.standingMailAt = new Date().toISOString();
          standingState = after;
          await persistState(conn, before, after);
          if (name === 'reviewBishop') reviewed = after.registrations.find(r => r.userId === payload.userId && r.year === after.year);
          // The sign-up's own emails, also when it was finished for them (8 Dec).
          const finishedId = name === 'submit' ? actor.id : (['officeSubmit', 'markPaid'].includes(name) && payload.userId) || '';
          const was = before.registrations.find(x => x.userId === actor.id && x.year === before.year);
          if (finishedId && before.registrations.find(x => x.userId === finishedId && x.year === before.year)?.status === 'draft') ({ newBishop, newPastor, missing } = submitNotices(after, finishedId, true));
          else if (name === 'update' && was?.data?.bishopId !== undefined) {
            const r = after.registrations.find(x => x.userId === actor.id && x.year === after.year);
            if (r?.data?.bishopId && r.data.bishopId !== was?.data?.bishopId) ({ newPastor } = submitNotices(after, actor.id, false));
          }
        }); } catch (error) {
          if (error?.code !== BLOCKED) throw error;
          // Refused (office, 24 Nov): the account is marked, and this browser is shut out.
          await transaction(pool, async conn => {
            const before = await readState(conn, true), after = structuredClone(before);
            let p = after.profiles.find(x => x.id === actor.id);
            if (!p) { p = { id: actor.id, role: payload?.role === 'bishop' ? 'bishop' : 'pastor', name: '', email: actor.email, bishopApproved: false, referenceId: null }; after.profiles.push(p); }
            p.blocked = true;
            for (const r of after.registrations.filter(r => r.userId === actor.id)) r.blocked = true;
            await persistState(conn, before, after);
          });
          return blockedResponse(config);
        }
        sendSubmitNotices({ newBishop, newPastor, missing: name === 'submit' ? null : missing });
        if (standing.length) tellStanding(standingState, standing).catch(() => {});
        if (['offerChair', 'acceptChair'].includes(name) && standingState) tellChair(standingState, name).catch(error => logger.error?.('chairman email failed:', error?.message || error));
        if (['movePastors', 'requestPastors', 'answerTransfer'].includes(name) && standingState) tellMoves(standingState, standingState.audit.at(-1)?.detail || {}).catch(error => logger.error?.('pastor-move email failed:', error?.message || error));
        if (['submit', 'update', 'officeEdit', 'choosePhoto', 'approveBishop'].includes(name)) autoPhoto.queue(); // the photo is checked and edited in the background (19 Nov)
        publicCache.at = 0; // office edits and pauses show on the public page at once
        // The office's decision goes to the address the bishop registered with; a mail failure must not undo the decision.
        if (reviewed?.data?.email) {
          const resubmit = payload.decision === 'resubmit';
          const role = reviewed.data.role === 'bishop' ? 'Bishop' : 'Pastor';
          const esc = v => String(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
          const reasons = String(payload.note).split('\n').map(l => l.replace(/^•\s*/, '').trim()).filter(Boolean);
          const photoIssue = reasons.some(r => /photo/i.test(r));
          const others = reasons.filter(r => !/photo/i.test(r));
          const requirements = [reviewed.data.gender === 'female' ? `Official attire as shown (${reviewed.data.organization === 'United Denominations' ? 'United Denominations' : 'First Love'})` : role === 'Bishop' ? 'Red jacket' : reviewed.data.title === 'Rev.' ? 'Dark jacket or suit with a clerical collar' : 'Dark suit and tie', 'Face fully visible', 'Plain white background'];
          // Their photo beside the required standard, embedded so it shows on any phone.
          const attachments = [];
          let comparison = '';
          if (photoIssue) {
            const example = attireExample(reviewed.data);
            attachments.push({ filename: 'required.jpg', path: fileURLToPath(new URL(`../../${example.file}`, import.meta.url)), cid: 'required' });
            const yours = reviewed.data.photo ? await storage.bytes(reviewed.data.photo) : null;
            if (yours) attachments.push({ filename: 'your-photo.webp', content: yours, contentType: 'image/webp', cid: 'yours' });
            const cell = (cid, caption) => `<td style="padding:8px;text-align:center;vertical-align:top"><img src="cid:${cid}" alt="${esc(caption)}" width="200" style="display:block;width:200px;height:230px;object-fit:cover;border-radius:12px;margin:0 auto 8px"><div style="font:600 13px system-ui,sans-serif;color:#172139">${esc(caption)}</div></td>`;
            comparison = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 18px"><tr>${yours ? cell('yours', 'The photo you submitted') : ''}${cell('required', example.caption)}</tr></table>`;
          }
          const intro = resubmit
            ? `The Kuriake Castle Office has reviewed your registration. Before your registration can be confirmed, please make the following update${reasons.length > 1 ? 's' : ''}:`
            : 'The Kuriake Castle Office has reviewed your registration and was not able to approve it, for the following reason(s):';
          const photoText = photoIssue ? `Photo Requirement\nThe photo submitted does not meet the official attire requirements. As a ${role}, please upload a new photo that meets the following requirements:\n${requirements.map(r => `* ${r}`).join('\n')}\n\n` : '';
          const othersText = others.length ? `${photoIssue ? 'Other Updates' : 'Updates Needed'}\n${others.map(r => `* ${r}`).join('\n')}\n\n` : '';
          const closing = resubmit
            ? `Please sign in to Kuriake Castle using the same email address you registered with, go to My Profile, make the update${reasons.length > 1 ? 's' : ''}, and submit your registration again.\n\nOnce the update has been submitted, your registration will be reviewed for confirmation.`
            : 'If you believe this decision is a mistake, reply to this email or use “Any issues?” on the site.';
          const text = `Dear ${reviewed.data.name},\n\n${intro}\n\n${photoText}${othersText}${closing}\n\nBlessings,\nKuriake Castle Office`;
          const html = `<div style="font:15px/1.6 system-ui,-apple-system,sans-serif;color:#172139;max-width:560px">
<p>Dear ${esc(reviewed.data.name)},</p>
<p>${esc(intro)}</p>
${photoIssue ? `<p><b>Photo Requirement</b><br>The photo submitted does not meet the official attire requirements. As a ${role}, please upload a new photo that meets the following requirements:</p><ul>${requirements.map(r => `<li>${esc(r)}</li>`).join('')}</ul>${comparison}` : ''}
${others.length ? `<p><b>${photoIssue ? 'Other Updates' : 'Updates Needed'}</b></p><ul>${others.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
<p>${esc(closing).replace(/\n\n/g, '</p><p>')}</p>
<p>Blessings,<br>Kuriake Castle Office</p></div>`;
          mailer.sendMail(brandedMail({ from: config.from, to: reviewed.data.email,
            subject: resubmit ? `Action required: your ${role} registration is not confirmed yet` : `Your Kuriake Castle ${role} registration was not approved`,
            text, html, attachments }))
            .catch(error => logger.error('Review mail failed', { type: error.name, code: error.code }));
        }
        return json({ ok: true });
      }
      if (path === '/api/registration/upload' && method === 'POST') {
        const bytes = await readBody(request, 5 * 1024 * 1024);
        let key;
        try { key = await storage.upload(actor, bytes, request.headers.get('content-type'), url.searchParams.get('kind')); }
        catch (error) {
          if (error instanceof HttpError) throw error;
          // A storage-side failure (credentials, bucket, network) is a configuration problem, not the member's image.
          logger.error('Image storage failed', { type: error.name, code: error.code || error.$metadata?.httpStatusCode || 'INTERNAL' });
          throw new HttpError(503, 'Photo storage is not reachable at the moment. Your details are safe; please try again later, or tell the office with “Any issues?”.');
        }
        return json({ path: key, ...(url.searchParams.get('kind') === 'receipt' ? { receiptCheck: (({ text, aiSigns, ...rest }) => rest)(await storage.receiptReport(key)) } : {}) }, 201);
      }
      if ((path === '/api/registration/media' || path === '/api/registration/media/blob') && method === 'GET') {
        const key = url.searchParams.get('path');
        if (!key || key.length > 512) throw new HttpError(400, 'Invalid image reference.');
        const [[media]] = await pool.execute('SELECT * FROM dr_media WHERE object_key=?', [key]);
        if (!media) throw new HttpError(404, 'Image not found.');
        const state = await transaction(pool, conn => readState(conn));
        if (!canReadMedia(state, actor, media)) throw new HttpError(403, 'You do not have access to this image.');
        // A chairman opens receipts of his own group only (13 Dec check).
        if (actor?.chair && media.kind === 'receipt' && media.owner_id !== actor.id && !groupScope(state, people, actor.chair).users.has(media.owner_id)) throw new HttpError(403, 'You do not have access to this image.');
        if (path.endsWith('/blob')) {
          const bytes = await storage.bytes(key); // stored with us or in the image bucket
          if (!bytes) throw new HttpError(404, 'Image not found.');
          return new Response(bytes, { status: 200, headers: { 'Content-Type': media.content_type, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } }); // every upload has its own key
        }
        return json({ url: await storage.url(key) });
      }
      if (path === '/api/registration/paystack/quote' && method === 'POST') {
        if (!config.paystack) throw new HttpError(503, 'Card and mobile-money payments are not switched on yet.');
        await rateLimit(pool, config, `paystack-quote:${actor.id}`, 60, 600000);
        const { role } = await jsonBody(request);
        if (!['bishop', 'pastor'].includes(role)) throw new HttpError(400, 'Choose bishop or pastor before paying.');
        const state = await transaction(pool, conn => readState(conn));
        if (!paymentRate.value || Date.now() - paymentRate.at > 5 * 60000) {
          const rates = await paymentJson(fetcher, 'https://open.er-api.com/v6/latest/USD');
          const value = Number(rates?.rates?.GHS);
          if (rates.result !== 'success' || !Number.isFinite(value) || value <= 0) throw new HttpError(503, 'Today’s cedi exchange rate is unavailable. Please try again shortly.');
          paymentRate = { at: Date.now(), value };
        }
        const quote = createQuote({ actor, role, year: state.year, usd: feesOf(state)[role], rate: paymentRate.value, secret: config.secret });
        return json({ token: quote.token, amount: quote.amount, currency: quote.currency, usd: quote.usd, expiresAt: quote.expiresAt });
      }
      if (path === '/api/registration/paystack/initialize' && method === 'POST') {
        if (!config.paystack) throw new HttpError(503, 'Card and mobile-money payments are not switched on yet.');
        await rateLimit(pool, config, `paystack-initialize:${actor.id}`, 20, 600000);
        const { token, returnUrl } = await jsonBody(request);
        const callback = checkoutReturnUrl(returnUrl, url.origin);
        // Freeze the signed amount before contacting Paystack. Network requests
        // never run inside the state lock. A later rate change cannot alter it.
        const reference = `KC-${randomUUID()}`;
        const quote = await transaction(pool, async conn => {
          const before = await readState(conn, true), after = structuredClone(before);
          const r = after.registrations.find(r => r.userId === actor.id && r.year === after.year);
          if (!r || r.status === 'denied') throw new HttpError(400, 'Save your registration before paying.');
          if (r.payment === 'verified') throw new HttpError(409, 'Your payment is already verified. Refresh your profile.');
          const q = readQuote(token, { actor, registration: r, year: after.year, secret: config.secret });
          r.paystackQuotes = [...(r.paystackQuotes || []), { ...q, reference }].slice(-50);
          await persistState(conn, before, after);
          return q;
        });
        const result = await paymentJson(fetcher, 'https://api.paystack.co/transaction/initialize', {
          method: 'POST', headers: { Authorization: `Bearer ${config.paystack}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: actor.email, amount: quote.amount, currency: 'GHS', reference, callback_url: callback,
            channels: ['card', 'mobile_money', 'bank', 'bank_transfer'],
            metadata: { registrationUser: actor.id, registrationYear: quote.year, quoteReference: reference,
              custom_fields: [{ display_name: 'Kuriake Castle', variable_name: 'registration', value: `${quote.year} ${quote.role}` }] } }),
        });
        const checkout = result?.data;
        if (!result.status || checkout?.reference !== reference || !/^https:\/\/checkout\.paystack\.com\/[A-Za-z0-9_-]+$/.test(checkout?.authorization_url || ''))
          throw new HttpError(503, 'The secure payment page could not open. Please try again shortly.');
        return json({ reference, url: checkout.authorization_url, amount: quote.amount, currency: quote.currency });
      }
      if (path === '/api/registration/paystack/verify' && method === 'POST') {
        if (!config.paystack) throw new HttpError(503, 'Card and mobile-money payments are not switched on yet.');
        await rateLimit(pool, config, `paystack:${actor.id}`, 20, 600000);
        const { reference } = await jsonBody(request);
        if (typeof reference !== 'string' || !/^[A-Za-z0-9._=-]{6,100}$/.test(reference)) throw new HttpError(400, 'Invalid payment reference.');
        await recordPaystackFor(actor, reference);
        publicCache.at = 0;
        return json({ ok: true });
      }
      throw new HttpError(404, 'Not found.');
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      // Never log SQL bindings, credentials, email codes or uploaded personal information.
      logger.error('Registration API failed', { type: error.name, code: error.code || 'INTERNAL' });
      return json({ error: 'The service is temporarily unavailable. Please try again shortly.' }, 503);
    }
  };
}
