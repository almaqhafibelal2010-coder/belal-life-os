/**
 * Project Infinity Phase 16 — muscle analysis and plan comparison.
 *
 * Counting rules (also shown in the interface, see VOLUME_RULES):
 *  - Direct sets: the muscle is a main muscle of the exercise.
 *  - Indirect sets: the muscle only assists. Both are kept apart, never added.
 *  - One exercise can count for several muscles, so muscle values must not be
 *    summed up to a total.
 *  - Without an entry there is no value (null). It is never reported as zero.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { BACK_GENERAL, MUSCLE_IDS, normalizeExerciseName, resolveExercise } from './exercise-catalog.js';
import { prepareEvidenceData } from './evidence-ai.js';
import { addDays, isISODate, mondayOf, toISO } from '../core/utils.js';
import { checkinOn, statedFeeling } from './health-core.js';

export const VOLUME_RULES = Object.freeze([
  'Direkt zählt ein Satz für jeden Hauptmuskel der Übung.',
  'Indirekt zählt ein Satz für jeden Hilfsmuskel. Direkte und indirekte Sätze werden nie addiert.',
  'Eine Übung kann für mehrere Muskeln zählen. Die Werte der Muskeln ergeben deshalb zusammen nicht die Zahl deiner Sätze.',
  'Ohne Eintrag gibt es keinen Wert. Das heißt nicht, dass du nicht trainiert hast.',
  'Ein Vergleich erscheint nur, wenn du schon zu Beginn des Vorzeitraums Training eingetragen hattest.',
]);

const WINDOWS = [7, 28, 90];
const TIMELINE_WEEKS = 13;
const list = value => Array.isArray(value) ? value : [];
const shift = (date, days) => toISO(addDays(date, days));
const monday = date => toISO(mondayOf(date));
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const round = (value, digits = 1) => Number(value.toFixed(digits));
const positive = value => { const parsed = value === null || value === '' ? NaN : Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : null; };
const optional = value => { const parsed = value === null || value === undefined || value === '' ? NaN : Number(value); return Number.isFinite(parsed) && parsed >= 0 ? parsed : null; };
const total = values => values.reduce((sum, value) => sum + value, 0);
const distinct = values => new Set(values).size;

/**
 * Repetitions are stored as free text. Only unambiguous input is counted:
 * "8", "3x8" or one number per set ("10/9/8"). A range such as "8-12" is a
 * target, not a result, and stays unknown.
 */
export function parseReps(text, sets) {
  const value = String(text ?? '').trim().toLowerCase();
  const valid = numbers => numbers.every(number => number >= 1 && number <= 200);
  if (/^\d{1,3}$/.test(value)) return valid([Number(value)]) ? { perSet:Number(value), total:sets ? Number(value) * sets : null } : { perSet:null, total:null };
  const product = value.match(/^(\d{1,2})\s*[x×*]\s*(\d{1,3})$/);
  if (product && Number(product[1]) === sets && valid([Number(product[2])])) return { perSet:Number(product[2]), total:sets * Number(product[2]) };
  const parts = value.split(/\s*[/,;+]\s*|\s+/).filter(Boolean);
  if (parts.length > 1 && parts.length === sets && parts.every(part => /^\d{1,3}$/.test(part)) && valid(parts.map(Number))) return { perSet:null, total:total(parts.map(Number)) };
  return { perSet:null, total:null };
}

/** Valid, de-duplicated exercise logs with their muscles, oldest first. Expects data from prepareEvidenceData. */
export function collectRows(cleaned, overrides) {
  return list(cleaned.exerciseLogs).filter(row => String(row.exercise ?? '').trim()).map(row => {
    const sets = positive(row.sets), resolved = resolveExercise(row, overrides);
    return {
      id:row.id ?? null, date:row.date, exercise:String(row.exercise).trim(), key:normalizeExerciseName(row.exercise), entry:resolved.entry && !resolved.entry.generic ? resolved.entry.id : null,
      sets, repsText:String(row.reps ?? '').trim(), ...parseReps(row.reps, sets), weight:positive(row.weight), rir:optional(row.rir), rest:positive(row.rest), sessionId:row.sessionId ?? null,
      primary:resolved.primary, secondary:resolved.secondary, source:resolved.source, resolved,
    };
  }).sort((a, b) => a.date.localeCompare(b.date));
}

const sumSets = rows => { const known = rows.filter(row => row.sets !== null); return known.length ? round(total(known.map(row => row.sets))) : null; };

function measure(rows, id, start, end) {
  const inside = rows.filter(row => row.date >= start && row.date <= end);
  const direct = inside.filter(row => row.primary.includes(id)), indirect = inside.filter(row => row.secondary.includes(id));
  const counted = direct.filter(row => row.total !== null), rir = direct.filter(row => row.rir !== null);
  return {
    directSets:sumSets(direct), directEntries:direct.length, directDays:distinct(direct.map(row => row.date)),
    indirectSets:sumSets(indirect), indirectEntries:indirect.length, indirectDays:distinct(indirect.map(row => row.date)),
    entriesWithoutSets:direct.filter(row => row.sets === null).length,
    reps:counted.length ? total(counted.map(row => row.total)) : null, repsEntries:counted.length,
    rir:rir.length ? round(total(rir.map(row => row.rir)) / rir.length) : null, rirEntries:rir.length,
  };
}

/** Same window directly before. `reason` explains why there is no comparison. */
function compareWindow(rows, id, days, today, firstRecord) {
  const start = shift(today, -(days - 1)), previousEnd = shift(start, -1), previousStart = shift(previousEnd, -(days - 1));
  const now = measure(rows, id, start, today);
  if (!firstRecord || firstRecord > previousStart) return { days, start, now, before:null, change:null, reason:'not-documented-long-enough' };
  if (!rows.some(row => row.date >= previousStart && row.date <= previousEnd)) return { days, start, now, before:null, change:null, reason:'previous-empty' };
  const before = measure(rows, id, previousStart, previousEnd);
  const both = now.directSets !== null && before.directSets !== null;
  return { days, start, now, before, change:both ? round(now.directSets - before.directSets) : null, reason:both ? null : now.directSets === null ? 'now-without-entry' : 'previous-without-entry' };
}

/** Progress per exercise. Only like is compared with like. */
function developments(rows, id) {
  const groups = new Map();
  rows.filter(row => row.primary.includes(id)).forEach(row => { const key = row.key; groups.set(key, [...(groups.get(key) || []), row]); });
  return [...groups.values()].map(entries => {
    const weighted = entries.filter(row => row.weight !== null), last = entries[entries.length - 1];
    let change = null;
    if (weighted.length > 1) {
      const latest = weighted[weighted.length - 1];
      const first = latest.repsText && weighted.find(row => row.repsText === latest.repsText);
      if (first && first.date < latest.date) change = { kind:'weight', from:first.weight, to:latest.weight, difference:round(latest.weight - first.weight, 2), reps:latest.repsText, since:first.date, until:latest.date };
    } else if (!weighted.length) {
      const first = last.perSet !== null && last.sets !== null && entries.find(row => row.perSet !== null && row.sets === last.sets);
      if (first && first.date < last.date) change = { kind:'reps', from:first.perSet, to:last.perSet, difference:last.perSet - first.perSet, sets:last.sets, since:first.date, until:last.date };
    }
    return {
      exercise:last.exercise, entries:entries.length, explanation:last.resolved, change,
      weights:weighted.length ? { min:Math.min(...weighted.map(row => row.weight)), max:Math.max(...weighted.map(row => row.weight)), last:weighted[weighted.length - 1].weight, lastDate:weighted[weighted.length - 1].date } : null,
      points:weighted.slice(-12).map(row => ({ date:row.date, weight:row.weight, reps:row.repsText })), lastDate:last.date,
    };
  }).sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.entries - a.entries);
}

function weekly(rows, id, today) {
  const current = monday(today);
  return Array.from({ length:TIMELINE_WEEKS }, (_, index) => {
    const start = shift(current, (index - TIMELINE_WEEKS + 1) * 7), end = shift(start, 6);
    const inside = rows.filter(row => row.date >= start && row.date <= end);
    const { directSets, indirectSets } = measure(inside, id, start, end);
    return { start, end, direct:directSets, indirect:indirectSets, documented:inside.length > 0, running:start === current };
  });
}

/** Recovery values the user recorded on days with direct work for this muscle. Presets and the old scale are left out. */
function recoveryNotes(cleaned, data, dates, today) {
  const recent = dates.slice(-3).reverse();
  const sessions = recent.flatMap(date => list(cleaned.workoutSessions).filter(row => row.date === date && statedFeeling(row)).slice(0, 1).map(row => ({ date, value:row.recovery })));
  const last = recent[0];
  const feelings = last ? [last, shift(last, 1), shift(last, 2)].filter(date => date <= today).flatMap(date => {
    const value = checkinOn(data, date)?.soreness ?? null;
    return value === null ? [] : [{ date, value }];
  }) : [];
  return { sessions, feelings };
}

/**
 * @param {object} data   Life OS data, never changed
 * @param {object} options { today, periodDays }
 */
export function buildMuscleIntelligence(data = {}, { today, periodDays = 28 }) {
  const { data:cleaned, quality } = prepareEvidenceData(data, today);
  const overrides = data.settings?.exerciseMuscles;
  const rows = collectRows(cleaned, overrides), firstRecord = rows[0]?.date ?? null;
  const period = { days:periodDays, start:shift(today, -(periodDays - 1)), end:today };
  const inPeriod = rows.filter(row => row.date >= period.start);
  const plan = list(data.trainingPlans).filter(row => String(row?.exercise ?? '').trim()).map(row => ({ sets:positive(row.sets), ...resolveExercise({ exercise:row.exercise }, overrides) }));

  const documentedFrom = firstRecord && firstRecord > period.start ? firstRecord : period.start;
  const documentedDays = firstRecord ? daysBetween(documentedFrom, today) + 1 : 0;
  const ids = rows.some(row => row.primary.includes(BACK_GENERAL)) || plan.some(row => row.primary.includes(BACK_GENERAL)) ? [...MUSCLE_IDS, BACK_GENERAL] : [...MUSCLE_IDS];

  const muscles = Object.fromEntries(ids.map(id => {
    const direct = rows.filter(row => row.primary.includes(id)), indirect = rows.filter(row => row.secondary.includes(id));
    const values = measure(rows, id, period.start, today);
    const lastDirect = direct[direct.length - 1]?.date ?? null, lastIndirect = indirect[indirect.length - 1]?.date ?? null;
    return [id, {
      id, ...values,
      // Averaged over the documented part of the period, at least one full week.
      directDaysPerWeek:values.directDays && documentedDays >= 7 ? round(values.directDays / (documentedDays / 7)) : null,
      lastDirect, daysSinceDirect:lastDirect ? daysBetween(lastDirect, today) : null, lastIndirect,
      windows:WINDOWS.map(days => compareWindow(rows, id, days, today, firstRecord)),
      weeks:weekly(rows, id, today), development:developments(rows, id),
      history:[...direct, ...indirect].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map(row => ({ id:row.id, date:row.date, exercise:row.exercise, sets:row.sets, reps:row.repsText, weight:row.weight, direct:row.primary.includes(id) })),
      recovery:recoveryNotes(cleaned, data, [...new Set(direct.map(row => row.date))], today),
      planned:{ direct:sumSets(plan.filter(row => row.primary.includes(id))), indirect:sumSets(plan.filter(row => row.secondary.includes(id))) },
    }];
  }));

  const unassigned = new Map();
  rows.filter(row => row.source === 'none').forEach(row => { const item = unassigned.get(row.key) || { name:row.exercise, entries:0, lastDate:row.date }; item.entries++; item.lastDate = row.date; unassigned.set(row.key, item); });
  return {
    today, period, firstRecord, documentedFrom, documentedDays, muscles, ids,
    entries:inPeriod.length, trainingDays:distinct(inPeriod.map(row => row.date)), totalSets:sumSets(inPeriod),
    unassigned:[...unassigned.entries()].map(([key, item]) => ({ key, ...item })).sort((a, b) => b.lastDate.localeCompare(a.lastDate)),
    quality:{
      invalidDates:quality.invalid.training || 0, duplicates:quality.duplicates.training || 0,
      withoutSets:inPeriod.filter(row => row.sets === null).length, withoutReps:inPeriod.filter(row => row.total === null).length,
      unassigned:inPeriod.filter(row => row.source === 'none').length, generic:inPeriod.filter(row => row.source === 'generic' || row.primary.includes(BACK_GENERAL)).length,
    },
  };
}

// ---------------------------------------------------------------------------
// Plan and documented training
// ---------------------------------------------------------------------------

/**
 * Since when a plan row exists. New rows store `createdAt`. Rows made by the
 * app before Phase 16 carry the creation time at the start of their id.
 */
export function planRowStart(row, today) {
  if (isISODate(row?.createdAt) && row.createdAt <= today) return { date:row.createdAt, source:'recorded' };
  const stamp = String(row?.id ?? '').match(/^([0-9a-z]{8})-[0-9a-z]{1,6}$/);
  if (stamp) {
    const time = parseInt(stamp[1], 36), date = toISO(new Date(time));
    if (date >= '2020-01-01' && date <= today) return { date, source:'id' };
  }
  return { date:null, source:'unknown' };
}

const DOCUMENTED = ['logged','other-day'];
/**
 * Compares the plan template with documented training, week by week.
 * Missing entries are reported as "no-entry". That is a statement about the log,
 * not about what the user did.
 */
export function buildPlanComparison(data = {}, { today, weeks = 4 }) {
  const { data:cleaned } = prepareEvidenceData(data, today), overrides = data.settings?.exerciseMuscles;
  const logs = collectRows(cleaned, overrides);
  const plan = list(data.trainingPlans).filter(row => Number.isInteger(Number(row?.day)) && Number(row.day) >= 0 && Number(row.day) <= 6 && String(row.exercise ?? '').trim()).map(row => {
    const resolved = resolveExercise({ exercise:row.exercise }, overrides);
    return { id:row.id, planName:String(row.planName || 'Mein Trainingsplan'), day:Number(row.day), exercise:String(row.exercise).trim(), key:normalizeExerciseName(row.exercise), entry:resolved.entry && !resolved.entry.generic ? resolved.entry.id : null, sets:positive(row.sets), reps:String(row.reps ?? '').trim(), weight:positive(row.weight), start:planRowStart(row, today) };
  });
  const current = monday(today);
  const result = Array.from({ length:weeks }, (_, index) => {
    const start = shift(current, -7 * index), end = shift(start, 6);
    // Several entries for one exercise on one day belong together.
    const units = new Map();
    logs.filter(row => row.date >= start && row.date <= end).forEach(row => {
      const key = `${row.date}|${row.key}`, unit = units.get(key) || { date:row.date, key:row.key, entry:row.entry, exercise:row.exercise, rows:[], used:false };
      unit.rows.push(row); units.set(key, unit);
    });
    const open = [...units.values()];
    const items = plan.map(row => ({ ...row, date:shift(start, row.day) }))
      .filter(row => row.start.date ? row.date >= row.start.date : start === current)
      .map(row => ({ planId:row.id, planName:row.planName, exercise:row.exercise, date:row.date, plannedSets:row.sets, plannedReps:row.reps, plannedWeight:row.weight, key:row.key, entry:row.entry, unit:null }));
    // Best match first: same day before other days, same name before same exercise type.
    for (const matches of [(item, unit) => unit.date === item.date && unit.key === item.key, (item, unit) => unit.date === item.date && item.entry && unit.entry === item.entry, (item, unit) => unit.key === item.key, (item, unit) => item.entry && unit.entry === item.entry]) {
      for (const item of items) if (!item.unit) { const unit = open.find(candidate => !candidate.used && matches(item, candidate)); if (unit) { unit.used = true; item.unit = unit; } }
    }
    const rows = items.map(({ unit, key, entry, ...item }) => {
      const checked = list(data.trainingPlanChecks?.[item.date]).includes(item.planId);
      const session = list(cleaned.workoutSessions).some(row => row.date === item.date && row.type !== 'Tischtennis') && !logs.some(row => row.date === item.date);
      const status = unit ? (unit.date === item.date ? 'logged' : 'other-day') : checked ? 'checked' : session ? 'session-only' : item.date >= today ? 'open' : 'no-entry';
      const loggedSets = unit ? sumSets(unit.rows) : null, weights = unit ? unit.rows.map(row => row.weight).filter(value => value !== null) : [];
      return { ...item, status, loggedDate:unit?.date ?? null, loggedExercise:unit?.exercise ?? null, loggedSets, loggedReps:unit ? [...new Set(unit.rows.map(row => row.repsText).filter(Boolean))].join(', ') : '', loggedWeight:weights.length ? Math.max(...weights) : null, setDifference:loggedSets !== null && item.plannedSets !== null ? round(loggedSets - item.plannedSets) : null };
    }).sort((a, b) => a.date.localeCompare(b.date));
    const due = rows.filter(row => row.status !== 'open'), days = [...new Set(due.map(row => row.date))];
    return {
      start, end, running:start === current, rows,
      extra:open.filter(unit => !unit.used).map(unit => ({ date:unit.date, exercise:unit.exercise, sets:sumSets(unit.rows) })).sort((a, b) => a.date.localeCompare(b.date)),
      due:due.length, documented:due.filter(row => DOCUMENTED.includes(row.status)).length, noEntry:due.filter(row => row.status === 'no-entry').length,
      dueDays:days.length, documentedDays:days.filter(date => due.some(row => row.date === date && row.status !== 'no-entry')).length,
    };
  });
  const evaluated = result.filter(week => week.due);
  const sum = key => total(evaluated.map(week => week[key]));
  return {
    weeks:result, planRows:plan.length,
    totals:evaluated.length ? { weeks:evaluated.length, due:sum('due'), documented:sum('documented'), noEntry:sum('noEntry'), dueDays:sum('dueDays'), documentedDays:sum('documentedDays') } : null,
    unknownStart:plan.filter(row => row.start.source === 'unknown').length, derivedStart:plan.filter(row => row.start.source === 'id').length,
  };
}
