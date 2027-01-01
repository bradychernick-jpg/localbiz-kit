/**
 * Drop-in script: enhances every contact form and open-status element on the
 * page once it has loaded.
 *   <script type="module" src="/assets/localbiz/browser/auto.js"></script>
 */
import { enhanceAllContactForms } from './contact-form.js';
import { mountAllOpenStatus } from './open-status.js';

function start() {
  enhanceAllContactForms(document);
  mountAllOpenStatus(document);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
