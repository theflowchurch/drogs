import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTORY_GROUPS, ORGANISATIONS } from '../../src/registration/ministry-organisations.mjs';
import { applyOrderChoices, withOrderGroups, branchName, NEW_BRANCH } from '../../src/registration/order-choices.mjs';

// Office, 19 Dec: a First Love Movement bishop sent to start his church in a new country.
const fl = (groups) => groups.find((g) => g.slug === 'first-love-church');
const card = (church, country) => () => ({ name: 'Samuel New', rosterId: 'u:new', bishop: true, church, country, title: 'Bishop' });

test('19 Dec: "my church in a new country" makes a new First Love line named from his church and country', () => {
  const groups = structuredClone(DIRECTORY_GROUPS);
  const before = fl(groups).parts.length;
  applyOrderChoices(groups, { 'u:new': [{ slug: NEW_BRANCH, role: '' }] }, card('Go Ye Church', 'belgium'));
  const part = fl(groups).parts.find((p) => p.people.some((c) => c.rosterId === 'u:new'));
  assert.equal(part.name, 'The Bishop of Go Ye Church – Belgium');
  assert.equal(fl(groups).parts.length, before + 1);
});

test('19 Dec: a new country already listed joins that line, with no second one', () => {
  const groups = structuredClone(DIRECTORY_GROUPS);
  const before = fl(groups).parts.length;
  applyOrderChoices(groups, { 'u:new': [{ slug: NEW_BRANCH, role: 'Founder' }] }, card('Go Ye Church', 'Netherlands'));
  const part = fl(groups).parts.find((p) => p.slug === 'go-ye-church-netherlands');
  assert.ok(part.people.some((c) => c.rosterId === 'u:new' && c.role === 'Founder'));
  assert.equal(fl(groups).parts.length, before);
});

test('19 Dec: the bishop and his pastors carry the new group in Admin, and it follows his country', () => {
  const list = [
    { id: 'u:new', role: 'bishop', name: 'Samuel New', denomination: 'Go Ye Church', country: 'Belgium' },
    { id: 'u:p1', role: 'pastor', name: 'Pastor One', bishop: 'Samuel New', denomination: 'Go Ye Church', country: 'Belgium' },
  ];
  const out = withOrderGroups(list, ORGANISATIONS, { 'u:new': [{ slug: NEW_BRANCH, role: '' }] });
  for (const p of out) assert.ok(p.orderGroups.includes('Go Ye Church – Belgium'), p.name);
  const moved = withOrderGroups([{ ...list[0], country: 'Netherlands' }], ORGANISATIONS, { 'u:new': [{ slug: NEW_BRANCH, role: '' }] });
  assert.ok(moved[0].orderGroups.includes('Go Ye Church – Netherlands'));
  assert.equal(branchName('first love church', 'kenya'), 'First Love Church – Kenya');
  assert.equal(branchName('First Love Church', ''), '');
});
