// Office, 14 Dec: one record, one person; a sign-up takes a record by itself only with clearly
// the same name; a one-time face check lists records that seem to show the same person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction, namesSame, recordTaken, faceCheckPairs, visibleState, chairView } from '../../src/registration/model.mjs';

const ud = { organization: 'United Denominations', denomination: 'Qodesh City Church', country: 'Ghana', city: 'Accra' };
const refs = [
  { id: 'P2584', role: 'pastor', name: 'Kevin Mensah', bishop: 'Glen Kwame Opoku', image: 'a.webp', ...ud },
  { id: 'P2585', role: 'pastor', name: 'Kevin Ataa Nii Sowah Mensah', bishop: 'Glen Kwame Opoku', image: 'b.webp', ...ud },
  { id: 'P1078', role: 'pastor', name: 'Eddie Adiamah', bishop: 'Glen Kwame Opoku', image: 'c.webp', ...ud },
  { id: 'P1109', role: 'pastor', name: 'Edward Adama Armah', bishop: 'Glen Kwame Opoku', image: 'd.webp', ...ud },
  { id: 'P1394', role: 'pastor', name: 'Eric Koomson', bishop: 'Courage Kwami Ahedor', image: 'e.webp', ...ud },
  { id: 'Scb8b8c9b', role: 'pastor', name: 'Eric Koomson', bishop: 'Glen Kwame Opoku', image: 'f.webp', ...ud },
  { id: 'P9', role: 'pastor', name: 'Ama Owusu', bishop: 'Someone Else', image: 'g.webp', ...ud },
];
test('clearly the same name: the same words in any order, a small slip or a middle initial allowed', () => {
  assert.equal(namesSame('Kevin Mensah', 'Kevin Ataa Nii Sowah Mensah'), false);
  assert.equal(namesSame('Mensah Kevin', 'Kevin Mensah'), true);
  assert.equal(namesSame('Kodwo Orleans-Lindsay', 'Kodwo K Orleans-Lindsay'), true);
  assert.equal(namesSame('Eric Koomsen', 'Eric Koomson'), true);
  assert.equal(namesSame('Eddie Adiamah', 'Edward Adama Armah'), false);
});
const form = (name, referenceId) => { const w = name.split(' '); return { role: 'pastor', firstName: w.slice(0, -1).join(' '), lastName: w.at(-1), gender: 'male', referenceId, ...ud }; };
test('a sign-up with a close name does not take the record by itself: the office is asked', () => {
  const s = applyAction(emptyState(), { id: 'u1', email: 'u1@example.com' }, 'save', form('Kevin Mensah', 'P2585'), undefined, refs);
  const r = s.registrations.find((x) => x.userId === 'u1');
  assert.equal(r.data.referenceId, ''); assert.equal(r.possibleRecord, 'P2585');
});
test('a record someone else already has is never taken by a second account; the office is asked', () => {
  let s = applyAction(emptyState(), { id: 'u1', email: 'u1@example.com' }, 'save', form('Edward Adama Armah', 'P1109'), undefined, refs);
  assert.equal(s.registrations.find((x) => x.userId === 'u1').data.referenceId, 'P1109', 'the same name and free: linked');
  s.registrations.find((x) => x.userId === 'u1').status = 'confirmed';
  s.profiles.find((p) => p.id === 'u1').referenceId = 'P1109';
  assert.equal(recordTaken(s, 'P1109', 'u2'), true);
  s = applyAction(s, { id: 'u2', email: 'u2@example.com' }, 'save', form('Edward Adama Armah', 'P1109'), undefined, refs);
  const r = s.registrations.find((x) => x.userId === 'u2');
  assert.equal(r.data.referenceId, ''); assert.equal(r.possibleRecord, 'P1109');
  r.status = 'confirmed';
  assert.throws(() => applyAction(s, { id: 'o', email: 'o@example.com', office: true }, 'linkRecord', { userId: 'u2', referenceId: 'P1109' }, undefined, refs), /already registered/);
});
test('the face check compares namesakes anywhere and close names under the same bishop', () => {
  const pairs = faceCheckPairs(refs).map((p) => p.join('|'));
  assert.ok(pairs.includes('P1394|Scb8b8c9b'), 'the two Eric Koomsons');
  assert.ok(pairs.includes('P1078|P1109'), 'Eddie and Edward under Glen');
  assert.ok(pairs.includes('P2584|P2585'), 'the two Kevin Mensahs under Glen');
  assert.ok(!pairs.some((p) => p.includes('P9')), 'nobody else');
});
test('its finds are for the office only, who can mark two records as different people', () => {
  const office = { id: 'o', email: 'o@example.com', office: true };
  let s = { ...emptyState(), faceMatches: [{ a: 'P1078', b: 'P1109', at: 'x', status: 'open' }] };
  assert.equal(visibleState(s, office, refs).faceMatches.length, 1);
  assert.deepEqual(visibleState(s, { id: 'm', email: 'm@example.com' }, refs).faceMatches, []);
  assert.deepEqual(chairView(visibleState(s, office, refs), s, refs, { group: 'UD Ghana Central' }, 'x').faceMatches, []);
  assert.throws(() => applyAction(s, { id: 'm', email: 'm@example.com' }, 'faceMatch', { a: 'P1078', b: 'P1109', status: 'different' }, undefined, refs));
  s = applyAction(s, office, 'faceMatch', { a: 'P1078', b: 'P1109', status: 'different' }, undefined, refs);
  assert.equal(s.faceMatches[0].status, 'different');
});
