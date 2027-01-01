/**
 * Make a tel: link from a phone number as people write it.
 * "(920) 555-0100" -> "tel:+19205550100" when a country calling code is given
 * (default "1" for US/Canada numbers with 10 digits), otherwise digits only.
 * @param {string} phone
 * @param {{ countryCode?: string }} [options]
 */
export function telHref(phone, { countryCode = '1' } = {}) {
  const raw = String(phone ?? '').trim();
  const main = raw.split(/\s*(?:x|ext\.?|extension)\s*/i)[0];
  if (main.startsWith('+')) return `tel:+${main.replace(/\D/g, '')}`;
  let digits = main.replace(/\D/g, '');
  if (!digits) return '';
  if (countryCode === '1' && digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (countryCode === '1' && digits.length === 10) return `tel:+1${digits}`;
  return `tel:${digits}`;
}
