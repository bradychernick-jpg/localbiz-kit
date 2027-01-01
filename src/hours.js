/**
 * Opening hours: parse a friendly format, format it for people, and tell
 * whether a business is open right now in the business's own time zone.
 *
 * Friendly format (one entry per day, any missing day counts as closed):
 *
 *   {
 *     mon: "9:00-17:00",
 *     tue: "9am-5pm",
 *     wed: "9:00-12:00, 13:00-17:00",   // split shift
 *     fri: "18:00-02:00",               // past midnight
 *     sat: "24h",
 *     sun: "closed"
 *   }
 *
 * Works in Node and the browser. No dependencies.
 */

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const DAY_NAMES = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

const DAY_SHORT = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

const DAY_ALIASES = {
  mon: 'mon', monday: 'mon',
  tue: 'tue', tues: 'tue', tuesday: 'tue',
  wed: 'wed', weds: 'wed', wednesday: 'wed',
  thu: 'thu', thur: 'thu', thurs: 'thu', thursday: 'thu',
  fri: 'fri', friday: 'fri',
  sat: 'sat', saturday: 'sat',
  sun: 'sun', sunday: 'sun',
};

const MINUTES_PER_DAY = 24 * 60;

export class HoursError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HoursError';
  }
}

/**
 * Parse one time of day ("9", "9:30", "09:30", "9am", "9:30 pm", "noon",
 * "midnight", "24:00") into minutes after midnight.
 * @param {string} input
 * @returns {number}
 */
export function parseTime(input) {
  const raw = String(input).trim().toLowerCase().replace(/\./g, '');
  if (raw === 'noon') return 12 * 60;
  if (raw === 'midnight') return 0;

  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(raw);
  if (!match) throw new HoursError(`Could not read the time "${input}". Use a time like 9:00, 17:30 or 5pm.`);

  let hours = Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  const meridiem = match[3];

  if (minutes > 59) throw new HoursError(`Minutes must be 00-59 in "${input}".`);

  if (meridiem) {
    if (hours < 1 || hours > 12) throw new HoursError(`Hours must be 1-12 with am/pm in "${input}".`);
    if (hours === 12) hours = 0;
    if (meridiem.startsWith('p')) hours += 12;
  } else if (hours > 24 || (hours === 24 && minutes !== 0)) {
    throw new HoursError(`Hours must be 0-24 in "${input}".`);
  }

  return hours * 60 + minutes;
}

/**
 * Turn minutes after midnight into "HH:MM" (24-hour), as schema.org expects.
 * @param {number} minutes
 */
export function toHHMM(minutes) {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Turn minutes after midnight into a label people read, e.g. "9:00 AM" or "17:00".
 * @param {number} minutes
 * @param {{ clock?: '12h' | '24h' }} [options]
 */
export function formatTime(minutes, { clock = '12h' } = {}) {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h24 = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  if (clock === '24h') return `${String(h24).padStart(2, '0')}:${mm}`;
  const suffix = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

/**
 * Parse one day's value ("closed", "24h", "9-5pm", "9:00-12:00, 13:00-17:00").
 * Returns a sorted list of ranges in minutes. A range whose close is not after
 * its open runs past midnight into the next day (close gets +1440).
 * @param {string | null | undefined} value
 * @returns {{ open: number, close: number }[]}
 */
export function parseDayHours(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((v) => parseDayHours(v)).sort((a, b) => a.open - b.open);

  const raw = String(value).trim().toLowerCase();
  if (raw === '' || raw === 'closed' || raw === 'off') return [];
  if (raw === '24h' || raw === '24 hours' || raw === 'open 24 hours' || raw === '00:00-24:00') {
    return [{ open: 0, close: MINUTES_PER_DAY }];
  }

  const ranges = raw.split(/\s*[,;&]\s*|\s+and\s+/).filter(Boolean).map((part) => {
    const pieces = part.split(/\s*(?:-|–|—|\bto\b)\s*/);
    if (pieces.length !== 2 || !pieces[0] || !pieces[1]) {
      throw new HoursError(`Could not read the hours "${value}". Use a range like 9:00-17:00.`);
    }
    let [openRaw, closeRaw] = pieces;
    // "9-5pm": carry the close meridiem back to the open when the open has none.
    const closeMeridiem = /(am|pm|a|p)$/.exec(closeRaw.replace(/\./g, ''));
    if (closeMeridiem && !/(am|pm|a|p)$/.test(openRaw.replace(/\./g, ''))) {
      const openHour = Number(/^(\d{1,2})/.exec(openRaw)?.[1]);
      const closeHour = Number(/^(\d{1,2})/.exec(closeRaw)?.[1]);
      // "9-5pm" means 9am-5pm; "1-5pm" means 1pm-5pm.
      const sameHalf = closeMeridiem[1].startsWith('p') ? openHour < closeHour || openHour === 12 : true;
      openRaw += sameHalf ? closeMeridiem[1] : closeMeridiem[1].startsWith('p') ? 'am' : 'pm';
    }
    const open = parseTime(openRaw);
    let close = parseTime(closeRaw);
    if (open === MINUTES_PER_DAY) throw new HoursError(`A range can't open at 24:00 in "${value}".`);
    if (close <= open) close += MINUTES_PER_DAY; // runs past midnight
    return { open, close };
  });

  ranges.sort((a, b) => a.open - b.open);
  for (let i = 1; i < ranges.length; i += 1) {
    if (ranges[i].open < ranges[i - 1].close) {
      throw new HoursError(`The ranges in "${value}" overlap.`);
    }
  }
  return ranges;
}

/**
 * Accept friendly day keys ("Monday", "mon", "Mon-Fri", "weekdays", "weekends")
 * and return a full week of parsed ranges keyed mon..sun.
 * @param {Record<string, string | string[]>} hours
 * @returns {Record<string, { open: number, close: number }[]>}
 */
export function normalizeHours(hours = {}) {
  if (hours === null || typeof hours !== 'object' || Array.isArray(hours)) {
    throw new HoursError('Hours must be an object like { "mon": "9:00-17:00" }.');
  }
  const week = Object.fromEntries(DAY_KEYS.map((d) => [d, []]));
  const seen = new Set();

  for (const [key, value] of Object.entries(hours)) {
    const days = expandDayKey(key);
    const ranges = parseDayHours(value);
    for (const day of days) {
      if (seen.has(day)) throw new HoursError(`${DAY_NAMES[day]} is listed more than once in hours.`);
      seen.add(day);
      week[day] = ranges;
    }
  }
  return week;
}

function expandDayKey(key) {
  const k = String(key).trim().toLowerCase();
  if (k === 'weekdays') return DAY_KEYS.slice(0, 5);
  if (k === 'weekends' || k === 'weekend') return ['sat', 'sun'];
  if (k === 'daily' || k === 'everyday' || k === 'every day') return [...DAY_KEYS];

  const range = k.split(/\s*(?:-|–|—|\bto\b)\s*/);
  if (range.length === 2) {
    const start = DAY_ALIASES[range[0]];
    const end = DAY_ALIASES[range[1]];
    if (!start || !end) throw new HoursError(`Unknown day range "${key}". Use keys like mon, tue or mon-fri.`);
    const s = DAY_KEYS.indexOf(start);
    const e = DAY_KEYS.indexOf(end);
    const out = [];
    for (let i = s; ; i = (i + 1) % 7) {
      out.push(DAY_KEYS[i]);
      if (i === e) break;
    }
    return out;
  }

  const day = DAY_ALIASES[k];
  if (!day) throw new HoursError(`Unknown day "${key}". Use keys like mon, tue, wed or mon-fri.`);
  return [day];
}

/**
 * Check hours without throwing. Returns a list of readable problems.
 * @param {unknown} hours
 * @returns {string[]}
 */
export function hoursProblems(hours) {
  try {
    normalizeHours(/** @type {any} */ (hours));
    return [];
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)];
  }
}

/**
 * Group consecutive days that share the same hours, for display.
 * @param {Record<string, string | string[]>} hours
 * @param {{ clock?: '12h' | '24h', closedLabel?: string, openAllDayLabel?: string }} [options]
 * @returns {{ days: string, dayKeys: string[], hours: string }[]}
 */
export function formatHours(hours, { clock = '12h', closedLabel = 'Closed', openAllDayLabel = 'Open 24 hours' } = {}) {
  const week = normalizeHours(hours);
  const label = (ranges) => {
    if (ranges.length === 0) return closedLabel;
    if (ranges.length === 1 && ranges[0].open === 0 && ranges[0].close === MINUTES_PER_DAY) return openAllDayLabel;
    return ranges.map((r) => `${formatTime(r.open, { clock })} – ${formatTime(r.close, { clock })}`).join(', ');
  };

  const rows = [];
  for (const day of DAY_KEYS) {
    const text = label(week[day]);
    const last = rows[rows.length - 1];
    if (last && last.hours === text) last.dayKeys.push(day);
    else rows.push({ dayKeys: [day], hours: text });
  }
  return rows.map((row) => ({
    days: row.dayKeys.length === 1
      ? DAY_SHORT[row.dayKeys[0]]
      : row.dayKeys.length === 2
        ? `${DAY_SHORT[row.dayKeys[0]]}, ${DAY_SHORT[row.dayKeys[1]]}`
        : `${DAY_SHORT[row.dayKeys[0]]} – ${DAY_SHORT[row.dayKeys[row.dayKeys.length - 1]]}`,
    dayKeys: row.dayKeys,
    hours: row.hours,
  }));
}

/**
 * Build schema.org OpeningHoursSpecification entries (the format Google reads).
 * Days with identical hours are merged into one entry.
 * @param {Record<string, string | string[]>} hours
 * @param {{ date: string, hours: string, validThrough?: string }[]} [specialHours]
 */
export function openingHoursSpecification(hours, specialHours = []) {
  const week = normalizeHours(hours);
  const byRange = new Map();
  for (const day of DAY_KEYS) {
    for (const r of week[day]) {
      const opens = toHHMM(r.open);
      const closes = r.close === MINUTES_PER_DAY ? '23:59' : toHHMM(r.close);
      const key = `${opens}-${closes}`;
      if (!byRange.has(key)) byRange.set(key, { opens, closes, days: [] });
      byRange.get(key).days.push(DAY_NAMES[day]);
    }
  }

  const specs = [...byRange.values()].map(({ opens, closes, days }) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: days.length === 1 ? days[0] : days,
    opens,
    closes,
  }));

  for (const special of specialHours) {
    assertDate(special.date, 'specialHours date');
    const through = special.validThrough ?? special.date;
    assertDate(through, 'specialHours validThrough');
    const ranges = parseDayHours(special.hours);
    const base = { '@type': 'OpeningHoursSpecification', validFrom: special.date, validThrough: through };
    if (ranges.length === 0) {
      // Google's documented way to say "closed all day" for a date range.
      specs.push({ ...base, opens: '00:00', closes: '00:00' });
    } else {
      for (const r of ranges) {
        specs.push({ ...base, opens: toHHMM(r.open), closes: r.close === MINUTES_PER_DAY ? '23:59' : toHHMM(r.close) });
      }
    }
  }
  return specs;
}

function assertDate(value, what) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new HoursError(`${what} must be a date like 2027-12-25, got "${value}".`);
  }
}

/**
 * The local wall-clock date and time of an instant in an IANA time zone.
 * @param {Date} date
 * @param {string} timeZone e.g. "America/Chicago"
 */
export function zonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const day = DAY_ALIASES[parts.weekday.toLowerCase()];
  return {
    day,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute),
  };
}

function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function dayOf(isoDate) {
  return DAY_KEYS[(new Date(`${isoDate}T12:00:00Z`).getUTCDay() + 6) % 7];
}

function rangesForDate(week, special, isoDate) {
  const match = special.find((s) => isoDate >= s.date && isoDate <= (s.validThrough ?? s.date));
  return match ? parseDayHours(match.hours) : week[dayOf(isoDate)];
}

/**
 * Is the business open at a given moment, in its own time zone?
 * Handles split shifts, past-midnight hours and special dates (holidays).
 *
 * @param {Record<string, string | string[]>} hours
 * @param {{ timeZone: string, now?: Date, specialHours?: { date: string, hours: string, validThrough?: string }[], clock?: '12h' | '24h' }} options
 * @returns {{ isOpen: boolean, label: string, closesAt?: string, opensAt?: string, opensDay?: string }}
 */
export function getOpenStatus(hours, { timeZone, now = new Date(), specialHours = [], clock = '12h' } = /** @type {any} */ ({})) {
  if (!timeZone) throw new HoursError('getOpenStatus needs a timeZone, e.g. "America/Chicago", so it uses the business\'s local time.');
  const week = normalizeHours(hours);
  const here = zonedParts(now, timeZone);

  // A range that started yesterday may still be running after midnight.
  const yesterday = addDays(here.date, -1);
  const candidates = [
    ...rangesForDate(week, specialHours, yesterday).map((r) => ({ open: r.open - MINUTES_PER_DAY, close: r.close - MINUTES_PER_DAY })),
    ...rangesForDate(week, specialHours, here.date),
  ];
  const current = candidates.find((r) => here.minutes >= r.open && here.minutes < r.close);

  if (current) {
    // Follow back-to-back ranges (e.g. 24h days in a row) to the real closing time.
    let closeAbs = current.close;
    let guard = 0;
    while (closeAbs % MINUTES_PER_DAY === 0 && guard < 7) {
      const nextDate = addDays(here.date, closeAbs / MINUTES_PER_DAY);
      const next = rangesForDate(week, specialHours, nextDate).find((r) => r.open === 0);
      if (!next) break;
      closeAbs += next.close;
      guard += 1;
    }
    if (guard === 7) return { isOpen: true, label: 'Open 24 hours' };
    const closesAt = formatTime(closeAbs, { clock });
    return { isOpen: true, closesAt, label: `Open now · closes ${closesAt}` };
  }

  for (let offset = 0; offset <= 7; offset += 1) {
    const iso = addDays(here.date, offset);
    const next = rangesForDate(week, specialHours, iso).find((r) => offset > 0 || r.open > here.minutes);
    if (next) {
      const opensAt = formatTime(next.open, { clock });
      const opensDay = offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : DAY_NAMES[dayOf(iso)];
      const when = offset === 0 ? opensAt : `${opensDay === 'tomorrow' ? 'tomorrow' : DAY_SHORT[dayOf(iso)]} ${opensAt}`;
      return { isOpen: false, opensAt, opensDay, label: `Closed · opens ${when}` };
    }
  }
  return { isOpen: false, label: 'Closed' };
}

export { DAY_NAMES, DAY_SHORT };
