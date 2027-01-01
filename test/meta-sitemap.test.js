import { test } from 'node:test';
import assert from 'node:assert/strict';

import { metaTags, seoWarnings, sitemapXml, robotsTxt, telHref, safeUrl, escapeHtml } from '../src/index.js';

test('metaTags builds title, description, canonical, Open Graph and Twitter tags', () => {
  const html = metaTags({
    title: 'Maple Street Bakery | Springfield, IL',
    description: 'Fresh bread & cakes',
    url: 'https://maple.example/',
    image: '/img/shop.jpg',
    siteName: 'Maple Street Bakery',
  });
  assert.match(html, /<title>Maple Street Bakery \| Springfield, IL<\/title>/);
  assert.match(html, /<meta name="description" content="Fresh bread &amp; cakes">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/maple.example\/">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/maple.example\/img\/shop.jpg">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
});

test('metaTags escapes text and drops unsafe URLs', () => {
  const html = metaTags({ title: '"><script>x</script>', url: 'javascript:alert(1)' });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('javascript:'));
  assert.throws(() => metaTags({}), /title/);
});

test('seoWarnings flags lengths that search results cut off', () => {
  assert.deepEqual(seoWarnings({ title: 'Maple Street Bakery in Springfield', description: 'A neighborhood bakery making sourdough, pastries and custom cakes every morning.' }), []);
  assert.equal(seoWarnings({ title: 'x'.repeat(70), description: 'y'.repeat(200) }).length, 2);
  assert.equal(seoWarnings({}).length, 2);
});

test('sitemapXml writes valid, escaped entries', () => {
  const xml = sitemapXml([
    'https://a.example/',
    { loc: 'https://a.example/menu?x=1&y=2', lastmod: '2027-01-15', changefreq: 'monthly', priority: 0.8 },
  ]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.match(xml, /<loc>https:\/\/a.example\/menu\?x=1&amp;y=2<\/loc>/);
  assert.match(xml, /<lastmod>2027-01-15<\/lastmod>/);
  assert.match(xml, /<priority>0.8<\/priority>/);
  assert.throws(() => sitemapXml(['/relative']), /full addresses/);
  assert.throws(() => sitemapXml([]), /at least one/);
  assert.throws(() => sitemapXml([{ loc: 'https://a.example/', priority: 3 }]), /priority/);
  assert.throws(() => sitemapXml([{ loc: 'https://a.example/', changefreq: 'sometimes' }]), /changefreq/);
});

test('robotsTxt allows crawling and points to the sitemap', () => {
  assert.equal(robotsTxt({ sitemap: 'https://a.example/sitemap.xml' }), 'User-agent: *\nAllow: /\n\nSitemap: https://a.example/sitemap.xml\n');
  assert.match(robotsTxt({ disallow: ['/admin'] }), /Disallow: \/admin/);
  assert.throws(() => robotsTxt({ disallow: ['admin'] }), /start with/);
});

test('telHref builds dialable links', () => {
  assert.equal(telHref('(920) 555-0100'), 'tel:+19205550100');
  assert.equal(telHref('1-920-555-0100'), 'tel:+19205550100');
  assert.equal(telHref('+44 20 7946 0958'), 'tel:+442079460958');
  assert.equal(telHref('555-0100 ext. 12'), 'tel:5550100');
  assert.equal(telHref(''), '');
});

test('safeUrl and escapeHtml', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl(' JavaScript:alert(1)'), '');
  assert.equal(safeUrl('//evil.example'), '');
  assert.equal(safeUrl('/contact'), '/contact');
  assert.equal(safeUrl('mailto:a@b.co'), 'mailto:a@b.co');
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});
