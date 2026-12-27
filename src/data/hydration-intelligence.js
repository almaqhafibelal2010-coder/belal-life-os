/**
 * Project Infinity Phase 17 — drinks: recording and analysis.
 *
 * `waterByDate` stays the daily total that all older functions use. New drinks
 * are additionally stored one by one with time and kind (`drinkEntries`).
 * No amount is presented as necessary, and more is never described as better.
 *
 * No DOM access, no storage access, no network requests. addDrink, removeDrink
 * and alignDrinkTotals change the data object they are given; the rest is pure.
 */
import { prepareEvidenceData } from './evidence-ai.js';
import { above, clockMinutes, compareAverages, datesFrom, inWindow, isRecord, list, mean, round, total, validDate, weeksOf, windowFor } from './health-core.js';

export const DRINK_KINDS = Object.freeze(['Wasser', 'Tee', 'Saft / Schorle', 'Milch', 'Anderes']);
export const DRINK_LIMITS = Object.freeze({ min:10, max:2000 });
/** Technical limits against typing errors and against excessive goals. */
export const PLAUSIBLE_DAY_ML = 5000;
export const MAX_ORIENTATION_ML = 4000;
const PARTS = [['morning', 'Vormittag', 0, 720], ['afternoon', 'Nachmittag', 720, 1080], ['evening', 'Abend', 1080, 1440]];

/** Returns { entry } or { error }; nothing is changed if the input is invalid. */
export function addDrink(data, { id, date, time = '', amount, kind = DRINK_KINDS[0] }, today) {
  const ml = Number(amount);
  if (!validDate(date, today)) return { error:'Bitte ein Datum wählen, das nicht in der Zukunft liegt.' };
  if (time && clockMinutes(time) === null) return { error:'Bitte eine gültige Uhrzeit eintragen.' };
  if (!Number.isInteger(ml) || ml < DRINK_LIMITS.min || ml > DRINK_LIMITS.max) return { error:`Bitte pro Getränk ${DRINK_LIMITS.min} bis ${DRINK_LIMITS.max} ml eintragen.` };
  const entry = { id, date, time:time || '', amount:ml, kind:DRINK_KINDS.includes(kind) ? kind : 'Anderes' };
  data.drinkEntries = [...list(data.drinkEntries), entry];
  data.waterByDate = { ...(isRecord(data.waterByDate) ? data.waterByDate : {}), [date]:(above(data.waterByDate?.[date]) ?? 0) + ml };
  return { entry };
}

export function removeDrink(data, id) {
  const entry = list(data.drinkEntries).find(row => row?.id === id);
  if (!entry) return false;
  data.drinkEntries = data.drinkEntries.filter(row => row !== entry);
  const rest = (above(data.waterByDate?.[entry.date]) ?? 0) - (above(entry.amount) ?? 0), totals = { ...(isRecord(data.waterByDate) ? data.waterByDate : {}) };
  // Without any drink left there is no entry, which is different from zero.
  if (rest > 0) totals[entry.date] = rest; else delete totals[entry.date];
  data.waterByDate = totals;
  return true;
}

/** After merging a backup a daily total may be lower than its drinks. */
export function alignDrinkTotals(data) {
  const sums = new Map();
  list(data.drinkEntries).forEach(row => { if (typeof row?.date === 'string' && above(row.amount)) sums.set(row.date, (sums.get(row.date) || 0) + Number(row.amount)); });
  let changed = 0;
  for (const [date, sum] of sums) if ((above(data.waterByDate?.[date]) ?? 0) < sum) { data.waterByDate = { ...(isRecord(data.waterByDate) ? data.waterByDate : {}), [date]:sum }; changed++; }
  return changed;
}

export function buildHydrationIntelligence(data = {}, { today, periodDays = 28 }) {
  const { data:cleaned } = prepareEvidenceData(data, today), period = windowFor(today, periodDays);
  const totals = Object.entries(isRecord(data.waterByDate) ? data.waterByDate : {}).filter(([date, value]) => validDate(date, today) && above(value) !== null).map(([date, value]) => ({ date, ml:Number(value) })).sort((a, b) => a.date.localeCompare(b.date));
  const days = totals.filter(day => day.date >= period.start), previous = totals.filter(day => inWindow(day.date, period.previousStart, period.previousEnd));
  const drinks = list(cleaned.drinkEntries).filter(row => above(row.amount) !== null), recent = drinks.filter(row => inWindow(row.date, period.start, period.end));
  const timed = recent.filter(row => clockMinutes(row.time) !== null), itemised = total(recent.map(row => Number(row.amount))), sum = total(days.map(day => day.ml));
  const orientation = above(data.settings?.waterTarget), byDate = new Map(totals.map(day => [day.date, day.ml]));
  return {
    id:'hydration', period, lastDate:totals[totals.length - 1]?.date ?? null, records:days.length, dates:days.map(day => day.date),
    average:compareAverages(days.map(day => day.ml), previous.map(day => day.ml), 0), days:days.length, orientation, atOrientation:orientation && days.length ? days.filter(day => day.ml >= orientation).length : null,
    today:{ ml:byDate.get(today) ?? null, drinks:drinks.filter(row => row.date === today).sort((a, b) => String(a.time).localeCompare(String(b.time))) },
    recent:drinks.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.time).localeCompare(String(a.time))).slice(0, 12),
    week:datesFrom(windowFor(today, 7).start, today).map(date => ({ date, ml:byDate.get(date) ?? null })),
    parts:timed.length ? PARTS.map(([id, label, from, to]) => ({ id, label, ml:total(timed.filter(row => { const minutes = clockMinutes(row.time); return minutes >= from && minutes < to; }).map(row => Number(row.amount))) })) : [],
    kinds:DRINK_KINDS.map(name => ({ name, ml:total(recent.filter(row => (DRINK_KINDS.includes(row.kind) ? row.kind : 'Anderes') === name).map(row => Number(row.amount))) })).filter(item => item.ml > 0),
    entries:{ count:recent.length, timed:timed.length, withoutDetailMl:Math.max(0, sum - itemised) },
    check:days.filter(day => day.ml > PLAUSIBLE_DAY_ML),
    weeks:weeksOf(period).map(week => { const own = days.filter(day => inWindow(day.date, week.start, week.end)); return { ...week, days:own.length, ml:own.length ? round(mean(own.map(day => day.ml)), 0) : null }; }),
    missing:[
      { code:'days-without-drink', count:period.days - days.length, of:period.days },
      { code:'drinks-without-time', count:recent.length - timed.length, of:recent.length },
    ].filter(item => item.count > 0),
  };
}
