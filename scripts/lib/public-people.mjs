import { readFile, writeFile } from 'node:fs/promises';
// Office, 29 Nov: people the office deleted or hid are for the office alone, so the
// pages built ahead of time are made from the records without them. The list comes
// from the live database when the build can reach it, else from the last saved list.
const LIST = 'data/removed-from-public.json';
async function liveRemoved() {
  if (!process.env.DB_HOST || !process.env.DB_NAME) return null;
  try {
    const { configuration } = await import('../../src/server/config.mjs');
    const mysql = (await import('mysql2/promise')).default;
    const conn = await mysql.createConnection({ ...configuration().db, connectTimeout: 5000 });
    try {
      const [rows] = await conn.query('SELECT data FROM dr_state WHERE id=1');
      const state = rows.length ? (typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data) : {};
      const { officeRemoved } = await import('../../src/registration/model.mjs');
      return [...officeRemoved(state || {})].sort();
    } finally { await conn.end(); }
  } catch { return null; }
}
export const publicPeople = (people, removed) => { const gone = new Set(removed); return people.filter((p) => !gone.has(p.id)); };
export async function writePublicPeople() {
  const live = await liveRemoved();
  if (live) await writeFile(LIST, `${JSON.stringify(live, null, 1)}\n`);
  const removed = live || JSON.parse(await readFile(LIST, 'utf8'));
  const people = JSON.parse(await readFile('src/registration/reference-people.json', 'utf8'));
  await writeFile('src/registration/public-people.json', JSON.stringify(publicPeople(people, removed)));
  return removed.length;
}
