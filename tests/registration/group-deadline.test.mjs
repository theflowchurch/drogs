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
