import { getOpenStatus } from '../hours.js';

/**
 * Show "Open now · closes 5:00 PM" or "Closed · opens Tue 7:00 AM" in an
 * element, computed in the business's time zone (not the visitor's), and keep
 * it current every minute.
 *
 * @param {HTMLElement} el
 * @param {{ hours: Record<string, string>, timeZone: string, specialHours?: { date: string, hours: string, validThrough?: string }[], clock?: '12h' | '24h', refreshMs?: number, now?: () => Date }} options
 * @returns {() => void} stop updating
 */
export function mountOpenStatus(el, options) {
  const { refreshMs = 60_000, now = () => new Date(), ...rest } = options;
  const render = () => {
    try {
      const status = getOpenStatus(rest.hours, { ...rest, now: now() });
      el.textContent = status.label;
      el.setAttribute('data-open', String(status.isOpen));
    } catch (err) {
      el.textContent = '';
      el.removeAttribute('data-open');
      console.warn('[localbiz-kit] Could not show open status:', err);
    }
  };
  render();
  const timer = refreshMs > 0 ? setInterval(render, refreshMs) : null;
  return () => {
    if (timer) clearInterval(timer);
  };
}

/**
 * Find every element with `data-lbk-open-status` and show its status. The
 * element carries its data in attributes:
 *
 *   <p data-lbk-open-status
 *      data-lbk-time-zone="America/Chicago"
 *      data-lbk-hours='{"mon-fri":"9:00-17:00","sat":"10:00-14:00"}'></p>
 *
 * Optional: data-lbk-special-hours='[{"date":"2027-12-25","hours":"closed"}]'
 * and data-lbk-clock="24h".
 */
export function mountAllOpenStatus(root = document) {
  const stops = [...root.querySelectorAll('[data-lbk-open-status]')].map((el) => {
    try {
      return mountOpenStatus(el, {
        hours: JSON.parse(el.getAttribute('data-lbk-hours') || '{}'),
        timeZone: el.getAttribute('data-lbk-time-zone'),
        specialHours: JSON.parse(el.getAttribute('data-lbk-special-hours') || '[]'),
        clock: el.getAttribute('data-lbk-clock') === '24h' ? '24h' : '12h',
      });
    } catch (err) {
      console.warn('[localbiz-kit] Bad data on an open-status element:', err);
      return () => {};
    }
  });
  return () => stops.forEach((stop) => stop());
}
