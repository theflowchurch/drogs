import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, syncRoll } from '../../src/registration/model.mjs';
import { DENOMINATION_SITES, churchOfDenomination, denominationPeople } from '../../src/registration/denomination-sites.mjs';
import { firstLoveList, offeredChurches } from '../../src/registration/first-love-churches.mjs';

// Office, 19 Dec: each First Love Movement group is its own church with its own page.
const fl = { organization: 'First Love', denomination: 'First Love Church', city: 'Accra', country: 'Ghana' };
const refs = [
  { id: 'B229', role: 'bishop', name: 'Paul Ackuaku', ...fl, country: "Côte d'Ivoire" },
  { id: 'P900', role: 'pastor', name: 'Ivory Pastor', bishop: 'Paul Ackuaku', ...fl, country: "Côte d'Ivoire" },
  { id: 'B221', role: 'bishop', name: 'Jennis Opoku', ...fl, country: 'Sierra Leone' },
  { id: 'P901', role: 'pastor', name: 'Salone Pastor', bishop: 'Jennis Opoku', ...fl, country: 'Sierra Leone' },
  { id: 'B999', role: 'bishop', name: 'Ud Bishop', organization: 'United Denominations', denomination: 'Tell Them Church', city: 'Berlin', country: 'Germany' },
];

test('19 Dec: First Love Church people take their group\'s church; UD churches of the same name are untouched', () => {
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, refs, 'x').officeFixes.filter((f) => f !== 'first-love-churches-2026-12-19');
  let s = { ...emptyState(), year: 2027, officeFixes: done, catalog: { organizations: ['First Love', 'United Denominations'], denominations: { 'First Love': ['First Love Church', 'Go Church', 'La Belle Eglise', 'Primero Amor'], 'United Denominations': ['Tell Them Church'] }, groups: {}, logos: {} } };
  s = syncRoll(s, refs, 'x');
  assert.equal(s.overrides.B229.denomination, 'La Belle Eglise FL');
  assert.equal(s.overrides.P900.denomination, 'La Belle Eglise FL', 'a pastor follows his bishop');
  assert.equal(s.overrides.B221.denomination, 'Tell Them Church FL');
  assert.equal(s.overrides.P901.denomination, 'Tell Them Church FL');
  assert.equal(s.overrides.B999, undefined, 'the UD Tell Them Church stays');
  const list = s.catalog.denominations['First Love'];
  assert.ok(list.includes('First Love Center') && list.includes('La Belle Eglise FL') && list.includes('Go Church'));
  assert.deepEqual(offeredChurches('First Love', list).filter((d) => ['First Love Church', 'La Belle Eglise'].includes(d)), [], 'no longer offered to choose');
  assert.ok(offeredChurches('First Love', list, 'First Love Church').includes('First Love Church'), 'kept for someone who has it');
});

test('19 Dec: every group church has a page; the old First Love Church address is First Love Center', () => {
  for (const name of firstLoveList([])) assert.ok(churchOfDenomination(name), name);
  assert.equal(churchOfDenomination('First Love Center'), 'firstlovecenter');
  assert.equal(DENOMINATION_SITES.firstlovechurch.name, 'First Love Center');
  assert.equal(churchOfDenomination('La Belle Eglise FL'), 'labelleeglisefl');
  assert.equal(churchOfDenomination('La Belle Église'), 'labelleeglise');
  assert.equal(churchOfDenomination('Tell Them Church'), 'tellthemchurch');
  const snap = { overrides: { B229: { denomination: 'La Belle Eglise FL' }, P900: { denomination: 'La Belle Eglise FL' } }, hidden: [], roll: [] };
  assert.deepEqual(denominationPeople(snap, 'labelleeglisefl', refs).map((p) => p.id).sort(), ['B229', 'P900']);
});

test('19 Dec: Bishop Armar is UD, and UD\'s Others International Church leaves the First Love list', () => {
  const recs = [{ id: 'B325', role: 'bishop', name: 'Nathaniel Nii Adjeidu Armar', organization: 'First Love', denomination: 'Others International Church', group: 'UD Africa', city: 'Harare', country: 'Zimbabwe' }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'armar-to-ud-2026-12-19');
  let s = syncRoll({ ...emptyState(), year: 2027, officeFixes: done }, recs, 'x');
  assert.equal(s.overrides.B325.organization, 'United Denominations');
  assert.ok(!s.catalog.denominations['First Love'].includes('Others International Church'));
  assert.ok(s.catalog.denominations['United Denominations'].includes('Others International Church'));
  s = syncRoll(s, recs, 'y'); // a later update keeps it so
  assert.ok(!s.catalog.denominations['First Love'].includes('Others International Church'));
  assert.ok(s.catalog.denominations['United Denominations'].includes('Others International Church'));
});

test('19 Dec: pastors in the Reverend uniform are listed as Reverends', () => {
  const recs = [{ id: 'P4523', role: 'pastor', name: 'Clement Lahenor', title: 'Pastor', organization: 'First Love', denomination: 'First Love Center' }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'collar-reverends-2026-12-19');
  const s = syncRoll({ ...emptyState(), year: 2027, officeFixes: done }, recs, 'x');
  assert.equal(s.overrides.P4523.title, 'Rev.');
  assert.ok(s.overrides.P4523._officeFields.includes('title'));
});

test('20 Dec: First Love Center Hq and First Love Centre become First Love Center', () => {
  const recs = [{ id: 'B247', role: 'bishop', name: 'Thaddeus Boadi', organization: 'First Love', denomination: 'First Love Center', branch: 'First Love Center Hq' },
    { id: 'P1', role: 'pastor', name: 'A B', organization: 'First Love', denomination: 'First Love Center', branch: 'First Love Centre' },
    { id: 'P2', role: 'pastor', name: 'C D', organization: 'First Love', denomination: 'First Love Center', branch: 'Passion Campus' }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'first-love-center-branch-2026-12-20');
  const start = { ...emptyState(), year: 2027, officeFixes: done, registrations: [{ userId: 'u1', year: 2027, status: 'confirmed', data: { church: 'First Love Center Hq' } }] };
  const s = syncRoll(start, recs, 'x');
  assert.equal(s.overrides.B247.branch, 'First Love Center');
  assert.equal(s.overrides.P1.branch, 'First Love Center');
  assert.equal(s.overrides.P2, undefined);
  assert.equal(s.registrations[0].data.church, 'First Love Center');
});

test('22 Dec: First Love Campuses is now Frontliners on records, sign-ups, the list and the pages', () => {
  const camp = { organization: 'First Love', denomination: 'First Love Campuses', city: 'Accra', country: 'Ghana', group: 'First Love' };
  const recs = [{ id: 'B219', role: 'bishop', name: 'Isaac Koranteng', ...camp }, { id: 'P1', role: 'pastor', name: 'Campus Pastor', bishop: 'Isaac Koranteng', ...camp },
    { id: 'P2', role: 'pastor', name: 'Other Pastor', ...fl }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'frontliners-2026-12-22');
  const start = { ...emptyState(), year: 2027, officeFixes: done,
    catalog: { denominations: { 'First Love': ['First Love Campuses', 'First Love Center'] }, groups: {}, logos: { 'First Love Campuses': 'x.png' } },
    registrations: [{ userId: 'u1', year: 2027, status: 'confirmed', data: { denomination: 'First Love Campuses', church: 'First Love Campuses', organization: 'First Love' }, shownData: { denomination: 'First Love Campuses' } }] };
  const s = syncRoll(start, recs, 'x');
  assert.equal(s.overrides.B219.denomination, 'Frontliners');
  assert.equal(s.overrides.P1.denomination, 'Frontliners');
  assert.equal(s.overrides.P2?.denomination, undefined);
  assert.equal(s.registrations[0].data.denomination, 'Frontliners');
  assert.equal(s.registrations[0].data.church, 'Frontliners');
  assert.equal(s.registrations[0].data.organization, 'First Love');
  assert.equal(s.registrations[0].shownData.denomination, 'Frontliners');
  assert.ok(s.catalog.denominations['First Love'].includes('Frontliners'));
  assert.ok(!s.catalog.denominations['First Love'].includes('First Love Campuses'));
  assert.equal(DENOMINATION_SITES.frontliners.name, 'Frontliners');
  assert.equal(DENOMINATION_SITES.firstlovecampuses.alias, 'frontliners');
  assert.equal(churchOfDenomination('Frontliners'), 'frontliners');
  assert.ok(firstLoveList([]).includes('Frontliners') && !firstLoveList([]).includes('First Love Campuses'));
});

test('26 Dec: West End City Churches is in UD Ghana West everywhere; the old spelling joins it', async () => {
  const { groupScope } = await import('../../src/registration/model.mjs');
  const ud = { organization: 'United Denominations', group: 'UD Ghana', city: 'Takoradi', country: 'Ghana' };
  const recs = [{ id: 'B166', role: 'bishop', name: 'Richard Afenyo Tsaku', denomination: 'West End City Churches', ...ud },
    { id: 'P1', role: 'pastor', name: 'West Pastor', bishop: 'Richard Afenyo Tsaku', denomination: 'West End City Churches', ...ud }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'west-end-ud-ghana-west-2026-12-26');
  const start = { ...emptyState(), year: 2027, officeFixes: done,
    registrations: [{ userId: 'u1', year: 2027, status: 'confirmed', data: { role: 'pastor', firstName: 'New', lastName: 'Pastor', name: 'New Pastor', denomination: 'West End City Church', organization: 'United Denominations' } }] };
  const s = syncRoll(start, recs, 'x');
  assert.equal(s.registrations[0].data.denomination, 'West End City Churches');
  assert.equal(s.chairDenominations['West End City Churches'], 'UD Ghana West');
  assert.ok(!(s.catalog.denominations['United Denominations'] || []).includes('West End City Church'));
  assert.ok(groupScope(s, recs, 'UD Ghana West').denominations.has('West End City Churches'));
});
