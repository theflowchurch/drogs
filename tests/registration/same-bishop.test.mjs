import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction, claimDeadlines } from '../../src/registration/model.mjs';

// Office, 12 Dec: five pastors under Bishop Emmanuel Tetteh, confirmed on 2 Dec, saved their
// profile on 11 Dec and were removed at once. Their saved bishop was his account; the form
// sent his record. The same bishop must not count as a new one, and a real change of bishop
// gives a full week again.
const refs = [{ id: 'B55', role: 'bishop', name: 'Emmanuel Tetteh', organization: 'United Denominations', denomination: 'Lighthouse Chapel International' },
  { id: 'B9', role: 'bishop', name: 'Kofi Other', organization: 'United Denominations', denomination: 'Lighthouse Chapel International' }];
const pastor = { id: 'u1', email: 'p@x.com' };
const old = '2026-12-02T18:00:00.000Z';
const base = () => ({ ...emptyState(), year: 2027,
  profiles: [{ id: 'bt', role: 'bishop', name: 'Emmanuel Tetteh', referenceId: 'B55', bishopApproved: true }, { id: 'bo', role: 'bishop', name: 'Kofi Other', referenceId: 'B9', bishopApproved: true }, { id: 'u1', role: 'pastor', name: 'Isaac Affum' }],
  registrations: [
    { userId: 'bt', year: 2027, status: 'confirmed', payment: 'verified', data: { role: 'bishop', name: 'Emmanuel Tetteh', referenceId: 'B55' } },
    { userId: 'bo', year: 2027, status: 'confirmed', payment: 'verified', data: { role: 'bishop', name: 'Kofi Other', referenceId: 'B9' } },
    { userId: 'u1', year: 2027, status: 'confirmed', payment: 'verified', submittedAt: old, data: { role: 'pastor', name: 'Isaac Affum', firstName: 'Isaac', lastName: 'Affum', organization: 'United Denominations', denomination: 'Lighthouse Chapel International', country: 'Ghana', city: 'Accra', phone: '+233201234567', email: 'p@x.com', dob: '2002-11-18', gender: 'male', photo: 'u1/portrait/a.webp', church: 'Grace', yearAppointed: '2026', photoConfirmed: true, bishopId: 'bt' } }],
  rosters: [{ id: 'r1', bishopId: 'bt', year: 2027, name: 'Isaac Affum', status: 'active', pastorId: 'u1' }] });

test('saving a profile with the same bishop (record instead of account) keeps the pastor confirmed', () => {
  const s = applyAction(base(), pastor, 'update', { city: 'Tema', bishopId: 'B55', photoConfirmed: true }, undefined, refs);
  const r = s.registrations.find((x) => x.userId === 'u1');
  assert.equal(r.status, 'confirmed');
  assert.equal(claimDeadlines(s).expire.length, 0, 'nobody is removed');
});

test('a real change of bishop gives a full week, not removal at once', () => {
  const s = applyAction(base(), pastor, 'update', { bishopId: 'B9', photoConfirmed: true }, undefined, refs);
  const r = s.registrations.find((x) => x.userId === 'u1');
  assert.equal(r.status, 'unclaimed');
  assert.equal(claimDeadlines(s).expire.length, 0, 'not removed now');
  assert.equal(claimDeadlines(s, Date.now() + 8 * 86400000).expire.length, 1, 'removed only after a new week');
});
