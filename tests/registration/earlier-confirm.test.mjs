// Office, 12 Dec: a deadline for everyone, a group or a denomination that comes before a
// waiting pastor's week is the date they and their bishop are given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, earlierConfirmDates, confirmByOf, confirmEarly, claimDeadline } from '../../src/registration/model.mjs';
const day = 86400000, now = Date.parse('2026-12-12T10:00:00Z');
const waiting = (id, extra = {}) => ({ userId: id, year: 2027, status: 'unclaimed', submittedAt: new Date(now - day).toISOString(), data: { role: 'pastor', name: id, denomination: 'THE MEGA CHURCH', bishopId: 'B1', ...extra } });
const base = () => { const s = emptyState(); s.year = 2027; s.registrations.push(waiting('p1'), waiting('p2', { denomination: 'QODESH CITY CHURCHES' })); return s; };
test('no earlier deadline: the usual week', () => {
  assert.equal(earlierConfirmDates(base(), [], now).size, 0);
});
test('registration closing for everyone before the week is up: that date, for everyone waiting', () => {
  const s = base(); s.deadline = { date: '2026-12-14' };
  const m = earlierConfirmDates(s, [], now);
  assert.deepEqual([...m.keys()].sort(), ['p1', 'p2']); assert.equal(m.get('p1').at, '2026-12-14T23:59:59.000Z');
});
test('a denomination deadline: only those in it; a later date than the week changes nothing', () => {
  const s = base(); s.deadline = { scheduled: [{ kind: 'denomination', name: 'THE MEGA CHURCH', date: '2026-12-14' }, { kind: 'denomination', name: 'QODESH CITY CHURCHES', date: '2026-12-30' }] };
  const m = earlierConfirmDates(s, [], now);
  assert.deepEqual([...m.keys()], ['p1']); assert.equal(m.get('p1').name, 'THE MEGA CHURCH');
});
test('the pages show the earlier date sent by the server, never a later or a past one', () => {
  const r = waiting('p1');
  assert.equal(confirmByOf({ ...r, confirmBy: { at: '2026-12-14T23:59:59.000Z' } }, now), '2026-12-14T23:59:59.000Z');
  assert.ok(confirmEarly({ ...r, confirmBy: { at: '2026-12-14T23:59:59.000Z' } }, now));
  assert.equal(confirmByOf({ ...r, confirmBy: { at: '2026-12-30T23:59:59.000Z' } }, now), claimDeadline(r));
  assert.equal(confirmByOf({ ...r, confirmBy: { at: '2026-12-11T23:59:59.000Z' } }, now), claimDeadline(r));
  assert.equal(confirmByOf(r, now), claimDeadline(r));
});
