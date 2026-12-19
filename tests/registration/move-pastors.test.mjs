import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction, todoFor, visibleState, pastorsUnderBishop, pastorsWithBishops, transferDue, TRANSFER_DAYS } from '../../src/registration/model.mjs';

// Office, 4 Dec: pastors move between bishops. A bishop brought down or removed has his
// pastors moved first; a bishop may ask for pastors from another, who agrees or declines,
// and after a week without an answer the office decides.
const office = { id: 'o1', email: 'office@example.com', office: true };
const kwabena = { id: 'bk', email: 'kwabena@example.com' };
const sompa = { id: 'bs', email: 'sompa@example.com' };
const base = { organization: 'First Love', denomination: 'First Love Church', country: 'Ghana', city: 'Accra' };
const refs = [
  { id: 'B1', role: 'bishop', name: 'Kwabena Mensah', ...base },
  { id: 'B2', role: 'bishop', name: 'Paul Sompa', ...base },
  { id: 'B3', role: 'bishop', name: 'John Lowered', ...base },
  { id: 'P1', role: 'pastor', name: 'Ama Owusu', bishop: 'Paul Sompa', ...base },
  { id: 'P2', role: 'pastor', name: 'Kofi Boateng', bishop: 'Paul Sompa', ...base },
  { id: 'P3', role: 'pastor', name: 'Yaw Darko', bishop: 'John Lowered', ...base },
  { id: 'P4', role: 'pastor', name: 'Esi Appiah', bishop: 'John Lowered', ...base },
];
const profile = (first, last, id, extra = {}) => ({ role: 'bishop', name: `${first} ${last}`, firstName: first, lastName: last, ...base, gender: 'male', dob: '1970-02-01', church: 'Grace', yearAppointed: '2010', yearOrdained: '2014', yearConsecrated: '2020', photoConfirmed: true, photo: `${id}/p.jpg`, consentedAt: '2026-09-29T08:00:00.000Z', phone: '+233201234567', referenceId: id, ...extra });
const start = () => {
  let s = applyAction(emptyState(), kwabena, 'submit', { ...profile('Kwabena', 'Mensah', 'B1'), email: kwabena.email }, undefined, refs);
  s = applyAction(s, sompa, 'submit', { ...profile('Paul', 'Sompa', 'B2'), email: sompa.email }, undefined, refs);
  for (const p of s.profiles) p.bishopApproved = true;
  return s;
};

test('the office cannot bring a bishop down while he still has pastors, then moves them (all or each)', () => {
  let s = start();
  assert.deepEqual(pastorsUnderBishop(s, refs, 'B3').map((p) => p.id), ['P4', 'P3']);
  assert.throws(() => applyAction(s, office, 'editReference', { referenceId: 'B3', fields: { role: 'pastor', title: 'Rev.' } }, undefined, refs), /Move his 2 pastors/);
  assert.throws(() => applyAction(s, office, 'deleteReference', { referenceId: 'B3' }, undefined, refs), /Move his 2 pastors/);
  s = applyAction(s, office, 'movePastors', { moves: [{ id: 'P3', to: 'B1' }, { id: 'P4', to: 'B2' }] }, undefined, refs);
  const now = pastorsWithBishops(s, refs);
  assert.equal(now.find((p) => p.id === 'P3').bishopName, 'Kwabena Mensah');
  assert.equal(now.find((p) => p.id === 'P4').bishopName, 'Paul Sompa');
  assert.equal(pastorsUnderBishop(s, refs, 'B3').length, 0);
  s = applyAction(s, office, 'editReference', { referenceId: 'B3', fields: { role: 'pastor', title: 'Rev.' } }, undefined, refs);
  assert.equal(s.audit.find((a) => a.action === 'movePastors').detail.moved.length, 2);
});

test('a registered pastor moves with their registration and their bishop\'s list', () => {
  let s = start();
  const pastor = { id: 'pp1', email: 'ama@example.com' };
  s = applyAction(s, pastor, 'submit', { ...profile('Ama', 'Owusu', 'P1'), role: 'pastor', title: 'Pastor', email: pastor.email, bishopId: 'B2', bishopName: 'Paul Sompa' }, undefined, refs);
  s.registrations.find((r) => r.userId === 'pp1').payment = 'verified';
  s = applyAction(s, sompa, 'claim', { userId: 'pp1' }, undefined, refs);
  assert.equal(s.registrations.find((r) => r.userId === 'pp1').status, 'confirmed');
  s = applyAction(s, office, 'movePastors', { moves: [{ id: 'P1', to: 'B1' }] }, undefined, refs);
  const r = s.registrations.find((x) => x.userId === 'pp1');
  assert.equal(r.status, 'confirmed', 'still confirmed after the move');
  assert.equal(r.data.bishopId, 'B1');
  const row = s.rosters.find((x) => x.pastorId === 'pp1' && x.status === 'active');
  assert.equal(row.bishopId, 'bk', 'now on Bishop Kwabena\'s list');
});

test('Bishop Kwabena asks for Bishop Sompa\'s pastors; Sompa approves one and declines one', () => {
  let s = start();
  s = applyAction(s, kwabena, 'requestPastors', { ids: ['P1', 'P2'] }, () => `t${Math.random()}`, refs);
  assert.equal(s.transfers.length, 2);
  assert.equal(todoFor(visibleState(s, sompa, refs), sompa).transfersToAnswer.length, 2, 'in Sompa\'s To do');
  assert.equal(todoFor(s, office).transfersDue.length, 0, 'not the office\'s yet');
  assert.equal(visibleState(s, { id: 'x', email: 'x@example.com' }, refs).transfers.length, 0, 'no one else sees them');
  assert.throws(() => applyAction(s, kwabena, 'answerTransfer', { ids: [s.transfers[0].id], approve: true }, undefined, refs), /Only the pastor's bishop/);
  const [a, b] = s.transfers;
  s = applyAction(s, sompa, 'answerTransfer', { ids: [a.id], approve: true }, undefined, refs);
  s = applyAction(s, sompa, 'answerTransfer', { ids: [b.id], approve: false }, undefined, refs);
  const now = pastorsWithBishops(s, refs);
  assert.equal(now.find((p) => p.id === a.personId).bishopName, 'Kwabena Mensah');
  assert.equal(now.find((p) => p.id === b.personId).bishopName, 'Paul Sompa');
  assert.deepEqual(s.transfers.map((t) => t.status), ['approved', 'declined']);
  assert.throws(() => applyAction(s, kwabena, 'requestPastors', { ids: [a.personId] }, undefined, refs), /already under you/);
});

test('after a week without an answer the request goes to the office, who may decide', () => {
  let s = start();
  s = applyAction(s, kwabena, 'requestPastors', { ids: ['P2'] }, () => 't1', refs);
  const t = s.transfers[0];
  assert.equal(transferDue(t, new Date(Date.parse(t.at) + (TRANSFER_DAYS - 1) * 86400000)), false);
  assert.equal(transferDue(t, new Date(Date.parse(t.at) + TRANSFER_DAYS * 86400000)), true);
  t.at = new Date(Date.now() - TRANSFER_DAYS * 86400000 - 1000).toISOString();
  assert.equal(todoFor(s, office).transfersDue.length, 1);
  s = applyAction(s, office, 'answerTransfer', { ids: ['t1'], approve: true }, undefined, refs);
  assert.equal(s.transfers[0].decidedAs, 'office');
  assert.equal(pastorsWithBishops(s, refs).find((p) => p.id === 'P2').bishopName, 'Kwabena Mensah');
});

test('a request is outdated if the pastor was moved meanwhile, and the asker may withdraw', () => {
  let s = start();
  s = applyAction(s, kwabena, 'requestPastors', { ids: ['P1', 'P2'] }, (() => { let n = 0; return () => `t${++n}`; })(), refs);
  s = applyAction(s, kwabena, 'cancelTransfer', { ids: ['t2'] }, undefined, refs);
  assert.equal(s.transfers[1].status, 'withdrawn');
  s = applyAction(s, office, 'movePastors', { moves: [{ id: 'P1', to: 'B3' }] }, undefined, refs);
  assert.equal(s.transfers[0].status, 'closed', 'the office move closes the request');
});

test('a bishop removed or brought down leaves the Order pages, even a card placed by hand without a record link', async () => {
  const { patchBishop, liveRoll } = await import('../../src/registration/live-patch.mjs');
  const office = { id: 'o', email: 'o@x.com', office: true };
  let s = applyAction(emptyState(), office, 'movePastors', { moves: [{ id: 'P3', to: 'B1' }, { id: 'P4', to: 'B1' }] }, undefined, refs);
  s = applyAction(s, office, 'deleteReference', { referenceId: 'B3' }, undefined, refs);
  const live = liveRoll(refs, s);
  assert.equal(patchBishop({ rosterId: 'B3', name: 'John Lowered' }, live), null);
  assert.equal(patchBishop({ name: 'John Lowered' }, live), null, 'by name');
  assert.ok(patchBishop({ name: 'Kwabena Mensah' }, live), 'others stay');
  assert.ok(patchBishop({ name: 'Someone Not On Our Records' }, live), 'a card with no record stays as placed');
});

test('a bishop the office added in Admin and later removed leaves the Order pages too', async () => {
  const { patchBishop, liveRoll } = await import('../../src/registration/live-patch.mjs');
  const { publicOverlay } = await import('../../src/registration/model.mjs');
  const office = { id: 'o', email: 'o@x.com', office: true };
  let s = applyAction(emptyState(), office, 'addReference', { fields: { name: 'Stanley Osei-Bonsu', role: 'bishop' } }, () => 'stanley', refs);
  const id = s.extraReferences[0].id;
  assert.ok(patchBishop({ name: 'Stanley Osei-Bonsu', rosterId: id }, liveRoll(refs, publicOverlay(s, refs))));
  s = applyAction(s, office, 'deleteReference', { referenceId: id }, undefined, refs);
  assert.equal(patchBishop({ name: 'Stanley Osei-Bonsu', rosterId: id }, liveRoll(refs, publicOverlay(s, refs))), null);
});

test('7 Dec exception: only pastors due on 8 December move to the same time on 9 December, once', async () => {
  const { syncRoll, claimDeadline, CLAIM_DAYS: days } = await import('../../src/registration/model.mjs');
  const pastor = (userId, submittedAt, extra = {}) => ({ userId, year: 2027, status: 'unclaimed', submittedAt, claimReminderAt: '2026-12-05T10:00:00Z', oneWeekNoticeAt: '2026-12-02T20:55:00Z', data: { role: 'pastor', name: userId }, ...extra });
  // As on the live site: every earlier one-time fix has already run.
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, refs, 'x').officeFixes.filter((id) => id !== 'eighth-to-ninth-2026-12-07');
  let s = { ...emptyState(), officeFixes: done, registrations: [
    pastor('a', '2026-12-01T09:15:00Z'), pastor('b', '2026-12-01T23:59:00Z'),
    pastor('c', '2026-12-02T08:00:00Z'), pastor('d', '2026-12-06T08:00:00Z'),
    pastor('e', '2026-12-01T09:15:00Z', { status: 'confirmed' }),
  ] };
  s = syncRoll(s, refs, 'x');
  const due = Object.fromEntries(s.registrations.map((r) => [r.userId, claimDeadline(r)]));
  assert.equal(days, 7);
  assert.equal(due.a, '2026-12-09T09:15:00.000Z');
  assert.equal(due.b, '2026-12-09T23:59:00.000Z');
  assert.equal(due.c, '2026-12-09T08:00:00.000Z', 'already due on the 9th: unchanged');
  assert.equal(due.d, '2026-12-13T08:00:00.000Z', 'other days unchanged');
  assert.equal(s.registrations.find((r) => r.userId === 'e').claimWaitFrom, undefined, 'confirmed pastors untouched');
  assert.equal(s.registrations.find((r) => r.userId === 'a').claimReminderAt, '2026-12-05T10:00:00Z', 'no new reminder');
  assert.ok(s.officeFixes.includes('eighth-to-ninth-2026-12-07'));
  const again = syncRoll(s, refs, 'x');
  assert.equal(claimDeadline((again || s).registrations.find((r) => r.userId === 'a')), '2026-12-09T09:15:00.000Z', 'never a second day');
});

test('12 Dec: the five brought back move from Bishop Kenneth Kissi Bamfo to Bishop Emmanuel Tetteh, still waiting for him to confirm them', async () => {
  const { syncRoll, claimDeadline } = await import('../../src/registration/model.mjs');
  const more = [...refs, { id: 'B55', role: 'bishop', name: 'Emmanuel Tetteh', ...base }, { id: 'B106', role: 'bishop', name: 'Kenneth Kissi Bamfo', ...base }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((id) => id !== 'five-to-tetteh-2026-12-12');
  const waiting = (userId) => ({ userId, year: 2027, status: 'unclaimed', holdMatch: true, payment: 'verified', submittedAt: '2026-12-01T10:00:00Z', claimWaitFrom: '2026-12-12T10:05:00Z', data: { role: 'pastor', name: userId, bishopId: 'B106', bishopName: 'Kenneth Kissi Bamfo' } });
  let s = { ...emptyState(), officeFixes: done, registrations: [waiting('93675bf9-59ce-4deb-b4ee-f26696e35f17'), waiting('44e795f1-52b9-4389-872c-f914b794bbf2'), waiting('someone-else')] };
  s = syncRoll(s, more, 'x');
  const by = Object.fromEntries(s.registrations.map((r) => [r.userId, r]));
  for (const id of ['93675bf9-59ce-4deb-b4ee-f26696e35f17', '44e795f1-52b9-4389-872c-f914b794bbf2']) {
    assert.equal(by[id].data.bishopId, 'B55'); assert.equal(by[id].data.bishopName, 'Emmanuel Tetteh');
    assert.equal(by[id].status, 'unclaimed', 'he confirms them'); assert.equal(by[id].payment, 'verified');
    assert.equal(claimDeadline(by[id]), '2026-12-19T10:05:00.000Z', 'the week they were given is unchanged');
  }
  assert.equal(by['someone-else'].data.bishopId, 'B106', 'no one else moves');
  assert.ok(s.officeFixes.includes('five-to-tetteh-2026-12-12'));
});
test('13 Dec: every pastor registered under Episcopal Sister Adelaide Heward-Mills moves to Bishop Glen Kwame Opoku, still confirmed', async () => {
  const { syncRoll } = await import('../../src/registration/model.mjs');
  const more = [...refs, { id: 'B74', role: 'bishop', name: 'Glen Kwame Opoku', ...base }, { id: 'B4', role: 'bishop', name: 'Adelaide Heward-Mills', ...base }, { id: 'B55', role: 'bishop', name: 'Emmanuel Tetteh', ...base }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((id) => id !== 'adelaide-to-glen-2026-12-13');
  const reg = (userId, bishopId, status) => ({ userId, year: 2027, status, payment: 'verified', submittedAt: '2026-12-01T10:00:00Z', data: { role: 'pastor', name: userId, bishopId, bishopName: 'Adelaide Heward-Mills' } });
  let s = { ...emptyState(), officeFixes: done, profiles: [{ id: 'adel', role: 'bishop', referenceId: 'B4', bishopApproved: true }],
    registrations: [reg('a', 'B4', 'confirmed'), reg('b', 'adel', 'confirmed'), { ...reg('c', 'B55', 'confirmed'), data: { role: 'pastor', name: 'c', bishopId: 'B55' } }] };
  s = syncRoll(s, more, 'x');
  const by = Object.fromEntries(s.registrations.map((r) => [r.userId, r]));
  for (const id of ['a', 'b']) {
    assert.equal(by[id].data.bishopId, 'B74'); assert.equal(by[id].data.bishopName, 'Glen Kwame Opoku');
    assert.equal(by[id].status, 'confirmed', 'no need to confirm again'); assert.equal(by[id].payment, 'verified');
  }
  assert.equal(by.c.data.bishopId, 'B55', 'no one else moves');
  assert.ok(s.officeFixes.includes('adelaide-to-glen-2026-12-13'));
});
test('14 Dec: Kevin Ataa Nii Sowah Mensah\'s sign-up moves off Kevin Mensah\'s record onto his own, still confirmed', async () => {
  const { syncRoll, directoryPeople } = await import('../../src/registration/model.mjs');
  const more = [...refs, { id: 'B74', role: 'bishop', name: 'Glen Kwame Opoku', ...base }, { id: 'B90', role: 'bishop', name: 'Phillippa-Marka Coker', ...base },
    { id: 'P2584', role: 'pastor', name: 'Kevin Mensah', bishop: 'Phillippa-Marka Coker', image: 'k1.webp', ...base },
    { id: 'P2585', role: 'pastor', name: 'Kevin Ataa Nii Sowah Mensah', bishop: 'Glen Kwame Opoku', image: 'k2.webp', ...base }];
  const id = '4409e786-75bd-458c-b1d9-d1e477757aeb';
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((f) => f !== 'kevin-sowah-mensah-2026-12-14');
  let s = { ...emptyState(), year: 2027, officeFixes: done, profiles: [{ id, role: 'pastor', name: 'Kevin Mensah', referenceId: 'P2584' }],
    overrides: { P2584: { photo: `${id}/portrait/own.webp`, bishop: 'Glen Kwame Opoku', branch: 'Love First', city: 'Accra', email: 'k@example.com' } },
    rosters: [{ id: 'r1', bishopId: 'glen', year: 2027, status: 'active', pastorId: id, referenceId: 'P2584', name: 'Kevin Mensah' }],
    registrations: [{ userId: id, year: 2027, status: 'confirmed', payment: 'verified', submittedAt: '2026-12-01T10:00:00Z', data: { role: 'pastor', name: 'Kevin Mensah', firstName: 'Kevin', lastName: 'Mensah', referenceId: 'P2584', bishopId: 'B74', church: 'Love First', city: 'Accra', email: 'k@example.com', photo: `${id}/portrait/own.webp` } }] };
  s = syncRoll(s, more, 'x');
  const r = s.registrations[0];
  assert.equal(r.data.referenceId, 'P2585'); assert.equal(r.data.name, 'Kevin Ataa Nii Sowah Mensah'); assert.equal(r.data.firstName, 'Kevin Ataa Nii Sowah');
  assert.equal(r.status, 'confirmed'); assert.equal(r.payment, 'verified');
  assert.equal(s.profiles[0].referenceId, 'P2585'); assert.equal(s.rosters[0].referenceId, 'P2585');
  assert.deepEqual(s.overrides.P2584, {}, 'Kevin Mensah\'s record is back to our list');
  const rows = directoryPeople(s, more);
  assert.equal(rows.find((p) => p.id === 'P2584').bishop, 'Phillippa-Marka Coker');
  assert.equal(rows.find((p) => p.id === 'P2584').registration, null, 'not claimed');
  assert.equal(rows.find((p) => p.id === 'P2585').registration.userId, id);
  assert.equal(rows.find((p) => p.id === 'P2585').updated, true, 'Kevin Ataa Nii Sowah Mensah is the confirmed one');
  assert.equal(rows.find((p) => p.id === 'P2584').updated, false);
});
test('14 Dec: Rev. Eddie Adiamah\'s sign-up moves off Edward Adama Armah\'s record onto his own, with its details; Edward is UD', async () => {
  const { syncRoll, directoryPeople } = await import('../../src/registration/model.mjs');
  const ud = { organization: 'United Denominations', denomination: 'Qodesh City Church', country: 'Ghana', city: 'Accra' };
  const more = [...refs, { id: 'B74', role: 'bishop', name: 'Glen Kwame Opoku', ...ud },
    { id: 'P1078', role: 'pastor', name: 'Eddie Adiamah', title: 'Rev.', branch: 'Qodesh', yearAppointed: '2005', yearOrdained: '2012', gender: 'male', bishop: 'Glen Kwame Opoku', image: 'eddie.webp', ...ud },
    { id: 'P1109', role: 'pastor', name: 'Edward Adama Armah', title: 'Pastor', branch: 'Tesano', yearAppointed: '2025', gender: 'female', bishop: 'Glen Kwame Opoku', image: 'edward.webp', ...ud }];
  const eddie = 'c697ea45-593b-49f9-a6e3-dd80b988e671', edward = 'd72a1b0e-afea-4758-b7d6-41caa04f5b10';
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((f) => f !== 'eddie-adiamah-2026-12-14');
  const reg = (userId, extra = {}) => ({ userId, year: 2027, status: 'confirmed', payment: 'verified', submittedAt: '2026-12-01T10:00:00Z', ...extra,
    data: { role: 'pastor', name: 'Edward Adama Armah', firstName: 'Edward Adama', lastName: 'Armah', title: 'Pastor', referenceId: 'P1109', bishopId: 'B74', organization: 'First Love', denomination: 'Qodesh City Church', church: 'Tesano', yearAppointed: '2025', gender: 'male', email: `${userId.slice(0, 4)}@example.com` } });
  let s = { ...emptyState(), year: 2027, officeFixes: done,
    profiles: [{ id: eddie, role: 'pastor', referenceId: 'P1109' }, { id: edward, role: 'pastor', referenceId: 'P1109' }],
    overrides: { P1109: { organization: 'First Love', gender: 'male', branch: 'Tesano' } },
    registrations: [reg(eddie), reg(edward, { autoPhoto: 'd72a/portrait/edited.png', autoPhotoSource: 'asset:edward.webp', autoPhotoGroup: 'pastor-male-firstlove' })] };
  s = syncRoll(s, more, 'x');
  const by = Object.fromEntries(s.registrations.map((r) => [r.userId, r]));
  assert.equal(by[eddie].data.referenceId, 'P1078'); assert.equal(by[eddie].data.name, 'Eddie Adiamah'); assert.equal(by[eddie].data.title, 'Rev.');
  assert.equal(by[eddie].data.yearOrdained, '2012'); assert.equal(by[eddie].data.organization, 'United Denominations'); assert.equal(by[eddie].data.church, 'Qodesh');
  assert.equal(by[eddie].data.email, 'c697@example.com', 'his own contact details stay');
  assert.equal(by[eddie].status, 'confirmed'); assert.equal(by[eddie].payment, 'verified');
  assert.equal(by[edward].data.referenceId, 'P1109'); assert.equal(by[edward].data.organization, 'United Denominations');
  assert.equal(by[edward].autoPhoto, '', 'the First Love edit is done again in the UD uniform');
  const rows = directoryPeople(s, more);
  assert.equal(rows.find((p) => p.id === 'P1078').registration.userId, eddie);
  assert.equal(rows.find((p) => p.id === 'P1078').updated, true);
  assert.equal(rows.find((p) => p.id === 'P1109').registration.userId, edward);
  assert.equal(rows.find((p) => p.id === 'P1109').organization, 'United Denominations');
  assert.equal(rows.find((p) => p.id === 'P1109').gender, 'male');
});
test('14 Dec: Qodesh is UD: First Love no longer lists it, and every Qodesh sign-up and record says UD', async () => {
  const { syncRoll } = await import('../../src/registration/model.mjs');
  const ud = { organization: 'United Denominations', denomination: 'Qodesh City Church', country: 'Ghana', city: 'Accra' };
  const more = [...refs, { id: 'Q1', role: 'pastor', name: 'Ama Qodesh', bishop: 'Glen', ...ud }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((f) => f !== 'qodesh-to-ud-2026-12-14');
  const fl = { organization: 'First Love', denomination: 'Qodesh City Church', role: 'pastor', name: 'x' };
  let s = { ...emptyState(), year: 2027, officeFixes: done,
    catalog: { organizations: ['First Love', 'United Denominations'], denominations: { 'First Love': ['First Love Church', 'Qodesh City Church', 'Qodesh Family Church'], 'United Denominations': ['Qodesh City Church'] }, groups: {} },
    audit: [{ action: 'setCatalog', actor: 'office' }],
    profiles: [{ id: 'c', role: 'pastor', referenceId: 'Q1' }],
    overrides: { Q1: { organization: 'First Love' } },
    registrations: [{ userId: 'a', year: 2027, status: 'confirmed', data: { ...fl } }, { userId: 'b', year: 2027, status: 'confirmed', data: { ...fl, denomination: 'First Love Church' } },
      { userId: 'c', year: 2027, status: 'confirmed', submittedAt: '2026-12-01T10:00:00Z', data: { ...fl, name: 'Ama Qodesh', referenceId: 'Q1' } }] };
  s = syncRoll(s, more, 'x');
  assert.ok(!s.catalog.denominations['First Love'].some((d) => /qodesh/i.test(d)));
  assert.ok(s.catalog.denominations['First Love'].includes('First Love Church'));
  assert.notEqual(s.overrides.Q1?.organization, 'First Love'); assert.equal(s.registrations[2].data.organization, 'United Denominations');
  assert.equal(s.registrations[0].data.organization, 'United Denominations');
  assert.equal(s.registrations[1].data.organization, 'First Love', 'other First Love churches stay');
  assert.ok(!syncRoll(s, more, 'y')?.catalog.denominations['First Love'].some((d) => /qodesh/i.test(d)), 'and stays off');
});
test('16 Dec: Kevin Mensah\'s record loses Bishop Glen and Sowah\'s photo, even when the office set them', async () => {
  const { syncRoll, directoryPeople } = await import('../../src/registration/model.mjs');
  const more = [...refs, { id: 'B74', role: 'bishop', name: 'Glen Kwame Opoku', ...base }, { id: 'B90', role: 'bishop', name: 'Phillippa-Marka Coker', ...base },
    { id: 'P2584', role: 'pastor', name: 'Kevin Mensah', bishop: 'Phillippa-Marka Coker', image: 'k1.webp', ...base }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((f) => f !== 'kevin-mensah-record-2026-12-16');
  let s = { ...emptyState(), year: 2027, officeFixes: done,
    overrides: { P2584: { photo: 'u1/portrait/sowah.webp', deleted: false, bishop: 'Glen Kwame Opoku', branch: 'Luton South', _officeFields: ['bishop', 'photo', 'branch'] } } };
  s = syncRoll(s, more, 'x');
  assert.deepEqual(s.overrides.P2584, { deleted: false, branch: 'Luton South', _officeFields: ['branch'] });
  const p = directoryPeople(s, more).find((x) => x.id === 'P2584');
  assert.equal(p.bishop, 'Phillippa-Marka Coker'); assert.equal(p.image, 'k1.webp'); assert.ok(!p.photo);
  assert.equal(syncRoll(s, more, 'x'), null, 'runs once; nothing more to change');
});
test('19 Dec: Bishop Isaac Koranteng and his pastors get Ghana where their records had no country, and only there', async () => {
  const { syncRoll } = await import('../../src/registration/model.mjs');
  const more = [...refs, { id: 'B219', role: 'bishop', name: 'Isaac Koranteng', ...base, country: '' }, { id: 'P3224', role: 'pastor', name: 'A Pastor', bishop: 'Isaac Koranteng', ...base, country: '' }, { id: 'P4666', role: 'pastor', name: 'B Pastor', bishop: 'Isaac Koranteng', ...base, country: 'Togo' }];
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, more, 'x').officeFixes.filter((f) => f !== 'koranteng-ghana-2026-12-19');
  let s = { ...emptyState(), year: 2027, officeFixes: done };
  s = syncRoll(s, more, 'x');
  assert.deepEqual(s.overrides.B219, { country: 'Ghana' }); assert.deepEqual(s.overrides.P3224, { country: 'Ghana' });
  assert.equal(s.overrides.P4666, undefined, 'a country already given stays');
});
