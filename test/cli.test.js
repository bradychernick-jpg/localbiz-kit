import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const BIN = fileURLToPath(new URL('../bin/localbiz.js', import.meta.url));

async function cli(args, cwd) {
  try {
    const { stdout, stderr } = await run(process.execPath, [BIN, ...args], { cwd });
    return { code: 0, stdout, stderr };
  } catch (err) {
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

test('init, validate, schema, hours and build work end to end', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lbk-cli-'));
  try {
    let r = await cli(['init'], dir);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Created business.json/);

    r = await cli(['init'], dir);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /already exists/);

    r = await cli(['validate'], dir);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /looks good/);

    r = await cli(['schema'], dir);
    assert.equal(r.code, 0);
    assert.match(r.stdout, /<script type="application\/ld\+json">/);

    r = await cli(['schema', '--json'], dir);
    assert.equal(JSON.parse(r.stdout)['@type'], 'Bakery');

    r = await cli(['hours'], dir);
    assert.match(r.stdout, /Tue – Fri\s+7:00 AM – 5:00 PM/);
    assert.match(r.stdout, /Right now \(America\/Chicago\): (Open|Closed)/);

    r = await cli(['build', '--out', 'public'], dir);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Built 11 files in public\//);
    assert.match(await readFile(join(dir, 'public', 'index.html'), 'utf8'), /<!doctype html>/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validate exits with 1 and lists problems', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lbk-cli-'));
  try {
    await writeFile(join(dir, 'bad.json'), JSON.stringify({ name: 'X', url: 'nope' }));
    const r = await cli(['validate', 'bad.json'], dir);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /url: url must be a full web address/);
    assert.match(r.stderr, /address: Give an address/);

    await writeFile(join(dir, 'broken.json'), '{ not json');
    const b = await cli(['validate', 'broken.json'], dir);
    assert.equal(b.code, 1);
    assert.match(b.stderr, /isn't valid JSON/);

    const build = await cli(['build', 'bad.json'], dir);
    assert.equal(build.code, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('help, version and unknown commands', async () => {
  const help = await cli(['--help']);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /Usage:/);
  const version = await cli(['--version']);
  assert.match(version.stdout, /^\d+\.\d+\.\d+/);
  const none = await cli([]);
  assert.equal(none.code, 1);
  const unknown = await cli(['launch']);
  assert.equal(unknown.code, 1);
  assert.match(unknown.stderr, /Unknown command/);
  const flag = await cli(['validate', '--nope']);
  assert.equal(flag.code, 1);
  assert.match(flag.stderr, /Unknown option/);
});
