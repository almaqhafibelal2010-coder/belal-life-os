/**
 * Project Infinity Phase 17 — training analysis: plan and log together.
 *
 * Builds on the catalogue and the counting rules of Phase 16. A missing entry
 * is a gap in the log, never proof that a session did not take place. Nothing
 * here rates how hard someone should train; sets to failure are not a target.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { MUSCLES, muscleName } from './exercise-catalog.js';
import { prepareEvidenceData } from './evidence-ai.js';
import { buildMuscleIntelligence, buildPlanComparison, collectRows, planRowStart } from './muscle-intelligence.js';
import { above, compareAverages, daysBetween, distinct, inWindow, list, mean, MIN_SAMPLES, monday, round, total, validDate, weekdayOf, weeksOf, windowFor, within } from './health-core.js';

/** Documented and planned weekly sets count as similar within this range. */
export const PLAN_TOLERANCE = Object.freeze({ low:0.8, high:1.25 });
export const EFFORT_MAX = 10;

/**
 * Weight per day compared with the user's own average for the same exercise at
 * the same repetitions, in percent. Only like is compared with like.
 */
export function relativeWeights(rows, start, end) {
  const groups = new Map();
  rows.filter(row => inWindow(row.date, start, end) && row.weight !== null && row.perSet !== null).forEach(row => {
    const key = `${row.key}|${row.perSet}`;
    groups.set(key, [...(groups.get(key) || []), row]);
  });
  const perDay = new Map();
  for (const entries of groups.values()) {
    if (distinct(entries.map(row => row.date)) < 3) continue;
    const average = mean(entries.map(row => row.weight));
    entries.forEach(row => perDay.set(row.date, [...(perDay.get(row.date) || []), (row.weight / average - 1) * 100]));
  }
  return new Map([...perDay].map(([date, values]) => [date, mean(values)]));
}

const volumeLoad = rows => { const known = rows.filter(row => row.weight !== null && row.total !== null); return { value:known.length ? Math.round(total(known.map(row => row.weight * row.total))) : null, n:known.length }; };
const setTotal = rows => { const known = rows.filter(row => row.sets !== null); return known.length ? round(total(known.map(row => row.sets))) : null; };

/** Muscle groups of a day or plan day, most sets first. */
function groupsOf(rows) {
  const counts = new Map();
  rows.forEach(row => distinctGroups(row).forEach(group => counts.set(group, (counts.get(group) || 0) + (row.sets ?? 1))));
  return [...counts].sort((a, b) => b[1] - a[1]).map(([group]) => group);
}
const distinctGroups = row => [...new Set(row.primary.map(id => MUSCLES[id]?.group).filter(Boolean))];

function planFit(data, cleaned, rows, period, today) {
  const plan = list(data.trainingPlans).filter(row => String(row?.exercise ?? '').trim());
  if (!plan.length) return { planned:false, muscles:[], weeks:0, weeksWithEntry:0, starts:null };
  const starts = plan.map(row => planRowStart(row, today).date).filter(Boolean).sort()[0] ?? null;
  // Only finished calendar weeks in which the plan already existed.
  const weeks = weeksOf(period).filter(week => !week.running && !week.partial && (!starts || week.start >= monday(starts)));
  const documented = weeks.filter(week => rows.some(row => inWindow(row.date, week.start, week.end)));
  const { muscles } = buildMuscleIntelligence(cleaned, { today, periodDays:period.days });
  const result = Object.values(muscles).filter(item => item.planned.direct !== null).map(item => {
    const sets = documented.length ? setTotal(rows.filter(row => row.primary.includes(item.id) && documented.some(week => inWindow(row.date, week.start, week.end)))) : null;
    const perWeek = sets === null ? null : round(sets / documented.length);
    const status = documented.length < 2 ? 'too-few-weeks' : perWeek === null ? 'no-entry' : perWeek < item.planned.direct * PLAN_TOLERANCE.low ? 'less' : perWeek > item.planned.direct * PLAN_TOLERANCE.high ? 'more' : 'similar';
    return { id:item.id, name:muscleName(item.id), planned:item.planned.direct, documented:perWeek, status };
  }).sort((a, b) => b.planned - a.planned);
  return { planned:true, muscles:result, weeks:weeks.length, weeksWithEntry:documented.length, starts };
}

function plannedDays(data, rowsOfPlan) {
  const days = new Map();
  rowsOfPlan.forEach(row => { const key = `${row.day}|${row.planName}`, item = days.get(key) || { day:row.day, planName:row.planName, rows:[] }; item.rows.push(row); days.set(key, item); });
  return [...days.values()].sort((a, b) => a.day - b.day).map(item => ({ day:item.day, planName:item.planName, exercises:item.rows.length, sets:setTotal(item.rows), groups:groupsOf(item.rows) }));
}

/**
 * @param {object} data    Life OS data, never changed
 * @param {object} options { today, periodDays }
 */
export function buildTrainingIntelligence(data = {}, { today, periodDays = 28 }) {
  const { data:cleaned } = prepareEvidenceData(data, today), overrides = data.settings?.exerciseMuscles;
  const period = windowFor(today, periodDays), rows = collectRows(cleaned, overrides);
  const sessions = list(cleaned.workoutSessions).slice().sort((a, b) => a.date.localeCompare(b.date));
  const matches = list(data.tableTennis?.matches).filter(row => validDate(row?.date, today));
  const inside = rows.filter(row => inWindow(row.date, period.start, period.end)), before = rows.filter(row => inWindow(row.date, period.previousStart, period.previousEnd));
  const insideSessions = sessions.filter(row => inWindow(row.date, period.start, period.end)), beforeSessions = sessions.filter(row => inWindow(row.date, period.previousStart, period.previousEnd));
  const allDates = [...new Set([...rows, ...sessions, ...matches].map(row => row.date))].sort();
  const dates = allDates.filter(date => date >= period.start), previousDates = allDates.filter(date => inWindow(date, period.previousStart, period.previousEnd));
  const firstRecord = allDates[0] ?? null;

  const weeks = weeksOf(period).map(week => {
    const own = inside.filter(row => inWindow(row.date, week.start, week.end));
    const days = dates.filter(date => inWindow(date, week.start, week.end)).length;
    return { ...week, days, sets:setTotal(own), load:volumeLoad(own).value, documented:days > 0, beforeRecords:!firstRecord || week.end < firstRecord };
  });
  const gaps = dates.slice(1).map((date, index) => ({ from:dates[index], to:date, days:daysBetween(dates[index], date) - 1 }));
  const documentedDays = firstRecord ? daysBetween(firstRecord > period.start ? firstRecord : period.start, today) + 1 : 0;
  const fullWeeks = weeks.filter(week => !week.running && !week.partial && !week.beforeRecords);
  const weekdays = Array.from({ length:7 }, (_, day) => dates.filter(date => weekdayOf(date) === day).length);

  // Documented split: which muscle groups were trained together.
  const byDate = new Map();
  inside.forEach(row => byDate.set(row.date, [...(byDate.get(row.date) || []), row]));
  const combinations = new Map();
  [...byDate].forEach(([date, dayRows]) => { const groups = groupsOf(dayRows).slice(0, 4), key = groups.slice().sort().join('|') || 'none'; const item = combinations.get(key) || { groups, days:0, lastDate:date }; item.days++; item.lastDate = date > item.lastDate ? date : item.lastDate; combinations.set(key, item); });
  const plan = list(data.trainingPlans).filter(row => String(row?.exercise ?? '').trim() && within(row.day, 0, 6) !== null);
  const planRows = plan.length ? collectRows({ exerciseLogs:plan.map(row => ({ ...row, date:today })) }, overrides).map((row, index) => ({ ...row, day:Number(plan[index].day), planName:String(plan[index].planName || 'Mein Trainingsplan') })) : [];

  // Development per exercise, counted once per exercise and not once per muscle.
  const exercises = new Map();
  inside.filter(row => row.weight !== null && row.perSet !== null).forEach(row => { const key = `${row.key}|${row.perSet}`; exercises.set(key, [...(exercises.get(key) || []), row]); });
  const progress = [...exercises.values()].filter(items => distinct(items.map(row => row.date)) > 1).map(items => {
    const first = items[0], last = items[items.length - 1];
    return { exercise:last.exercise, reps:last.perSet, from:first.weight, to:last.weight, difference:round(last.weight - first.weight, 2), since:first.date, until:last.date, entries:items.length };
  }).sort((a, b) => b.entries - a.entries || a.exercise.localeCompare(b.exercise));

  const withRir = inside.filter(row => row.rir !== null), efforts = insideSessions.map(row => within(row.effort, 1, EFFORT_MAX)).filter(value => value !== null);
  const previousEfforts = beforeSessions.map(row => within(row.effort, 1, EFFORT_MAX)).filter(value => value !== null);
  const durations = insideSessions.map(row => above(row.duration)).filter(value => value !== null), rests = inside.map(row => row.rest).filter(value => value !== null);
  const plannedRests = plan.map(row => above(row.rest)).filter(value => value !== null);
  const load = volumeLoad(inside), previousLoad = volumeLoad(before);
  const weightShare = rowsOf => rowsOf.length ? volumeLoad(rowsOf).n / rowsOf.length : 0;
  const comparison = weeksCount => buildPlanComparison(cleaned, { today, weeks:weeksCount });

  const missing = [
    { code:'sessions-without-exercises', count:insideSessions.filter(row => row.type !== 'Tischtennis' && !inside.some(item => item.date === row.date)).length, of:insideSessions.filter(row => row.type !== 'Tischtennis').length },
    { code:'without-sets', count:inside.filter(row => row.sets === null).length, of:inside.length },
    { code:'without-reps', count:inside.filter(row => row.total === null).length, of:inside.length },
    { code:'without-weight', count:inside.filter(row => row.weight === null).length, of:inside.length },
    { code:'without-rir', count:inside.length - withRir.length, of:inside.length },
    { code:'without-rest', count:inside.length - rests.length, of:inside.length },
    { code:'without-effort', count:insideSessions.length - efforts.length, of:insideSessions.length },
    { code:'without-duration', count:insideSessions.length - durations.length, of:insideSessions.length },
    { code:'unassigned', count:inside.filter(row => row.source === 'none').length, of:inside.length },
  ].filter(item => item.count > 0);

  return {
    id:'training', period, firstRecord, lastDate:allDates[allDates.length - 1] ?? null, records:inside.length + insideSessions.length, dates,
    entries:inside.length, sessions:{ count:insideSessions.length, previous:beforeSessions.length, tableTennis:insideSessions.filter(row => row.type === 'Tischtennis').length + matches.filter(row => row.date >= period.start).length },
    days:{ count:dates.length, previous:previousDates.length, comparable:Boolean(firstRecord && firstRecord <= period.previousStart && previousDates.length), perWeek:documentedDays >= 7 && dates.length ? round(dates.length / (documentedDays / 7)) : null },
    consistency:{ fullWeeks:fullWeeks.length, weeksWithEntry:fullWeeks.filter(week => week.documented).length, longestGap:gaps.sort((a, b) => b.days - a.days)[0] ?? null, weekdays },
    weeks,
    split:{ documented:[...combinations.values()].sort((a, b) => b.days - a.days || b.lastDate.localeCompare(a.lastDate)), planned:plannedDays(data, planRows) },
    volume:{
      sets:setTotal(inside), previousSets:setTotal(before), load,
      // Only comparable if weights and repetitions were recorded about equally often.
      previousLoad:previousLoad.value !== null && load.value !== null && Math.abs(weightShare(inside) - weightShare(before)) <= 0.2 ? previousLoad : null,
    },
    intensity:{ rir:withRir.length >= MIN_SAMPLES.average ? round(mean(withRir.map(row => row.rir))) : null, rirEntries:withRir.length, atZero:withRir.filter(row => row.rir === 0).length, effort:compareAverages(efforts, previousEfforts), minutes:durations.length ? Math.round(total(durations)) : null, minutesEntries:durations.length },
    rest:{ seconds:rests.length >= MIN_SAMPLES.average ? Math.round(mean(rests)) : null, entries:rests.length, planned:plannedRests.length ? Math.round(mean(plannedRests)) : null },
    progress, planFit:planFit(data, cleaned, rows, period, today), planTotals:comparison(Math.max(1, Math.floor(period.days / 7))).totals,
    relative:relativeWeights(rows, period.start, period.end), missing,
  };
}

/** Effort and duration of a session per day, for the recovery module. */
export function effortByDate(cleaned) {
  const result = new Map();
  list(cleaned.workoutSessions).forEach(row => { const value = within(row.effort, 1, EFFORT_MAX); if (value !== null) result.set(row.date, Math.max(value, result.get(row.date) ?? 0)); });
  return result;
}
