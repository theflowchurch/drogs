import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ministerSections } from '../../src/registration/denomination-sites.mjs';
import { pastorEntries } from '../../src/registration/public-entries.mjs';

// Office, 19 Dec: a lay president comes first on his church's page; his pastors name him as Lay President.
const people = [
  { id: 'P1', role: 'pastor', title: 'Pastor', name: 'Adolf Nkrumah', bishop: 'Kobina Quansah' },
  { id: 'P2', role: 'pastor', title: 'Rev.', name: 'Michael Appiah', bishop: 'Kobina Quansah' },
  { id: 'P2615', role: 'bishop', title: 'Lay President', name: 'Kobina Quansah' },
  { id: 'P3', role: 'pastor', title: 'Pastor', name: 'Ama Other', bishop: 'Some Bishop' },
];
test('19 Dec: the lay president leads the list and his pastors say "Lay President"', () => {
  const { bishops, pastors } = ministerSections(people);
  assert.equal(bishops.length, 0);
  assert.equal(pastors[0].name, 'Kobina Quansah');
  assert.equal(pastors.find((p) => p.id === 'P1').bishopTitle, 'Lay President');
  assert.equal(pastors.find((p) => p.id === 'P3').bishopTitle, undefined);
  const e = pastorEntries([...people, { id: 'B1', role: 'bishop', title: 'Bishop', name: 'Some Bishop' }]);
  assert.equal(e.find((p) => p.rosterId === 'P1').bishopTitle, 'Lay President');
  assert.equal(e.find((p) => p.rosterId === 'P3').bishopTitle, undefined);
});

test('19 Dec: a lay president placed in a group counts there, with his pastors', async () => {
  const { withOrderGroups } = await import('../../src/registration/order-choices.mjs');
  const { ORGANISATIONS } = await import('../../src/registration/ministry-organisations.mjs');
  const { emptyState, syncRoll } = await import('../../src/registration/model.mjs');
  const out = withOrderGroups(people.map((p) => p.id === 'P2615' ? { ...p, orderGroup: 'UD Ghana East' } : p), ORGANISATIONS, {});
  assert.deepEqual(out.find((p) => p.id === 'P2615').orderGroups, ['UD Ghana East']);
  assert.deepEqual(out.find((p) => p.id === 'P1').orderGroups, ['UD Ghana East']);
  assert.equal(out.find((p) => p.id === 'P3').orderGroups, undefined);
  const recs = [{ id: 'P2615', role: 'bishop', title: 'Lay President', name: 'Kobina Quansah', organization: 'United Denominations', denomination: 'Saviours Of Men International', country: 'Ghana' }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, recs, 'x').officeFixes.filter((f) => f !== 'lay-president-groups-2026-12-19');
  const s = syncRoll({ ...emptyState(), year: 2027, officeFixes: done }, recs, 'x');
  assert.equal(s.overrides.P2615.orderGroup, 'UD Ghana East');
});
