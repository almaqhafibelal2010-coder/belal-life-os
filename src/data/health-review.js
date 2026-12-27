/**
 * Project Infinity Phase 17 — overall analysis across all health modules.
 *
 * Order of work: fix the period, collect every module, rate the documentation,
 * list gaps, compare with the period before, look for relations and name what
 * stays uncertain. All rules are fixed and can be read in the code.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { COVERAGE_LABELS, coverageLevel } from './evidence-ai.js';
import { buildHydrationIntelligence } from './hydration-intelligence.js';
import { buildNutritionIntelligence } from './nutrition-intelligence.js';
import { buildRecoveryIntelligence } from './recovery-intelligence.js';
import { buildRoutineIntelligence } from './routine-intelligence.js';
import { buildSleepIntelligence } from './sleep-intelligence.js';
import { buildTrainingIntelligence } from './training-intelligence.js';
import { daysBetween, distinct, round, windowFor } from './health-core.js';

export const HEALTH_AREAS = Object.freeze([['training', 'Training'], ['sleep', 'Schlaf'], ['recovery', 'Erholung'], ['nutrition', 'Ernährung'], ['hydration', 'Trinken'], ['habits', 'Routinen']]);
const STALE_DAYS = { training:14 };
const DEFAULT_STALE_DAYS = 7;

/** Every module in the same structure: period, dates, records, missing. */
export function buildHealthModules(data, { today, periodDays }) {
  const options = { today, periodDays }, training = buildTrainingIntelligence(data, options), sleep = buildSleepIntelligence(data, options);
  return { training, sleep, recovery:buildRecoveryIntelligence(data, { ...options, sleep, training }), nutrition:buildNutritionIntelligence(data, options), hydration:buildHydrationIntelligence(data, options), habits:buildRoutineIntelligence(data, options) };
}

/** Smallest change that is reported; anything below counts as unchanged. */
const CHANGES = [
  ['training', 'training-days', 'Tage mit Trainingseintrag', 'Tage', 1, item => item.days.comparable ? { value:item.days.count, previous:item.days.previous, change:item.days.count - item.days.previous, reason:null } : { value:item.days.count || null, reason:item.days.count ? 'previous-empty' : 'no-entries' }],
  ['training', 'training-sets', 'Dokumentierte Sätze', 'Sätze', 4, item => { const { sets, previousSets } = item.volume; return sets !== null && previousSets !== null && item.days.comparable ? { value:sets, previous:previousSets, change:round(sets - previousSets), reason:null } : { value:sets, reason:sets === null ? 'no-entries' : 'previous-empty' }; }],
  ['sleep', 'sleep-hours', 'Schlafdauer', 'h', 0.25, item => item.duration],
  ['recovery', 'energy', 'Energie im Check-in', 'von 5', 0.3, item => item.energy],
  ['recovery', 'stress', 'Stress im Check-in', 'von 5', 0.3, item => item.stress],
  ['recovery', 'soreness', 'Muskelkater im Check-in', 'von 5', 0.3, item => item.soreness],
  ['nutrition', 'meals', 'Mahlzeiten pro Tag mit Eintrag', '', 0.3, item => item.perDay],
  ['hydration', 'drinks', 'Getränke pro Tag mit Eintrag', 'ml', 150, item => item.average],
];

export function buildHealthReview(data = {}, { today, periodDays = 28 }) {
  const period = windowFor(today, periodDays), modules = buildHealthModules(data, { today, periodDays:period.days });
  const areas = HEALTH_AREAS.map(([id, label]) => {
    const item = modules[id], activeDays = distinct(item.dates), age = item.lastDate ? daysBetween(item.lastDate, today) : null;
    const stale = age !== null && age > (STALE_DAYS[id] ?? DEFAULT_STALE_DAYS);
    const level = coverageLevel(id, { activeDays, records:item.records, detail:id !== 'training' || item.entries > 0, stale }, period.days);
    return { id, label, level, levelLabel:COVERAGE_LABELS[level], activeDays, records:item.records, lastDate:item.lastDate, stale, missing:item.missing };
  });
  const level = Object.fromEntries(areas.map(area => [area.id, area.level]));
  const compared = CHANGES.map(([area, id, label, unit, minimum, read]) => {
    const { value = null, previous = null, change = null, reason = null } = read(modules[area]);
    const blocked = reason ?? (level[area] === 'insufficient' || level[area] === 'none' ? 'too-few-now' : null);
    return { id, area, label, unit, value, previous, change:blocked ? null : change, state:blocked ? 'open' : Math.abs(change) < minimum ? 'same' : change > 0 ? 'more' : 'less', reason:blocked };
  });
  const relations = modules.recovery.relations;
  return {
    period, modules, areas,
    documented:areas.filter(area => area.level === 'good').map(area => area.id), partly:areas.filter(area => ['partial', 'insufficient'].includes(area.level)).map(area => area.id), empty:areas.filter(area => area.level === 'none').map(area => area.id),
    changes:compared.filter(item => item.state !== 'open'), open:compared.filter(item => item.state === 'open'),
    relations:{ visible:relations.filter(item => item.visible === true), none:relations.filter(item => item.visible === false), tooFew:relations.filter(item => item.reason) },
    observations:modules.recovery.observations,
    // Without check-ins, "nothing noticeable" would be a claim without evidence.
    recoveryKnown:level.recovery === 'good' || level.recovery === 'partial', sleepKnown:level.sleep === 'good' || level.sleep === 'partial',
  };
}
