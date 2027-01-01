import { validateContact, DEFAULT_FIELDS } from '../contact.js';

/**
 * Progressive enhancement for a contact form made by `contactFormHtml` (or
 * any form with the same structure). Without JavaScript the form still posts
 * normally. With it, you get:
 *  - inline, screen-reader friendly error messages
 *  - sending in the background with a status message
 *  - a spam trap (honeypot) check
 *
 * @param {HTMLFormElement} form
 * @param {{
 *   fields?: import('../contact.js').ContactField[],
 *   fetch?: typeof fetch,
 *   onSuccess?: (form: HTMLFormElement) => void,
 *   onError?: (error: unknown, form: HTMLFormElement) => void,
 * }} [options]
 * @returns {() => void} a function that removes the enhancement
 */
export function enhanceContactForm(form, options = {}) {
  const doFetch = options.fetch || globalThis.fetch?.bind(globalThis);
  if (!form || !doFetch || typeof FormData === 'undefined') return () => {};

  const fields = options.fields || fieldsFromForm(form);
  const status = form.querySelector('[data-lbk-status]');
  const button = form.querySelector('button[type="submit"], input[type="submit"]');
  const trap = form.getAttribute('data-lbk-honeypot');
  const successText = form.getAttribute('data-lbk-success') || 'Thanks! Your message was sent.';
  const errorText = form.getAttribute('data-lbk-error') || "Sorry, your message didn't send. Please try again.";
  let sending = false;

  form.noValidate = true; // we show our own, accessible messages instead

  const setStatus = (text, kind) => {
    if (!status) return;
    status.textContent = text;
    status.setAttribute('data-state', kind);
  };

  const showErrors = (errors) => {
    let first = null;
    for (const f of fields) {
      const control = form.elements.namedItem(f.name);
      if (!control || typeof control.setAttribute !== 'function') continue;
      const message = errors[f.name];
      const errorEl = ensureErrorElement(form, control);
      if (message) {
        control.setAttribute('aria-invalid', 'true');
        errorEl.textContent = message;
        errorEl.hidden = false;
        first = first || control;
      } else {
        control.removeAttribute('aria-invalid');
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
    }
    return first;
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    if (sending) return;

    const data = new FormData(form);
    if (trap && String(data.get(trap) || '').trim() !== '') {
      // A bot filled the hidden field. Pretend it worked and send nothing.
      form.reset();
      setStatus(successText, 'success');
      return;
    }

    const values = Object.fromEntries([...data.entries()].map(([k, v]) => [k, String(v)]));
    const { valid, errors } = validateContact(values, fields);
    const firstInvalid = showErrors(errors);
    if (!valid) {
      setStatus(`Please fix ${Object.keys(errors).length === 1 ? 'the highlighted field' : 'the highlighted fields'}.`, 'error');
      firstInvalid?.focus();
      return;
    }

    sending = true;
    form.setAttribute('aria-busy', 'true');
    if (button) button.disabled = true;
    setStatus('Sending…', 'sending');

    try {
      const isNetlify = form.hasAttribute('data-netlify');
      const response = await doFetch(form.getAttribute('action') || (isNetlify ? '/' : globalThis.location?.href), {
        method: 'POST',
        headers: isNetlify
          ? { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }
          : { Accept: 'application/json' },
        body: isNetlify ? new URLSearchParams(/** @type {any} */ (data)).toString() : data,
      });
      if (!response.ok) throw new Error(`The form service answered ${response.status}.`);
      form.reset();
      setStatus(successText, 'success');
      form.dispatchEvent(new CustomEvent('lbk:success', { bubbles: true }));
      options.onSuccess?.(form);
    } catch (error) {
      setStatus(errorText, 'error');
      form.dispatchEvent(new CustomEvent('lbk:error', { bubbles: true, detail: { error } }));
      options.onError?.(error, form);
    } finally {
      sending = false;
      form.removeAttribute('aria-busy');
      if (button) button.disabled = false;
    }
  };

  // Clear a field's error as soon as the visitor fixes it.
  const onInput = (event) => {
    const control = event.target;
    if (!control || control.getAttribute?.('aria-invalid') !== 'true') return;
    const field = fields.find((f) => f.name === control.name);
    if (!field) return;
    const { errors } = validateContact({ [field.name]: control.value }, [field]);
    if (!errors[field.name]) showErrors({ ...currentErrors(form, fields), [field.name]: undefined });
  };

  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', onInput);
  return () => {
    form.removeEventListener('submit', onSubmit);
    form.removeEventListener('input', onInput);
    form.noValidate = false;
  };
}

/** Enhance every `form[data-lbk-contact]` on the page. */
export function enhanceAllContactForms(root = document, options = {}) {
  const stops = [...root.querySelectorAll('form[data-lbk-contact]')].map((form) => enhanceContactForm(form, options));
  return () => stops.forEach((stop) => stop());
}

function fieldsFromForm(form) {
  const known = new Map(DEFAULT_FIELDS.map((f) => [f.name, f]));
  const trap = form.getAttribute('data-lbk-honeypot');
  return [...form.querySelectorAll('input, textarea, select')]
    .filter((el) => el.name && el.name !== trap && el.type !== 'hidden' && el.type !== 'submit')
    .map((el) => {
      const labelEl = el.id ? form.querySelector(`label[for="${cssEscape(el.id)}"]`) : null;
      const label = (labelEl?.textContent || known.get(el.name)?.label || el.name).replace(/\*/g, '').trim();
      return {
        name: el.name,
        label,
        noun: known.get(el.name)?.noun,
        type: el.tagName === 'TEXTAREA' ? 'textarea' : el.type,
        required: el.required,
        maxLength: el.maxLength > 0 ? el.maxLength : undefined,
      };
    });
}

function currentErrors(form, fields) {
  const out = {};
  for (const f of fields) {
    const control = form.elements.namedItem(f.name);
    if (control?.getAttribute?.('aria-invalid') === 'true') {
      out[f.name] = form.querySelector(`#${cssEscape(errorId(control))}`)?.textContent || 'Please check this field.';
    }
  }
  return out;
}

function errorId(control) {
  return `${control.id || control.name}-error`;
}

function ensureErrorElement(form, control) {
  const id = errorId(control);
  let el = form.querySelector(`#${cssEscape(id)}`);
  if (!el) {
    el = document.createElement('p');
    el.className = 'lbk-error';
    el.id = id;
    el.hidden = true;
    control.insertAdjacentElement('afterend', el);
  }
  const describedBy = new Set((control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  describedBy.add(id);
  control.setAttribute('aria-describedby', [...describedBy].join(' '));
  return el;
}

function cssEscape(value) {
  return globalThis.CSS?.escape ? CSS.escape(value) : String(value).replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
}
