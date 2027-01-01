import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { localBusinessSchema, websiteSchema, breadcrumbSchema, jsonLdScript } from '../src/index.js';

const example = JSON.parse(await readFile(new URL('../examples/business.json', import.meta.url), 'utf8'));
const serviceArea = JSON.parse(await readFile(new URL('../examples/service-area-business.json', import.meta.url), 'utf8'));

test('localBusinessSchema maps the business to schema.org terms', () => {
  const s = localBusinessSchema(example);
  assert.equal(s['@context'], 'https://schema.org');
  assert.equal(s['@type'], 'Bakery');
  assert.equal(s['@id'], 'https://maplestreetbakery.example.com/#business');
  assert.equal(s.telephone, '(555) 010-0199');
  assert.deepEqual(s.address, {
    '@type': 'PostalAddress',
    streetAddress: '123 Maple St',
    addressLocality: 'Springfield',
    addressRegion: 'IL',
    postalCode: '62701',
    addressCountry: 'US',
  });
  assert.deepEqual(s.geo, { '@type': 'GeoCoordinates', latitude: 39.7817, longitude: -89.6501 });
  assert.equal(s.logo, 'https://maplestreetbakery.example.com/images/logo.png', 'relative images become absolute');
  assert.deepEqual(s.sameAs, ['https://www.facebook.com/example', 'https://www.instagram.com/example']);
  assert.equal(s.hasOfferCatalog.itemListElement.length, 3);
  assert.equal(s.hasOfferCatalog.itemListElement[0].itemOffered['@type'], 'Service');
  assert.ok(s.openingHoursSpecification.length >= 3);
  assert.equal(s.aggregateRating, undefined, 'self-published ratings are not added');
});

test('localBusinessSchema leaves out empty fields instead of printing nulls', () => {
  const s = localBusinessSchema({ name: 'Just A Name', areaServed: ['Town'] });
  assert.deepEqual(Object.keys(s).sort(), ['@context', '@type', 'areaServed', 'name']);
  assert.equal(s['@type'], 'LocalBusiness');
});

test('service-area businesses get areaServed and no address', () => {
  const s = localBusinessSchema(serviceArea);
  assert.equal(s.address, undefined);
  assert.deepEqual(s.areaServed[0], { '@type': 'Place', name: 'Springfield' });
  assert.equal(s.hasOfferCatalog.itemListElement[0].itemOffered.name, 'Leak repair');
});

test('numeric service prices become Offers only when a currency is given', () => {
  const s = localBusinessSchema({ name: 'X', currency: 'USD', services: [{ name: 'Tune-up', price: 89 }] });
  assert.equal(s.hasOfferCatalog.itemListElement[0].price, '89');
  assert.equal(s.hasOfferCatalog.itemListElement[0].priceCurrency, 'USD');
  const t = localBusinessSchema({ name: 'X', services: [{ name: 'Tune-up', price: 89 }] });
  assert.equal(t.hasOfferCatalog.itemListElement[0].price, undefined);
});

test('jsonLdScript cannot be broken out of by hostile text', () => {
  const html = jsonLdScript(localBusinessSchema({ name: 'Evil </script><script>alert(1)</script>', areaServed: ['x'] }));
  assert.equal(html.match(/<\/script>/g).length, 1, 'only the real closing tag');
  assert.ok(html.includes('\\u003c/script\\u003e'));
  const parsed = JSON.parse(html.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
  assert.equal(parsed.name, 'Evil </script><script>alert(1)</script>', 'still parses back to the original text');
});

test('websiteSchema and breadcrumbSchema', () => {
  assert.deepEqual(websiteSchema(example), {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Maple Street Bakery',
    url: 'https://maplestreetbakery.example.com/',
  });
  assert.throws(() => websiteSchema({ name: 'x' }), /url/);
  const crumbs = breadcrumbSchema([{ name: 'Home', url: 'https://a.example/' }, { name: 'Cakes', url: 'https://a.example/cakes' }]);
  assert.equal(crumbs.itemListElement[1].position, 2);
});
