# API reference

```js
import { ... } from 'localbiz-kit';          // Node and browser
import { ... } from 'localbiz-kit/browser';  // DOM helpers
import { ... } from 'localbiz-kit/site';     // site builder, Node only
```

All functions are synchronous unless marked **async**. Full types are in [`types/`](../types).

## The business object

Every field is optional except `name`, and either `address` or `areaServed`.

| Field | Type | Notes |
| --- | --- | --- |
| `name` | string | Required |
| `type` | string | schema.org type such as `"Plumber"`, `"Bakery"`, `"Dentist"`. Defaults to `"LocalBusiness"`. See `BUSINESS_TYPES`. |
| `tagline` | string | Short line under the name; also used in the page title |
| `description` | string | One or two sentences. Used for the meta description. |
| `about` | string | Longer text; blank lines make paragraphs |
| `url` | string | Full address, e.g. `"https://example.com/"` |
| `phone`, `email` | string | |
| `address` | object | `street`, `city`, `region`, `postalCode`, `country` (two letters) |
| `geo` | object | `{ lat, lng }` |
| `areaServed` | string[] | Towns or regions for service-area businesses |
| `timeZone` | string | IANA name, e.g. `"America/Chicago"`. Needed for "open now". |
| `hours` | object | See [Hours format](#hours-format) |
| `specialHours` | object[] | `{ date, validThrough?, hours, label? }`, dates as `YYYY-MM-DD` |
| `services` | (string \| object)[] | `{ name, description?, price? }` |
| `priceRange` | string | e.g. `"$$"` |
| `currency` | string | e.g. `"USD"`; with a numeric service `price`, adds an Offer price |
| `paymentAccepted` | string \| string[] | |
| `logo`, `image` | string | Full URL or a path starting with `/` |
| `images` | string[] | Extra images for structured data |
| `social` | object | `{ facebook: "https://...", instagram: "https://..." }` |
| `lang`, `locale` | string | HTML `lang` (default `"en"`) and `og:locale` |
| `seo` | object | `{ title?, description? }` to override the generated ones |
| `theme` | object | `{ primary?, accent? }` hex colors for the generated site |
| `contactForm` | object | `{ provider?: 'formspree' \| 'netlify' \| 'generic', action?, formName?, submitLabel?, successMessage? }` |

## Hours format

```js
{
  'mon-fri': '9:00-17:00',          // day range
  sat: '9am-1pm',                   // am/pm
  sun: 'closed',                    // or leave it out
}
```

Day keys: `mon`…`sun`, full names (`Monday`), ranges (`mon-fri`, `fri-mon`), `weekdays`, `weekends`, `daily`. A day listed twice is an error.

Values: `"closed"`, `"24h"`, a range (`"9:00-17:00"`, `"9am-5pm"`, `"9-5pm"`, `"9 to 5pm"`), several ranges (`"9-12, 13-17"`), or a range past midnight (`"18:00-02:00"`). Overlapping ranges are an error.

## Structured data

### `localBusinessSchema(business)` → object
schema.org JSON-LD for the business. Empty fields are left out. Relative image paths become absolute using `url`. Star ratings are never added.

### `websiteSchema(business)` → object
schema.org `WebSite` with `name` and `url`. Throws if `url` is missing.

### `breadcrumbSchema(items)` → object
`items` is `[{ name, url }]` from the home page down.

### `jsonLdScript(data, { pretty = true })` → string
Wraps data in `<script type="application/ld+json">`. `<`, `>` and `&` are escaped so text can't close the tag.

## Hours

### `getOpenStatus(hours, { timeZone, now?, specialHours?, clock? })` → `{ isOpen, label, closesAt?, opensAt?, opensDay? }`
Whether the business is open at `now` (default: the current time) in `timeZone`. `label` is ready to show: `"Open now · closes 5:00 PM"`, `"Closed · opens 1:00 PM"`, `"Closed · opens tomorrow 9:00 AM"`, `"Closed · opens Mon 9:00 AM"`, `"Open 24 hours"` or `"Closed"`. `clock` is `'12h'` (default) or `'24h'`.

### `formatHours(hours, { clock?, closedLabel?, openAllDayLabel? })` → `{ days, dayKeys, hours }[]`
Rows for an hours table, with neighboring days that share hours grouped (`"Mon – Fri"`).

### `openingHoursSpecification(hours, specialHours?)` → object[]
schema.org `OpeningHoursSpecification` entries. Days with the same hours are merged. 24-hour days close at `23:59`; a date that is closed all day uses `opens` and `closes` of `00:00`, as Google documents.

### `normalizeHours(hours)` → `{ mon: TimeRange[], ... }`
A full week of ranges in minutes after midnight. Throws `HoursError` with a readable message.

### `hoursProblems(hours)` → string[]
The same checks without throwing.

### `parseDayHours(value)`, `parseTime(text)`, `formatTime(minutes, { clock })`, `zonedParts(date, timeZone)`
Lower-level helpers. `parseTime('5:30pm')` → `1050`.

## SEO

### `metaTags(page)` → string
`page`: `{ title, description?, url?, image?, imageAlt?, siteName?, type?, locale?, twitterCard?, noindex? }`. Returns `<title>`, description, canonical, Open Graph and Twitter tags, all escaped. A relative `image` is resolved against `url`.

### `seoWarnings({ title, description })` → string[]
Warnings when the title is over 60 characters or the description is over 160, or either is missing or very short.

### `sitemapXml(pages)` → string
`pages` is a list of URLs or `{ loc, lastmod?, changefreq?, priority? }`. URLs must be absolute.

### `robotsTxt({ sitemap?, disallow?, userAgent? })` → string

## Validation

### `validateBusiness(business)` → `{ valid, errors, warnings }`
Each issue is `{ field, message }`. Errors mean the data would be wrong; warnings are missing information that would help customers or search engines.

### `BUSINESS_TYPES` → string[]
Common schema.org LocalBusiness subtypes. Other valid schema.org types still work.

## Contact form

### `contactFormHtml(options)` → string
`options`: `{ action, provider?, formName?, fields?, submitLabel?, successMessage?, errorMessage?, id? }`. `action` is required except for Netlify. Renders labelled fields, error placeholders, a hidden honeypot and a live status region.

### `validateContact(values, fields?)` → `{ valid, errors }`
Server-safe validation with the same messages the browser shows. `errors` is keyed by field name.

### `DEFAULT_FIELDS`
Name, email, phone (optional) and message. Pass your own `fields` array of `{ name, label, noun?, type?, required?, autocomplete?, maxLength? }` to change them.

### `honeypotName(provider)` → string
`_gotcha` for Formspree, `bot-field` for Netlify, `website_url` otherwise.

## Browser (`localbiz-kit/browser`)

### `enhanceContactForm(form, { fields?, fetch?, onSuccess?, onError? })` → `stop()`
Adds inline validation and background sending. Netlify forms are posted URL-encoded; others as `FormData` with `Accept: application/json`. Dispatches `lbk:success` and `lbk:error` on the form.

### `enhanceAllContactForms(root = document, options?)` → `stop()`
Enhances every `form[data-lbk-contact]`.

### `mountOpenStatus(el, { hours, timeZone, specialHours?, clock?, refreshMs = 60000, now? })` → `stop()`
Writes the open status into `el` and sets `data-open="true|false"`.

### `mountAllOpenStatus(root = document)` → `stop()`
Mounts every `[data-lbk-open-status]` element, reading `data-lbk-hours`, `data-lbk-time-zone`, `data-lbk-special-hours` and `data-lbk-clock`.

### `auto.js`
`<script type="module" src=".../browser/auto.js">` runs both `enhanceAllContactForms` and `mountAllOpenStatus` when the page loads.

## Site builder (`localbiz-kit/site`)

### **async** `renderSite(business, { year? })` → `{ [path]: contents }`
Validates the business and returns every file of the one-page site. Writes nothing. Throws with a list of problems if the config is invalid.

### **async** `buildSite(business, outDir, { year? })` → string[]
Renders and writes the site into `outDir`.

### `readableTextColor(hex)` → `'#ffffff' | '#111111'`
Whichever has more contrast with the background.

## Utilities

`telHref(phone, { countryCode = '1' })`, `escapeHtml(text)`, `escapeXml(text)`, `safeJson(data, space?)`, `safeUrl(url)` (returns `''` for anything but http(s), mailto, tel or a relative path).
