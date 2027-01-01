import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { validateBusiness } from '../src/index.js';

const example = JSON.parse(await readFile(new URL('../examples/business.json', import.meta.url), 'utf8'));
const fields = (list) => list.map((i) => i.field);

test('the example business is valid with no warnings', () => {
  const r = validateBusiness(example);
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('missing name and address are errors', () => {
  const r = validateBusiness({});
  assert.equal(r.valid, false);
  assert.ok(fields(r.errors).includes('name'));
  assert.ok(fields(r.errors).includes('address'));
});

test('service-area businesses may skip the address', () => {
  const r = validateBusiness({ name: 'Mobile Detailing', areaServed: ['Springfield'] });
  assert.equal(r.valid, true);
});

test('each address part is required', () => {
  const r = validateBusiness({ name: 'X', address: { street: '1 Main', city: 'Town' } });
  assert.deepEqual(fields(r.errors).sort(), ['address.country', 'address.postalCode', 'address.region']);
});

test('bad values are caught with readable messages', () => {
  const r = validateBusiness({
    name: 'X',
    areaServed: ['Town'],
    url: 'example.com',
    phone: '12',
    email: 'not-an-email',
    timeZone: 'Mars/Olympus',
    hours: { mon: '9-5-3' },
    geo: { lat: 200, lng: 0 },
    social: { facebook: 'facebook.com/x' },
    specialHours: [{ date: 'Dec 25', hours: 'closed' }],
    type: 'Plumber shop',
  });
  assert.deepEqual(fields(r.errors).sort(), [
    'email', 'geo.lat', 'hours', 'phone', 'social.facebook', 'specialHours[0].date', 'timeZone', 'type', 'url',
  ]);
  for (const e of r.errors) assert.ok(e.message.length > 10, `message for ${e.field} should explain the problem`);
});

test('helpful warnings for missing but optional info', () => {
  const r = validateBusiness({ name: 'X', areaServed: ['Town'], type: 'plumber', hours: { mon: '9-17' } });
  const w = fields(r.warnings);
  assert.ok(w.includes('type'), 'wrong capitalization is flagged');
  assert.match(r.warnings.find((x) => x.field === 'type').message, /"Plumber"/);
  assert.ok(w.includes('timeZone'));
  assert.ok(w.includes('phone'));
  assert.ok(w.includes('description'));
  assert.ok(w.includes('image'));
});

test('non-objects are rejected, not crashed on', () => {
  assert.equal(validateBusiness(null).valid, false);
  assert.equal(validateBusiness([]).valid, false);
  assert.equal(validateBusiness('x').valid, false);
});
