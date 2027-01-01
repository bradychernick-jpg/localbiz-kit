import { escapeHtml, safeUrl } from './escape.js';

/**
 * Build the <head> tags every page needs for search and link previews:
 * title, description, canonical link, Open Graph and Twitter card tags.
 *
 * @param {{
 *   title: string,
 *   description?: string,
 *   url?: string,
 *   image?: string,
 *   imageAlt?: string,
 *   siteName?: string,
 *   type?: string,
 *   locale?: string,
 *   twitterCard?: 'summary' | 'summary_large_image',
 *   noindex?: boolean,
 * }} page
 * @returns {string} HTML for the <head>, one tag per line
 */
export function metaTags(page) {
  if (!page || !page.title) throw new Error('metaTags needs at least a title.');
  const image = page.image && page.url ? new URL(page.image, page.url).href : page.image;
  const url = safeUrl(page.url);
  const lines = [
    `<title>${escapeHtml(page.title)}</title>`,
    page.description && `<meta name="description" content="${escapeHtml(page.description)}">`,
    page.noindex && '<meta name="robots" content="noindex">',
    url && `<link rel="canonical" href="${escapeHtml(url)}">`,
    `<meta property="og:type" content="${escapeHtml(page.type || 'website')}">`,
    `<meta property="og:title" content="${escapeHtml(page.title)}">`,
    page.description && `<meta property="og:description" content="${escapeHtml(page.description)}">`,
    url && `<meta property="og:url" content="${escapeHtml(url)}">`,
    page.siteName && `<meta property="og:site_name" content="${escapeHtml(page.siteName)}">`,
    page.locale && `<meta property="og:locale" content="${escapeHtml(page.locale)}">`,
    image && `<meta property="og:image" content="${escapeHtml(safeUrl(image))}">`,
    image && page.imageAlt && `<meta property="og:image:alt" content="${escapeHtml(page.imageAlt)}">`,
    `<meta name="twitter:card" content="${escapeHtml(page.twitterCard || (image ? 'summary_large_image' : 'summary'))}">`,
    `<meta name="twitter:title" content="${escapeHtml(page.title)}">`,
    page.description && `<meta name="twitter:description" content="${escapeHtml(page.description)}">`,
    image && `<meta name="twitter:image" content="${escapeHtml(safeUrl(image))}">`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Length checks that match how search results usually display pages.
 * @param {{ title?: string, description?: string }} page
 * @returns {string[]} readable warnings (empty when fine)
 */
export function seoWarnings(page) {
  const out = [];
  const title = page?.title || '';
  const description = page?.description || '';
  if (!title) out.push('Missing title.');
  else if (title.length > 60) out.push(`Title is ${title.length} characters; search results usually cut titles after about 60.`);
  else if (title.length < 10) out.push('Title is very short; include what the business does and where.');
  if (!description) out.push('Missing meta description.');
  else if (description.length > 160) out.push(`Description is ${description.length} characters; search results usually cut it after about 155-160.`);
  else if (description.length < 50) out.push('Description is short; aim for one or two full sentences (about 120-155 characters).');
  return out;
}
