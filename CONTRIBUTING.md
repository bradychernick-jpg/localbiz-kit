# Contributing to localbiz-kit

Thanks for helping. This project aims to stay small, dependable and dependency-free, so the best contributions fix something real that small business sites get wrong.

## Good first contributions

- A business type that's missing from `BUSINESS_TYPES` in `src/validate.js`
- An hours format people write that the parser can't read (open an issue with the exact text)
- Accessibility fixes in the generated site or the contact form
- Clearer error messages
- Docs and examples

If you're planning something bigger, please open an issue first so we can agree on the approach before you spend time on it.

## Setup

You need Node.js 20 or newer.

```sh
git clone https://github.com/bradychernick-jpg/localbiz-kit.git
cd localbiz-kit
npm install
npm test
```

Try the CLI against the example:

```sh
node bin/localbiz.js validate examples/business.json
node bin/localbiz.js build examples/business.json --out example-site
```

## Project layout

```
src/            library code (runs in Node and the browser)
src/browser/    DOM helpers: contact form enhancer, open-status badge
src/site.js     the one-page site builder (Node only)
bin/            the `localbiz` command
types/          TypeScript definitions
test/           tests (node:test, with jsdom for DOM code)
examples/       example business.json files
docs/           API reference
```

## Rules of thumb

- **No runtime dependencies.** Dev dependencies for testing are fine.
- **Everything in `src/` except `site.js` must run in the browser**, so don't import `node:` modules there.
- **Escape everything** that comes from a config file before it goes into HTML, XML or a `<script>` tag. Use the helpers in `src/escape.js`.
- **Add a test** for every bug fix and feature. Tests use the built-in `node:test` runner.
- **Keep messages readable.** Errors are read by people who may not be developers.
- Update `types/` and `docs/api.md` when you change a public function, and add a line to `CHANGELOG.md`.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Make your change with tests.
3. Run `npm test` and make sure it passes.
4. Open a pull request and fill in the template.

By contributing, you agree that your contributions are licensed under the MIT License.
