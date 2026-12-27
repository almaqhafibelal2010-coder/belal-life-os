/**
 * Project Infinity Phase 17 — sleep analysis.
 *
 * One night belongs to the date of waking up. Manual entries take precedence
 * over imported ones, as everywhere else in Life OS. The comparison with
 * training describes what was recorded together. It never names a cause.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { sleepDurationHours } from '../core/utils.js';
import { prepareEvidenceData } from './evidence-ai.js';
import { clockMinutes, clockPattern, compareAverages, compareGroups, inWindow, list, mean, MIN_SAMPLES, numeric, round, splitByMedian, total, weekdayOf, weeksOf, windowFor } from './health-core.js';

export const SLEEP_QUALITIES = Object.freeze(['Erholt', 'Okay', 'Müde']);
const usable = hours => hours !== null && hours > 0 && hours < 24;

/** One entry per night, oldest first. */
export function collectNights(cleaned) {
  const nights = new Map();
  list(cleaned.huaweiHealthEntries).forEach(row => { const hours = sleepDurationHours(row); if (usable(hours)) nights.set(row.date, { date:row.date, hours, source:'import', estimated:false, bed:null, wake:null, quality:null, latency:null, awakenings:null, imported:hours }); });
  list(cleaned.sleepEntries).forEach(row => {
    const hours = sleepDurationHours(row), earlier = nights.get(row.date);
    if (!usable(hours)) return;
    nights.set(row.date, {
      date:row.date, hours, source:'manual', estimated:numeric(row.durationMinutes ?? row.sleepMinutes ?? row.sleepHours) === null,
      bed:clockMinutes(row.bedtime), wake:clockMinutes(row.wake), quality:SLEEP_QUALITIES.includes(row.quality) ? row.quality : null,
      latency:numeric(row.latency) || null, awakenings:numeric(row.awakenings) || null, imported:earlier?.imported ?? null,
    });
  });
  return [...nights.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Days after shorter and after longer nights, split at the user's own median.
 * `series` maps a date to a value, e.g. relative training weight or energy.
 */
export function compareAfterNights(nights, series, digits = 1) {
  const rows = nights.filter(night => series.has(night.date)).map(night => ({ hours:night.hours, value:series.get(night.date) }));
  const { limit, low, high } = splitByMedian(rows, 'hours');
  return { limit:round(limit, 1), days:rows.length, shorter:round(mean(low.map(row => row.hours)), 1), longer:round(mean(high.map(row => row.hours)), 1), ...compareGroups(high.map(row => row.value), low.map(row => row.value), digits) };
}

export function buildSleepIntelligence(data = {}, { today, periodDays = 28 }) {
  const { data:cleaned } = prepareEvidenceData(data, today), period = windowFor(today, periodDays);
  const all = collectNights(cleaned), nights = all.filter(night => night.date >= period.start), previous = all.filter(night => inWindow(night.date, period.previousStart, period.previousEnd));
  const timed = nights.filter(night => night.bed !== null && night.wake !== null);
  const isFree = night => weekdayOf(night.date) > 4; // woke up on Saturday or Sunday
  const free = timed.filter(isFree), school = timed.filter(night => !isFree(night));
  const hours = nights.map(night => night.hours);
  return {
    id:'sleep', period, lastDate:all[all.length - 1]?.date ?? null, records:nights.length, dates:nights.map(night => night.date), nights,
    duration:{ ...compareAverages(hours, previous.map(night => night.hours), 2), shortest:hours.length ? round(Math.min(...hours)) : null, longest:hours.length ? round(Math.max(...hours)) : null, estimated:nights.filter(night => night.estimated).length },
    regularity:{
      // Bedtimes are counted from noon to noon, wake-up times from midnight.
      bed:clockPattern(timed.map(night => night.bed), 12), wake:clockPattern(timed.map(night => night.wake), 0),
      freeDays:free.length >= MIN_SAMPLES.average && school.length >= MIN_SAMPLES.average ? { free:free.length, school:school.length, wakeLater:Math.round(mean(free.map(night => night.wake)) - mean(school.map(night => night.wake))), hoursMore:round(mean(free.map(night => night.hours)) - mean(school.map(night => night.hours))) } : null,
    },
    quality:{ counts:SLEEP_QUALITIES.map(name => ({ name, nights:nights.filter(night => night.quality === name).length })), missing:nights.filter(night => night.quality === null).length },
    sources:{ manual:nights.filter(night => night.source === 'manual').length, imported:nights.filter(night => night.source === 'import').length, differing:nights.filter(night => night.source === 'manual' && night.imported !== null && Math.abs(night.imported - night.hours) > 1).length },
    weeks:weeksOf(period).map(week => { const own = nights.filter(night => inWindow(night.date, week.start, week.end)); return { ...week, nights:own.length, hours:own.length ? round(total(own.map(night => night.hours)) / own.length, 1) : null }; }),
    missing:[
      { code:'days-without-night', count:period.days - nights.length, of:period.days },
      { code:'without-quality', count:nights.filter(night => night.quality === null).length, of:nights.length },
      { code:'without-times', count:nights.length - timed.length, of:nights.length },
    ].filter(item => item.count > 0),
  };
}
