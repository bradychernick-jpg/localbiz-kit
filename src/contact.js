import { escapeHtml, safeUrl } from './escape.js';

/**
 * Contact form markup and validation. The markup works with no JavaScript at
 * all (a normal form POST). Add `enhanceContactForm` from
 * "localbiz-kit/browser" to get inline errors and sending without a page load.
 *
 * Works with any service that accepts a form POST: Formspree, Netlify Forms,
 * Basin, Getform, or your own endpoint.
 */

/**
 * @typedef {{ name: string, label: string, noun?: string, type?: 'text' | 'email' | 'tel' | 'textarea', required?: boolean, autocomplete?: string, maxLength?: number }} ContactField
 * `noun` is used in error messages ("Please enter your message.") when the label is a question.
 */

/** @type {ContactField[]} */
export const DEFAULT_FIELDS = [
  { name: 'name', label: 'Name', type: 'text', required: true, autocomplete: 'name', maxLength: 100 },
  { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email', maxLength: 200 },
  { name: 'phone', label: 'Phone (optional)', type: 'tel', required: false, autocomplete: 'tel', maxLength: 40 },
  { name: 'message', label: 'How can we help?', noun: 'message', type: 'textarea', required: true, maxLength: 5000 },
];

const HONEYPOT = {
  formspree: '_gotcha',
  netlify: 'bot-field',
  generic: 'website_url',
};

/** The hidden spam-trap field name used for each provider. */
export function honeypotName(provider = 'generic') {
  return HONEYPOT[provider] || HONEYPOT.generic;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validate submitted values. Returns readable messages keyed by field name.
 * Used by the browser enhancer, and safe to reuse on a server.
 * @param {Record<string, string>} values
 * @param {ContactField[]} [fields]
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateContact(values, fields = DEFAULT_FIELDS) {
  const errors = {};
  for (const field of fields) {
    const value = String(values?.[field.name] ?? '').trim();
    const label = field.label.replace(/\s*\(optional\)\s*$/i, '').replace(/[:*]\s*$/, '').trim();
    if (field.required && !value) {
      const noun = field.noun || (label.endsWith('?') ? '' : label.toLowerCase().replace(/^your\s+/, ''));
      errors[field.name] = noun ? `Please enter your ${noun}.` : 'Please fill in this field.';
      continue;
    }
    if (!value) continue;
    if (field.maxLength && value.length > field.maxLength) {
      errors[field.name] = `${label} must be ${field.maxLength} characters or fewer.`;
    } else if (field.type === 'email' && !EMAIL_RE.test(value)) {
      errors[field.name] = 'Please enter an email address like name@example.com.';
    } else if (field.type === 'tel' && (value.replace(/\D/g, '').length < 7 || /[^\d\s().+\-x]/i.test(value))) {
      errors[field.name] = 'Please enter a phone number, or leave it blank.';
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Render an accessible contact form.
 * @param {{
 *   action: string,
 *   provider?: 'formspree' | 'netlify' | 'generic',
 *   formName?: string,
 *   fields?: ContactField[],
 *   submitLabel?: string,
 *   successMessage?: string,
 *   errorMessage?: string,
 *   id?: string,
 * }} options
 * @returns {string}
 */
export function contactFormHtml(options) {
  const {
    action,
    provider = 'generic',
    formName = 'contact',
    fields = DEFAULT_FIELDS,
    submitLabel = 'Send message',
    successMessage = "Thanks! Your message was sent. We'll get back to you soon.",
    errorMessage = "Sorry, your message didn't send. Please try again, or call us.",
    id = 'contact-form',
  } = options || {};

  const href = safeUrl(action);
  if (!href && provider !== 'netlify') throw new Error('contactFormHtml needs an action URL (for example your Formspree endpoint).');

  const trap = honeypotName(provider);
  const attrs = [
    `id="${escapeHtml(id)}"`,
    'class="lbk-form"',
    `action="${escapeHtml(href || '/')}"`,
    'method="POST"',
    'data-lbk-contact',
    `data-lbk-success="${escapeHtml(successMessage)}"`,
    `data-lbk-error="${escapeHtml(errorMessage)}"`,
    `data-lbk-honeypot="${trap}"`,
  ];
  if (provider === 'netlify') attrs.push(`name="${escapeHtml(formName)}"`, 'data-netlify="true"', `netlify-honeypot="${trap}"`);

  const rows = fields.map((f) => {
    const fid = `${id}-${f.name}`;
    const common = [
      `id="${escapeHtml(fid)}"`,
      `name="${escapeHtml(f.name)}"`,
      f.required ? 'required' : '',
      f.autocomplete ? `autocomplete="${escapeHtml(f.autocomplete)}"` : '',
      f.maxLength ? `maxlength="${f.maxLength}"` : '',
    ].filter(Boolean).join(' ');
    const control = f.type === 'textarea'
      ? `<textarea ${common} rows="5"></textarea>`
      : `<input type="${escapeHtml(f.type || 'text')}" ${common}>`;
    return `  <div class="lbk-field">\n    <label for="${escapeHtml(fid)}">${escapeHtml(f.label)}${f.required ? ' <span class="lbk-required" aria-hidden="true">*</span>' : ''}</label>\n    ${control}\n    <p class="lbk-error" id="${escapeHtml(fid)}-error" hidden></p>\n  </div>`;
  });

  return [
    `<form ${attrs.join(' ')}>`,
    provider === 'netlify' ? `  <input type="hidden" name="form-name" value="${escapeHtml(formName)}">` : '',
    `  <div class="lbk-hp" aria-hidden="true">\n    <label>Leave this field empty <input type="text" name="${trap}" tabindex="-1" autocomplete="off"></label>\n  </div>`,
    ...rows,
    `  <button type="submit" class="lbk-button">${escapeHtml(submitLabel)}</button>`,
    '  <p class="lbk-status" role="status" aria-live="polite" data-lbk-status></p>',
    '</form>',
  ].filter(Boolean).join('\n');
}
