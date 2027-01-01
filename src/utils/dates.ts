import type { Trade } from '../types.ts';

const pad = (value: number) => String(value).padStart(2, '0');
const localClock = (instant: Date) => instant.toTimeString().slice(0, 8);

export function localDateTime(now = new Date()) {
  return {
    date: `${String(now.getFullYear()).padStart(4, '0')}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: localClock(now),
  };
}

function localOffset(instant: Date) {
  const offset = -instant.getTimezoneOffset();
  const abs = Math.abs(offset);
  return (offset < 0 ? '-' : '+') + pad(Math.floor(abs / 60)) + ':' + pad(abs % 60);
}

export function manualDateTime(date: string | null, now = new Date()) {
  const local = localDateTime(now);
  // Only a trade recorded today has a known instant in a repeated DST hour.
  if (date !== null && date !== local.date) return { date, time: local.time };
  return { date: local.date, time: local.time + localOffset(now) };
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + 'T00:00:00Z');
  return Number.isFinite(day.valueOf()) && day.toISOString().startsWith(value);
}

// Older v2 exports can have a single-digit hour. New imports use a padded 24-hour clock.
const clock = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d)(\.\d{1,9})?)?\s*(AM|PM)?\s*(Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i;

export function validTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = clock.exec(value);
  return !!match && !match[5] && Number(match[1]) < 24;
}

type Stamp = Pick<Trade, 'date' | 'time'>;

export function parseTimestamp(value: string): Stamp | null {
  const stamp = value.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})(?:[T\s]+(.+))?$/);
  if (!stamp) return null;
  let date = stamp[1];
  if (date.includes('/')) {
    const [month, day, year] = date.split('/');
    date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  if (!validDate(date)) return null;
  if (!stamp[2]) return { date };

  const match = clock.exec(stamp[2]);
  if (!match) return null;
  const [, hour, minute, second, fraction = '', meridian, zone] = match;
  let h = Number(hour);
  if (meridian) {
    if (h < 1 || h > 12) return null;
    h = h % 12 + (meridian.toUpperCase() === 'PM' ? 12 : 0);
  } else if (h > 23) return null;
  const time = pad(h) + ':' + minute + (second ? ':' + second + fraction : '');
  if (!zone) return { date, time };

  // Convert once at import. Keep the local offset to distinguish a repeated DST hour.
  const instant = new Date(date + 'T' + time + zone.toUpperCase());
  if (!Number.isFinite(instant.valueOf())) return null;
  const local = localDateTime(instant);
  if (!validDate(local.date)) return null;
  return { date: local.date, time: local.time + fraction + localOffset(instant) };
}

export function tradeTimeKeys({ date, time }: Stamp) {
  if (!time) return { date, wall: '', instant: '' };
  const [, hour, minute, second = '00', fraction = '', , zone = ''] = clock.exec(time)!;
  const wall = `${hour.padStart(2, '0')}:${minute}:${second}`;
  const instant = new Date(`${date}T${wall}${zone.toUpperCase()}`);
  // Convert the date and clock together when a zone change crosses midnight.
  // Keep unzoned input verbatim across spring gaps and the instant across fall folds.
  const local = zone ? localDateTime(instant) : { date, time: wall };
  return {
    date: local.date,
    wall: local.time,
    instant: instant.toISOString().slice(0, 19) + fraction.slice(1).padEnd(9, '0'),
  };
}

export function sortTime(stamp: Stamp) {
  return tradeTimeKeys(stamp).instant;
}

export function compareTrades(a: Stamp, b: Stamp) {
  return a.date.localeCompare(b.date) || sortTime(a).localeCompare(sortTime(b));
}
