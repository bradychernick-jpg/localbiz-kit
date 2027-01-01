import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

import { escapeHtml, safeUrl } from './escape.js';
import { formatHours } from './hours.js';
import { localBusinessSchema, websiteSchema, jsonLdScript } from './schema.js';
import { metaTags } from './meta.js';
import { sitemapXml, robotsTxt } from './sitemap.js';
import { contactFormHtml } from './contact.js';
import { telHref } from './phone.js';
import { validateBusiness } from './validate.js';

const SRC_DIR = dirname(fileURLToPath(import.meta.url));

/** Browser modules copied into every built site, so it works with no build step. */
const BROWSER_FILES = [
  'escape.js',
  'hours.js',
  'contact.js',
  'browser/contact-form.js',
  'browser/open-status.js',
  'browser/auto.js',
];

const DEFAULT_THEME = { primary: '#1f5f8b', accent: '#f2a541' };

function hexColor(value, fallback) {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : fallback;
}

function expandHex(hex) {
  const h = hex.slice(1);
  return h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
}

/** Relative luminance (WCAG 2.x) of a hex color. */
function luminance(hex) {
  const h = expandHex(hex);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Pick white or near-black text for a background, whichever reads better. */
export function readableTextColor(background) {
  return contrast(background, '#ffffff') >= contrast(background, '#111111') ? '#ffffff' : '#111111';
}

function addressLines(a) {
  if (!a) return [];
  return [a.street, `${a.city}, ${a.region} ${a.postalCode}`.trim()];
}

function mapsLink(b) {
  if (!b.address) return '';
  const q = [b.name, b.address.street, b.address.city, b.address.region, b.address.postalCode].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function pageTitle(b) {
  if (b.seo?.title) return b.seo.title;
  const where = b.address ? `${b.address.city}, ${b.address.region}` : Array.isArray(b.areaServed) ? b.areaServed[0] : '';
  if (b.tagline) return `${b.name} | ${b.tagline}`;
  return where ? `${b.name} | ${where}` : b.name;
}

/**
 * Render the one-page site for a business. Pure: returns file contents and
 * writes nothing.
 * @param {import('../types/index.js').Business} business
 * @param {{ year?: number }} [options]
 * @returns {Promise<Record<string, string>>} map of relative path -> file contents
 */
export async function renderSite(business, { year = new Date().getFullYear() } = {}) {
  const check = validateBusiness(business);
  if (!check.valid) {
    const list = check.errors.map((e) => `  - ${e.field}: ${e.message}`).join('\n');
    throw new Error(`The business config has problems:\n${list}`);
  }

  const b = business;
  const theme = {
    primary: hexColor(b.theme?.primary, DEFAULT_THEME.primary),
    accent: hexColor(b.theme?.accent, DEFAULT_THEME.accent),
  };
  const tel = b.phone ? telHref(b.phone) : '';
  const maps = mapsLink(b);
  const hoursRows = b.hours ? formatHours(b.hours) : [];
  const services = (b.services || []).map((s) => (typeof s === 'string' ? { name: s } : s));
  const e = escapeHtml;

  const head = metaTags({
    title: pageTitle(b),
    description: b.seo?.description || b.description,
    url: b.url,
    image: b.image || b.logo,
    imageAlt: b.image ? `${b.name}` : undefined,
    siteName: b.name,
    locale: b.locale,
  });

  const schemas = [localBusinessSchema(b)];
  if (b.url) schemas.push(websiteSchema(b));

  const nav = [
    services.length && '<li><a href="#services">Services</a></li>',
    (hoursRows.length || b.address) && '<li><a href="#visit">Hours &amp; location</a></li>',
    '<li><a href="#contact">Contact</a></li>',
  ].filter(Boolean).join('\n          ');

  const heroActions = [
    tel && `<a class="btn btn-primary" href="${e(tel)}">Call ${e(b.phone)}</a>`,
    b.contactForm?.action || b.contactForm?.provider === 'netlify' ? '<a class="btn btn-secondary" href="#contact">Send a message</a>' : '',
    maps && `<a class="btn btn-secondary" href="${e(maps)}" rel="noopener" target="_blank">Get directions<span class="visually-hidden"> (opens in a new tab)</span></a>`,
  ].filter(Boolean).join('\n          ');

  const servicesSection = services.length ? `
    <section id="services" class="section" aria-labelledby="services-title">
      <div class="container">
        <h2 id="services-title">Services</h2>
        <ul class="cards" role="list">
          ${services.map((s) => `<li class="card">
            <h3>${e(s.name)}</h3>
            ${s.description ? `<p>${e(s.description)}</p>` : ''}
            ${s.price !== undefined ? `<p class="price">${e(typeof s.price === 'number' ? `$${s.price}` : s.price)}</p>` : ''}
          </li>`).join('\n          ')}
        </ul>
      </div>
    </section>` : '';

  const openStatus = b.hours && b.timeZone
    ? `<p class="open-status" data-lbk-open-status data-lbk-time-zone="${e(b.timeZone)}" data-lbk-hours="${e(JSON.stringify(b.hours))}"${b.specialHours ? ` data-lbk-special-hours="${e(JSON.stringify(b.specialHours))}"` : ''}></p>`
    : '';

  const visitSection = hoursRows.length || b.address || b.areaServed ? `
    <section id="visit" class="section section-alt" aria-labelledby="visit-title">
      <div class="container two-col">
        ${hoursRows.length ? `<div>
          <h2 id="visit-title">Hours</h2>
          ${openStatus}
          <table class="hours">
            <caption class="visually-hidden">Opening hours</caption>
            <tbody>
              ${hoursRows.map((r) => `<tr><th scope="row">${e(r.days)}</th><td>${e(r.hours)}</td></tr>`).join('\n              ')}
            </tbody>
          </table>
          ${(b.specialHours || []).length ? `<p class="note">Holiday hours may differ. ${b.specialHours.map((s) => `${e(s.label || s.date)}: ${e(s.hours)}`).join('; ')}.</p>` : ''}
        </div>` : ''}
        <div>
          <h2${hoursRows.length ? '' : ' id="visit-title"'}>${b.address ? 'Location' : 'Service area'}</h2>
          ${b.address ? `<address>
            ${addressLines(b.address).map(e).join('<br>\n            ')}
          </address>
          ${maps ? `<p><a href="${e(maps)}" rel="noopener" target="_blank">Open in Google Maps<span class="visually-hidden"> (opens in a new tab)</span></a></p>` : ''}` : ''}
          ${b.areaServed?.length ? `<p>${b.address ? 'We also serve' : 'We serve'} ${e(b.areaServed.join(', '))}.</p>` : ''}
        </div>
      </div>
    </section>` : '';

  const form = b.contactForm && (b.contactForm.action || b.contactForm.provider === 'netlify')
    ? contactFormHtml({
        action: b.contactForm.action,
        provider: b.contactForm.provider,
        formName: b.contactForm.formName,
        submitLabel: b.contactForm.submitLabel,
        successMessage: b.contactForm.successMessage,
      })
    : '';

  const contactSection = `
    <section id="contact" class="section" aria-labelledby="contact-title">
      <div class="container two-col">
        <div>
          <h2 id="contact-title">Contact</h2>
          <ul class="contact-list" role="list">
            ${tel ? `<li><a href="${e(tel)}">${e(b.phone)}</a></li>` : ''}
            ${b.email ? `<li><a href="mailto:${e(b.email)}">${e(b.email)}</a></li>` : ''}
          </ul>
        </div>
        ${form ? `<div>${form}</div>` : ''}
      </div>
    </section>`;

  const social = b.social ? Object.entries(b.social).map(([name, url]) => {
    const href = safeUrl(url);
    return href ? `<li><a href="${e(href)}" rel="noopener me">${e(name.charAt(0).toUpperCase() + name.slice(1))}</a></li>` : '';
  }).filter(Boolean).join('\n          ') : '';

  const logo = safeUrl(b.logo) ? `<img src="${e(safeUrl(b.logo))}" alt="" width="40" height="40" class="logo">` : '';

  const html = `<!doctype html>
<html lang="${e(b.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
<meta name="theme-color" content="${theme.primary}">
<link rel="stylesheet" href="assets/styles.css">
${schemas.map((s) => jsonLdScript(s)).join('\n')}
<script type="module" src="assets/localbiz/browser/auto.js"></script>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="./">${logo}<span>${e(b.name)}</span></a>
      <nav aria-label="Main">
        <ul role="list">
          ${nav}
        </ul>
      </nav>
    </div>
  </header>
  <main id="main">
    <section class="hero" aria-labelledby="hero-title">
      <div class="container">
        <h1 id="hero-title">${e(b.name)}</h1>
        ${b.tagline ? `<p class="tagline">${e(b.tagline)}</p>` : ''}
        ${b.description ? `<p class="lead">${e(b.description)}</p>` : ''}
        <div class="actions">
          ${heroActions}
        </div>
      </div>
    </section>
    ${servicesSection}
    ${b.about ? `
    <section id="about" class="section" aria-labelledby="about-title">
      <div class="container narrow">
        <h2 id="about-title">About us</h2>
        ${String(b.about).split(/\n{2,}/).map((p) => `<p>${e(p)}</p>`).join('\n        ')}
      </div>
    </section>` : ''}
    ${visitSection}
    ${contactSection}
  </main>
  <footer class="site-footer">
    <div class="container">
      <p><strong>${e(b.name)}</strong>${b.address ? ` · ${addressLines(b.address).map(e).join(', ')}` : ''}${tel ? ` · <a href="${e(tel)}">${e(b.phone)}</a>` : ''}</p>
      ${social ? `<ul class="social" role="list">
          ${social}
      </ul>` : ''}
      <p class="small">© ${year} ${e(b.name)}</p>
    </div>
  </footer>
  <!-- Built with localbiz-kit -->
</body>
</html>
`;

  const files = {
    'index.html': html,
    '404.html': notFoundPage(b, theme),
    'assets/styles.css': stylesheet(theme),
  };

  for (const rel of BROWSER_FILES) {
    files[`assets/localbiz/${rel}`] = await readFile(join(SRC_DIR, rel), 'utf8');
  }

  if (b.url) {
    files['sitemap.xml'] = sitemapXml([b.url]);
    files['robots.txt'] = robotsTxt({ sitemap: new URL('sitemap.xml', b.url.endsWith('/') ? b.url : `${b.url}/`).href });
  }

  return files;
}

/**
 * Render the site and write it to a folder.
 * @param {import('../types/index.js').Business} business
 * @param {string} outDir
 * @returns {Promise<string[]>} the files written, relative to outDir
 */
export async function buildSite(business, outDir, options) {
  const files = await renderSite(business, options);
  const root = resolve(outDir);
  for (const [rel, content] of Object.entries(files)) {
    const target = resolve(root, rel);
    const r = relative(root, target);
    if (r.startsWith('..') || isAbsolute(r)) throw new Error(`Refusing to write outside the output folder: ${rel}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }
  return Object.keys(files);
}

function notFoundPage(b, theme) {
  return `<!doctype html>
<html lang="${escapeHtml(b.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found | ${escapeHtml(b.name)}</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="${theme.primary}">
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; line-height: 1.6; color: #1b1b1f; }
  main { max-width: 640px; margin: 15vh auto; padding: 0 1rem; }
  a { color: ${theme.primary}; }
</style>
</head>
<body>
  <main id="main">
    <div>
      <h1>Page not found</h1>
      <p>Sorry, that page doesn't exist. <a href="${escapeHtml(safeUrl(b.url) || '/')}">Go to the ${escapeHtml(b.name)} home page</a>.</p>
    </div>
  </main>
</body>
</html>
`;
}

function stylesheet(theme) {
  const onPrimary = readableTextColor(theme.primary);
  const onAccent = readableTextColor(theme.accent);
  return `/* Generated by localbiz-kit. Edit freely. */
:root {
  --color-primary: ${theme.primary};
  --color-on-primary: ${onPrimary};
  --color-accent: ${theme.accent};
  --color-on-accent: ${onAccent};
  --color-text: #1b1b1f;
  --color-muted: #55565c;
  --color-bg: #ffffff;
  --color-bg-alt: #f4f5f7;
  --color-border: #d9dbe0;
  --color-error: #b3261e;
  --color-success: #1e7a3c;
  --radius: 10px;
  --max-width: 1080px;
  --font: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
body { margin: 0; font-family: var(--font); font-size: 1.0625rem; line-height: 1.6; color: var(--color-text); background: var(--color-bg); }
img { max-width: 100%; height: auto; }
a { color: var(--color-primary); text-underline-offset: 0.15em; }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 2px; }
h1, h2, h3 { line-height: 1.2; margin: 0 0 0.5em; }
h1 { font-size: clamp(2rem, 5vw, 3.25rem); }
h2 { font-size: clamp(1.5rem, 3.5vw, 2.1rem); }
h3 { font-size: 1.2rem; }

.container { width: min(100% - 2rem, var(--max-width)); margin-inline: auto; }
.narrow { max-width: 720px; }
.visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.skip-link { position: absolute; left: 1rem; top: -100px; background: var(--color-primary); color: var(--color-on-primary); padding: 0.5rem 1rem; border-radius: var(--radius); z-index: 10; }
.skip-link:focus { top: 1rem; }

.site-header { background: var(--color-bg); border-bottom: 1px solid var(--color-border); position: sticky; top: 0; z-index: 5; }
.header-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; padding-block: 0.75rem; }
.brand { display: inline-flex; align-items: center; gap: 0.6rem; font-weight: 700; font-size: 1.15rem; color: var(--color-text); text-decoration: none; }
.logo { border-radius: 6px; }
nav ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; list-style: none; margin: 0; padding: 0; }
nav a { color: var(--color-text); text-decoration: none; font-weight: 500; padding-block: 0.5rem; display: inline-block; }
nav a:hover { color: var(--color-primary); text-decoration: underline; }

.hero { background: var(--color-primary); color: var(--color-on-primary); padding-block: clamp(3rem, 9vw, 6rem); }
.hero a:not(.btn) { color: inherit; }
.tagline { font-size: 1.25rem; font-weight: 600; margin: 0 0 0.5rem; }
.lead { font-size: 1.15rem; max-width: 60ch; margin: 0 0 1.5rem; }
.actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0.7rem 1.3rem; border-radius: var(--radius); font-weight: 600; text-decoration: none; border: 2px solid transparent; cursor: pointer; }
.btn-primary { background: var(--color-accent); color: var(--color-on-accent); }
.btn-secondary { background: transparent; color: inherit; border-color: currentColor; }
.btn:hover { filter: brightness(1.05); text-decoration: underline; }

.section { padding-block: clamp(2.5rem, 7vw, 4.5rem); }
.section-alt { background: var(--color-bg-alt); }
.two-col { display: grid; gap: 2rem; }
@media (min-width: 760px) { .two-col { grid-template-columns: 1fr 1fr; align-items: start; } }

.cards { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); list-style: none; padding: 0; margin: 0; }
.card { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--radius); padding: 1.25rem; }
.card p { margin: 0 0 0.5rem; color: var(--color-muted); }
.card .price { color: var(--color-text); font-weight: 600; }

.hours { border-collapse: collapse; width: 100%; max-width: 420px; }
.hours th, .hours td { text-align: left; padding: 0.45rem 0; border-bottom: 1px solid var(--color-border); }
.hours th { font-weight: 600; padding-right: 1.5rem; white-space: nowrap; }
.open-status { font-weight: 700; margin: 0 0 0.75rem; }
.open-status:empty { display: none; }
.open-status[data-open="true"] { color: var(--color-success); }
.open-status[data-open="false"] { color: var(--color-error); }
.note { color: var(--color-muted); font-size: 0.95rem; }
address { font-style: normal; margin-bottom: 0.75rem; }

.contact-list { list-style: none; padding: 0; margin: 0; font-size: 1.15rem; }
.contact-list li { margin-bottom: 0.5rem; }

.lbk-form { display: grid; gap: 1rem; }
.lbk-field { display: grid; gap: 0.3rem; }
.lbk-field label { font-weight: 600; }
.lbk-required { color: var(--color-error); }
.lbk-form input, .lbk-form textarea { font: inherit; padding: 0.7rem 0.8rem; border: 1px solid #8a8d96; border-radius: 8px; width: 100%; background: #fff; color: var(--color-text); }
.lbk-form [aria-invalid="true"] { border-color: var(--color-error); border-width: 2px; }
.lbk-error { color: var(--color-error); margin: 0; font-size: 0.95rem; }
.lbk-button { justify-self: start; min-height: 48px; padding: 0.7rem 1.4rem; border: 0; border-radius: var(--radius); background: var(--color-primary); color: var(--color-on-primary); font: inherit; font-weight: 600; cursor: pointer; }
.lbk-button[disabled] { opacity: 0.6; cursor: progress; }
.lbk-status { margin: 0; font-weight: 600; }
.lbk-status[data-state="success"] { color: var(--color-success); }
.lbk-status[data-state="error"] { color: var(--color-error); }
.lbk-hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }

.site-footer { background: #15161a; color: #e9eaee; padding-block: 2rem; }
.site-footer a { color: #ffffff; }
.social { display: flex; flex-wrap: wrap; gap: 1rem; list-style: none; padding: 0; margin: 0.5rem 0; }
.small { font-size: 0.9rem; color: #b9bbc2; }
`;
}
