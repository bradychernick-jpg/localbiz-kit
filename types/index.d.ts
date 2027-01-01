// Type definitions for localbiz-kit

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/**
 * Opening hours keyed by day. Keys may be single days ("mon", "Monday"),
 * ranges ("mon-fri"), or "weekdays", "weekends", "daily". Values are
 * "closed", "24h", or ranges like "9:00-17:00", "9am-5pm",
 * "9:00-12:00, 13:00-17:00" or "18:00-02:00" (past midnight).
 */
export type Hours = Record<string, string | string[]>;

export interface SpecialHours {
  /** First date, YYYY-MM-DD */
  date: string;
  /** Last date, YYYY-MM-DD (defaults to `date`) */
  validThrough?: string;
  /** "closed" or a range like "10:00-14:00" */
  hours: string;
  /** Shown on the generated site, e.g. "Christmas Day" */
  label?: string;
}

export interface Address {
  street: string;
  city: string;
  /** State or province */
  region: string;
  postalCode: string;
  /** Two-letter country code, e.g. "US" */
  country: string;
}

export interface Service {
  name: string;
  description?: string;
  /** Shown on the site. A number plus `Business.currency` is also added to structured data. */
  price?: string | number;
}

export interface Business {
  name: string;
  /** schema.org type, e.g. "Plumber", "Bakery". Defaults to "LocalBusiness". */
  type?: string;
  tagline?: string;
  description?: string;
  /** Longer text for an "About us" section. Blank lines start new paragraphs. */
  about?: string;
  /** Full site address, e.g. "https://example.com/" */
  url?: string;
  phone?: string;
  email?: string;
  /** Required unless `areaServed` is given (service-area businesses). */
  address?: Address;
  geo?: { lat: number; lng: number };
  areaServed?: string[];
  /** IANA time zone, e.g. "America/Chicago". Needed for "open now". */
  timeZone?: string;
  hours?: Hours;
  specialHours?: SpecialHours[];
  services?: (string | Service)[];
  priceRange?: string;
  currency?: string;
  paymentAccepted?: string | string[];
  logo?: string;
  image?: string;
  images?: string[];
  /** Profile URLs keyed by network name. */
  social?: Record<string, string>;
  lang?: string;
  locale?: string;
  seo?: { title?: string; description?: string };
  theme?: { primary?: string; accent?: string };
  contactForm?: {
    provider?: 'formspree' | 'netlify' | 'generic';
    action?: string;
    formName?: string;
    submitLabel?: string;
    successMessage?: string;
  };
}

export interface TimeRange {
  /** Minutes after midnight */
  open: number;
  /** Minutes after midnight; above 1440 when the range runs past midnight */
  close: number;
}

export interface OpenStatus {
  isOpen: boolean;
  /** e.g. "Open now · closes 5:00 PM" or "Closed · opens Tue 9:00 AM" */
  label: string;
  closesAt?: string;
  opensAt?: string;
  /** "today", "tomorrow" or a weekday name */
  opensDay?: string;
}

export type Clock = '12h' | '24h';

export declare const DAY_KEYS: DayKey[];
export declare class HoursError extends Error {}
export declare function parseTime(input: string): number;
export declare function parseDayHours(value: string | string[] | null | undefined): TimeRange[];
export declare function normalizeHours(hours: Hours): Record<DayKey, TimeRange[]>;
export declare function hoursProblems(hours: unknown): string[];
export declare function formatTime(minutes: number, options?: { clock?: Clock }): string;
export declare function formatHours(
  hours: Hours,
  options?: { clock?: Clock; closedLabel?: string; openAllDayLabel?: string },
): { days: string; dayKeys: DayKey[]; hours: string }[];
export declare function openingHoursSpecification(hours: Hours, specialHours?: SpecialHours[]): Record<string, unknown>[];
export declare function getOpenStatus(
  hours: Hours,
  options: { timeZone: string; now?: Date; specialHours?: SpecialHours[]; clock?: Clock },
): OpenStatus;
export declare function zonedParts(date: Date, timeZone: string): { day: DayKey; date: string; minutes: number };

export declare function localBusinessSchema(business: Business): Record<string, unknown>;
export declare function websiteSchema(business: Business): Record<string, unknown>;
export declare function breadcrumbSchema(items: { name: string; url: string }[]): Record<string, unknown>;
export declare function jsonLdScript(data: Record<string, unknown> | Record<string, unknown>[], options?: { pretty?: boolean }): string;

export interface PageMeta {
  title: string;
  description?: string;
  url?: string;
  image?: string;
  imageAlt?: string;
  siteName?: string;
  type?: string;
  locale?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  noindex?: boolean;
}
export declare function metaTags(page: PageMeta): string;
export declare function seoWarnings(page: { title?: string; description?: string }): string[];

export interface SitemapPage {
  loc: string;
  lastmod?: string | Date;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
}
export declare function sitemapXml(pages: (string | SitemapPage)[]): string;
export declare function robotsTxt(options?: { sitemap?: string; disallow?: string[]; userAgent?: string }): string;

export interface ValidationIssue {
  field: string;
  message: string;
}
export declare function validateBusiness(business: unknown): {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
};
export declare const BUSINESS_TYPES: string[];

export interface ContactField {
  name: string;
  label: string;
  /** Used in error messages when the label is a question */
  noun?: string;
  type?: 'text' | 'email' | 'tel' | 'textarea';
  required?: boolean;
  autocomplete?: string;
  maxLength?: number;
}
export declare const DEFAULT_FIELDS: ContactField[];
export declare function validateContact(
  values: Record<string, string>,
  fields?: ContactField[],
): { valid: boolean; errors: Record<string, string> };
export declare function contactFormHtml(options: {
  action?: string;
  provider?: 'formspree' | 'netlify' | 'generic';
  formName?: string;
  fields?: ContactField[];
  submitLabel?: string;
  successMessage?: string;
  errorMessage?: string;
  id?: string;
}): string;
export declare function honeypotName(provider?: 'formspree' | 'netlify' | 'generic'): string;

export declare function telHref(phone: string, options?: { countryCode?: string }): string;
export declare function escapeHtml(value: unknown): string;
export declare function escapeXml(value: unknown): string;
export declare function safeJson(data: unknown, space?: number): string;
export declare function safeUrl(value: unknown): string;
