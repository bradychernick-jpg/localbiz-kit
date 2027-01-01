#!/usr/bin/env node
import { readFile, writeFile, access } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { validateBusiness, localBusinessSchema, jsonLdScript, formatHours, getOpenStatus } from '../src/index.js';
import { buildSite } from '../src/site.js';

const HERE = dirname(fileURLToPath(import.meta.url));

const HELP = `localbiz: build and check small business websites

Usage:
  localbiz init [file]              Create a starter business.json to fill in
  localbiz validate [file]          Check a business.json for mistakes
  localbiz schema [file]            Print the JSON-LD <script> tag for the business
  localbiz hours [file]             Print the hours and whether it's open right now
  localbiz build [file] [--out dir] Build a responsive one-page website (default: ./site)

[file] defaults to ./business.json

Options:
  --out, -o <dir>   Output folder for "build"
  --force, -f       Let "init" overwrite an existing file
  --json            Machine-readable output for "validate" and "schema"
  --help, -h        Show this help
  --version, -v     Show the version
`;

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function loadBusiness(file) {
  const path = resolve(file);
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new UserError(`Can't find ${file}. Run "localbiz init" to create one.`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new UserError(`${file} isn't valid JSON: ${err.message}`);
  }
}

class UserError extends Error {}

function printIssues(result, out) {
  for (const e of result.errors) out(`  ✗ ${e.field}: ${e.message}`);
  for (const w of result.warnings) out(`  ! ${w.field}: ${w.message}`);
}

export async function main(argv = process.argv.slice(2), io = { log: console.log, error: console.error }) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      force: { type: 'boolean', short: 'f' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  if (values.version) {
    const pkg = JSON.parse(await readFile(join(HERE, '..', 'package.json'), 'utf8'));
    io.log(pkg.version);
    return 0;
  }

  const [command, fileArg] = positionals;
  if (values.help || !command) {
    io.log(HELP);
    return command || values.help ? 0 : 1;
  }
  const file = fileArg || 'business.json';

  switch (command) {
    case 'init': {
      if ((await exists(file)) && !values.force) throw new UserError(`${file} already exists. Use --force to overwrite it.`);
      const template = await readFile(join(HERE, '..', 'examples', 'business.json'), 'utf8');
      await writeFile(file, template, 'utf8');
      io.log(`Created ${file}. Fill in your business details, then run "localbiz validate".`);
      return 0;
    }

    case 'validate': {
      const result = validateBusiness(await loadBusiness(file));
      if (values.json) {
        io.log(JSON.stringify(result, null, 2));
      } else if (result.valid) {
        io.log(`✓ ${file} looks good${result.warnings.length ? `, with ${result.warnings.length} suggestion${result.warnings.length === 1 ? '' : 's'}:` : '.'}`);
        printIssues(result, io.log);
      } else {
        io.error(`✗ ${file} has ${result.errors.length} problem${result.errors.length === 1 ? '' : 's'}:`);
        printIssues(result, io.error);
      }
      return result.valid ? 0 : 1;
    }

    case 'schema': {
      const business = await loadBusiness(file);
      const result = validateBusiness(business);
      if (!result.valid) {
        io.error(`✗ Fix these first:`);
        printIssues({ errors: result.errors, warnings: [] }, io.error);
        return 1;
      }
      const data = localBusinessSchema(business);
      io.log(values.json ? JSON.stringify(data, null, 2) : jsonLdScript(data));
      return 0;
    }

    case 'hours': {
      const business = await loadBusiness(file);
      if (!business.hours) throw new UserError(`${file} has no "hours".`);
      for (const row of formatHours(business.hours)) io.log(`  ${row.days.padEnd(12)} ${row.hours}`);
      if (business.timeZone) {
        const status = getOpenStatus(business.hours, { timeZone: business.timeZone, specialHours: business.specialHours });
        io.log(`\n  Right now (${business.timeZone}): ${status.label}`);
      }
      return 0;
    }

    case 'build': {
      const business = await loadBusiness(file);
      const outDir = values.out || 'site';
      const result = validateBusiness(business);
      if (!result.valid) {
        io.error(`✗ ${file} has ${result.errors.length} problem${result.errors.length === 1 ? '' : 's'}:`);
        printIssues({ errors: result.errors, warnings: [] }, io.error);
        return 1;
      }
      const written = await buildSite(business, outDir);
      io.log(`✓ Built ${written.length} files in ${outDir}/`);
      if (result.warnings.length) {
        io.log('\nSuggestions:');
        printIssues({ errors: [], warnings: result.warnings }, io.log);
      }
      io.log(`\nOpen ${join(outDir, 'index.html')} in a browser, or upload the folder to any static host.`);
      return 0;
    }

    default:
      throw new UserError(`Unknown command "${command}". Run "localbiz --help".`);
  }
}

function isDirectRun() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  main().then(
    (code) => { process.exitCode = code; },
    (err) => {
      if (err instanceof UserError || err?.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') console.error(`✗ ${err.message}`);
      else console.error(err);
      process.exitCode = 1;
    },
  );
}
