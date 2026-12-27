/**
 * Project Infinity Phase 17 — recovery: sleep, training and check-ins together.
 *
 * There is deliberately no recovery score. The module only repeats what was
 * recorded, compares it with the user's own values and says when data is
 * missing. It is no diagnosis and does not tell anyone to train or to stop.
 *
 * Check-in scale since Phase 17: 1 = no sore muscles, 5 = very sore. Older
 * check-ins were labelled "Muskelgefühl" without explaining the direction.
 * They are counted, but not interpreted.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { prepareEvidenceData } from './evidence-ai.js';
import { buildSleepIntelligence, compareAfterNights } from './sleep-intelligence.js';
import { buildTrainingIntelligence, effortByDate } from './training-intelligence.js';
import { CHECKIN_SCALE, checkinOn, compareAverages, compareGroups, datesFrom, inWindow, isRecord, list, SESSION_FEELINGS, shift, statedFeeling, validDate, windowFor } from './health-core.js';

export { CHECKIN_SCALE, checkinOn, SESSION_FEELINGS, statedFeeling };
/** Rules for points to look at; they only use recorded values. */
export const WATCH_RULES = Object.freeze({ sleepHours:0.5, days:7, checkins:3, share:0.5, high:4, low:2, runDays:6, sessions:5, tired:3 });

/** Longest unbroken series of days with a training entry. */
function runs(dates) {
  const result = [];
  dates.forEach(date => { const last = result[result.length - 1]; if (last && shift(last.to, 1) === date) { last.to = date; last.days++; } else result.push({ from:date, to:date, days:1 }); });
  return result;
}

export function buildRecoveryIntelligence(data = {}, { today, periodDays = 28, sleep = null, training = null }) {
  const { data:cleaned } = prepareEvidenceData(data, today), period = windowFor(today, periodDays);
  const nights = sleep ?? buildSleepIntelligence(data, { today, periodDays }), work = training ?? buildTrainingIntelligence(data, { today, periodDays });
  const checkins = Object.keys(isRecord(data.daily) ? data.daily : {}).filter(date => validDate(date, today)).sort().map(date => checkinOn(data, date)).filter(Boolean);
  const now = checkins.filter(item => item.date >= period.start), before = checkins.filter(item => inWindow(item.date, period.previousStart, period.previousEnd));
  const values = (rows, key) => rows.map(row => row[key]).filter(value => value !== null), series = key => new Map(now.filter(row => row[key] !== null).map(row => [row.date, row[key]]));
  const sessions = list(cleaned.workoutSessions).filter(row => inWindow(row.date, period.start, period.end)).sort((a, b) => a.date.localeCompare(b.date)), feelings = sessions.map(statedFeeling).filter(Boolean);

  const trained = new Set(work.dates), marked = datesFrom(period.start, today).filter(date => data.daily?.[date]?.restDay === true);
  const series7 = runs(work.dates), longest = series7.slice().sort((a, b) => b.days - a.days || b.to.localeCompare(a.to))[0] ?? null, latest = series7[series7.length - 1];
  const current = latest && latest.to >= shift(today, -1) ? latest : null;
  // Soreness on a day belongs to the training of the day before.
  const afterTraining = [], otherDays = [];
  now.filter(row => row.soreness !== null).forEach(row => (trained.has(shift(row.date, -1)) ? afterTraining : otherDays).push(row.soreness));

  const recent = now.filter(row => row.date > shift(today, -WATCH_RULES.days)), observations = [];
  const often = (key, matches) => { const own = values(recent, key), hits = own.filter(matches).length; return own.length >= WATCH_RULES.checkins && hits / own.length >= WATCH_RULES.share ? { value:hits, n:own.length } : null; };
  const watch = (code, result) => { if (result) observations.push({ code, ...result }); };
  watch('sleep-shorter', nights.duration.change !== null && nights.duration.change <= -WATCH_RULES.sleepHours ? { value:-nights.duration.change, n:nights.duration.n } : null);
  watch('energy-low', often('energy', value => value <= WATCH_RULES.low));
  watch('stress-high', often('stress', value => value >= WATCH_RULES.high));
  watch('soreness-high', often('soreness', value => value >= WATCH_RULES.high));
  watch('training-run', current && current.days >= WATCH_RULES.runDays ? { value:current.days, n:current.days } : null);
  const lastFeelings = feelings.slice(-WATCH_RULES.sessions), tired = lastFeelings.filter(value => value === 'müde').length;
  watch('sessions-tired', tired >= WATCH_RULES.tired ? { value:tired, n:lastFeelings.length } : null);

  return {
    id:'recovery', period, lastDate:checkins[checkins.length - 1]?.date ?? null, records:now.length, dates:now.map(row => row.date), checkins:now,
    energy:compareAverages(values(now, 'energy'), values(before, 'energy')), stress:compareAverages(values(now, 'stress'), values(before, 'stress')), soreness:compareAverages(values(now, 'soreness'), values(before, 'soreness')), unclearSoreness:now.filter(row => row.unclearSoreness).length,
    feelings:Object.entries(SESSION_FEELINGS).map(([id, label]) => ({ id, label, sessions:feelings.filter(value => value === id).length })), sessions:sessions.length,
    load:{ trainingDays:trained.size, longest, current, restDays:marked.length, contradictions:marked.filter(date => trained.has(date)).length, unclearDays:datesFrom(period.start, today).filter(date => date !== today && !trained.has(date) && !marked.includes(date)).length },
    relations:[
      { id:'sleep-weights', unit:'%', ...compareAfterNights(nights.nights, work.relative) },
      { id:'sleep-energy', unit:'Punkte', ...compareAfterNights(nights.nights, series('energy')) },
      { id:'sleep-effort', unit:'Punkte', ...compareAfterNights(nights.nights, new Map([...effortByDate(cleaned)].filter(([date]) => date >= period.start))) },
      { id:'training-soreness', unit:'Punkte', days:afterTraining.length + otherDays.length, ...compareGroups(afterTraining, otherDays) },
    ],
    observations,
    missing:[
      { code:'days-without-checkin', count:period.days - now.length, of:period.days },
      { code:'sessions-without-feeling', count:sessions.length - feelings.length, of:sessions.length },
      { code:'soreness-unclear', count:now.filter(row => row.unclearSoreness).length, of:now.length },
      { code:'rest-days-unclear', count:datesFrom(period.start, today).filter(date => date !== today && !trained.has(date) && !marked.includes(date)).length, of:period.days },
    ].filter(item => item.count > 0),
  };
}
