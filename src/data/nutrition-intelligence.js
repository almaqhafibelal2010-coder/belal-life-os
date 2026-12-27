/**
 * Project Infinity Phase 17 — nutrition analysis.
 *
 * It describes the food diary: how regular, how varied and how complete it is.
 * There are no targets for energy or body weight, no diet plan and no statement
 * about a deficiency. A food group that is not in the diary may still have been
 * eaten.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { prepareEvidenceData } from './evidence-ai.js';
import { detectFoodGroups, FOOD_GROUP_LABELS } from './food-catalog.js';
import { clockMinutes, clockPattern, compareAverages, distinct, inWindow, list, mean, MIN_SAMPLES, round, weeksOf, windowFor, within } from './health-core.js';

export const NUTRIENTS = Object.freeze([['protein', 'Protein'], ['carbs', 'Kohlenhydrate'], ['fat', 'Fett'], ['fiber', 'Ballaststoffe']]);
const nutrient = (row, key) => within(row[key], 0, 5000);

/** 'label', 'mixed', 'table' (typical values), 'entered' (older entries) or 'none'. */
export function valueSource(row) {
  if (!['kcal', ...NUTRIENTS.map(([key]) => key)].some(key => nutrient(row, key) !== null)) return 'none';
  if (['label', 'mixed', 'table'].includes(row.valueSource)) return row.valueSource;
  return list(row.foodItems).length ? 'table' : 'entered';
}

export function buildNutritionIntelligence(data = {}, { today, periodDays = 28 }) {
  const { data:cleaned } = prepareEvidenceData(data, today), period = windowFor(today, periodDays);
  const all = list(cleaned.nutritionEntries).map(row => ({ row, date:row.date, groups:detectFoodGroups(row), source:valueSource(row), time:clockMinutes(row.time), kind:String(row.meal || 'Ohne Angabe') })).sort((a, b) => a.date.localeCompare(b.date));
  const meals = all.filter(meal => meal.date >= period.start), previous = all.filter(meal => inWindow(meal.date, period.previousStart, period.previousEnd));
  const perDay = entries => { const days = new Map(); entries.forEach(meal => days.set(meal.date, [...(days.get(meal.date) || []), meal])); return days; };
  const days = perDay(meals), previousDays = perDay(previous), groupIds = Object.keys(FOOD_GROUP_LABELS);
  const kinds = [...new Set(meals.map(meal => meal.kind))];
  const foods = new Map();
  meals.forEach(meal => list(meal.row.foodItems).forEach(item => { const name = String(item?.name ?? '').trim(); if (name) foods.set(name, (foods.get(name) || 0) + 1); }));

  return {
    id:'nutrition', period, lastDate:all[all.length - 1]?.date ?? null, records:meals.length, dates:[...days.keys()],
    meals:meals.length, days:{ count:days.size, previous:previousDays.size }, perDay:compareAverages([...days.values()].map(entries => entries.length), [...previousDays.values()].map(entries => entries.length)),
    kinds:kinds.map(name => { const own = meals.filter(meal => meal.kind === name); return { name, meals:own.length, days:distinct(own.map(meal => meal.date)), time:clockPattern(own.filter(meal => meal.time !== null).map(meal => meal.time), 4) }; }).sort((a, b) => b.meals - a.meals),
    groups:groupIds.map(id => { const own = meals.filter(meal => meal.groups.groups.includes(id)); return { id, label:FOOD_GROUP_LABELS[id], meals:own.length, days:distinct(own.map(meal => meal.date)), last:own[own.length - 1]?.date ?? null }; }).sort((a, b) => b.meals - a.meals),
    recognised:{ ticked:meals.filter(meal => meal.groups.source === 'explicit').length, fromText:meals.filter(meal => meal.groups.source === 'text-heuristic').length },
    foods:{ different:foods.size, meals:meals.filter(meal => list(meal.row.foodItems).length).length, most:[...foods].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8) },
    // Averages per meal use every meal with a value. A daily average needs days
    // on which all recorded meals have this value; other days would be too low.
    nutrients:NUTRIENTS.map(([key, label]) => {
      const values = meals.map(meal => nutrient(meal.row, key)).filter(value => value !== null);
      const complete = [...days.values()].filter(entries => entries.every(meal => nutrient(meal.row, key) !== null)).map(entries => entries.reduce((sum, meal) => sum + nutrient(meal.row, key), 0));
      return { key, label, meals:values.length, perMeal:values.length >= MIN_SAMPLES.average ? round(mean(values)) : null, days:complete.length, perDay:complete.length >= MIN_SAMPLES.average ? round(mean(complete)) : null };
    }),
    sources:Object.fromEntries(['label', 'mixed', 'table', 'entered', 'none'].map(name => [name, meals.filter(meal => meal.source === name).length])),
    weeks:weeksOf(period).map(week => { const own = meals.filter(meal => inWindow(meal.date, week.start, week.end)); return { ...week, days:distinct(own.map(meal => meal.date)), meals:own.length || null, groups:own.length ? distinct(own.flatMap(meal => meal.groups.groups)) : null }; }),
    missing:[
      { code:'days-without-meal', count:period.days - days.size, of:period.days },
      { code:'without-values', count:meals.filter(meal => meal.source === 'none').length, of:meals.length },
      { code:'without-fiber', count:meals.filter(meal => meal.source !== 'none' && nutrient(meal.row, 'fiber') === null).length, of:meals.length },
      { code:'without-group', count:meals.filter(meal => !meal.groups.groups.length).length, of:meals.length },
      { code:'without-time', count:meals.filter(meal => meal.time === null).length, of:meals.length },
    ].filter(item => item.count > 0),
  };
}
