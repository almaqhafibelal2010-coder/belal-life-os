/**
 * Project Infinity Phase 18 — figures over time for the AI Intelligence Studio.
 *
 * Every figure is read from stored entries, day by day. A day without an entry
 * stays unknown and never counts as zero. Two kinds of figures exist:
 *   level   an average of the days with an entry (sleep, energy, drinks …)
 *   amount  a sum of what was entered (sets, study minutes, expenses …)
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { count, shortDate, date as longDate } from '../core/format.js';
import { isISODate } from '../core/utils.js';
import { MIN_SAMPLES, above, checkinOn, compareGroups, datesFrom, daysBetween, deviation, isRecord, list, mean, numeric, round, shift, total } from './health-core.js';
import { collectNights } from './sleep-intelligence.js';

const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const weekday = date => (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

/** Adds up a value per day; entries without a usable value are skipped. */
const perDay = (rows, value) => list(rows).reduce((map, row) => {
  const amount = isRecord(row) && isISODate(row.date) ? value(row) : null;
  return amount === null ? map : map.set(row.date, (map.get(row.date) ?? 0) + amount);
}, new Map());
const checkins = key => data => new Map(Object.keys(isRecord(data.daily) ? data.daily : {}).filter(isISODate).map(date => [date, checkinOn(data, date)?.[key] ?? null]).filter(([, value]) => value !== null));
const spending = type => data => perDay(data.financeEntries, row => row.type === type ? above(row.amount) : null);

/** `least` is the smallest difference that is called a change; the same limits as on the health page. */
const figure = (id, area, label, unit, kind, least, read, options = {}) => Object.freeze({ id, area, label, unit, kind, least, read, digits:kind === 'level' ? 1 : 0, chart:kind === 'level' ? 'line' : 'column', ...options });
export const STUDIO_FIGURES = Object.freeze([
  figure('training-sessions', 'training', 'Trainingseinheiten', '', 'amount', 1, data => perDay(data.workoutSessions, () => 1)),
  figure('training-sets', 'training', 'Dokumentierte Sätze', 'Sätze', 'amount', 4, data => perDay(data.exerciseLogs, row => above(row.sets))),
  figure('sleep-hours', 'sleep', 'Schlafdauer', 'h', 'level', 0.25, data => new Map(collectNights(data).map(night => [night.date, night.hours]))),
  figure('energy', 'recovery', 'Energie im Check-in', 'von 5', 'level', 0.3, checkins('energy')),
  figure('stress', 'recovery', 'Stress im Check-in', 'von 5', 'level', 0.3, checkins('stress')),
  figure('soreness', 'recovery', 'Muskelkater im Check-in', 'von 5', 'level', 0.3, checkins('soreness')),
  figure('meals', 'nutrition', 'Mahlzeiten pro Tag mit Eintrag', '', 'level', 0.3, data => perDay(data.nutritionEntries, () => 1), { chart:'column' }),
  figure('drinks', 'hydration', 'Getränke pro Tag mit Eintrag', 'ml', 'level', 150, data => new Map(Object.entries(isRecord(data.waterByDate) ? data.waterByDate : {}).filter(([date, value]) => isISODate(date) && above(value) !== null).map(([date, value]) => [date, numeric(value)])), { digits:0, chart:'column' }),
  figure('routines', 'habits', 'Abgehakte Routinen', '', 'amount', 2, data => new Map(Object.entries(isRecord(data.habitChecks) ? data.habitChecks : {}).filter(([date, ids]) => isISODate(date) && list(ids).length).map(([date, ids]) => [date, new Set(ids).size]))),
  figure('study-minutes', 'learning', 'Lernzeit', 'min', 'amount', 30, data => perDay(data.studySessions, row => above(row.duration))),
  figure('tasks-done', 'tasks', 'Erledigte Aufgaben', '', 'amount', 2, data => perDay(data.tasks, row => row.done ? 1 : null)),
  figure('expenses', 'finance', 'Erfasste Ausgaben', '€', 'amount', 5, spending('Ausgabe'), { digits:2 }),
  figure('income', 'finance', 'Erfasste Einnahmen', '€', 'amount', 5, spending('Einnahme'), { digits:2 }),
  figure('matches', 'tableTennis', 'Matches', '', 'amount', 1, data => perDay(data.tableTennis?.matches, () => 1)),
  figure('rating', 'tableTennis', 'QTTR-Wert', '', 'level', 5, data => new Map(list(data.tableTennis?.ratingHistory).filter(row => isISODate(row?.date) && above(row.rating) !== null).map(row => [row.date, numeric(row.rating)])), { digits:0 }),
]);

/** The exercise with the most weight entries, as its own figure. */
export function strongestExercise(data) {
  const rows = list(data.exerciseLogs).filter(row => isISODate(row?.date) && row.exercise && above(row.weight) !== null), names = new Map();
  rows.forEach(row => names.set(row.exercise, (names.get(row.exercise) ?? 0) + 1));
  const [name, entries] = [...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  if (!name || entries < 3) return null;
  return figure('exercise-weight', 'training', `${name}, höchstes Gewicht`, 'kg', 'level', 1, () => rows.filter(row => row.exercise === name).reduce((map, row) => map.set(row.date, Math.max(map.get(row.date) ?? 0, numeric(row.weight))), new Map()));
}

const inside = (values, start, end) => [...values].filter(([date]) => date >= start && date <= end).sort((a, b) => a[0].localeCompare(b[0]));

/** Plain statistics of one period. `value` is the average or the sum, depending on the figure. */
export function describeFigure(item, values, { start, end }) {
  const rows = inside(values, start, end), numbers = rows.map(([, value]) => value), sorted = [...numbers].sort((a, b) => a - b), middle = sorted.length >> 1;
  if (!rows.length) return { n:0, value:null, mean:null, median:null, low:null, high:null, spread:null, perWeek:null };
  const edge = pick => { const value = pick(...numbers), [date] = rows.find(row => row[1] === value); return { value:round(value, 2), date }; };
  return {
    n:rows.length, value:round(item.kind === 'level' ? mean(numbers) : total(numbers), 2), mean:round(mean(numbers), 2), median:round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2, 2),
    low:edge(Math.min), high:edge(Math.max), spread:numbers.length >= MIN_SAMPLES.average ? round(deviation(numbers), 2) : null,
    perWeek:item.kind === 'amount' ? round(total(numbers) / ((daysBetween(start, end) + 1) / 7), 1) : null,
  };
}

/** Now against another period of the same length. Without enough entries there is a reason, not a number. */
export function compareFigure(item, values, now, before) {
  const current = describeFigure(item, values, now), earlier = describeFigure(item, values, before), least = item.kind === 'level' ? MIN_SAMPLES.average : 1;
  const reason = !current.n ? 'no-entries' : current.n < least ? 'too-few-now' : !earlier.n ? 'previous-empty' : earlier.n < least ? 'too-few-before' : null;
  const change = reason ? null : round(current.value - earlier.value, 2);
  return { figure:item, now:current, before:earlier, change, reason, state:reason ? 'open' : Math.abs(change) < item.least ? 'same' : change > 0 ? 'more' : 'less' };
}

/** Equal steps from the first day on, so that two periods can be laid next to each other. */
function chunks(start, end, size) {
  const all = datesFrom(start, end), parts = [];
  for (let index = 0; index < all.length; index += size) parts.push(all.slice(index, index + size));
  return parts;
}
const valueOf = (item, values, days) => { const known = days.map(date => values.get(date)).filter(value => value !== undefined); return known.length ? round(item.kind === 'level' ? mean(known) : total(known), 2) : null; };

/** Days up to four weeks, weeks up to a quarter, calendar months beyond that. */
export function timeline(item, values, { start, end }) {
  const length = daysBetween(start, end) + 1;
  if (length <= 28) return { column:'Tag', items:datesFrom(start, end).map(date => ({ text:`${DAY_SHORT[weekday(date)]}, ${longDate(date)}`, tick:length <= 7 ? DAY_SHORT[weekday(date)] : shortDate(date), value:valueOf(item, values, [date]) })) };
  if (length <= 120) {
    // Counted back from the last day, so the newest week is always complete.
    const parts = [];
    for (let last = end; last >= start; last = shift(last, -7)) parts.unshift(datesFrom(shift(last, -6) < start ? start : shift(last, -6), last));
    return { column:'Woche', items:parts.map(days => ({ text:`${longDate(days[0])} bis ${longDate(days.at(-1))}`, tick:shortDate(days[0]), value:valueOf(item, values, days), note:days.length < 7 ? `nur ${count(days.length, 'Tag', 'Tage')}` : '' })) };
  }
  const months = new Map();
  datesFrom(start, end).forEach(date => months.set(date.slice(0, 7), [...(months.get(date.slice(0, 7)) ?? []), date]));
  return { column:'Monat', items:[...months].map(([month, days]) => {
    const full = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate(), name = MONTHS[Number(month.slice(5)) - 1];
    return { text:`${name} ${month.slice(0, 4)}`, tick:`${name.slice(0, 3)} ${month.slice(2, 4)}`, value:valueOf(item, values, days), note:days.length < full ? `nur ${count(days.length, 'Tag', 'Tage')}` : '' };
  }) };
}

/** Two periods side by side: weekdays for one week, weeks for a month or quarter, four-week blocks for a year. */
export function sideBySide(item, values, now, before) {
  const length = daysBetween(now.start, now.end) + 1, size = length <= 7 ? 1 : length <= 120 ? 7 : 28, name = size === 1 ? 'Tag' : size === 7 ? 'Woche' : 'Vier Wochen';
  const old = chunks(before.start, before.end, size);
  return { column:name, items:chunks(now.start, now.end, size).map((days, index) => ({
    text:size === 1 ? DAY_NAMES[weekday(days[0])] : `${size === 7 ? 'Woche' : 'Abschnitt'} ${index + 1}`, tick:size === 1 ? DAY_SHORT[weekday(days[0])] : length <= 28 ? `Woche ${index + 1}` : `${index + 1}.`,
    values:[valueOf(item, values, days), valueOf(item, values, old[index] ?? [])], note:days.length < size ? `nur ${count(days.length, 'Tag', 'Tage')}` : '',
  })) };
}

/**
 * Direction of a longer development: the first third of the period against the
 * last third. Sums are compared by weeks with an entry. "up" and "down" need a
 * difference of at least half a standard deviation and the smallest change of the figure.
 */
export function developmentOf(item, values, { start, end }) {
  const third = Math.floor((daysBetween(start, end) + 1) / 3), early = { start, end:shift(start, third - 1) }, late = { start:shift(end, 1 - third), end };
  const samples = part => item.kind === 'level' ? inside(values, part.start, part.end).map(([, value]) => value)
    : chunks(part.start, part.end, 7).filter(days => days.length === 7).map(days => valueOf(item, values, days)).filter(value => value !== null);
  const first = samples(early), last = samples(late), least = item.kind === 'level' ? MIN_SAMPLES.group : MIN_SAMPLES.average;
  const base = { figure:item, first:round(mean(first), 2), last:round(mean(last), 2), nFirst:first.length, nLast:last.length, early, late, weekly:item.kind === 'amount' };
  if (first.length < least || last.length < least) return { ...base, difference:null, direction:null, reason:'too-few' };
  const difference = round(mean(last) - mean(first), 2);
  const spread = Math.sqrt((deviation(first) ** 2 * (first.length - 1) + deviation(last) ** 2 * (last.length - 1)) / (first.length + last.length - 2));
  const clear = Math.abs(difference) >= item.least / (item.kind === 'amount' ? 2 : 1) && Math.abs(difference) >= spread / 2;
  return { ...base, difference, direction:clear ? difference > 0 ? 'up' : 'down' : 'flat', reason:null };
}

/** Longest stretch of days without an entry between the first entry and the end of the period. */
export function longestGap(dates, { start, end }) {
  const known = new Set(dates), first = [...known].sort()[0];
  if (!first) return null;
  let best = null, run = null;
  for (const date of datesFrom(first > start ? first : start, end)) {
    if (known.has(date)) { run = null; continue; }
    run = run ? { ...run, to:date, days:run.days + 1 } : { from:date, to:date, days:1 };
    if (!best || run.days > best.days) best = run;
  }
  return best;
}
