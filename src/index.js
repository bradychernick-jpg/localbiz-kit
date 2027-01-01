/**
 * localbiz-kit: tools for building small business websites.
 * Everything exported here works in Node and in the browser.
 * For DOM helpers import "localbiz-kit/browser"; for the site builder
 * (Node only) import "localbiz-kit/site".
 */
export {
  DAY_KEYS,
  HoursError,
  parseTime,
  parseDayHours,
  normalizeHours,
  hoursProblems,
  formatTime,
  formatHours,
  openingHoursSpecification,
  getOpenStatus,
  zonedParts,
} from './hours.js';
export { localBusinessSchema, websiteSchema, breadcrumbSchema, jsonLdScript } from './schema.js';
export { metaTags, seoWarnings } from './meta.js';
export { sitemapXml, robotsTxt } from './sitemap.js';
export { validateBusiness, BUSINESS_TYPES } from './validate.js';
export { contactFormHtml, validateContact, honeypotName, DEFAULT_FIELDS } from './contact.js';
export { telHref } from './phone.js';
export { escapeHtml, escapeXml, safeJson, safeUrl } from './escape.js';
