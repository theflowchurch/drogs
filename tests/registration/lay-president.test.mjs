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
