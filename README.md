# localbiz-kit

**Zero-dependency tools for building small business websites that show up correctly in search.**

Most small business sites get the same few things wrong: structured data that doesn't match the real hours, an "open now" badge that uses the visitor's clock instead of the shop's, a contact form that breaks for screen readers, and no sitemap. `localbiz-kit` fixes those from one plain JSON file that describes the business.

- **Structured data.** schema.org `LocalBusiness` JSON-LD (or any subtype, like `Plumber` or `Bakery`) with address, geo, hours, holiday hours, services, service area and social profiles, escaped safely for `<script>` tags.
- **Opening hours that are actually right.** Write hours the way people do (`"9am-5pm"`, `"mon-fri"`, `"18:00-02:00"`, split shifts, `"24h"`). Get Google's `OpeningHoursSpecification`, a grouped hours table, and an **"Open now · closes 5:00 PM"** status computed in the **business's time zone**.
- **SEO tags.** Title, description, canonical, Open Graph and Twitter card tags, with length warnings.
- **Sitemap and robots.txt.**
- **Accessible contact form.** Works with no JavaScript. With JavaScript: inline errors linked with `aria-describedby`, focus on the first problem, a live status message, a spam honeypot, and background sending. Works with Formspree, Netlify Forms or any endpoint that accepts a POST.
- **Config checker.** Readable errors and suggestions before you publish.
- **One-page site builder.** `npx localbiz build` turns the JSON file into a responsive, accessible, static site you can host anywhere (GitHub Pages, Netlify, any web host).

It has no runtime dependencies. The core runs in Node and the browser.

## Install

```sh
npm install localbiz-kit
```

Requires Node.js 20 or newer.

## Quick start: build a site from a JSON file

```sh
npx localbiz init            # creates business.json with an example to edit
npx localbiz validate        # checks it for mistakes
npx localbiz build --out site
```

Open `site/index.html`, or upload the `site` folder to any static host. The output is plain HTML, CSS and a few small ES modules: no build step and no framework.

A `business.json` looks like this (see [`examples/business.json`](examples/business.json) for every field):

```json
{
  "name": "Maple Street Bakery",
  "type": "Bakery",
  "description": "A neighborhood bakery making sourdough and custom cakes every morning.",
  "url": "https://maplestreetbakery.example.com/",
  "phone": "(555) 010-0199",
  "address": { "street": "123 Maple St", "city": "Springfield", "region": "IL", "postalCode": "62701", "country": "US" },
  "timeZone": "America/Chicago",
  "hours": { "tue-fri": "7:00-17:00", "sat": "8:00-14:00", "sun": "8:00-12:00", "mon": "closed" },
  "specialHours": [{ "date": "2027-12-25", "hours": "closed", "label": "Christmas Day" }],
  "services": [{ "name": "Custom cakes", "description": "Order 5 days ahead.", "price": "From $45" }],
  "contactForm": { "provider": "formspree", "action": "https://formspree.io/f/your-form-id" }
}
```

Businesses that travel to customers (plumbers, cleaners, mobile detailers) can leave out `address` and give `areaServed` instead. See [`examples/service-area-business.json`](examples/service-area-business.json).

## Use it as a library

Already have a site, or use Astro, Eleventy, Next.js or plain HTML? Use just the parts you need.

### Structured data

```js
import { localBusinessSchema, jsonLdScript } from 'localbiz-kit';

const html = jsonLdScript(localBusinessSchema(business));
// <script type="application/ld+json"> { "@context": "https://schema.org", "@type": "Bakery", ... } </script>
```

Test the output with Google's [Rich Results Test](https://search.google.com/test/rich-results) or the [Schema Markup Validator](https://validator.schema.org/).

### Opening hours and "open now"

```js
import { getOpenStatus, formatHours } from 'localbiz-kit';

const hours = { 'mon-fri': '9am-5pm', sat: '10:00-14:00', sun: 'closed' };

getOpenStatus(hours, { timeZone: 'America/Chicago' });
// { isOpen: true, closesAt: '5:00 PM', label: 'Open now · closes 5:00 PM' }
// or { isOpen: false, opensAt: '9:00 AM', opensDay: 'Monday', label: 'Closed · opens Mon 9:00 AM' }

formatHours(hours);
// [ { days: 'Mon – Fri', hours: '9:00 AM – 5:00 PM', ... },
//   { days: 'Sat', hours: '10:00 AM – 2:00 PM', ... },
//   { days: 'Sun', hours: 'Closed', ... } ]
```

`getOpenStatus` handles split shifts, hours past midnight, back-to-back 24-hour days and holiday dates in `specialHours`. Pass `now` to check any moment, and `clock: '24h'` for 24-hour labels.

Hours format, in short:

| You write | Meaning |
| --- | --- |
| `"9:00-17:00"`, `"9am-5pm"`, `"9-5pm"` | one range (`9-5pm` means 9 AM to 5 PM) |
| `"9:00-12:00, 13:00-17:00"` | closed for lunch |
| `"18:00-02:00"` | closes after midnight |
| `"24h"` | open all day |
| `"closed"` (or leave the day out) | closed |

Day keys can be `mon`…`sun`, full names, ranges like `mon-fri` or `fri-mon`, or `weekdays`, `weekends`, `daily`. For late-night places, write both halves with am/pm (`"10pm-2am"`), since `"10-2am"` reads as 10 AM.

### SEO tags, sitemap and robots.txt

```js
import { metaTags, seoWarnings, sitemapXml, robotsTxt } from 'localbiz-kit';

metaTags({
  title: 'Maple Street Bakery | Springfield, IL',
  description: 'Sourdough, pastries and custom cakes baked fresh every morning.',
  url: 'https://maplestreetbakery.example.com/',
  image: '/images/storefront.jpg',
  siteName: 'Maple Street Bakery',
});

seoWarnings({ title, description }); // [] or readable warnings about length

sitemapXml(['https://example.com/', { loc: 'https://example.com/menu', lastmod: '2027-01-15' }]);
robotsTxt({ sitemap: 'https://example.com/sitemap.xml' });
```

### Accessible contact form

Render the markup anywhere (server, static site generator, or by hand):

```js
import { contactFormHtml } from 'localbiz-kit';

contactFormHtml({ action: 'https://formspree.io/f/your-form-id', provider: 'formspree' });
contactFormHtml({ provider: 'netlify', formName: 'contact' });
```

Then enhance it in the browser:

```js
import { enhanceAllContactForms } from 'localbiz-kit/browser';

enhanceAllContactForms(); // every form[data-lbk-contact] on the page
```

Without JavaScript the form still submits normally and the browser's built-in validation applies. The enhancer also works on a hand-written form: give it `data-lbk-contact` and a `[data-lbk-status]` element. It fires `lbk:success` and `lbk:error` events on the form.

### Live "open now" badge in the browser

```html
<p data-lbk-open-status
   data-lbk-time-zone="America/Chicago"
   data-lbk-hours='{"mon-fri":"9:00-17:00","sat":"10:00-14:00"}'></p>

<script type="module">
  import { mountAllOpenStatus } from 'localbiz-kit/browser';
  mountAllOpenStatus(); // updates every minute
</script>
```

### Check a config

```js
import { validateBusiness } from 'localbiz-kit';

const { valid, errors, warnings } = validateBusiness(business);
// errors:   [{ field: 'address.postalCode', message: 'address.postalCode is required.' }]
// warnings: [{ field: 'type', message: 'Type names are case-sensitive. Did you mean "Plumber"?' }]
```

### Build a site from code

```js
import { renderSite, buildSite } from 'localbiz-kit/site'; // Node only

const files = await renderSite(business); // { 'index.html': '...', 'assets/styles.css': '...', ... }
await buildSite(business, 'dist');
```

## CLI reference

```
localbiz init [file]              Create a starter business.json to fill in
localbiz validate [file]          Check a business.json for mistakes
localbiz schema [file]            Print the JSON-LD <script> tag for the business
localbiz hours [file]             Print the hours and whether it's open right now
localbiz build [file] [--out dir] Build a responsive one-page website (default: ./site)
```

`[file]` defaults to `./business.json`. `validate` and `schema` accept `--json`.

## What the generated site includes

- Mobile-first layout with a sticky header, tap-to-call and directions buttons
- One `<h1>`, landmarks, a skip link, visible focus styles, large buttons for phones, reduced-motion support
- Text color on your brand colors picked automatically for contrast
- LocalBusiness and WebSite JSON-LD, canonical and social preview tags
- Services, About, Hours (with live open status and holiday notes), Location or Service area, and Contact sections
- `sitemap.xml`, `robots.txt` and a `404.html`
- All business text is HTML-escaped, and URLs other than http(s), mailto and tel are dropped

Set `theme.primary` and `theme.accent` to hex colors to brand it. Edit `assets/styles.css` freely afterwards.

## What it deliberately doesn't do

- **No star ratings in structured data.** Google doesn't show review stars that a business publishes about itself on its own site, so adding them gains nothing and risks a manual action.
- **No tracking or third-party scripts** in the generated site.
- **It isn't a page builder or CMS.** It covers the pieces every local business site needs and stays out of the way for the rest.

## API reference

See [docs/api.md](docs/api.md). TypeScript types are included.

## Contributing

Bug reports, fixes and new business types are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2027 Brady Chernick
