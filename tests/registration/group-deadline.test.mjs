import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { emptyState, applyAction, deadlineHidden, publicOverlay } from '../../src/registration/model.mjs';

// Office, 11 Dec: a deadline for one group (UD Ghana Central first) or one denomination.
const refs = JSON.parse(fs.readFileSync(new URL('../../src/registration/reference-people.json', import.meta.url)));
const people = Array.isArray(refs) ? refs : refs.people;
const office = { id: 'o1', email: 'office@example.com', office: true };
const pastorOf = (bishop) => people.find((p) => p.role === 'pastor' && p.bishop === bishop).id;

test('the UD Ghana Central deadline takes off only its own bishops and pastors not in good standing', () => {
  let s = { ...emptyState(), year: 2027 };
  assert.deepEqual(deadlineHidden(s, people), []);
  s = applyAction(s, office, 'applyGroupDeadline', { kind: 'group', name: 'UD Ghana Central' }, undefined, people);
  const hidden = new Set(deadlineHidden(s, people));
  assert.ok(hidden.has('B136'), 'a UD Ghana Central bishop (Morrison Addo)');
  assert.ok(hidden.has(pastorOf('Morrison Addo')), 'a pastor under him');
  assert.ok(hidden.has('B4'), 'Adelaide Heward-Mills, not signed up');
  assert.ok(!hidden.has('B325'), 'a UD Africa bishop is untouched');
  assert.ok(!hidden.has(people.find((p) => p.role === 'pastor' && p.group === 'UD Africa').id), 'a UD Africa pastor is untouched');
  assert.equal(s.signup?.closed ?? false, false, 'registration stays open');
  assert.ok(publicOverlay(s, people).hidden.includes('B136'));
  s = applyAction(s, office, 'liftGroupDeadline', { kind: 'group', name: 'UD Ghana Central' }, undefined, people);
  assert.deepEqual(deadlineHidden(s, people), []);
  assert.throws(() => applyAction(s, { id: 'x', email: 'x@example.com' }, 'applyGroupDeadline', { kind: 'group', name: 'UD Ghana Central' }, undefined, people));
});

test('a denomination deadline takes off only that denomination', () => {
  const den = people.find((p) => p.id === 'B136').denomination;
  const s = applyAction({ ...emptyState(), year: 2027 }, office, 'applyGroupDeadline', { kind: 'denomination', name: den }, undefined, people);
  const hidden = deadlineHidden(s, people);
  assert.ok(hidden.length > 0);
  assert.ok(hidden.every((id) => [...people, ...(s.extraReferences || [])].find((p) => p.id === id)?.denomination === den));
});

test('put back brings back only those in good standing in the deadline year', () => {
  const reg = (id, year) => ({ id: `r-${id}-${year}`, userId: `u-${id}`, year, status: 'confirmed', payment: 'waived', data: { role: 'bishop', referenceId: id, name: id } });
  let s = { ...emptyState(), year: 2027 };
  s.profiles = [{ id: 'u-B136', role: 'bishop', referenceId: 'B136', bishopApproved: true }, { id: 'u-B325', role: 'bishop', referenceId: 'B325', bishopApproved: true }];
  s.registrations = [reg('B136', 2027), reg('B325', 2026)];
  assert.deepEqual(deadlineHidden(s, people), [], 'before any deadline everyone is shown');
  s = applyAction(s, office, 'applyDeadline', {}, undefined, people);
  let hidden = new Set(deadlineHidden(s, people));
  assert.ok(!hidden.has('B136') && hidden.has('B325') && hidden.has('B4'));
  s = applyAction(s, office, 'liftDeadline', { reopen: true }, undefined, people);
  hidden = new Set(deadlineHidden(s, people));
  assert.ok(!hidden.has('B136'), 'in good standing for 2027: back');
  assert.ok(hidden.has('B325'), 'in good standing for 2026 only: stays off');
  assert.ok(hidden.has('B4'), 'never registered: stays off');
  assert.equal(s.signup.closed, false);
  // The next year: those in good standing for 2027 stay on until the next deadline.
  s = { ...s, year: 2028 };
  hidden = new Set(deadlineHidden(s, people));
  assert.ok(!hidden.has('B136') && hidden.has('B325'));
  s.registrations = [...s.registrations, reg('B325', 2028)];
  assert.ok(!new Set(deadlineHidden(s, people)).has('B325'), 'registering again brings him back');
});

test('a group deadline with a date applies by itself at the end of that day', () => {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  let s = { ...emptyState(), year: 2027 };
  s = applyAction(s, office, 'scheduleGroupDeadline', { kind: 'group', name: 'UD Ghana Central', date: day(3) }, undefined, people);
  assert.equal(deadlineHidden(s, people).length, 0, 'not before the date');
  assert.equal(s.deadline.scheduled.length, 1);
  assert.throws(() => applyAction(s, office, 'scheduleGroupDeadline', { kind: 'group', name: 'UD Ghana Central', date: day(-2) }, undefined, people), /later date/);
  // The date passes.
  s.deadline.scheduled[0].date = day(-1);
  assert.ok(new Set(deadlineHidden(s, people)).has('B136'), 'applied by itself after the day');
  assert.equal(s.signup?.closed ?? false, false, 'registration stays open');
  s = applyAction(s, office, 'liftGroupDeadline', { kind: 'group', name: 'UD Ghana Central' }, undefined, people);
  assert.deepEqual(deadlineHidden(s, people), [], 'lifting it clears the date too');
  s = applyAction(s, office, 'scheduleGroupDeadline', { kind: 'denomination', name: 'Anagkazo Assemblies', date: day(5) }, undefined, people);
  s = applyAction(s, office, 'cancelGroupDeadlineDate', { kind: 'denomination', name: 'Anagkazo Assemblies' }, undefined, people);
  assert.equal(s.deadline.scheduled.length, 0);
});

test('a deadline never takes off someone confirmed and paid, even while their change waits its 30 minutes', async () => {
  const { deadlineCounts } = await import('../../src/registration/model.mjs');
  let s = { ...emptyState(), year: 2027 };
  s.profiles = [{ id: 'u-B136', role: 'bishop', referenceId: 'B136', bishopApproved: true }];
  s.registrations = [{ id: 'r1', userId: 'u-B136', year: 2027, status: 'confirmed', payment: 'verified', publicAt: new Date(Date.now() + 20 * 60000).toISOString(), shownData: null, data: { role: 'bishop', referenceId: 'B136', name: 'Morrison Addo' } }];
  s = applyAction(s, office, 'applyGroupDeadline', { kind: 'group', name: 'UD Ghana Central' }, undefined, people);
  assert.ok(!deadlineHidden(s, people).includes('B136'));
  const c = deadlineCounts(s, people, { kind: 'group', name: 'UD Ghana Central' });
  assert.ok(!c.off.some((p) => p.id === 'B136'));
  assert.ok(c.off.find((p) => p.id === 'B4')?.why === 'not registered');
});
