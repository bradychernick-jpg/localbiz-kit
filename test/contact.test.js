import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { contactFormHtml, validateContact, honeypotName } from '../src/index.js';
import { enhanceContactForm } from '../src/browser/index.js';

test('validateContact explains each problem', () => {
  const r = validateContact({ name: '', email: 'bad', phone: 'call me', message: '  ' });
  assert.equal(r.valid, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['email', 'message', 'name', 'phone']);
  assert.equal(r.errors.name, 'Please enter your name.');
  assert.equal(r.errors.message, 'Please enter your message.');
  assert.equal(validateContact({}, [{ name: 'q', label: 'What do you need?', required: true }]).errors.q, 'Please fill in this field.');
  assert.match(r.errors.email, /name@example.com/);

  const ok = validateContact({ name: 'Ana', email: 'ana@example.com', phone: '', message: 'Hi there' });
  assert.deepEqual(ok, { valid: true, errors: {} });
  assert.equal(validateContact({ name: 'Ana', email: 'ana@example.com', phone: '(920) 555-0100 x2', message: 'Hi' }).valid, true);
  assert.equal(validateContact({ name: 'A'.repeat(101), email: 'a@b.co', message: 'x' }).errors.name, 'Name must be 100 characters or fewer.');
});

test('contactFormHtml renders labelled, accessible fields', () => {
  const html = contactFormHtml({ action: 'https://formspree.io/f/abc', provider: 'formspree' });
  const doc = new JSDOM(html).window.document;
  const form = doc.querySelector('form');
  assert.equal(form.getAttribute('action'), 'https://formspree.io/f/abc');
  assert.equal(form.getAttribute('method'), 'POST');
  assert.equal(form.hasAttribute('novalidate'), false, 'native validation still works without JavaScript');
  for (const input of doc.querySelectorAll('.lbk-field input, .lbk-field textarea')) {
    assert.ok(doc.querySelector(`label[for="${input.id}"]`), `${input.name} has a label`);
  }
  assert.ok(doc.querySelector('[name="_gotcha"]'), 'Formspree honeypot');
  assert.equal(doc.querySelector('.lbk-hp').getAttribute('aria-hidden'), 'true');
  assert.equal(doc.querySelector('[data-lbk-status]').getAttribute('role'), 'status');
  assert.equal(doc.querySelector('#contact-form-email').getAttribute('type'), 'email');
  assert.equal(doc.querySelector('#contact-form-email').getAttribute('autocomplete'), 'email');
});

test('contactFormHtml supports Netlify Forms and refuses unsafe actions', () => {
  const html = contactFormHtml({ provider: 'netlify', formName: 'quote' });
  assert.match(html, /data-netlify="true"/);
  assert.match(html, /<input type="hidden" name="form-name" value="quote">/);
  assert.match(html, /netlify-honeypot="bot-field"/);
  assert.equal(honeypotName('netlify'), 'bot-field');
  assert.throws(() => contactFormHtml({ action: 'javascript:alert(1)' }), /action URL/);
  assert.throws(() => contactFormHtml({}), /action URL/);
});

// ---- Browser behaviour, in a simulated DOM ----

let window;
let form;

function setup(html = contactFormHtml({ action: 'https://forms.example/submit', provider: 'formspree' })) {
  const dom = new JSDOM(`<!doctype html><body>${html}</body>`, { url: 'https://shop.example/' });
  window = dom.window;
  // The enhancer uses these browser globals.
  globalThis.document = window.document;
  globalThis.FormData = window.FormData;
  globalThis.CustomEvent = window.CustomEvent;
  form = window.document.querySelector('form');
}

function fill(values) {
  for (const [name, value] of Object.entries(values)) form.elements.namedItem(name).value = value;
}

function submit() {
  form.dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
}

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => setup());

test('invalid submit shows inline errors, links them, and focuses the first', async () => {
  const calls = [];
  enhanceContactForm(form, { fetch: async (...args) => { calls.push(args); return { ok: true }; } });
  fill({ name: '', email: 'nope', message: 'Hello' });
  submit();
  await tick();

  assert.equal(calls.length, 0, 'nothing is sent');
  const name = form.elements.namedItem('name');
  assert.equal(name.getAttribute('aria-invalid'), 'true');
  assert.match(name.getAttribute('aria-describedby'), /contact-form-name-error/);
  const err = window.document.getElementById('contact-form-name-error');
  assert.equal(err.hidden, false);
  assert.equal(err.textContent, 'Please enter your name.');
  assert.equal(window.document.activeElement, name);
  assert.equal(form.querySelector('[data-lbk-status]').getAttribute('data-state'), 'error');
  assert.equal(form.noValidate, true);
});

test('fixing a field clears its error while typing', async () => {
  enhanceContactForm(form, { fetch: async () => ({ ok: true }) });
  fill({ name: '', email: 'ana@example.com', message: 'Hi' });
  submit();
  await tick();
  const name = form.elements.namedItem('name');
  name.value = 'Ana';
  name.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(name.hasAttribute('aria-invalid'), false);
  assert.equal(window.document.getElementById('contact-form-name-error').hidden, true);
});

test('valid submit posts the form, resets it and announces success', async () => {
  const calls = [];
  let succeeded = false;
  enhanceContactForm(form, {
    fetch: async (url, init) => { calls.push({ url, init }); return { ok: true }; },
    onSuccess: () => { succeeded = true; },
  });
  fill({ name: 'Ana', email: 'ana@example.com', message: 'Do you make gluten-free bread?' });
  submit();
  assert.equal(form.querySelector('button').disabled, true, 'button is disabled while sending');
  assert.equal(form.getAttribute('aria-busy'), 'true');
  await tick();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://forms.example/submit');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Accept, 'application/json');
  assert.equal(calls[0].init.body.get('email'), 'ana@example.com');
  assert.equal(form.elements.namedItem('name').value, '', 'form was reset');
  const status = form.querySelector('[data-lbk-status]');
  assert.equal(status.getAttribute('data-state'), 'success');
  assert.match(status.textContent, /Thanks/);
  assert.equal(form.querySelector('button').disabled, false);
  assert.equal(succeeded, true);
});

test('a failed send keeps what the visitor typed and shows an error', async () => {
  enhanceContactForm(form, { fetch: async () => ({ ok: false, status: 500 }) });
  fill({ name: 'Ana', email: 'ana@example.com', message: 'Hello' });
  submit();
  await tick();
  assert.equal(form.elements.namedItem('name').value, 'Ana');
  assert.equal(form.querySelector('[data-lbk-status]').getAttribute('data-state'), 'error');
  assert.match(form.querySelector('[data-lbk-status]').textContent, /didn't send/);
});

test('network errors are handled the same way', async () => {
  let reported;
  enhanceContactForm(form, { fetch: async () => { throw new Error('offline'); }, onError: (e) => { reported = e; } });
  fill({ name: 'Ana', email: 'ana@example.com', message: 'Hello' });
  submit();
  await tick();
  assert.equal(reported.message, 'offline');
  assert.equal(form.querySelector('[data-lbk-status]').getAttribute('data-state'), 'error');
});

test('bots that fill the honeypot get a fake success and nothing is sent', async () => {
  const calls = [];
  enhanceContactForm(form, { fetch: async (...a) => { calls.push(a); return { ok: true }; } });
  fill({ name: 'Bot', email: 'bot@example.com', message: 'spam', _gotcha: 'http://spam.example' });
  submit();
  await tick();
  assert.equal(calls.length, 0);
  assert.equal(form.querySelector('[data-lbk-status]').getAttribute('data-state'), 'success');
});

test('Netlify forms are sent URL-encoded to the page', async () => {
  setup(contactFormHtml({ provider: 'netlify', formName: 'contact' }));
  const calls = [];
  enhanceContactForm(form, { fetch: async (url, init) => { calls.push({ url, init }); return { ok: true }; } });
  fill({ name: 'Ana', email: 'ana@example.com', message: 'Hi' });
  submit();
  await tick();
  assert.equal(calls[0].url, '/');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.match(calls[0].init.body, /form-name=contact/);
  assert.match(calls[0].init.body, /email=ana%40example.com/);
});

test('works on a hand-written form without the generated markup', async () => {
  setup(`<form action="https://forms.example/x" data-lbk-contact>
    <label for="n">Your name</label><input id="n" name="fullname" required>
    <label for="e">Email</label><input id="e" name="email" type="email" required>
    <button type="submit">Send</button>
  </form>`);
  enhanceContactForm(form, { fetch: async () => ({ ok: true }) });
  fill({ fullname: '', email: 'a@b.co' });
  submit();
  await tick();
  const err = window.document.getElementById('n-error');
  assert.ok(err, 'an error element is created next to the field');
  assert.equal(err.textContent, 'Please enter your name.');
});

test('the returned function removes the enhancement', async () => {
  const stop = enhanceContactForm(form, { fetch: async () => ({ ok: true }) });
  stop();
  assert.equal(form.noValidate, false);
});
