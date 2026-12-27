/**
 * Project Infinity Phase 17 — shared rules for the health and performance modules.
 *
 * Every module uses the same windows, the same comparison rules and the same
 * thresholds, so their results can be combined (see health-review.js).
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { addDays, isISODate, mondayOf, toISO } from '../core/utils.js';

export const HEALTH_PERIODS = Object.freeze([7, 28, 90, 365]);
/** Below these numbers no average, comparison or relation is reported. */
export const MIN_SAMPLES = Object.freeze({ average:3, regularity:5, group:5, pairs:10 });
/** A difference counts as visible from half a standard deviation upwards. */
export const VISIBLE_EFFECT = 0.5;

export const list = value => Array.isArray(value) ? value : [];
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** null for everything that is not a finite number, including empty input. */
export const numeric = value => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
export const above = (value, limit = 0) => { const parsed = numeric(value); return parsed !== null && parsed > limit ? parsed : null; };
export const within = (value, min, max) => { const parsed = numeric(value); return parsed !== null && parsed >= min && parsed <= max ? parsed : null; };
export const round = (value, digits = 1) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
export const total = values => values.reduce((sum, value) => sum + value, 0);
export const mean = values => values.length ? total(values) / values.length : null;
export const distinct = values => new Set(values).size;
export const shift = (date, days) => toISO(addDays(date, days));
export const monday = date => toISO(mondayOf(date));
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
export const datesFrom = (start, end) => Array.from({ length:Math.max(0, daysBetween(start, end) + 1) }, (_, index) => shift(start, index));
/** 0 = Monday, 6 = Sunday, as in the training plan. */
export const weekdayOf = date => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

/** The window and the equally long window directly before it. */
export function windowFor(today, periodDays = 28) {
  const days = HEALTH_PERIODS.includes(periodDays) ? periodDays : 28;
  const start = shift(today, -(days - 1)), previousEnd = shift(start, -1);
  return { days, start, end:today, previousStart:shift(previousEnd, -(days - 1)), previousEnd };
}
export const inWindow = (date, start, end) => typeof date === 'string' && date >= start && date <= end;

/** Standard deviation of a sample (n − 1). */
export function deviation(values) {
  if (values.length < 2) return null;
  const average = mean(values);
  return Math.sqrt(total(values.map(value => (value - average) ** 2)) / (values.length - 1));
}

/** "23:45" → 1425; anything else → null. */
export function clockMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? ''));
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
export const clockText = minutes => { const value = ((Math.round(minutes) % 1440) + 1440) % 1440; return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`; };

/**
 * Typical time and its spread. `from` is the hour at which the counted day
 * begins, so 23:30 and 00:30 average to midnight and not to noon.
 */
export function clockPattern(minutes, from = 0) {
  if (minutes.length < MIN_SAMPLES.regularity) return { n:minutes.length, typical:null, spread:null };
  const offset = from * 60, moved = minutes.map(value => (value - offset + 1440) % 1440), average = mean(moved);
  return { n:minutes.length, typical:clockText(average + offset), minutes:Math.round((average + offset) % 1440), spread:Math.round(mean(moved.map(value => Math.abs(value - average)))) };
}

/** Average now and before. No comparison without enough values on both sides. */
export function compareAverages(now, before, digits = 1, minimum = MIN_SAMPLES.average) {
  const value = round(mean(now), digits), previous = round(mean(before), digits);
  const reason = !now.length ? 'no-entries' : now.length < minimum ? 'too-few-now' : !before.length ? 'previous-empty' : before.length < minimum ? 'too-few-before' : null;
  return { value, n:now.length, previous, previousN:before.length, change:reason ? null : round(value - previous, digits), reason };
}

/** Pearson correlation; needs at least ten days on which both values exist. */
export function correlate(pairs) {
  const valid = pairs.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), n = valid.length;
  if (n < MIN_SAMPLES.pairs) return { n, r:null, reason:'too-few-days' };
  const meanX = mean(valid.map(pair => pair[0])), meanY = mean(valid.map(pair => pair[1]));
  const spreadX = Math.sqrt(total(valid.map(([x]) => (x - meanX) ** 2))), spreadY = Math.sqrt(total(valid.map(([, y]) => (y - meanY) ** 2)));
  if (!spreadX || !spreadY) return { n, r:null, reason:'no-variation' };
  return { n, r:round(Math.max(-1, Math.min(1, total(valid.map(([x, y]) => (x - meanX) * (y - meanY))) / (spreadX * spreadY))), 2), reason:null };
}

/**
 * Compares two groups of days. "visible" only means that the averages differ by
 * at least half a standard deviation. It is neither a significance test nor a cause.
 */
export function compareGroups(first, second, digits = 1) {
  const base = { a:{ n:first.length, value:round(mean(first), digits) }, b:{ n:second.length, value:round(mean(second), digits) }, difference:null, visible:null };
  if (first.length < MIN_SAMPLES.group || second.length < MIN_SAMPLES.group) return { ...base, reason:'too-few-days' };
  const difference = mean(first) - mean(second);
  const variance = (deviation(first) ** 2 * (first.length - 1) + deviation(second) ** 2 * (second.length - 1)) / (first.length + second.length - 2);
  return { ...base, difference:round(difference, digits), visible:round(difference, digits) !== 0 && (variance === 0 || Math.abs(difference) / Math.sqrt(variance) >= VISIBLE_EFFECT), reason:null };
}

/**
 * Splits days at the median of `key`. With many equal values one side could be
 * empty, so equal values go to the side that gives the more even groups.
 */
export function splitByMedian(rows, key) {
  const sorted = rows.map(row => row[key]).sort((a, b) => a - b), n = sorted.length;
  if (!n) return { limit:null, low:[], high:[] };
  const limit = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const below = rows.filter(row => row[key] < limit), over = rows.filter(row => row[key] > limit);
  return below.length >= over.length ? { limit, low:below, high:rows.filter(row => row[key] >= limit) } : { limit, low:rows.filter(row => row[key] <= limit), high:over };
}

/** Calendar weeks of a window, oldest first. The running week is marked. */
export function weeksOf(period) {
  const weeks = [];
  for (let start = monday(period.start); start <= period.end; start = shift(start, 7)) {
    const end = shift(start, 6);
    weeks.push({ start, end, running:end >= period.end, partial:start < period.start || end > period.end });
  }
  return weeks;
}

export const validDate = (value, today) => isISODate(value) && value <= today;

/** Marks check-ins made with the explained scale. */
export const CHECKIN_SCALE = 2;
export const SESSION_FEELINGS = Object.freeze({ gut:'Gut erholt', normal:'Normal', 'müde':'Müde', pause:'Regeneration / Pause' });
export function checkinOn(data, date) {
  const row = data.daily?.[date]?.wellbeing;
  if (!isRecord(row)) return null;
  const result = { date, energy:within(row.energy, 1, 5), stress:within(row.stress, 1, 5), focus:within(row.focus, 1, 5), soreness:row.scale === CHECKIN_SCALE ? within(row.soreness, 1, 5) : null, unclearSoreness:row.scale !== CHECKIN_SCALE && within(row.soreness, 1, 5) !== null };
  return result.energy === null && result.stress === null && result.focus === null && result.soreness === null && !result.unclearSoreness ? null : result;
}
/** "normal" was the preset before Phase 17 and is only used if chosen on purpose. */
export const statedFeeling = session => !Object.hasOwn(SESSION_FEELINGS, session?.recovery ?? '') ? null : session.recovery !== 'normal' || session.recoveryStated === true ? session.recovery : null;
