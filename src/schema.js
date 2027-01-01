import { openingHoursSpecification } from './hours.js';
import { safeJson, safeUrl } from './escape.js';

function absolute(url, base) {
  if (!url || !safeUrl(url)) return undefined;
  if (!base) return url;
  try {
    return new URL(url, base).href;
  } catch {
    return url;
  }
}

function clean(obj) {
  if (Array.isArray(obj)) return obj.map(clean).filter((v) => v !== undefined);
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      const c = clean(v);
      const empty = c === undefined || c === '' || (Array.isArray(c) && c.length === 0);
      if (!empty) out[k] = c;
    }
    return out;
  }
  return obj;
}

/**
 * Build schema.org structured data (JSON-LD) for a local business: name,
 * address, phone, hours, services, service area and social profiles.
 *
 * It deliberately leaves out star ratings: Google does not show review stars
 * that a business publishes about itself on its own site.
 *
 * @param {import('../types/index.js').Business} business
 * @returns {Record<string, unknown>}
 */
export function localBusinessSchema(business) {
  const b = business;
  const base = b.url;
  const id = base ? `${new URL(base).origin}${new URL(base).pathname.replace(/\/?$/, '/')}#business` : undefined;

  const images = [b.image, ...(Array.isArray(b.images) ? b.images : [])].filter(Boolean).map((u) => absolute(u, base));

  const services = (b.services || []).map((s) => (typeof s === 'string' ? { name: s } : s));

  return clean({
    '@context': 'https://schema.org',
    '@type': b.type || 'LocalBusiness',
    '@id': id,
    name: b.name,
    description: b.description,
    url: base,
    telephone: b.phone,
    email: b.email,
    logo: absolute(b.logo, base),
    image: images.length === 1 ? images[0] : images,
    priceRange: b.priceRange,
    paymentAccepted: Array.isArray(b.paymentAccepted) ? b.paymentAccepted.join(', ') : b.paymentAccepted,
    address: b.address && {
      '@type': 'PostalAddress',
      streetAddress: b.address.street,
      addressLocality: b.address.city,
      addressRegion: b.address.region,
      postalCode: b.address.postalCode,
      addressCountry: b.address.country,
    },
    geo: b.geo && { '@type': 'GeoCoordinates', latitude: b.geo.lat, longitude: b.geo.lng },
    areaServed: (b.areaServed || []).map((name) => ({ '@type': 'Place', name })),
    openingHoursSpecification: b.hours ? openingHoursSpecification(b.hours, b.specialHours || []) : undefined,
    sameAs: b.social ? Object.values(b.social).filter((u) => /^https?:/i.test(safeUrl(u))) : undefined,
    hasOfferCatalog: services.length
      ? {
          '@type': 'OfferCatalog',
          name: 'Services',
          itemListElement: services.map((s) => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: s.name, description: s.description },
            ...(typeof s.price === 'number' && b.currency ? { price: String(s.price), priceCurrency: b.currency } : {}),
          })),
        }
      : undefined,
  });
}

/**
 * schema.org WebSite data, which helps search engines show the site name.
 * @param {import('../types/index.js').Business} business
 */
export function websiteSchema(business) {
  if (!business.url) throw new Error('websiteSchema needs business.url.');
  return clean({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: business.name,
    url: business.url,
  });
}

/**
 * schema.org BreadcrumbList from [{ name, url }] in order from home.
 * @param {{ name: string, url: string }[]} items
 */
export function breadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
  };
}

/**
 * Wrap structured data in a <script type="application/ld+json"> tag, escaped
 * so text in the data can never close the tag early.
 * @param {Record<string, unknown> | Record<string, unknown>[]} data
 * @param {{ pretty?: boolean }} [options]
 */
export function jsonLdScript(data, { pretty = true } = {}) {
  return `<script type="application/ld+json">\n${safeJson(data, pretty ? 2 : undefined)}\n</script>`;
}
