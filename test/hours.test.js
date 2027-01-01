import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseTime,
  parseDayHours,
  normalizeHours,
  formatHours,
  openingHoursSpecification,
  getOpenStatus,
  hoursProblems,
  HoursError,
} from '../src/index.js';

test('parseTime reads 24-hour, am/pm and words', () => {
  assert.equal(parseTime('9'), 540);
  assert.equal(parseTime('09:30'), 570);
  assert.equal(parseTime('9am'), 540);
  assert.equal(parseTime('9:30 PM'), 21 * 60 + 30);
  assert.equal(parseTime('12am'), 0);
  assert.equal(parseTime('12pm'), 720);
  assert.equal(parseTime('noon'), 720);
  assert.equal(parseTime('midnight'), 0);
  assert.equal(parseTime('24:00'), 1440);
  assert.equal(parseTime('5 p.m.'), 17 * 60);
});

test('parseTime rejects nonsense with a clear message', () => {
  assert.throws(() => parseTime('25:00'), HoursError);
  assert.throws(() => parseTime('9:75'), /Minutes/);
  assert.throws(() => parseTime('13pm'), /1-12/);
  assert.throws(() => parseTime('lunch'), /Could not read/);
});

test('parseDayHours handles closed, 24h, ranges, split shifts and overnight', () => {
  assert.deepEqual(parseDayHours('closed'), []);
  assert.deepEqual(parseDayHours(''), []);
  assert.deepEqual(parseDayHours('24h'), [{ open: 0, close: 1440 }]);
  assert.deepEqual(parseDayHours('9:00-17:00'), [{ open: 540, close: 1020 }]);
  assert.deepEqual(parseDayHours('9:00 - 12:00, 13:00 - 17:00'), [
    { open: 540, close: 720 },
    { open: 780, close: 1020 },
  ]);
  assert.deepEqual(parseDayHours('18:00-02:00'), [{ open: 1080, close: 1560 }]);
  assert.deepEqual(parseDayHours('9 to 5pm'), [{ open: 540, close: 1020 }]);
});

test('parseDayHours carries a trailing am/pm back sensibly', () => {
  assert.deepEqual(parseDayHours('9-5pm'), [{ open: 540, close: 1020 }]); // 9am-5pm
  assert.deepEqual(parseDayHours('1-5pm'), [{ open: 780, close: 1020 }]); // 1pm-5pm
  assert.deepEqual(parseDayHours('11-2pm'), [{ open: 660, close: 840 }]); // 11am-2pm
  assert.deepEqual(parseDayHours('12-5pm'), [{ open: 720, close: 1020 }]); // noon-5pm
});

test('parseDayHours rejects overlaps and half ranges', () => {
  assert.throws(() => parseDayHours('9-13, 12-17'), /overlap/);
  assert.throws(() => parseDayHours('9:00'), /range/);
  assert.throws(() => parseDayHours('9:00-'), /range/);
});

test('normalizeHours expands day ranges and aliases', () => {
  const week = normalizeHours({ 'mon-fri': '9-17', Saturday: '10-14' });
  assert.equal(week.mon.length, 1);
  assert.equal(week.fri.length, 1);
  assert.deepEqual(week.sat, [{ open: 600, close: 840 }]);
  assert.deepEqual(week.sun, []);

  const wrap = normalizeHours({ 'fri-mon': '10-14' });
  assert.deepEqual(Object.entries(wrap).filter(([, r]) => r.length).map(([d]) => d), ['mon', 'fri', 'sat', 'sun']);

  assert.equal(normalizeHours({ weekdays: '9-17' }).wed.length, 1);
  assert.equal(normalizeHours({ weekends: 'closed' }).sat.length, 0);
  assert.equal(normalizeHours({ daily: '24h' }).sun.length, 1);
});

test('normalizeHours reports duplicate and unknown days', () => {
  assert.throws(() => normalizeHours({ 'mon-fri': '9-17', wed: '10-12' }), /more than once/);
  assert.throws(() => normalizeHours({ funday: '9-17' }), /Unknown day/);
  assert.deepEqual(hoursProblems({ mon: 'sometimes' }).length, 1);
  assert.deepEqual(hoursProblems({ mon: '9-17' }), []);
  assert.equal(hoursProblems('9-5').length, 1);
});

test('formatHours groups identical days for display', () => {
  const rows = formatHours({ 'mon-fri': '9:00-17:00', sat: '10:00-14:00', sun: 'closed' });
  assert.deepEqual(rows, [
    { days: 'Mon – Fri', dayKeys: ['mon', 'tue', 'wed', 'thu', 'fri'], hours: '9:00 AM – 5:00 PM' },
    { days: 'Sat', dayKeys: ['sat'], hours: '10:00 AM – 2:00 PM' },
    { days: 'Sun', dayKeys: ['sun'], hours: 'Closed' },
  ]);
  assert.equal(formatHours({ daily: '24h' })[0].hours, 'Open 24 hours');
  assert.equal(formatHours({ mon: '18:00-02:00' }, { clock: '24h' })[0].hours, '18:00 – 02:00');
  assert.equal(formatHours({ sat: '8-12', sun: '8-12' })[1].days, 'Sat, Sun');
});

test('openingHoursSpecification merges days and follows Google conventions', () => {
  const spec = openingHoursSpecification(
    { 'mon-fri': '9:00-17:00', sat: '24h', sun: '18:00-02:00' },
    [{ date: '2027-12-25', hours: 'closed' }, { date: '2027-12-24', hours: '9:00-12:00' }],
  );
  assert.deepEqual(spec[0], {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: '09:00',
    closes: '17:00',
  });
  assert.equal(spec[1].opens, '00:00');
  assert.equal(spec[1].closes, '23:59');
  assert.equal(spec[2].opens, '18:00');
  assert.equal(spec[2].closes, '02:00'); // closes after midnight
  const closed = spec.find((s) => s.validFrom === '2027-12-25');
  assert.equal(closed.opens, '00:00');
  assert.equal(closed.closes, '00:00');
  const eve = spec.find((s) => s.validFrom === '2027-12-24');
  assert.equal(eve.closes, '12:00');
  assert.throws(() => openingHoursSpecification({}, [{ date: '12/25/2027', hours: 'closed' }]), /date like/);
});

// 2027-01-04 is a Monday. America/Chicago is UTC-6 in January.
const chicago = (iso) => new Date(`${iso}-06:00`);
const HOURS = { 'mon-fri': '9:00-17:00', sat: '10:00-14:00', sun: 'closed' };

test('getOpenStatus uses the business time zone, not the computer\'s', () => {
  const s = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-04T10:00') });
  assert.equal(s.isOpen, true);
  assert.equal(s.closesAt, '5:00 PM');
  assert.equal(s.label, 'Open now · closes 5:00 PM');

  // 10:00 in Chicago is 08:00 in Los Angeles, before opening.
  const la = getOpenStatus(HOURS, { timeZone: 'America/Los_Angeles', now: chicago('2027-01-04T10:00') });
  assert.equal(la.isOpen, false);
  assert.equal(la.label, 'Closed · opens 9:00 AM');
});

test('getOpenStatus finds the next opening across closed days', () => {
  const sat = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-09T15:00') });
  assert.equal(sat.isOpen, false);
  assert.equal(sat.opensDay, 'Monday');
  assert.equal(sat.label, 'Closed · opens Mon 9:00 AM');

  const fri = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-08T18:00') });
  assert.equal(fri.label, 'Closed · opens tomorrow 10:00 AM');

  assert.equal(getOpenStatus({}, { timeZone: 'America/Chicago', now: chicago('2027-01-08T18:00') }).label, 'Closed');
});

test('getOpenStatus treats the closing minute as closed', () => {
  const s = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-04T17:00') });
  assert.equal(s.isOpen, false);
  assert.equal(s.label, 'Closed · opens tomorrow 9:00 AM');
});

test('getOpenStatus handles hours past midnight', () => {
  const bar = { fri: '18:00-02:00', sat: '18:00-02:00' };
  const lateFri = getOpenStatus(bar, { timeZone: 'America/Chicago', now: chicago('2027-01-09T01:30') }); // Sat 1:30am
  assert.equal(lateFri.isOpen, true);
  assert.equal(lateFri.closesAt, '2:00 AM');
  const after = getOpenStatus(bar, { timeZone: 'America/Chicago', now: chicago('2027-01-09T02:30') });
  assert.equal(after.isOpen, false);
  assert.equal(after.label, 'Closed · opens 6:00 PM');
});

test('getOpenStatus handles split shifts', () => {
  const lunch = { mon: '9:00-12:00, 13:00-17:00' };
  const s = getOpenStatus(lunch, { timeZone: 'America/Chicago', now: chicago('2027-01-04T12:15') });
  assert.equal(s.isOpen, false);
  assert.equal(s.label, 'Closed · opens 1:00 PM');
});

test('getOpenStatus applies special hours (holidays)', () => {
  const special = [{ date: '2027-01-04', hours: 'closed' }];
  const s = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-04T10:00'), specialHours: special });
  assert.equal(s.isOpen, false);
  assert.equal(s.label, 'Closed · opens tomorrow 9:00 AM');

  const range = [{ date: '2027-01-04', validThrough: '2027-01-05', hours: '10:00-12:00' }];
  const t = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-05T11:00'), specialHours: range });
  assert.equal(t.closesAt, '12:00 PM');
});

test('getOpenStatus follows 24-hour days to the real closing time', () => {
  assert.equal(getOpenStatus({ daily: '24h' }, { timeZone: 'America/Chicago', now: chicago('2027-01-04T03:00') }).label, 'Open 24 hours');
  const s = getOpenStatus({ 'mon-tue': '24h', wed: '0:00-12:00' }, { timeZone: 'America/Chicago', now: chicago('2027-01-04T03:00') });
  assert.equal(s.isOpen, true);
  assert.equal(s.closesAt, '12:00 PM');
});

test('getOpenStatus needs a time zone', () => {
  assert.throws(() => getOpenStatus(HOURS, {}), /timeZone/);
});

test('getOpenStatus supports the 24-hour clock', () => {
  const s = getOpenStatus(HOURS, { timeZone: 'America/Chicago', now: chicago('2027-01-04T10:00'), clock: '24h' });
  assert.equal(s.label, 'Open now · closes 17:00');
});
