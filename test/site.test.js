import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import { renderSite, buildSite, readableTextColor } from '../src/site.js';
import { mountOpenStatus } from '../src/browser/index.js';

const example = JSON.parse(await readFile(new URL('../examples/business.json', import.meta.url), 'utf8'));
const serviceArea = JSON.parse(await readFile(new URL('../examples/service-area-business.json', import.meta.url), 'utf8'));

test('renderSite produces a complete, self-contained site', async () => {
  const files = await renderSite(example, { year: 2027 });
  assert.deepEqual(Object.keys(files).sort(), [
    '404.html',
    'assets/localbiz/browser/auto.js',
    'assets/localbiz/browser/contact-form.js',
    'assets/localbiz/browser/open-status.js',
    'assets/localbiz/contact.js',
    'assets/localbiz/escape.js',
    'assets/localbiz/hours.js',
    'assets/styles.css',
    'index.html',
    'robots.txt',
    'sitemap.xml',
  ]);
  assert.match(files['robots.txt'], /Sitemap: https:\/\/maplestreetbakery.example.com\/sitemap.xml/);
});

test('every relative import in the copied browser scripts resolves to a copied file', async () => {
  const files = await renderSite(example);
  for (const [path, content] of Object.entries(files)) {
    if (!path.endsWith('.js')) continue;
    for (const [, spec] of content.matchAll(/from '(\.[^']+)'/g)) {
      const target = new URL(spec, `https://x/${path}`).pathname.slice(1);
      assert.ok(files[target], `${path} imports ${spec}, which must be in the site`);
    }
  }
});

test('the home page has the essentials for search, accessibility and phones', async () => {
  const { 'index.html': html } = await renderSite(example, { year: 2027 });
  const doc = new JSDOM(html).window.document;

  assert.equal(doc.documentElement.lang, 'en');
  assert.ok(doc.querySelector('meta[name="viewport"]'));
  assert.equal(doc.title, 'Maple Street Bakery | Fresh bread and custom cakes, baked daily');
  assert.ok(doc.querySelector('link[rel="canonical"]'));
  assert.equal(doc.querySelectorAll('h1').length, 1);
  assert.ok(doc.querySelector('a.skip-link[href="#main"]'));
  assert.ok(doc.querySelector('main#main'));
  assert.ok(doc.querySelector('nav[aria-label="Main"]'));

  const ld = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
  assert.equal(ld[0]['@type'], 'Bakery');
  assert.equal(ld[1]['@type'], 'WebSite');

  assert.ok(doc.querySelector('a[href="tel:+15550100199"]'), 'tap-to-call link');
  assert.ok(doc.querySelector('a[href^="https://www.google.com/maps/search/?api=1&query="]'), 'directions link');
  assert.equal(doc.querySelectorAll('table.hours tr').length, 4);
  assert.ok(doc.querySelector('[data-lbk-open-status][data-lbk-time-zone="America/Chicago"]'));
  assert.ok(doc.querySelector('form[data-lbk-contact][action="https://formspree.io/f/your-form-id"]'));
  assert.match(doc.querySelector('.note').textContent, /Christmas Day: closed/);
  assert.equal(doc.querySelectorAll('#about p').length, 2);
  assert.match(doc.querySelector('.site-footer').textContent, /© 2027 Maple Street Bakery/);

  for (const a of doc.querySelectorAll('a[target="_blank"]')) assert.match(a.getAttribute('rel'), /noopener/);
  for (const img of doc.querySelectorAll('img')) assert.ok(img.hasAttribute('alt'));
});

test('service-area businesses get a service area section and a Netlify form', async () => {
  const { 'index.html': html } = await renderSite(serviceArea);
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelector('address'), null);
  assert.match(doc.querySelector('#visit').textContent, /We serve Springfield, Chatham, Rochester, Sherman/);
  assert.ok(doc.querySelector('form[data-netlify="true"]'));
  assert.equal(doc.querySelector('.hours td').textContent, 'Open 24 hours');
});

test('business text is escaped everywhere', async () => {
  const evil = { ...example, name: '<img src=x onerror=alert(1)>', description: '"><script>alert(1)</script>', theme: { primary: 'red;}body{display:none' } };
  const files = await renderSite(evil);
  assert.ok(!files['index.html'].includes('<img src=x'));
  assert.ok(!files['index.html'].includes('<script>alert'));
  assert.ok(!files['assets/styles.css'].includes('display:none'), 'bad colors fall back to the default');
  const social = await renderSite({ ...example, social: { facebook: 'https://facebook.com/x' }, logo: 'javascript:alert(1)' }).catch((e) => e);
  assert.ok(!(social instanceof Error) && !social['index.html'].includes('javascript:'));
});

test('renderSite refuses an invalid config and says why', async () => {
  await assert.rejects(renderSite({ name: '' }), /name: A business name is required/);
});

test('buildSite writes the files to disk', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lbk-'));
  try {
    const written = await buildSite(example, dir);
    assert.ok(written.includes('index.html'));
    const top = await readdir(dir);
    assert.ok(top.includes('assets'));
    assert.match(await readFile(join(dir, 'index.html'), 'utf8'), /Maple Street Bakery/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('readableTextColor picks a color that meets contrast', () => {
  assert.equal(readableTextColor('#000000'), '#ffffff');
  assert.equal(readableTextColor('#ffffff'), '#111111');
  assert.equal(readableTextColor('#7a3e1d'), '#ffffff');
  assert.equal(readableTextColor('#f4c76b'), '#111111');
  assert.equal(readableTextColor('#fff'), '#111111');
});

test('mountOpenStatus writes the status into the page and can stop', () => {
  const { document } = new JSDOM('<p id="s"></p>').window;
  const el = document.getElementById('s');
  const stop = mountOpenStatus(el, {
    hours: { 'mon-fri': '9-17' },
    timeZone: 'America/Chicago',
    now: () => new Date('2027-01-04T10:00:00-06:00'),
    refreshMs: 0,
  });
  assert.equal(el.textContent, 'Open now · closes 5:00 PM');
  assert.equal(el.getAttribute('data-open'), 'true');
  stop();
});
