import test from 'node:test';
import assert from 'node:assert/strict';
import { orderEntries, pastorEntries } from '../../src/registration/public-entries.mjs';
// Office, 22 Nov: the Order of Pastors lists each church's bishops, head first, then its pastors.
test('Order of Pastors: head, then bishops, then pastors; the register keeps pastors only', () => {
  const people = [
    { id: 'p1', role: 'pastor', title: 'Pastor', name: 'Aaron Able', denomination: 'First Love Church', bishop: 'Ben Zed' },
    { id: 'b1', role: 'bishop', title: 'Bishop', name: 'Ben Zed', denomination: 'First Love Church' },
    { id: 'b2', role: 'bishop', title: 'Bishop', name: 'Joshua Heward-Mills', denomination: 'First Love Church' },
    { id: 'b3', role: 'bishop', title: 'Bishop', name: 'Jeffrey Kwame Ocran', denomination: 'Fruitiferos Internationale' },
    { id: 'p2', role: 'pastor', title: 'Pastor', name: 'Ann Bee', denomination: 'Fruitferos Internacional Guinea Bissau' },
  ];
  const order = orderEntries(people);
  assert.deepEqual(order.filter(p => p.denomination === 'First Love Church').map(p => p.rosterId), ['b2', 'b1', 'p1']);
  // a bishop whose own church has no box joins the church the office lists them as leading
  assert.equal(order.find(p => p.rosterId === 'b3').denomination, 'Fruitferos Internacional Guinea Bissau');
  assert.deepEqual(pastorEntries(people).map(p => p.rosterId).sort(), ['p1', 'p2']);
});
test('church pages list the head bishop first', async () => {
  const { ministerSections } = await import('../../src/registration/denomination-sites.mjs');
  const people = [{ role: 'bishop', name: 'Aaron Able' }, { role: 'bishop', name: 'Frank Tawiah-Amissah' }, { role: 'bishop', name: 'Ben Brown' }];
  assert.deepEqual(ministerSections(people).bishops.map(p => p.name), ['Frank Tawiah-Amissah', 'Aaron Able', 'Ben Brown']);
});
test('22 Nov: a confirmed sign-up replaces the record\'s details; our photo stays, also after a move (3 Dec)', async () => {
  const { applyAction, applyDueChanges, emptyState, overlayReferences, shownPhoto, validateProfile } = await import('../../src/registration/model.mjs');
  const actor = { id: 'u1', email: 'a@example.com' };
  const refs = [{ id: 'B1', role: 'bishop', name: 'Ama Bishop', organization: 'First Love', denomination: 'First Love Church', city: 'Tema', branch: 'Old Branch', image: 'assets/portraits/B1.webp' }];
  const form = { role: 'bishop', firstName: 'Ama', lastName: 'Bishop', gender: 'female', email: actor.email, phone: '+233201234567', dob: '1970-01-01', organization: 'First Love', denomination: 'First Love Church',
    country: 'Ghana', city: 'Accra', church: 'New Branch', yearAppointed: '2001', yearOrdained: '2005', yearConsecrated: '2019', photo: 'u1/portrait/a.webp', photoConfirmed: true, consentedAt: '2026-11-22T00:00:00Z', referenceId: 'B1' };
  assert.throws(() => validateProfile({ ...form, yearConsecrated: '' }, actor.email), /consecrated/);
  assert.throws(() => validateProfile({ ...form, church: '' }, actor.email), /branch/);
  let s = { ...emptyState(), overrides: { B1: { city: 'Kumasi', _officeFields: ['city'] } } };
  s = applyAction(s, actor, 'submit', form, undefined, refs);
  s.registrations[0].status = 'confirmed';
  s = applyAction(s, actor, 'update', { city: 'Accra', church: 'New Branch', yearAppointed: '2001', yearOrdained: '2005', yearConsecrated: '2019', photoConfirmed: true }, undefined, refs);
  const rec = () => overlayReferences(refs, s).find((p) => p.id === 'B1');
  assert.equal(rec().city, 'Accra', 'their sign-up wins over an earlier office correction');
  assert.equal(rec().branch, 'New Branch');
  assert.equal(rec().yearConsecrated, '2019');
  assert.equal(rec().image, 'assets/portraits/B1.webp', 'same role and church: our portrait stays');
  assert.equal(shownPhoto(s.registrations[0], rec()).image, 'assets/portraits/B1.webp');
  // moved to another church (3 Dec): our portrait stays; the photo service fixes the uniform
  s.catalog = { organizations: ['First Love'], denominations: { 'First Love': ['First Love Church', 'Go Church'] } };
  s = applyAction(s, actor, 'update', { denomination: 'Go Church', photoConfirmed: true }, undefined, refs);
  applyDueChanges(s, Date.now() + 10 * 60 * 1000); // updates go live 5 minutes after saving
  assert.equal(rec().denomination, 'Go Church');
  assert.equal(rec().image, 'assets/portraits/B1.webp', 'moved: our portrait stays');
  assert.deepEqual(shownPhoto(s.registrations[0], rec()), { photo: '', image: 'assets/portraits/B1.webp' }, 'never their own upload');
});
test('22 Nov: a sign-up with one clear match on our list is linked to it; two candidates wait for the office', async () => {
  const { clearMatch } = await import('../../src/server/auto-photo.mjs');
  const joshua = { id: 'S7f891fda', role: 'pastor', name: 'Joshua Korsi Gbafa', bishop: 'Nely Nina Masuku', organization: 'FLOW' };
  const r = { data: { role: 'pastor', name: 'Joshua Gbafa', bishopName: 'Nina Masuku', organization: 'FLOW' } };
  assert.equal(clearMatch([joshua], r), null, '14 Dec: a close name (a missing middle name) is for the office to confirm');
  assert.equal(clearMatch([joshua], { data: { ...r.data, name: 'Joshua Korsi Gbafa' } })?.id, 'S7f891fda', 'clearly the same name is linked');
  assert.equal(clearMatch([joshua, { ...joshua, id: 'X2' }], { data: { ...r.data, name: 'Joshua Korsi Gbafa' } }), null, 'two candidates: the office decides');
  assert.equal(clearMatch([{ ...joshua, bishop: 'Someone Else' }], { data: { ...r.data, name: 'Joshua Korsi Gbafa' } }), null, 'another bishop: not linked');
  const bishop = { id: 'B9', role: 'bishop', name: 'Kodwo K Orleans-Lindsay' };
  assert.equal(clearMatch([bishop], { data: { role: 'bishop', name: 'Kodwo Orleans-Lindsay' } })?.id, 'B9');
});
test('22 Nov: an Archbishop in good standing confirms new bishops; a bishop on our records is confirmed on signing up', async () => {
  const { applyAction, emptyState, visibleState, todoFor, isArchbishop } = await import('../../src/registration/model.mjs');
  const refs = [{ id: 'B86', role: 'bishop', name: 'Jacob Etrue Godwyll', title: 'Archbishop', organization: 'First Love', denomination: 'First Love Church' }];
  const form = (who, extra = {}) => ({ role: 'bishop', firstName: who.split(' ')[0], lastName: who.split(' ').slice(1).join(' '), gender: 'male', phone: '+233201234567', dob: '1970-01-01', organization: 'First Love', denomination: 'First Love Church',
    country: 'Ghana', city: 'Accra', church: 'Accra', yearAppointed: '2001', yearOrdained: '2005', yearConsecrated: '2019', photo: 'p.webp', photoConfirmed: true, consentedAt: '2026-11-22T00:00:00Z', ...extra });
  const arch = { id: 'a1', email: 'arch@example.com' }, nb = { id: 'n1', email: 'new@example.com' }, office = { id: 'o', office: true, email: 'o@example.com' };
  let s = { ...emptyState(), overrides: { B86: { title: 'Archbishop' } } };
  s = applyAction(s, arch, 'submit', { ...form('Jacob Etrue Godwyll'), email: arch.email, referenceId: 'B86' }, undefined, refs);
  assert.equal(s.profiles.find((p) => p.id === 'a1').bishopApproved, true, 'on our records: confirmed on signing up');
  s = applyAction(s, nb, 'submit', { ...form('Brand New'), email: nb.email }, undefined, refs);
  assert.equal(s.registrations.find((r) => r.userId === 'n1').status, 'pending', 'a new bishop waits');
  // Not yet in good standing (payment not confirmed): no power to confirm.
  assert.equal(isArchbishop(s, 'a1'), false);
  assert.throws(() => applyAction(s, arch, 'approveBishop', { userId: 'n1' }, undefined, refs));
  s.registrations.find((r) => r.userId === 'a1').payment = 'verified';
  assert.equal(isArchbishop(s, 'a1'), true);
  const seen = visibleState(s, arch, refs);
  assert.equal(todoFor(seen, arch).bishopsToApprove.length, 1, 'the Archbishop sees the new bishop to confirm');
  assert.equal(seen.registrations.find((r) => r.userId === 'n1').data.phone, undefined, 'without their private details');
  s = applyAction(s, arch, 'approveBishop', { userId: 'n1' }, undefined, refs);
  assert.equal(s.profiles.find((p) => p.id === 'n1').bishopApproved, true);
  // An ordinary bishop cannot.
  const other = { id: 'b2', email: 'b2@example.com' };
  s = applyAction(s, other, 'submit', { ...form('Another New'), email: other.email }, undefined, refs);
  assert.throws(() => applyAction(s, nb, 'approveBishop', { userId: 'b2' }, undefined, refs));
  // The office still can.
  s = applyAction(s, office, 'approveBishop', { userId: 'b2' }, undefined, refs);
  assert.equal(s.profiles.find((p) => p.id === 'b2').bishopApproved, true);
});
test('24 Nov: blocked people are refused at sign-up; close names are held for the office', async () => {
  const { applyAction, emptyState, blockMatch, inGoodStanding, todoFor, visibleState } = await import('../../src/registration/model.mjs');
  const office = { id: 'o', office: true, email: 'o@example.com' };
  let s = applyAction(emptyState(), office, 'setBlocked', { blocked: [{ name: 'Kwame Example', email: 'kwame@example.com', phone: '+233 24 000 0000' }] });
  assert.ok(blockMatch(s, { name: 'Example Kwame' }).block, 'same name in any order');
  assert.ok(blockMatch(s, { name: 'Someone Else', email: 'KWAME@example.com' }).block, 'same email');
  assert.ok(blockMatch(s, { name: 'Someone Else', phone: '024 000 0000' }).block, 'same number');
  assert.ok(blockMatch(s, { name: 'Kwame Exampel' }).hold, 'a close name is held');
  assert.deepEqual(blockMatch(s, { name: 'Ama Owusu' }), {});
  const form = (first, last, email) => ({ role: 'pastor', firstName: first, lastName: last, gender: 'male', email, phone: '+233201234567', dob: '1980-01-01', organization: 'First Love', denomination: 'First Love Church', country: 'Ghana', city: 'Accra', church: 'Accra', yearAppointed: '2010', photo: 'p.webp', photoConfirmed: true, bishopId: 'B1' });
  assert.throws(() => applyAction(s, { id: 'u1', email: 'x@example.com' }, 'save', form('Kwame', 'Example', 'x@example.com')), /BLOCKED/);
  s = applyAction(s, { id: 'u2', email: 'y@example.com' }, 'save', form('Kwame', 'Exampel', 'y@example.com'));
  const r = s.registrations.find((x) => x.userId === 'u2');
  assert.ok(r.blockHold, 'held');
  assert.equal(inGoodStanding({ ...r, status: 'confirmed', payment: 'verified' }), false, 'held: not on the pages');
  assert.equal(todoFor(s, office).heldPeople.length, 0, 'a draft is not on the to-do yet');
  assert.deepEqual(visibleState(s, { id: 'u2', email: 'y@example.com' }, []).blocked, [], 'the list is the office\'s alone');
  r.status = 'unclaimed';
  assert.equal(todoFor(s, office).heldPeople.length, 1);
  s = applyAction(s, office, 'allowHeld', { userId: 'u2' });
  assert.equal(s.registrations.find((x) => x.userId === 'u2').blockHold, '');
});
test('27 Nov: on their account members change their details, organization and church included (and their name, 19 Dec)', async () => {
  const { applyAction, emptyState } = await import('../../src/registration/model.mjs');
  const me = { id: 'm1', email: 'ama@example.com' };
  const form = { role: 'pastor', title: 'Pastor', firstName: 'Ama', lastName: 'Mensah', gender: 'female', email: me.email, phone: '+233244000000', dob: '1985-03-14', organization: 'United Denominations', denomination: 'Castle City Church', country: 'Ghana', city: 'Accra', church: 'Accra', yearAppointed: '2015', photo: 'm1/p.webp', photoConfirmed: true, consentedAt: '2026-11-27T00:00:00Z', bishopId: 'B1' };
  let s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, []);
  s = applyAction(s, me, 'update', { organization: 'First Love', denomination: 'First Love Church', city: 'Kumasi', church: 'Kumasi Branch', gender: 'female', dob: '1984-01-02', firstName: 'Someone', lastName: 'Else', photoConfirmed: true }, undefined, []);
  const d = s.registrations[0].data;
  assert.deepEqual([d.organization, d.denomination, d.city, d.church, d.dob], ['First Love', 'First Love Church', 'Kumasi', 'Kumasi Branch', '1984-01-02']);
  assert.equal(d.name, 'Someone Else', 'Office, 19 Dec: members change their own name too');
});
test('27 Nov: a bishop who moves church, country and organization is moved on every page, in Admin and the API', async () => {
  const { applyAction, applyDueChanges, emptyState, overlayReferences, directoryPeople } = await import('../../src/registration/model.mjs');
  const { orderEntries, pastorGroups } = await import('../../src/registration/public-entries.mjs');
  const { listedAndNewPeople } = await import('../../src/server/managed-people.mjs');
  const refs = [{ id: 'B7', role: 'bishop', name: 'Kofi Mensah', title: 'Bishop', gender: 'male', organization: 'United Denominations', denomination: 'Castle City Church', group: 'UD Ghana', country: 'Ghana', city: 'Elmina', image: 'assets/portraits/B7.webp' }];
  const me = { id: 'b7', email: 'kofi@example.com' };
  const form = { role: 'bishop', firstName: 'Kofi', lastName: 'Mensah', gender: 'male', email: me.email, phone: '+233244000000', dob: '1975-03-14', organization: 'United Denominations', denomination: 'Castle City Church', country: 'Ghana', city: 'Elmina', church: 'Elmina', yearAppointed: '2001', yearOrdained: '2006', yearConsecrated: '2018', photo: 'b7/p.webp', photoConfirmed: true, consentedAt: '2026-11-27T00:00:00Z', referenceId: 'B7' };
  let s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  assert.equal(s.registrations[0].status, 'confirmed', 'on our records: confirmed');
  s = applyAction(s, me, 'update', { organization: 'First Love', denomination: 'First Love Church', country: 'Zambia', city: 'Lusaka', church: 'Lusaka Central', photoConfirmed: true }, undefined, refs);
  applyDueChanges(s, Date.now() + 10 * 60000);
  const rec = overlayReferences(refs, s).find((p) => p.id === 'B7');
  assert.deepEqual([rec.organization, rec.denomination, rec.country, rec.city, rec.branch], ['First Love', 'First Love Church', 'Zambia', 'Lusaka', 'Lusaka Central'], 'the record (public pages) follows');
  assert.ok(pastorGroups(orderEntries(overlayReferences(refs, s)), ['#000']).find((g) => g.denomination === 'First Love Church').people.some((p) => p.rosterId === 'B7'), "Order of Pastors: in the new church's box");
  const admin = directoryPeople(s, refs).find((p) => p.id === 'B7');
  assert.deepEqual([admin.denomination, admin.country], ['First Love Church', 'Zambia'], 'Admin');
  const api = listedAndNewPeople(s, refs).find((p) => p.id === 'B7');
  assert.deepEqual([api.denomination, api.country], ['First Love Church', 'Zambia'], 'API');
});
test('29 Nov: a Reverend whose sign-up gives no title stays Rev., and the photo edit uses the Reverend uniform', async () => {
  const { applyAction, emptyState, syncRoll, shownPhoto } = await import('../../src/registration/model.mjs');
  const { needsAutoPhoto } = await import('../../src/server/auto-photo.mjs');
  const refs = [{ id: 'P1', role: 'pastor', title: 'Rev.', name: 'Noah Example', gender: 'male', organization: 'United Denominations', denomination: 'Castle City Church', bishop: 'Kofi Mensah', image: 'assets/portraits/P1.webp' }];
  const me = { id: 'n1', email: 'noah@example.com' };
  const form = { role: 'pastor', title: '', firstName: 'Noah', lastName: 'Example', gender: 'male', email: me.email, phone: '+233244000000', dob: '1985-03-14', organization: 'United Denominations', denomination: 'Castle City Church', country: 'Ghana', city: 'Accra', church: 'Accra', yearAppointed: '2019', yearOrdained: '2025', photo: 'n1/p.webp', photoConfirmed: true, consentedAt: '2026-11-29T00:00:00Z', bishopId: 'B1', referenceId: 'P1' };
  let s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  assert.equal(s.registrations[0].data.title, 'Rev.', 'the record\'s title is kept');
  // One already edited in the pastor's suit before this fix: the edit comes off and our portrait shows again.
  const r = s.registrations[0];
  Object.assign(r, { status: 'confirmed', data: { ...r.data, title: '' }, autoPhoto: 'n1/edited.webp', autoPhotoGroup: 'pastor-male-ud', autoPhotoSource: 'asset:assets/portraits/P1.webp' });
  const fixed = syncRoll(s, refs, 'record-titles-test');
  const after = fixed.registrations[0];
  assert.equal(after.data.title, 'Rev.');
  assert.equal(after.autoPhoto, '');
  assert.deepEqual(shownPhoto(after, refs[0]), { photo: '', image: 'assets/portraits/P1.webp' });
  // The photo is looked at again, in the Reverend's uniform.
  assert.equal(needsAutoPhoto({ ...after, data: { ...after.data, title: '' } }, new Map(refs.map((p) => [p.id, p]))), true);
});
test('29 Nov: people the office deleted or hid are left out of public data and the built pages; only their id remains', async () => {
  const { publicOverlay, visibleState, officeRemoved, emptyState } = await import('../../src/registration/model.mjs');
  const { readFile } = await import('node:fs/promises');
  const { publicPeople } = await import('../../scripts/lib/public-people.mjs');
  const state = { ...emptyState(), hidden: ['H1'], overrides: { D1: { deleted: true, name: 'Gone Person', city: 'Accra' }, K1: { city: 'Tema' } }, extraReferences: [{ id: 'D1', name: 'Gone Person' }, { id: 'X1', name: 'Kept Person' }] };
  assert.deepEqual([...officeRemoved(state)].sort(), ['D1', 'H1']);
  for (const view of [publicOverlay(state, []), visibleState(state, { id: 'm', email: 'm@example.com', office: false }, [], [])]) {
    assert.deepEqual(view.overrides.D1, { deleted: true }, 'only the id, no name');
    assert.equal(view.overrides.K1.city, 'Tema');
    assert.deepEqual(view.extraReferences.map((p) => p.id), ['X1']);
    assert.ok(!JSON.stringify(view).includes('Gone Person'));
  }
  assert.equal(visibleState(state, { id: 'o', email: 'o@example.com', office: true }, [], []).overrides.D1.name, 'Gone Person', 'the office still sees everything');
  // The pages are built from the records without the saved list.
  const removed = JSON.parse(await readFile('data/removed-from-public.json', 'utf8'));
  const all = JSON.parse(await readFile('src/registration/reference-people.json', 'utf8'));
  const built = JSON.parse(await readFile('src/registration/public-people.json', 'utf8'));
  assert.ok(removed.length > 0);
  assert.deepEqual(built.map((p) => p.id), publicPeople(all, removed).map((p) => p.id), 'public-people.json is up to date (npm run build makes it)');
  assert.ok(!built.some((p) => removed.includes(p.id)));
});
test('29 Nov: the Order of Bishops groups (UD Ghana Central and the rest) are in every group filter', async () => {
  const { withOrderGroups, inGroup, groupNames } = await import('../../src/registration/order-choices.mjs');
  const structure = { groups: [{ organisations: [{ directoryGroups: [
    { slug: 'ud-ghana-central', name: 'UD Ghana Central', people: [{ rosterId: 'B1' }] },
    { slug: 'ud-ghana-west', name: 'UD Ghana West', people: [{ rosterId: 'B2' }] },
  ] }] }] };
  const list = [
    { id: 'B1', role: 'bishop', name: 'Kofi Mensah', group: 'UD Ghana' },
    { id: 'B2', role: 'bishop', name: 'Ama Owusu', group: 'UD Ghana' },
    { id: 'u:9', referenceId: 'B3', role: 'bishop', name: 'New Bishop', group: 'UD Ghana' },
    { id: 'P1', role: 'pastor', name: 'Yaw Pastor', bishop: 'Kofi Mensah', group: 'UD Ghana' },
  ];
  // B3 chose West himself; B2 moved to Central by his own choice.
  const out = withOrderGroups(list, structure, { B3: [{ slug: 'ud-ghana-west' }], B2: [{ slug: 'ud-ghana-central' }] });
  assert.deepEqual(groupNames(out), ['UD Ghana', 'UD Ghana Central', 'UD Ghana West']);
  assert.deepEqual(out.filter((p) => inGroup(p, 'UD Ghana Central')).map((p) => p.id), ['B1', 'B2', 'P1'], 'a pastor follows their bishop');
  assert.deepEqual(out.filter((p) => inGroup(p, 'UD Ghana West')).map((p) => p.id), ['u:9']);
  assert.equal(out.filter((p) => inGroup(p, 'UD Ghana')).length, 4, 'the record group still works');
});
test('29 Nov: a pastor is "claimed" only once their bishop confirmed them, not while waiting', async () => {
  const { applyAction, emptyState, directoryPeople } = await import('../../src/registration/model.mjs');
  const refs = [{ id: 'P9', role: 'pastor', title: 'Rev.', name: 'Franklin Example', gender: 'male', organization: 'United Denominations', denomination: 'Castle City Church', bishop: 'Kofi Mensah' }];
  const me = { id: 'f9', email: 'franklin@example.com' };
  const form = { role: 'pastor', title: 'Rev.', firstName: 'Franklin', lastName: 'Example', gender: 'male', email: me.email, phone: '+233244000000', dob: '1970-03-14', organization: 'United Denominations', denomination: 'Castle City Church', country: 'Ghana', city: 'Accra', church: 'Tesano', yearAppointed: '2005', yearOrdained: '2012', photo: 'f9/p.webp', photoConfirmed: true, consentedAt: '2026-11-29T00:00:00Z', bishopId: 'B1', bishopFirstName: 'Kofi', bishopLastName: 'Mensah', referenceId: 'P9' };
  const s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  assert.equal(s.registrations[0].status, 'unclaimed');
  assert.equal(directoryPeople(s, refs).find((p) => p.id === 'P9').updated, false, 'waiting: not claimed');
  s.registrations[0].status = 'confirmed';
  assert.equal(directoryPeople(s, refs).find((p) => p.id === 'P9').updated, true, 'confirmed: claimed');
});
test('30 Nov: someone on our list twice is counted once in Admin, and the duplicate record retires into theirs', async () => {
  const { applyAction, emptyState, directoryPeople, syncRoll } = await import('../../src/registration/model.mjs');
  const refs = [
    { id: 'PB21', role: 'pastor', title: 'Rev.', name: 'Daniel Acheampong', gender: 'male', organization: 'United Denominations', denomination: 'Rose of Sharon', bishop: 'Phillippa-Marka Coker' },
    { id: 'Sd52fd988', role: 'pastor', title: 'Rev.', name: 'Daniel Acheampong', gender: 'male', organization: 'United Denominations', denomination: 'The Glorious Mega Church', bishop: 'Jude Orraca-Tetteh' },
  ];
  const me = { id: 'd1', email: 'daniel@example.com' };
  const form = { role: 'pastor', title: 'Rev.', firstName: 'Daniel', lastName: 'Acheampong', gender: 'male', email: me.email, phone: '+233244000000', dob: '1975-03-14', organization: 'United Denominations', denomination: 'The Glorious Mega Church', country: 'Ghana', city: 'Accra', church: 'Emmanuel Cathedral', yearAppointed: '2013', yearOrdained: '2020', photo: 'd1/p.webp', photoConfirmed: true, consentedAt: '2026-11-30T00:00:00Z', bishopId: 'B102', referenceId: 'PB21' };
  let s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  s.registrations[0].status = 'confirmed';
  // Bishop Jude's list names the other record of him.
  s.rosters = [{ id: 'row1', bishopId: 'b102', year: s.year, name: 'Daniel Acheampong', status: 'active', pastorId: 'd1', referenceId: 'Sd52fd988' }];
  const registered = directoryPeople(s, refs).filter((p) => p.registration?.status === 'confirmed');
  assert.deepEqual(registered.map((p) => p.id), ['PB21'], 'one card, not two');
  const fixed = syncRoll({ ...s, officeFixes: [] }, refs, 'daniel-test');
  assert.ok(fixed.hidden.includes('Sd52fd988'));
  assert.equal(fixed.rosters[0].referenceId, 'PB21', "the bishop's list now names the record kept");
});
test('2 Dec: someone who changed their name is still found: same phone or email, same birthday and one name, or same first name or surname under the same bishop for a face check', async () => {
  const { likelyRecords, faceCandidates, emptyState } = await import('../../src/registration/model.mjs');
  const refs = [
    { id: 'R1', role: 'pastor', name: 'Offeibea Adwoa Ketemefi', gender: 'female', organization: 'United Denominations', denomination: 'Jesus Is The Rock Church', bishop: 'John Ato Dickson', image: 'assets/portraits/R1.webp', phone: '+233 24 111 2222', email: 'offeibea@example.com', dobKeys: ['5-3-90'] },
    { id: 'R2', role: 'pastor', name: 'Kwame Mensah', gender: 'male', organization: 'United Denominations', denomination: 'Jesus Is The Rock Church', bishop: 'John Ato Dickson', image: 'assets/portraits/R2.webp' },
    { id: 'R3', role: 'pastor', name: 'Offeibea Owusu', gender: 'female', organization: 'United Denominations', denomination: 'Castle City Church', bishop: 'Someone Else', image: 'assets/portraits/R3.webp' },
  ];
  const s = emptyState();
  const signup = (data) => ({ userId: 'n1', status: 'unclaimed', data: { role: 'pastor', organization: 'United Denominations', denomination: 'Jesus Is The Rock Church', bishopName: 'John Ato Dickson', gender: 'female', ...data } });
  // Name changed: nothing alike by name, but the same phone or email.
  assert.deepEqual(likelyRecords(s, refs, signup({ name: 'Offeibea Adwoa Agyei', phone: '0241112222' })).map((p) => p.id), ['R1']);
  assert.deepEqual(likelyRecords(s, refs, signup({ name: 'Adwoa Agyei', email: 'Offeibea@example.com' })).map((p) => p.id), ['R1']);
  // Same birthday and the same first name.
  assert.deepEqual(likelyRecords(s, refs, signup({ name: 'Offeibea Agyei', dob: '1990-03-05' })).map((p) => p.id), ['R1']);
  // No contact details: the same first name under the same bishop is compared by face; another bishop's Offeibea and a man are not.
  assert.deepEqual(faceCandidates(s, refs, signup({ name: 'Offeibea Adwoa Agyei' })).map((p) => p.id), ['R1']);
  // A record someone else already signed up on is not offered.
  const taken = { ...s, registrations: [{ userId: 'other', data: { referenceId: 'R1' } }] };
  assert.deepEqual(faceCandidates(taken, refs, signup({ name: 'Offeibea Adwoa Agyei' })), []);
});
test('2 Dec: both names changed: every record under the same bishop (same gender, not taken) is searched by face', async () => {
  const { sameBishopRecords, emptyState } = await import('../../src/registration/model.mjs');
  const refs = [
    { id: 'A', role: 'pastor', name: 'Abena Mensah', gender: 'female', bishop: 'John Ato Dickson', image: 'a.webp' },
    { id: 'B', role: 'pastor', name: 'Kofi Boateng', gender: 'male', bishop: 'John Ato Dickson', image: 'b.webp' },
    { id: 'C', role: 'pastor', name: 'Ama Owusu', gender: 'female', bishop: 'Someone Else', image: 'c.webp' },
    { id: 'D', role: 'pastor', name: 'Akua Asante', gender: 'female', bishop: 'John Ato Dickson', image: 'd.webp' },
  ];
  const s = { ...emptyState(), registrations: [{ userId: 'x', data: { referenceId: 'D' } }] };
  const r = { userId: 'n', status: 'unclaimed', data: { name: 'Grace Kumi', role: 'pastor', gender: 'female', bishopName: 'John Ato Dickson' } };
  assert.deepEqual(sameBishopRecords(s, refs, r).map((p) => p.id), ['A'], 'same bishop and gender; D is already signed up');
});
test('2 Dec: the five name changes the office confirmed join their records', async () => {
  const { applyAction, emptyState, syncRoll, overlayReferences } = await import('../../src/registration/model.mjs');
  const refs = [{ id: 'P3343', role: 'pastor', title: 'Pastor', name: 'Offeibea Adwoa Ketemefi', gender: 'female', organization: 'United Denominations', denomination: 'Jesus Is The Rock Church', bishop: 'John Ato Dickson', image: 'assets/portraits/P3343.webp' }];
  const me = { id: '0c301cb2-c7c6-4f38-be71-56075593ea59', email: 'offeibea@example.com' };
  const form = { role: 'pastor', title: 'Pastor', firstName: 'Offeibea Adwoa', lastName: 'Agyei', gender: 'female', email: me.email, phone: '+233244000000', dob: '1985-03-14', organization: 'United Denominations', denomination: 'Jesus Is The Rock Church', country: 'Ghana', city: 'Accra', church: 'Accra', yearAppointed: '2015', photo: 'x/p.webp', photoConfirmed: true, consentedAt: '2026-12-01T00:00:00Z', bishopId: 'B9' };
  let s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  s.registrations[0].status = 'confirmed';
  const next = syncRoll({ ...s, officeFixes: [] }, refs, 'name-change-test');
  assert.equal(next.registrations[0].data.referenceId, 'P3343');
  assert.equal(overlayReferences(refs, next)[0].name, 'Offeibea Adwoa Agyei', 'the record now carries her new name');
});
test('2 Dec: a receipt is confirmed at once when its amount and date agree and the transaction number is new; otherwise the office sees why', async () => {
  const { applyAction, emptyState, inGoodStanding } = await import('../../src/registration/model.mjs');
  const refs = [{ id: 'B7', role: 'bishop', name: 'Kofi Mensah', title: 'Bishop', gender: 'male', organization: 'United Denominations', denomination: 'Castle City Church', image: 'assets/portraits/B7.webp' }];
  const form = (email) => ({ role: 'bishop', firstName: 'Kofi', lastName: 'Mensah', gender: 'male', email, phone: '+233244000000', dob: '1975-03-14', organization: 'United Denominations', denomination: 'Castle City Church', country: 'Ghana', city: 'Elmina', church: 'Elmina', yearAppointed: '2001', yearOrdained: '2006', yearConsecrated: '2018', photo: 'b7/p.webp', photoConfirmed: true, consentedAt: '2026-12-02T00:00:00Z', referenceId: 'B7' });
  const me = { id: 'b7', email: 'kofi@example.com' };
  let s = applyAction({ ...emptyState(), fees: { bishop: 100, pastor: 50 } }, me, 'submit', form(me.email), undefined, refs);
  const today = new Date().toISOString().slice(0, 10);
  const receipt = (amount) => `Transfer successful\nRecipient gets GHS ${amount}\nKURIAKE CASTLE LBG\nTransaction ID 98765432101\nDate ${today}`;
  const pay = (state, actor, text, id, hash) => applyAction(state, actor, 'payment', { proof: 'b7/r.webp', transactionId: id, method: 'app', nonrefundable: true, receiptCheck: { verdict: 'receipt', reason: '' }, receiptText: text, rates: { GHS: 12 }, proofHash: hash }, undefined, refs);
  const ok = pay(s, me, receipt('1,200.00'), '98765432101', 'h1');
  const r = ok.registrations[0];
  assert.equal(r.payment, 'verified', 'confirmed at once');
  assert.ok(r.paymentAutoVerified);
  assert.ok(inGoodStanding(r), 'a bishop on our records is in good standing straight away');
  const low = pay(s, me, receipt('300.00'), '98765432101', 'h1').registrations[0];
  assert.equal(low.payment, 'pending', 'the wrong amount waits for the office');
  assert.match(low.receiptProblems.join(' '), /amount/);
  const short = pay(s, me, receipt('1,200.00'), 'AB12', 'h1').registrations[0];
  assert.match(short.receiptProblems.join(' '), /too short/);
  // The same receipt image sent by someone else.
  const other = { id: 'b8', email: 'ama@example.com' };
  let two = applyAction(ok, other, 'submit', { ...form(other.email), firstName: 'Ama', referenceId: '' }, undefined, refs);
  two = pay(two, other, receipt('1,200.00'), '11111111111', 'h1');
  assert.match(two.registrations.find((x) => x.userId === 'b8').receiptProblems.join(' '), /same receipt/);
});
test('2 Dec: the rate from the day they registered counts', async () => {
  const { checkReceipt } = await import('../../src/registration/receipt-auto.mjs');
  const today = new Date().toISOString().slice(0, 10);
  const text = `Recipient gets GHS 1,100.00\nDate ${today}`;
  // At today's rate (13) 1,100 cedis is short of $100; at the registration-day rate (11) it is right.
  assert.equal(checkReceipt({ text, transactionId: '12345678', usd: 100, rates: { GHS: 13 }, startedAt: new Date().toISOString() }).ok, false);
  assert.equal(checkReceipt({ text, transactionId: '12345678', usd: 100, rates: { GHS: 13 }, ratesThen: { GHS: 11 }, startedAt: new Date().toISOString() }).ok, true);
});
test('2 Dec: members are told when their church and bishop are in different groups, their country differs, or their church is not on the list', async () => {
  const { memberWarnings } = await import('../../src/registration/model.mjs');
  const catalog = { organizations: ['United Denominations'], denominations: { 'United Denominations': ['Rose of Sharon', 'The Glorious Mega Church'] }, groups: { 'UD Europe': { organization: 'United Denominations', denominations: ['Rose of Sharon'] }, 'UD Ghana': { organization: 'United Denominations', denominations: ['The Glorious Mega Church'] } } };
  const jude = { name: 'Jude Orraca-Tetteh', denomination: 'The Glorious Mega Church', organization: 'United Denominations', country: 'Ghana' };
  const me = { role: 'pastor', organization: 'United Denominations', denomination: 'Rose of Sharon', country: 'United Kingdom' };
  const w = memberWarnings(catalog, me, jude);
  assert.equal(w.length, 2);
  assert.match(w[0], /Rose of Sharon, is in UD Europe, but Jude Orraca-Tetteh is in UD Ghana/);
  assert.match(w[1], /You are in United Kingdom, but Jude Orraca-Tetteh is in Ghana/);
  assert.deepEqual(memberWarnings(catalog, { ...me, denomination: 'The Glorious Mega Church', country: 'Ghana' }, jude), [], 'all fits: nothing to say');
  assert.match(memberWarnings(catalog, { ...me, denomination: 'Made Up Church' }, null)[0], /not on our list/);
});
test('2 Dec: pastors moved to another bishop by the office stay confirmed under the new bishop', async () => {
  const { emptyState, syncRoll, overlayReferences } = await import('../../src/registration/model.mjs');
  const refs = [
    { id: 'BO21', role: 'bishop', name: 'Sompa Osei', organization: 'United Denominations', denomination: 'The Machaneh Church International' },
    { id: 'B116', role: 'bishop', name: 'Kwabena Asare Asamoa', organization: 'United Denominations', denomination: 'The Machaneh Church International' },
    { id: 'P671', role: 'pastor', name: 'Christian Donkor', organization: 'United Denominations', denomination: 'The Machaneh Church International', bishop: 'Sompa Osei' },
    { id: 'P2321', role: 'pastor', name: 'John Okwesie Arthur', organization: 'United Denominations', denomination: 'Makarios City Church', bishop: 'Sompa Osei' },
  ];
  const yr = emptyState().year;
  const s = { ...emptyState(), officeFixes: [],
    profiles: [{ id: 'kwabena', referenceId: 'B116', role: 'bishop', bishopApproved: true }, { id: 'sompa', referenceId: 'BO21', role: 'bishop', bishopApproved: true }, { id: 'christian', referenceId: 'P671', role: 'pastor' }],
    registrations: [{ userId: 'christian', year: yr, status: 'confirmed', data: { role: 'pastor', referenceId: 'P671', bishopId: 'BO21', bishopFirstName: 'Sompa', bishopLastName: 'Osei' } },
      { userId: 'a199bb27-c067-4d9c-a962-1a5ada92de23', year: yr, status: 'confirmed', data: { role: 'pastor', name: 'Collins Okobeng', bishopId: 'BO21' } }],
    rosters: [{ id: 'row', bishopId: 'sompa', year: yr, status: 'active', pastorId: 'christian', referenceId: 'P671' }] };
  const next = syncRoll(s, refs, 'sompa-test');
  const recs = overlayReferences(refs, next);
  assert.equal(recs.find((p) => p.id === 'P671').bishop, 'Kwabena Asare Asamoa');
  assert.equal(recs.find((p) => p.id === 'P2321').bishop, 'Sompa Osei', 'Makarios pastors stay with Bishop Sompa');
  assert.equal(recs.find((p) => p.id === 'BO21').denomination, 'Makarios City Church');
  assert.equal(next.registrations[0].data.bishopId, 'B116');
  assert.equal(next.registrations[0].status, 'confirmed', 'still confirmed');
  assert.equal(next.registrations[1].data.bishopId, 'B116', 'a new sign-up moves too');
  assert.equal(next.rosters[0].bishopId, 'kwabena', "on Bishop Kwabena's list");
  // Everywhere: Admin, the API, data downloads, the Order of Pastors and church pages, and the filters.
  const { directoryPeople } = await import('../../src/registration/model.mjs');
  const { listedAndNewPeople } = await import('../../src/server/managed-people.mjs');
  const { orderEntries } = await import('../../src/registration/public-entries.mjs');
  const { withOrderGroups, inGroup } = await import('../../src/registration/order-choices.mjs');
  assert.equal(directoryPeople(next, refs).find((p) => p.id === 'P671').bishop, 'Kwabena Asare Asamoa', 'Admin and Data');
  assert.equal(directoryPeople(next, refs).find((p) => p.id === 'BO21').denomination, 'Makarios City Church', 'Admin and Data');
  assert.equal(listedAndNewPeople(next, refs).find((p) => p.id === 'P671').bishop, 'Kwabena Asare Asamoa', 'API');
  assert.equal(orderEntries(overlayReferences(refs, next)).find((p) => p.rosterId === 'BO21').denomination, 'Makarios City Church', 'Order of Pastors box and church pages');
  const structure = { groups: [{ organisations: [{ directoryGroups: [{ slug: 'ud-ghana-central', name: 'UD Ghana Central', people: [{ rosterId: 'B116' }] }] }] }] };
  const filtered = withOrderGroups(directoryPeople(next, refs), structure);
  assert.ok(inGroup(filtered.find((p) => p.id === 'P671'), 'UD Ghana Central'), "the group filter follows the new bishop");
});
test('2 Dec (evening): back to one week; pastors already waiting keep at least three days, never more than their two weeks', async () => {
  const { claimDeadline, syncRoll, emptyState } = await import('../../src/registration/model.mjs');
  const day = 86400000, now = Date.now();
  const mk = (userId, daysAgo) => ({ userId, year: 2027, status: 'unclaimed', submittedAt: new Date(now - daysAgo * day).toISOString(), data: { role: 'pastor' } });
  // As on the live site: every other one-time fix has already run (a later one must not change these dates).
  const done = syncRoll({ ...emptyState(), officeFixes: [] }, [], 'x').officeFixes.filter((id) => id !== 'back-to-one-week-2026-12-02');
  const next = syncRoll({ ...emptyState(), year: 2027, officeFixes: done, registrations: [mk('a', 2), mk('b', 6), mk('c', 12)] }, [], 'back-to-one-week');
  const left = (id) => (Date.parse(claimDeadline(next.registrations.find((r) => r.userId === id))) - now) / day;
  assert.ok(Math.abs(left('a') - 5) < 0.01, '2 days in: one week from signing up (5 days left)');
  assert.ok(Math.abs(left('b') - 3) < 0.01, '6 days in: at least three days from today');
  assert.ok(Math.abs(left('c') - 2) < 0.01, '12 days in: their two-week date (2 days left) is sooner, so it stands');
});
test('3 Dec: the amount at their sign-up rate and the transaction number decide (no date needed); AI-made pictures wait for the office', async () => {
  const { checkReceipt } = await import('../../src/registration/receipt-auto.mjs');
  const base = { transactionId: '0551234567890', usd: 20, startedAt: new Date().toISOString() };
  assert.equal(checkReceipt({ ...base, text: 'Payment received for GHS 240.00 from KURIAKE CASTLE', ratesThen: { GHS: 12 } }).ok, true, 'no date on the receipt is fine');
  assert.equal(checkReceipt({ ...base, text: 'GHS 240.00 Date: 01/01/2020', ratesThen: { GHS: 12 } }).ok, true, 'the date is not used at all');
  assert.match(checkReceipt({ ...base, text: 'GHS 240.00', ratesThen: { GHS: 12 }, aiSigns: 'made with ChatGPT / OpenAI' }).problems.join(' '), /made by an AI tool/, 'a picture labelled as made by AI waits for the office');
  // Today's rate (15) would make 300 cedis right, but they were given 12 at sign-up (240).
  assert.equal(checkReceipt({ ...base, text: 'GHS 300.00', ratesThen: { GHS: 12 }, rates: { GHS: 15 } }).ok, false, "today's rate does not count");
});
test('3 Dec: after a move, by the office or by themselves, the portrait we hold stays', async () => {
  const { applyAction, emptyState, shownPhoto, overlayReferences } = await import('../../src/registration/model.mjs');
  const refs = [{ id: 'BO21', role: 'bishop', name: 'Sompa Osei', title: 'Bishop', gender: 'male', organization: 'United Denominations', denomination: 'The Machaneh Church International', image: 'assets/portraits/BO21.webp' }];
  const me = { id: 'sompa', email: 'sompa@example.com' };
  const form = { role: 'bishop', firstName: 'Sompa', lastName: 'Osei', gender: 'male', email: me.email, phone: '+233244000000', dob: '1975-03-14', organization: 'United Denominations', denomination: 'The Machaneh Church International', country: 'Ghana', city: 'Accra', church: 'La', yearAppointed: '2004', yearOrdained: '2012', yearConsecrated: '2020', photo: 'sompa/p.webp', photoConfirmed: true, consentedAt: '2026-12-01T00:00:00Z', referenceId: 'BO21' };
  const s = applyAction({ ...emptyState(), testEmails: [me.email] }, me, 'submit', form, undefined, refs);
  const office = { id: 'o', office: true, email: 'o@example.com' };
  const byOffice = applyAction(s, office, 'editReference', { referenceId: 'BO21', fields: { denomination: 'Makarios City Church' } }, undefined, refs);
  const ref = (st) => overlayReferences(refs, st).find((p) => p.id === 'BO21');
  assert.deepEqual(shownPhoto(byOffice.registrations[0], ref(byOffice)), { photo: '', image: 'assets/portraits/BO21.webp' }, 'office move: our portrait');
  const self = applyAction(s, me, 'update', { denomination: 'Makarios City Church', photoConfirmed: true }, undefined, refs);
  assert.equal(shownPhoto(self.registrations[0], ref(self)).image, 'assets/portraits/BO21.webp', 'their own move: our portrait too');
});
test('3 Dec: after a move the photo check works on our portrait, in the new uniform', async () => {
  const { needsAutoPhoto } = await import('../../src/server/auto-photo.mjs');
  const refs = new Map([['P1', { id: 'P1', role: 'pastor', title: 'Pastor', image: 'assets/portraits/P1.webp' }]]);
  const r = { status: 'confirmed', recordFor: 'P1', recordRole: 'pastor', recordDenomination: 'Rose of Sharon', autoPhotoSource: 'asset:assets/portraits/P1.webp', autoPhotoGroup: 'pastor-male-ud', autoPhotoOk: true,
    data: { referenceId: 'P1', role: 'pastor', title: 'Rev.', gender: 'male', organization: 'United Denominations', denomination: 'Makarios City Church', photo: 'u/p.webp' } };
  assert.equal(needsAutoPhoto(r, refs), true, 'the new uniform (Rev.) means our portrait is looked at again, not their upload');
});
test("3 Dec: an automatic edit of someone's own upload never replaces our portrait; an edit of our portrait (new uniform) does", async () => {
  const { shownPhoto } = await import('../../src/registration/model.mjs');
  const ref = { id: 'P2239', image: 'assets/portraits/P2239.webp' };
  const reg = (source) => ({ autoPhoto: 'u/edited.webp', autoPhotoSource: source, data: { photo: 'u/upload.webp', referenceId: 'P2239' } });
  assert.deepEqual(shownPhoto(reg('u/upload.webp'), ref), { photo: '', image: 'assets/portraits/P2239.webp' }, 'their upload edited: our portrait stays');
  assert.deepEqual(shownPhoto(reg('asset:assets/portraits/P2239.webp'), ref), { photo: 'u/edited.webp', image: '' }, 'our portrait in the new uniform');
  assert.deepEqual(shownPhoto(reg('u/upload.webp'), null), { photo: 'u/edited.webp', image: '' }, 'nobody we have a portrait of: their edited upload');
});

// Office, 3 Dec: Admin shows when each pastor was confirmed, and by whom.
test('Admin directory: each confirmed pastor carries the time they were confirmed', async () => {
  const { emptyState, directoryPeople } = await import('../../src/registration/model.mjs');
  const s = emptyState();
  const refs = [
    { id: 'B1', role: 'bishop', name: 'Glen Opoku', title: 'Bishop' },
    { id: 'P1', role: 'pastor', name: 'Ama Mensah', title: 'Pastor' },
    { id: 'P2', role: 'pastor', name: 'Kofi Boateng', title: 'Pastor' },
    { id: 'P3', role: 'pastor', name: 'Yaw Asante', title: 'Pastor' },
    { id: 'P4', role: 'pastor', name: 'Esi Owusu', title: 'Pastor' },
  ];
  s.profiles.push({ id: 'glen', role: 'bishop', name: 'Glen Opoku', referenceId: 'B1' }, { id: 'old', role: 'bishop', name: 'Sompa Osei' });
  s.rosters.push(
    { id: 'r1', year: s.year, bishopId: 'glen', status: 'active', referenceId: 'P1', confirmedBy: 'glen', confirmedAt: '2026-11-29T10:30:00.000Z' },
    { id: 'r2', year: s.year, bishopId: 'glen', status: 'active', referenceId: 'P2', confirmedBy: 'old', confirmedAt: '2026-11-27T09:00:00.000Z' },
    { id: 'r3', year: s.year, bishopId: 'glen', status: 'active', referenceId: 'P3', confirmedBy: 'system', confirmedAt: '2026-12-01T08:00:00.000Z' },
  );
  const at = (id) => directoryPeople(s, refs).find((p) => p.id === id);
  assert.equal(at('P1').confirmedAt, '2026-11-29T10:30:00.000Z');
  assert.equal(at('P1').confirmedHow, 'by their bishop');
  assert.match(at('P2').confirmedHow, /Sompa Osei .*office move/); // a move keeps the first bishop's time
  assert.equal(at('P3').confirmedHow, 'added by the site');
  assert.equal(at('P4').confirmedAt, null);
  assert.equal(at('B1').confirmedAt, null);
  const { gmtDateTime } = await import('../../src/registration/format.mjs');
  assert.equal(gmtDateTime('2026-11-29T10:30:00.000Z'), '29 Nov 2026 at 10:30 GMT');
});

// Office, 3 Dec: a pastor waiting for their bishop sees no roll and no one else's details.
test('a pastor waiting for their bishop gets no roll and only bishops in the directory', async () => {
  const { emptyState, visibleState, awaitingBishop } = await import('../../src/registration/model.mjs');
  const s = emptyState();
  const refs = [{ id: 'B1', role: 'bishop', name: 'Glen Opoku', title: 'Bishop' }, { id: 'P1', role: 'pastor', name: 'Ama Mensah', title: 'Pastor', email: 'ama@example.com' }];
  s.profiles.push({ id: 'kofi', role: 'pastor', name: 'Kofi Boateng' }, { id: 'esi', role: 'pastor', name: 'Esi Owusu' });
  s.registrations.push(
    { userId: 'kofi', year: s.year, status: 'unclaimed', data: { role: 'pastor', name: 'Kofi Boateng', bishopId: 'B1' } },
    { userId: 'esi', year: s.year, status: 'confirmed', payment: 'verified', data: { role: 'pastor', name: 'Esi Owusu', bishopId: 'B1' } },
  );
  assert.equal(awaitingBishop(s, 'kofi'), true);
  assert.equal(awaitingBishop(s, 'esi'), false);
  const kofi = visibleState(s, { id: 'kofi' }, refs);
  assert.equal(kofi.waitingForBishop, true);
  assert.deepEqual(kofi.roll, []);
  assert.deepEqual(kofi.directory.map((p) => p.id), ['B1']); // can still pick the right bishop
  const esi = visibleState(s, { id: 'esi' }, refs);
  assert.equal(esi.waitingForBishop, false);
  assert.ok(esi.directory.some((p) => p.id === 'P1'));
  assert.equal(visibleState(s, { id: 'o', office: true }, refs).waitingForBishop, false);
});

// Office, 4 Dec: Admin › To do counts the waiting pastors by removal day, earliest first.
test('waiting pastors are counted by the day they are removed, earliest first', async () => {
  const { deadlineGroups, claimDeadline } = await import('../../src/registration/model.mjs');
  const mk = (id, at) => ({ userId: id, year: 2027, status: 'unclaimed', data: { role: 'pastor' }, submittedAt: at });
  const list = [mk('a', '2026-12-03T10:00:00Z'), mk('b', '2026-12-01T09:00:00Z'), mk('c', '2026-12-03T22:00:00Z'), mk('d', '2026-12-01T23:30:00Z')];
  const groups = deadlineGroups(list);
  assert.equal(groups.reduce((n, g) => n + g.count, 0), 4);
  assert.deepEqual(groups.map((g) => g.day), [...groups.map((g) => g.day)].sort());
  for (const r of list) assert.ok(groups.some((g) => g.day === claimDeadline(r).slice(0, 10)));
  assert.deepEqual(deadlineGroups([{ userId: 'x', data: { role: 'pastor' } }]), [{ day: '', count: 1 }]);
});
