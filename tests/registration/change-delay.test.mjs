import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, applyAction, applyDueChanges, publicRoll, changePending, setChangeDelay, CHANGE_DELAY_MS as DEFAULT_DELAY } from '../../src/registration/model.mjs';
// Office, 22 Nov: changes now go live at once (no delay). The older 30-minute
// behaviour is still tested here with the delay switched back on.
const CHANGE_DELAY_MS = 30 * 60 * 1000;

// Office, 19 Nov: a member's saved change goes public 30 minutes later.
const bishop = { id: 'b1', email: 'bishop@example.com' };
const office = { id: 'o1', email: 'office@example.com', office: true };
const profile = (extra = {}) => ({ role: 'bishop', name: 'Ama Bishop', firstName: 'Ama', lastName: 'Bishop', organization: 'First Love', denomination: 'First Love Church', country: 'Ghana', city: 'Accra', gender: 'male', dob: '1990-02-01', church: "Grace", yearAppointed: "2010", yearOrdained: "2014", yearConsecrated: "2020", photoConfirmed: true, photo: 'b1/p.jpg', consentedAt: '2026-09-29T08:00:00.000Z', email: bishop.email, phone: '+233201234567', ...extra });
const refs = [{ id: 'B1', role: 'bishop', name: 'Ama Bishop', organization: 'First Love', denomination: 'First Love Church', city: 'Accra', country: 'Ghana' }];

test('with a delay switched on, a saved change waits before the public pages and the record show it', () => {
  setChangeDelay(CHANGE_DELAY_MS);
  let s = applyAction(emptyState(), bishop, 'submit', { ...profile(), referenceId: 'B1' }, undefined, refs);
  // Office, 21 Nov: a new registration that is confirmed (here a listed bishop,
  // approved at once) goes live straight away, without the 30 minutes.
  assert.equal(s.registrations[0].status, 'confirmed');
  assert.ok(!changePending(s.registrations[0]), 'a confirmed new registration is live at once');
  assert.equal(s.overrides.B1.city, 'Accra');
  s.registrations[0].status = 'confirmed'; s.registrations[0].payment = 'verified';
  assert.equal(publicRoll(s, refs)[0].city, 'Accra');
  s = applyAction(s, bishop, 'update', { city: 'Kumasi', photoConfirmed: true }, undefined, refs);
  assert.equal(s.registrations[0].data.city, 'Kumasi', 'the member sees their change at once');
  assert.equal(publicRoll(s, refs)[0].city, 'Accra', 'the public still sees the old city');
  assert.equal(s.overrides.B1.city, 'Accra', 'the record still has the old city');
  s = applyAction(s, bishop, 'update', { city: 'Tema', photoConfirmed: true }, undefined, refs);
  assert.equal(publicRoll(s, refs)[0].city, 'Accra', 'a second edit inside the 30 minutes still keeps the old one public');
  assert.equal(applyDueChanges(s, Date.now() + 1000), 0, 'not due yet');
  assert.equal(applyDueChanges(s, Date.now() + CHANGE_DELAY_MS + 1000), 1);
  assert.equal(s.overrides.B1.city, 'Tema');
  assert.equal(publicRoll(s, refs)[0].city, 'Tema');
  assert.ok(!changePending(s.registrations[0]));
  setChangeDelay(DEFAULT_DELAY);
});

test('a new confirmed registration is live at once; later updates follow 5 minutes after saving (22 Nov)', async () => {
  const { CHANGE_DELAY_MS: delay } = await import('../../src/registration/model.mjs');
  assert.equal(delay, 5 * 60 * 1000);
  let s = applyAction(emptyState(), bishop, 'submit', { ...profile(), referenceId: 'B1' }, undefined, refs);
  s.registrations[0].payment = 'verified';
  assert.equal(publicRoll(s, refs)[0].city, 'Accra', 'confirmed at once: live at once');
  s = applyAction(s, bishop, 'update', { city: 'Kumasi', photoConfirmed: true }, undefined, refs);
  assert.equal(publicRoll(s, refs)[0].city, 'Accra', 'an update waits');
  assert.equal(applyDueChanges(s, Date.now() + 4 * 60000), 0, 'not after 4 minutes');
  assert.equal(applyDueChanges(s, Date.now() + 5 * 60000 + 1000), 1, 'after 5 minutes');
  assert.equal(publicRoll(s, refs)[0].city, 'Kumasi');
  assert.equal(s.overrides.B1.city, 'Kumasi', 'and the record follows');
});

test('a bishop adds a denomination with its logo; once live it is on the list, in its group, and has a church page', async () => {
  const { catalogOf } = await import('../../src/registration/model.mjs');
  const { liveChurchFrom, churchPathOf } = await import('../../src/registration/denomination-sites.mjs');
  const extra = { organization: 'United Denominations', denomination: 'Grace City Church Accra', newDenomination: 'Grace City Church Accra', newDenominationGroup: 'UD Ghana', newDenominationLogo: 'b1/logo/x.webp' };
  let s = applyAction(emptyState(), bishop, 'submit', profile(extra), undefined, refs);
  assert.equal(s.registrations[0].data.newDenomination, 'Grace City Church Accra');
  assert.ok(!catalogOf(s).denominations['United Denominations'].includes('Grace City Church Accra'), 'not on the list before the 30 minutes');
  applyDueChanges(s, Date.now() + CHANGE_DELAY_MS + 1000);
  // Office, 22 Nov: nothing reaches the public pages until the bishop is confirmed.
  assert.ok(!catalogOf(s).denominations['United Denominations'].includes('Grace City Church Accra'), 'not before the office confirms the bishop');
  s = applyAction(s, office, 'approveBishop', { userId: bishop.id }, undefined, refs);
  const cat = catalogOf(s);
  assert.ok(cat.denominations['United Denominations'].includes('Grace City Church Accra'), 'pastors can now choose it');
  assert.ok(cat.groups['UD Ghana'].denominations.includes('Grace City Church Accra'));
  assert.equal(cat.logos['Grace City Church Accra'], 'b1/logo/x.webp');
  const page = liveChurchFrom(cat, churchPathOf('Grace City Church Accra'));
  assert.equal(page.name, 'Grace City Church Accra');
  assert.match(page.logo, /media\/blob\?path=b1%2Flogo%2Fx\.webp/);
  // An existing name (any capitals) is used as it is, not added twice.
  const t = applyAction(emptyState(), bishop, 'submit', profile({ organization: 'United Denominations', denomination: 'tell them church', newDenomination: 'tell them church' }), undefined, refs);
  assert.equal(t.registrations[0].data.denomination, 'Tell Them Church');
  assert.equal(t.registrations[0].data.newDenomination, '');
  // Pastors cannot add one.
  // A new denomination says which group it is under (when its organization has groups).
  assert.throws(() => applyAction(emptyState(), bishop, 'submit', profile({ organization: 'United Denominations', denomination: 'Brand New Church', newDenomination: 'Brand New Church' }), undefined, refs), /which group/);
  assert.throws(() => applyAction(emptyState(), { id: 'p9', email: 'p@example.com' }, 'submit', { ...profile({ organization: 'United Denominations', denomination: 'Brand New Church', newDenomination: 'Brand New Church' }), role: 'pastor', name: 'Pat Pastor', firstName: 'Pat', lastName: 'Pastor', email: 'p@example.com', bishopId: 'B1' }, undefined, refs), /Select a denomination/);
});

// Office, 19 Nov: the registration deadline hides everyone not in good standing
// from the public pages (records kept), closes registration, and can be lifted.
test('the registration deadline shows only those in good standing, and can be lifted', async () => {
  const m = await import('../../src/registration/model.mjs');
  const people = [{ id: 'B1', role: 'bishop', name: 'Ann Bishop' }, { id: 'B2', role: 'bishop', name: 'Ben Bishop' }];
  const office = { id: 'o', email: 'office@example.com', office: true };
  let s = m.emptyState();
  assert.deepEqual(m.publicOverlay(s, people).hidden, []);
  s = m.applyAction(s, office, 'applyDeadline', { kept: 0, removed: 2 }, undefined, people);
  assert.equal(s.deadline.applied, true);
  assert.equal(m.signupOf(s).closed, true);
  assert.deepEqual(m.publicOverlay(s, people).hidden.sort(), ['B1', 'B2']);
  s = m.applyAction(s, office, 'liftDeadline', { reopen: false }, undefined, people);
  // Office, 11 Dec: put back brings back only those in good standing (here, nobody).
  assert.deepEqual(m.publicOverlay(s, people).hidden.sort(), ['B1', 'B2']);
  assert.equal(m.signupOf(s).closed, true);
  s = m.applyAction(s, office, 'applyDeadline', {}, undefined, people);
  s = m.applyAction(s, office, 'liftDeadline', { reopen: true }, undefined, people);
  assert.equal(m.signupOf(s).closed, false);
  assert.equal(s.deadline.applied, false);
  assert.throws(() => m.applyAction(s, { id: 'x', email: 'x@example.com' }, 'applyDeadline', {}, undefined, people));
  // The date the office sets is shown publicly and kept through apply and reopen.
  s = m.applyAction(s, office, 'setDeadlineDate', { date: '2027-01-31' }, undefined, people);
  assert.equal(m.publicOverlay(s, people).deadline.date, '2027-01-31');
  s = m.applyAction(s, office, 'applyDeadline', {}, undefined, people);
  assert.equal(s.deadline.date, '2027-01-31');
  assert.throws(() => m.applyAction(s, office, 'setDeadlineDate', { date: 'soon' }, undefined, people), /Choose a date/);
});

test('a new pastor waits until their bishop confirms them, then is live at once (21 Nov)', async () => {
  const { publicRoll: roll } = await import('../../src/registration/model.mjs');
  let s = applyAction(emptyState(), bishop, 'submit', { ...profile(), referenceId: 'B1' }, undefined, refs);
  s.registrations[0].payment = 'verified';
  const pastor = { id: 'np1', email: 'np@example.com' };
  s = applyAction(s, pastor, 'submit', { ...profile(), role: 'pastor', firstName: 'New', lastName: 'Pastor', name: 'New Pastor', email: 'np@example.com', title: 'Pastor', bishopId: 'B1', bishopName: 'Ama Bishop', referenceId: undefined }, undefined, refs);
  const r = s.registrations.find(x => x.userId === 'np1');
  assert.ok(r, 'the pastor registered');
  assert.equal(r.status, 'unclaimed', 'waits for the bishop');
  {
    assert.equal(publicRoll(s, refs).some(x => x.name === 'New Pastor'), false, 'waiting for the bishop: not public');
    r.payment = 'verified';
    s = applyAction(s, bishop, 'claim', { userId: 'np1' }, undefined, refs);
  }
  const after = s.registrations.find(x => x.userId === 'np1');
  assert.equal(after.status, 'confirmed');
  assert.ok(!changePending(after), 'confirmed: live at once, no 30 minutes');
});

test('a member linked to a listed record changes nothing public until confirmed (22 Nov)', () => {
  const people = [...refs, { id: 'P5', role: 'pastor', name: 'Prince Test', organization: 'First Love', denomination: 'First Love Church', city: 'Kumasi', country: 'Ghana', bishop: 'Ama Bishop' }];
  let s = applyAction(emptyState(), bishop, 'submit', { ...profile(), referenceId: 'B1' }, undefined, people);
  const pastor = { id: 'pp5', email: 'prince@example.com' };
  s = applyAction(s, pastor, 'submit', { ...profile(), role: 'pastor', firstName: 'Prince', lastName: 'Test', name: 'Prince Test', title: 'Pastor', email: pastor.email, city: 'Tema', bishopId: 'B1', referenceId: 'P5' }, undefined, people);
  assert.equal(s.registrations.find(r => r.userId === 'pp5').status, 'unclaimed');
  applyDueChanges(s, Date.now() + CHANGE_DELAY_MS + 1000);
  assert.notEqual(s.overrides?.P5?.city, 'Tema', 'unconfirmed: the record keeps its city');
  s = applyAction(s, bishop, 'claim', { userId: 'pp5' }, undefined, people);
  assert.equal(s.overrides.P5.city, 'Tema', 'confirmed: the record follows at once');
});
