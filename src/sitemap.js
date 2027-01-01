import { escapeXml } from './escape.js';

const CHANGEFREQ = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']);

/**
 * Build a sitemap.xml from page URLs.
 * @param {(string | { loc: string, lastmod?: string | Date, changefreq?: string, priority?: number })[]} pages
 * @returns {string}
 */
export function sitemapXml(pages) {
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('sitemapXml needs a list of at least one page URL.');
  const entries = pages.map((p) => {
    const page = typeof p === 'string' ? { loc: p } : p;
    let loc;
    try {
      loc = new URL(page.loc);
    } catch {
      throw new Error(`Sitemap URLs must be full addresses (https://...). Got "${page.loc}".`);
    }
    if (loc.protocol !== 'https:' && loc.protocol !== 'http:') throw new Error(`Sitemap URL must use http(s): "${page.loc}".`);
    const parts = [`    <loc>${escapeXml(loc.href)}</loc>`];
    if (page.lastmod) {
      const d = page.lastmod instanceof Date ? page.lastmod : new Date(page.lastmod);
      if (Number.isNaN(d.getTime())) throw new Error(`Invalid lastmod date "${page.lastmod}".`);
      parts.push(`    <lastmod>${d.toISOString().slice(0, 10)}</lastmod>`);
    }
    if (page.changefreq) {
      if (!CHANGEFREQ.has(page.changefreq)) throw new Error(`changefreq must be one of ${[...CHANGEFREQ].join(', ')}.`);
      parts.push(`    <changefreq>${page.changefreq}</changefreq>`);
    }
    if (page.priority !== undefined) {
      if (typeof page.priority !== 'number' || page.priority < 0 || page.priority > 1) throw new Error('priority must be a number from 0.0 to 1.0.');
      parts.push(`    <priority>${page.priority.toFixed(1)}</priority>`);
    }
    return `  <url>\n${parts.join('\n')}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

/**
 * Build a robots.txt that allows crawling and points to the sitemap.
 * @param {{ sitemap?: string, disallow?: string[], userAgent?: string }} [options]
 */
export function robotsTxt({ sitemap, disallow = [], userAgent = '*' } = {}) {
  const lines = [`User-agent: ${userAgent}`];
  if (disallow.length === 0) lines.push('Allow: /');
  for (const path of disallow) {
    if (!String(path).startsWith('/')) throw new Error(`robots.txt paths must start with "/": "${path}".`);
    lines.push(`Disallow: ${path}`);
  }
  if (sitemap) lines.push('', `Sitemap: ${new URL(sitemap).href}`);
  return `${lines.join('\n')}\n`;
}
