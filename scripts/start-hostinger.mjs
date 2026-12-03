import { createServer } from 'node:http';
import { requestHandler } from '../src/server/http.mjs';
import { readFile } from 'node:fs/promises';
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd());
const dev = process.argv.includes('--dev');
if (!dev) process.env.NODE_ENV = 'production';
if (process.env.NEXT_PUBLIC_REGISTRATION_BACKEND !== 'mysql') throw Error('Set NEXT_PUBLIC_REGISTRATION_BACKEND=mysql before building and starting Hostinger.');
if (process.env.NEXT_PUBLIC_BASE_PATH) throw Error('Hostinger must use an empty NEXT_PUBLIC_BASE_PATH.');
const { configuration } = await import('../src/server/config.mjs');
const { createPool, migrate, launchReset } = await import('../src/server/database.mjs');
const { createAuth } = await import('../src/server/auth.mjs');
const { createStorage } = await import('../src/server/storage.mjs');
const { createApi } = await import('../src/server/api.mjs');
const { applySettings } = await import('../src/server/settings.mjs');
const { default: nodemailer } = await import('nodemailer');
const { default: next } = await import('next');
if (!dev) {
  const build = JSON.parse(await readFile('.next/required-server-files.json', 'utf8'));
  if (build.config.output === 'export') throw Error('Rebuild with NEXT_PUBLIC_REGISTRATION_BACKEND=mysql before starting.');
}
const config = configuration();
const pool = createPool(config);
await migrate(pool); // idempotent: creates any missing dr_ tables
// A new roll (src/registration/reference-people.json) brings the office's saved structure and corrections in line with it, once.
{
  const { createHash } = await import('node:crypto'); const { readFile } = await import('node:fs/promises');
  const { replaceOfficePortraits } = await import('../src/registration/office-portrait-replacements.mjs');
  const { applyOfficePhotoReviews } = await import('../src/registration/office-photo-reviews.mjs');
  const replacements = JSON.parse(await readFile(new URL('../data/office-portrait-replacements.json', import.meta.url), 'utf8'));
  const { syncRoll } = await import('../src/registration/model.mjs'); const { transaction, readState, persistState } = await import('../src/server/database.mjs');
  const raw = await readFile(new URL('../src/registration/reference-people.json', import.meta.url), 'utf8');
  const contacts = JSON.parse(await readFile(new URL('../data/reference-contacts.json', import.meta.url), 'utf8'));
  const version = createHash('sha1').update(raw).digest('hex').slice(0, 12);
  try { await transaction(pool, async (conn) => { const before = await readState(conn, true); const references = JSON.parse(raw).map(p => ({ ...p, ...contacts[p.id] })); const synced = syncRoll(before, references, version); const portraits = replaceOfficePortraits(synced || before, references, replacements); const reviews = applyOfficePhotoReviews(portraits || synced || before, references); const after = reviews || portraits || synced; if (after) { await persistState(conn, before, after); console.log(`Roll ${version}: structure and corrections aligned with the submitted sheets`); } }); }
  catch (error) { throw new Error('Cannot start with an unreconciled submitted roster', { cause: error }); }
}
await pool.query('SELECT current_year FROM dr_settings WHERE id=1');
await applySettings(config, pool); // saved settings (office emails included) apply before anything acts on them
if (await launchReset(pool, config)) console.log('Launch reset applied: member accounts and records cleared; original data, structure and settings kept.');
// The transport is created per message so mail settings saved in /admin/ apply at once.
const { sendViaResend } = await import('../src/server/resend-mail.mjs');
// Resend's HTTPS API when a Resend key is saved (the host blocks the SMTP route); otherwise SMTP.
// If Resend rejects the key saved in /admin/ and hPanel holds a different
// RESEND_API_KEY, that one is used and saved, so a wrong saved key cannot lock
// the office out of the emailed sign-in code.
const sendResend = async message => {
  try { return await sendViaResend(config.resendKey, message); }
  catch (error) {
    const hostKey = config.sourceEnv?.RESEND_API_KEY?.trim();
    if (!/api key is invalid|invalid api key|unauthor|restricted/i.test(error.message) || !hostKey || hostKey === config.resendKey) throw error;
    const result = await sendViaResend(hostKey, message);
    await pool.execute('INSERT INTO dr_config (name,value,updated_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value=VALUES(value),updated_at=VALUES(updated_at)', ['RESEND_API_KEY', hostKey, Date.now()]);
    await applySettings(config, pool);
    console.log('Resend: the saved key was rejected; the hPanel key worked and is now saved.');
    return result;
  }
};
const transport = { sendMail: message => config.resendKey ? sendResend(message) : nodemailer.createTransport(config.smtp).sendMail(message) };
// Office, 3 Dec: every email carries a reference code and is recorded (Admin › Emails).
const { createEmailLog } = await import('../src/server/email-log.mjs');
const emailLog = createEmailLog({ pool, send: message => transport.sendMail(message), resendKey: () => config.resendKey });
const mailer = { sendMail: message => emailLog.sendMail(message) };
// Emails refused because the sending limit is reached wait and go out later (office, 29 Nov).
// Sign-in codes go straight out (a code is only useful at once).
const { createOutbox } = await import('../src/server/outbox.mjs');
const outbox = createOutbox({ pool, send: message => mailer.sendMail(message) });
// An email Resend accepted but could not deliver goes back in line, with the same code.
emailLog.onRequeue(message => outbox.later(message));
const auth = createAuth({ pool, config, mailer });
const storage = createStorage({ pool, config });
const api = createApi({ pool, config, auth, storage, mailer: outbox, outbox, emailLog });
const port = Number(process.env.PORT || 3000);
const app = next({ dev, hostname: '0.0.0.0', port });
await app.prepare();
const nextHandler = app.getRequestHandler();
const server = createServer(requestHandler({ origin: config.origin, api, nextHandler }));
server.requestTimeout = 30000;
server.listen(port, '0.0.0.0', () => console.log(`Kuriake Castle server listening on port ${port}; admin: ${config.origin}/admin`));
// Periodic deletion is limited to expired authentication records, never registrations/media.
const cleanup = setInterval(async () => {
  try {
    for (const table of ['dr_sessions', 'dr_otp', 'dr_rate_limits']) await pool.execute(`DELETE FROM ${table} WHERE expires_at<?`, [Date.now()]);
  } catch { console.error('Expired authentication record cleanup failed'); }
}, 3600000);
cleanup.unref();
// The bishop's two-week deadline (19 Nov): reminders after a week, removal after two. Checked hourly.
// Checked every minute (office, 21 Nov), so a test account's 30 minutes are kept to the minute.
const deadlines = setInterval(() => api.sweepDeadlines().catch(error => console.error('Bishop deadline check failed:', error?.message || error)), 60000);
deadlines.unref();
// Automatic photos (19 Nov): anything not yet edited, or a failed edit to retry, hourly.
const photos = setInterval(() => api.autoPhotos.sweep().catch(error => console.error('Automatic photos failed:', error?.message || error)), 3600000);
photos.unref();
// Members' saved changes go public 30 minutes later (19 Nov). Checked every minute.
const dueChanges = setInterval(() => api.applyDue().catch(error => console.error('Applying saved changes failed:', error?.message || error)), 60000);
dueChanges.unref();
// Waiting emails: tried every five minutes; a reached daily limit is tried again hourly.
const waitingMail = setInterval(() => outbox.flush().catch(error => console.error('Sending waiting emails failed:', error?.message || error)), 300000);
waitingMail.unref();
// Whether each email arrived: read from Resend every 10 minutes (when the key may read),
// besides the webhook. Kept emails are forgotten after 14 days (the log line stays).
const emailNews = setInterval(() => { emailLog.sync().catch(error => console.error('Reading Resend failed:', error?.message || error)); emailLog.forget().catch(() => {}); }, 600000);
emailNews.unref();
// Straight after a restart (a publish, or the sending plan upgraded): try the waiting emails at once.
setTimeout(() => outbox.flush().catch(error => console.error('Sending waiting emails failed:', error?.message || error)), 30000).unref();
setTimeout(() => api.sweepDeadlines().catch(error => console.error('Bishop deadline check failed:', error?.message || error)), 60000).unref();
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  clearInterval(cleanup); clearInterval(deadlines); clearInterval(photos); clearInterval(dueChanges); clearInterval(waitingMail); clearInterval(emailNews);
  server.close(async () => { await pool.end(); await app.close(); process.exit(0); });
});
