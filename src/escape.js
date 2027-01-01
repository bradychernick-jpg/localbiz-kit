/** Small, dependency-free escaping helpers used across the kit. */

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for use inside HTML element content or a quoted attribute. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Escape text for XML (sitemaps). */
export function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);
}

/**
 * Serialize data as JSON that is safe to place inside a <script> element:
 * "<", ">" and "&" become unicode escapes, so "</script>" in a business
 * description can't break out of the tag. U+2028/2029 are escaped too.
 */
export function safeJson(data, space) {
  return JSON.stringify(data, null, space)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Keep only http(s), mailto: and tel: URLs (and relative paths), so a
 * "javascript:" value from a config file never lands in an href.
 * Returns an empty string for anything else.
 */
export function safeUrl(value) {
  const url = String(value ?? '').trim();
  if (url === '') return '';
  if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return '';
  return url; // relative path
}
