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
