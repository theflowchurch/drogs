// Office, 13 Dec: group chairmen do the office's everyday work for their own group only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction, chairmanships, chairGroupFor, groupScope, chairPayload, chairView, visibleState } from '../../src/registration/model.mjs';

const ud = { organization: 'United Denominations', country: 'Ghana', city: 'Accra' };
const refs = [
  { id: 'B116', role: 'bishop', name: 'Kwabena Asare Asamoa', denomination: 'The Machaneh Church International', ...ud },
  { id: 'B4', role: 'bishop', name: 'Adelaide Heward-Mills', denomination: 'Qodesh City Church', ...ud },
  { id: 'B69', role: 'bishop', name: 'Frank Otchere', denomination: 'Primeiras Obras', ...ud },
  { id: 'P1', role: 'pastor', name: 'Ama Owusu', bishop: 'Kwabena Asare Asamoa', denomination: 'The Machaneh Church International', ...ud },
  { id: 'P2', role: 'pastor', name: 'Kofi Mensah', bishop: 'Frank Otchere', denomination: 'Primeiras Obras', ...ud },
  { id: 'B183', role: 'bishop', name: 'Solomon Boateng', denomination: 'The Machaneh Church International', ...ud },
  { id: 'P3', role: 'pastor', name: 'Abena Emeritus', bishop: 'Solomon Boateng', denomination: 'The Machaneh Church International', ...ud },
];
const kwabena = { id: 'kw', email: 'kw@example.com' };
function start() {
  const s = emptyState();
  s.profiles.push({ id: 'kw', role: 'bishop', name: 'Kwabena Asare Asamoa', email: kwabena.email, referenceId: 'B116', bishopApproved: true },
    { id: 'fo', role: 'bishop', name: 'Frank Otchere', email: 'fo@example.com', referenceId: 'B69', bishopApproved: true },
    { id: 'np', role: 'pastor', name: 'Yaw New' }, { id: 'xp', role: 'pastor', name: 'Esi Other' });
  const reg = (userId, data, extra = {}) => ({ userId, year: s.year, status: 'unclaimed', payment: 'verified', submittedAt: '2026-12-10T10:00:00Z', data: { ...ud, title: 'Pastor', role: 'pastor', gender: 'male', ...data }, ...extra });
  s.registrations.push(
    reg('kw', { role: 'bishop', name: 'Kwabena Asare Asamoa', referenceId: 'B116', denomination: 'The Machaneh Church International' }, { status: 'confirmed' }),
    reg('fo', { role: 'bishop', name: 'Frank Otchere', referenceId: 'B69', denomination: 'Primeiras Obras' }, { status: 'confirmed' }),
    reg('np', { name: 'Yaw New', firstName: 'Yaw', lastName: 'New', bishopId: 'B116', denomination: 'The Machaneh Church International', phone: '+233200000001' }),
    reg('xp', { name: 'Esi Other', firstName: 'Esi', lastName: 'Other', bishopId: 'B69', denomination: 'Primeiras Obras', phone: '+233200000002' }));
  return s;
}

test('the chairmen are the bishops ticked Chairman on the Order of Bishops page', () => {
  const list = chairmanships(emptyState());
  const of = (g) => list.find((c) => c.group === g)?.name;
  assert.equal(of('UD Ghana Central'), 'Kwabena Asare Asamoa');
  assert.equal(of('UD Ghana East'), 'Fred Ansah Quartey');
  assert.equal(of('UD Ghana West'), 'Samuel Baidoo');
  assert.equal(of('First Love Center'), 'Joshua Heward-Mills');
  assert.equal(of('UD Africa'), 'Frank Otchere');
  assert.equal(list.length, 10);
  assert.equal(chairGroupFor(start(), 'kw').group, 'UD Ghana Central');
  assert.equal(chairGroupFor(start(), 'np'), null);
});

test('a chairman acts for his own group only, never deletes, and cannot change names', () => {
  const s = start(), chair = { group: 'UD Ghana Central' };
  const scope = groupScope(s, refs, 'UD Ghana Central');
  assert.ok(scope.users.has('np'), 'a pastor waiting for one of his bishops');
  assert.ok(scope.records.has('P1') && scope.records.has('B116'));
  assert.ok(!scope.users.has('xp') && !scope.records.has('P2'), 'not another group');
  // Allowed, for his group.
  assert.equal(chairPayload(s, refs, chair, 'setStatus', { userId: 'np', status: 'confirmed' }).status, 'confirmed');
  const edit = chairPayload(s, refs, chair, 'officeEdit', { userId: 'np', data: { phone: '+233200000009', firstName: 'Changed', role: 'bishop' } });
  assert.deepEqual(edit.data, { phone: '+233200000009' }, 'name and role are left out');
  assert.deepEqual(chairPayload(s, refs, chair, 'editReference', { referenceId: 'P1', fields: { name: 'X Y', city: 'Kumasi' } }).fields, { city: 'Kumasi' });
  chairPayload(s, refs, chair, 'markPaid', { userId: 'np', paid: true });
  chairPayload(s, refs, chair, 'movePastors', { moves: [{ id: 'P1', to: 'B69' }, { id: 'new:np', to: 'B69' }] });
  // Not his group.
  assert.throws(() => chairPayload(s, refs, chair, 'setStatus', { userId: 'xp', status: 'confirmed' }), /not in your group/);
  assert.doesNotThrow(() => chairPayload(s, refs, chair, 'claim', { userId: 'np' }), 'confirms a pastor on his bishop\'s behalf');
  assert.throws(() => chairPayload(s, refs, chair, 'claim', { userId: 'xp' }), /not in your group/);
  assert.throws(() => chairPayload(s, refs, chair, 'linkRecord', { userId: 'np', referenceId: 'P2' }), /not in your group/, 'not onto another group\'s record');
  assert.throws(() => chairPayload(s, refs, chair, 'movePastors', { moves: [{ id: 'P2', to: 'B116' }] }), /not in your group/);
  assert.throws(() => chairPayload(s, refs, chair, 'groupDenomination', { op: 'rename', name: 'Primeiras Obras', to: 'X' }), /not in your group/);
  // Never: deleting, taking off the roll, settings and the like.
  for (const [name, payload] of [['deleteRegistration', { userId: 'np' }], ['deleteReference', { referenceId: 'P1' }], ['hideReference', { referenceId: 'P1' }], ['setStatus', { userId: 'np', status: 'removed' }], ['setFees', {}], ['setPageStructure', {}], ['setCatalog', {}], ['approveBishop', { userId: 'np' }], ['setBlocked', { userId: 'np' }]])
    assert.throws(() => chairPayload(s, refs, chair, name, payload), /Only the office/, name);
});

test('a chairman sees the office view of his own group only', () => {
  const s = { ...start(), blocked: [{ email: 'bad@example.com' }], testEmails: ['test@example.com'], photoReviews: { P1: { ok: true }, P2: { ok: false } }, chairHandovers: [{ group: 'UD Africa', status: 'waiting' }], officeFixes: ['x'] };
  const view = chairView(visibleState(s, { ...kwabena, office: true }, refs, refs), s, refs, { group: 'UD Ghana Central' }, 'kw');
  const ids = view.registrations.map((r) => r.userId).sort();
  assert.deepEqual(ids, ['kw', 'np']);
  assert.ok(view.directory.every((p) => !['P2', 'B69'].includes(p.id)));
  assert.equal(view.chair.group, 'UD Ghana Central');
  assert.ok(view.chair.denominations.includes('The Machaneh Church International'));
  // 13 Dec check: none of the office's own lists, and no other group's photo reviews.
  assert.deepEqual(view.blocked, []); assert.deepEqual(view.testEmails, []);
  assert.equal(view.chairHandovers, undefined); assert.equal(view.officeFixes, undefined);
  assert.ok(!('P2' in view.photoReviews));
});

test('denominations: a chairman adds one, corrects its name everywhere and changes its logo', () => {
  let s = start();
  const office = { id: 'kw', email: kwabena.email, office: true };
  const act = (name, payload) => { s = applyAction(s, office, name, chairPayload(s, refs, { group: 'UD Ghana Central' }, name, payload), undefined, refs); };
  act('groupDenomination', { op: 'add', name: 'Machaneh Ghana', organization: 'United Denominations' });
  assert.ok(s.catalog.denominations['United Denominations'].includes('Machaneh Ghana'));
  act('groupDenomination', { op: 'rename', name: 'The Machaneh Church International', to: 'The Machaneh Church Intl' });
  assert.equal(s.registrations.find((r) => r.userId === 'np').data.denomination, 'The Machaneh Church Intl');
  assert.equal(s.overrides.P1.denomination, 'The Machaneh Church Intl');
  assert.ok(!s.catalog.denominations['United Denominations'].includes('The Machaneh Church International'));
  act('groupDenomination', { op: 'logo', name: 'Machaneh Ghana', logo: 'kw/logo/a.webp' });
  assert.equal(s.catalog.logos['Machaneh Ghana'], 'kw/logo/a.webp');
});

test('handover: the chairman offers it to a bishop of his group, who accepts; the office is not needed', () => {
  let s = start();
  s.profiles.push({ id: 'ad', role: 'bishop', name: 'Adelaide Heward-Mills', referenceId: 'B4', bishopApproved: true });
  s = applyAction(s, kwabena, 'offerChair', { userId: 'ad' }, undefined, refs);
  assert.equal(s.chairHandovers[0].status, 'waiting');
  assert.throws(() => applyAction(s, { id: 'fo' }, 'acceptChair', {}, undefined, refs), /no handover waiting/);
  s = applyAction(s, { id: 'ad', email: 'ad@example.com' }, 'acceptChair', {}, undefined, refs);
  assert.equal(chairGroupFor(s, 'ad').group, 'UD Ghana Central');
  assert.equal(chairGroupFor(s, 'kw'), null, 'the old chairman no longer is');
  assert.throws(() => applyAction(s, kwabena, 'offerChair', { userId: 'ad' }, undefined, refs), /Only the chairman/);
});

test('13 Dec: a chairman also looks after emeritus bishops of his group\'s churches and all their pastors', () => {
  const s = start();
  const central = groupScope(s, refs, 'UD Ghana Central');
  for (const id of ['B183', 'P3', 'B116', 'P1']) assert.ok(central.records.has(id), id);
  assert.ok(!central.records.has('P2'));
  assert.ok(!groupScope(s, refs, 'UD Africa').records.has('P3'));
  assert.doesNotThrow(() => chairPayload(s, refs, { group: 'UD Ghana Central' }, 'editReference', { referenceId: 'P3', fields: { phone: '+233200000009' } }));
  assert.throws(() => chairPayload(s, refs, { group: 'UD Africa' }, 'editReference', { referenceId: 'P3', fields: {} }));
});
