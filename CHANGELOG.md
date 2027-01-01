# Changelog

All notable changes to this project are documented here. This project follows [Semantic Versioning](https://semver.org/).

## 0.1.0 (unreleased)

First version.

- `localBusinessSchema`, `websiteSchema`, `breadcrumbSchema` and `jsonLdScript` for schema.org structured data
- Opening hours: friendly parser, `formatHours`, `openingHoursSpecification`, and `getOpenStatus` in the business's time zone (split shifts, past midnight, holiday dates)
- `metaTags`, `seoWarnings`, `sitemapXml`, `robotsTxt`
- `validateBusiness` with readable errors and suggestions
- Accessible contact form: `contactFormHtml`, `validateContact`, and the browser enhancer `enhanceContactForm`
- `mountOpenStatus` browser badge
- `renderSite` / `buildSite` one-page site builder
- `localbiz` CLI: `init`, `validate`, `schema`, `hours`, `build`
- TypeScript definitions
