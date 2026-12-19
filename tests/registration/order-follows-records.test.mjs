import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DIRECTORY_GROUPS } from '../../src/registration/ministry-organisations.mjs';
import { liveRoll, patchGroups } from '../../src/registration/live-patch.mjs';

// Office, 10 Dec: the Order pages follow the records (as Admin does).
const refs = JSON.parse(fs.readFileSync(new URL('../../src/registration/reference-people.json', import.meta.url)));
const people = Array.isArray(refs) ? refs : refs.people;
const groupsWith = (publicData) => patchGroups(structuredClone(DIRECTORY_GROUPS), liveRoll(people, { roll: [], ...publicData })).groups;
const ids = (groups, slug) => { const g = groups.find((x) => x.slug === slug); return (g.parts ? g.parts.flatMap((p) => p.people) : g.all || g.people).map((p) => p.rosterId); };

test('a bishop whose group changes to UD Africa leaves UD Ghana Central and joins UD Africa', () => {
  const before = groupsWith({});
  assert.ok(ids(before, 'ud-ghana-central').includes('B136'));
  const after = groupsWith({ overrides: { B136: { group: 'UD Africa', country: 'Nigeria' } } });
  assert.ok(!ids(after, 'ud-ghana-central').includes('B136'));
  assert.ok(ids(after, 'ud-africa').includes('B136'));
  for (const slug of ['ud-ghana-west', 'ud-ghana-east']) assert.ok(!ids(after, slug).includes('B136'));
});

test('a bishop who chose UD Ghana Central at sign-up stays on Emeritus as well', () => {
  const after = groupsWith({ orderChoices: { B35: [{ slug: 'ud-ghana-central', role: '' }], B118: [{ slug: 'ud-ghana-central', role: '' }, { slug: 'adjutancy', role: '' }] } });
  for (const id of ['B35', 'B118']) {
    assert.ok(ids(after, 'emeritus').includes(id), `${id} on Emeritus`);
    assert.ok(ids(after, 'ud-ghana-central').includes(id), `${id} in UD Ghana Central`);
    assert.equal(ids(after, 'emeritus').filter((x) => x === id).length, 1);
  }
  assert.ok(ids(after, 'adjutancy').includes('B118'));
});

test('a bishop\'s own choice moves him only within the kind of group he chose; a kind he chose none of stays as it was', () => {
  const before = groupsWith({});
  assert.ok(ids(before, 'ud-senex-council').includes('B325') && ids(before, 'ud-africa').includes('B325'));
  // He chose a church group only: his church group follows, his council stays.
  let after = groupsWith({ orderChoices: { B325: [{ slug: 'ud-ghana-central', role: '' }] } });
  assert.ok(ids(after, 'ud-ghana-central').includes('B325'));
  assert.ok(!ids(after, 'ud-africa').includes('B325'));
  assert.ok(ids(after, 'ud-senex-council').includes('B325'));
  // He chose a council only: his councils follow, his church group stays.
  after = groupsWith({ orderChoices: { B325: [{ slug: '1965-committee', role: '' }] } });
  assert.ok(ids(after, '1965-committee').includes('B325'));
  assert.ok(!ids(after, 'ud-senex-council').includes('B325'));
  assert.ok(ids(after, 'ud-africa').includes('B325'));
});

test('Admin\'s group filter follows the same rule', async () => {
  const { withOrderGroups } = await import('../../src/registration/order-choices.mjs');
  const { ORGANISATIONS } = await import('../../src/registration/ministry-organisations.mjs');
  const list = people.filter((p) => ['B325', 'B35'].includes(p.id));
  const out = withOrderGroups(list, ORGANISATIONS, { B325: [{ slug: 'ud-ghana-central', role: '' }], B35: [{ slug: 'ud-ghana-central', role: '' }] });
  const of = (id) => out.find((p) => p.id === id).orderGroups.join(' | ');
  assert.match(of('B325'), /Senex/);
  assert.match(of('B325'), /Ghana Central/);
  assert.doesNotMatch(of('B325'), /UD Africa/);
  assert.match(of('B35'), /Emeritus/);
  assert.match(of('B35'), /Ghana Central/);
});

test('19 Dec: a bishop whose card points to his old record, and one renamed on her record, keep their pastors in their groups', async () => {
  const { withOrderGroups } = await import('../../src/registration/order-choices.mjs');
  const { ORGANISATIONS } = await import('../../src/registration/ministry-organisations.mjs');
  const base = { denomination: 'First Love Church', organization: 'First Love', country: 'Ghana', group: 'First Love' };
  // Bishop Joshua Heward-Mills: his card is B194, his current record a new one (B194 is no longer on the list).
  const list = [
    { id: 'Xnew', role: 'bishop', name: 'Joshua Heward-Mills', ...base },
    { id: 'P1', role: 'pastor', name: 'Pastor One', bishop: 'Joshua Heward-Mills', ...base },
    { id: 'B323', role: 'bishop', name: 'Joy Bruce', ...base },
    { id: 'P2', role: 'pastor', name: 'Pastor Two', bishop: 'Joy-Philippe Bruce', ...base },
    { id: 'P3', role: 'pastor', name: 'Pastor Three', bishop: 'Someone Unknown', ...base },
  ];
  const out = withOrderGroups(list, ORGANISATIONS, {});
  const of = (id) => out.find((p) => p.id === id).orderGroups || [];
  assert.ok(of('Xnew').includes('First Love Center'), 'the bishop, found by name');
  assert.ok(of('P1').includes('First Love Center'), 'his pastors follow');
  assert.ok(of('P2').includes('First Love Campuses'), 'pastors who name her the old way follow her');
  assert.deepEqual(of('P3'), [], 'nobody else is moved');
  // While the old record is still on the list, the card belongs to it, not to a namesake.
  const both = withOrderGroups([{ id: 'B194', role: 'bishop', name: 'Joshua Heward-Mills', ...base }, ...list], ORGANISATIONS, {});
  assert.ok(both.find((p) => p.id === 'B194').orderGroups.includes('First Love Center'));
});
