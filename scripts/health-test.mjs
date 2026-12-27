/**
 * Project Infinity Phase 17 — tests for the health and performance modules.
 * No browser and no network needed. Dates are fixed, so results never drift.
 */
import assert from 'node:assert/strict';
import { clockMinutes, clockPattern, clockText, compareAverages, compareGroups, correlate, datesFrom, numeric, splitByMedian, weekdayOf, weeksOf, windowFor } from '../src/data/health-core.js';
import { buildTrainingIntelligence, relativeWeights } from '../src/data/training-intelligence.js';
import { buildSleepIntelligence, compareAfterNights } from '../src/data/sleep-intelligence.js';
import { customFoods, findFood, FOODS, mealSource, mealTotals, readCustomFood } from '../src/data/food-catalog.js';
import { buildNutritionIntelligence, valueSource } from '../src/data/nutrition-intelligence.js';
import { addDrink, alignDrinkTotals, buildHydrationIntelligence, removeDrink } from '../src/data/hydration-intelligence.js';
import { buildRoutineIntelligence, dueReminders, listRoutines, setRoutineNote, setRoutineState } from '../src/data/routine-intelligence.js';
import { buildRecoveryIntelligence, checkinOn, statedFeeling } from '../src/data/recovery-intelligence.js';
import { buildHealthReview, HEALTH_AREAS } from '../src/data/health-review.js';

const TODAY = '2026-12-27'; // a Sunday
const ago = days => new Date(Date.parse(`${TODAY}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
let counter = 0;
const id = () => `h${++counter}`;
const passed = name => console.log(`  ok  ${name}`);
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };

console.log('Shared rules');
{
  for (const value of ['', null, undefined, 'abc', true, NaN, Infinity, {}]) assert.equal(numeric(value), null, String(value));
  assert.equal(numeric(0), 0); assert.equal(numeric('2.5'), 2.5);
  assert.deepEqual(windowFor(TODAY, 7), { days:7, start:'2026-12-21', end:TODAY, previousStart:'2026-12-14', previousEnd:'2026-12-20' });
  assert.equal(windowFor(TODAY, 13).days, 28, 'unknown windows fall back to 28 days');
  assert.equal(datesFrom('2026-10-24', '2026-10-27').length, 4, 'the change to winter time must not add or lose a day');
  assert.equal(weekdayOf(TODAY), 6); assert.equal(weekdayOf('2026-12-21'), 0);
  const weeks = weeksOf(windowFor(TODAY, 28));
  assert.deepEqual(weeks.map(week => [week.start, week.running, week.partial]), [['2026-11-30',false,false],['2026-12-07',false,false],['2026-12-14',false,false],['2026-12-21',true,false]]);
  passed('numbers, windows, weekdays and calendar weeks');
}
{
  assert.equal(clockMinutes('23:45'), 1425); assert.equal(clockMinutes('7:05'), 425);
  for (const value of ['24:00', '12:60', '', null, '7', '7:5']) assert.equal(clockMinutes(value), null, String(value));
  assert.equal(clockText(1470), '00:30'); assert.equal(clockText(-30), '23:30');
  const bed = clockPattern(['23:30','00:30','23:30','00:30','00:00'].map(clockMinutes), 12);
  assert.deepEqual([bed.typical, bed.spread], ['00:00', 24], 'times around midnight must not average to noon');
  assert.equal(clockPattern([1380, 1390, 1400, 1410], 12).typical, null, 'four nights are not a pattern');
  passed('clock times around midnight');
}
{
  assert.deepEqual(compareAverages([8, 7, 9], [7, 6, 8]), { value:8, n:3, previous:7, previousN:3, change:1, reason:null });
  assert.equal(compareAverages([8, 7], [7, 6, 8]).reason, 'too-few-now'); assert.equal(compareAverages([], [1, 2, 3]).reason, 'no-entries');
  assert.equal(compareAverages([1, 2, 3], []).reason, 'previous-empty'); assert.equal(compareAverages([1, 2, 3], [1]).change, null);
  assert.equal(correlate(Array.from({ length:9 }, (_, i) => [i, i])).r, null, 'nine days are too few');
  assert.equal(correlate(Array.from({ length:10 }, (_, i) => [i, 2 * i])).r, 1); assert.equal(correlate(Array.from({ length:10 }, (_, i) => [i, 5])).reason, 'no-variation');
  assert.equal(correlate([...Array.from({ length:9 }, (_, i) => [i, i]), [null, 3], [3, undefined]]).n, 9, 'days with one missing value do not count');
  const clear = compareGroups([5, 5, 4, 5, 4], [2, 3, 2, 3, 2]); assert.deepEqual([clear.difference, clear.visible], [2.2, true]);
  const noise = compareGroups([3, 1, 5, 2, 4], [3, 5, 1, 4, 3]); assert.equal(noise.visible, false);
  assert.equal(compareGroups([1, 2, 3, 4], [1, 2, 3, 4, 5]).reason, 'too-few-days'); assert.equal(compareGroups([3, 3, 3, 3, 3], [3, 3, 3, 3, 3]).visible, false);
  assert.equal(compareGroups([4, 4, 4, 4, 4], [3, 3, 3, 3, 3]).visible, true, 'constant but different values differ');
  const split = splitByMedian([6, 7, 8, 9].map(hours => ({ hours })), 'hours'); assert.deepEqual([split.limit, split.low.length, split.high.length], [7.5, 2, 2]);
  const ties = values => { const { low, high } = splitByMedian(values.map(hours => ({ hours })), 'hours'); return [low.length, high.length]; };
  assert.deepEqual([ties([8, 8, 8, 8, 9, 9]), ties([6, 6, 8, 8, 8, 8]), ties([8, 8, 8])], [[4, 2], [2, 4], [0, 3]], 'equal nights must not empty one group');
  passed('comparisons refuse small samples and ignore noise');
}

console.log('Training');
const session = (days, extra = {}) => ({ id:id(), date:ago(days), type:'Gym · Push', title:'Push', notes:'', ...extra });
const log = (days, exercise, sets, extra = {}) => ({ id:id(), date:ago(days), exercise, sets, reps:'8', weight:40, ...extra });
const training = (data, periodDays = 28) => buildTrainingIntelligence(data, { today:TODAY, periodDays });
{
  const empty = training({});
  assert.equal(empty.volume.sets, null); assert.equal(empty.days.perWeek, null); assert.equal(empty.volume.load.value, null); assert.deepEqual(empty.missing, []); assert.equal(empty.planFit.planned, false);
  assert.ok(empty.weeks.every(week => week.sets === null && !week.documented));
  passed('an empty log gives no values, not zeros');
}
{
  const data = frozen({
    workoutSessions:[session(3, { effort:8, duration:60 }), session(10, { effort:6 }), session(11, { type:'Tischtennis' }), session(17, { effort:7 }), session(5, { effort:14 }), { id:'x', date:'2027-01-05', type:'Gym' }],
    exerciseLogs:[log(3, 'Bankdrücken', 3, { rir:0, rest:120 }), log(3, 'Seitheben', 3, { weight:0, rir:2 }), log(10, 'Bankdrücken', 3, { rir:1, rest:90 }), log(17, 'Bankdrücken', 3, { weight:37.5, rest:150 }), log(17, 'Klimmzüge', 4, { reps:'8-12', weight:0 })],
    tableTennis:{ matches:[{ date:ago(20), result:'Sieg' }] },
  });
  const result = training(data);
  assert.equal(result.sessions.count, 5); assert.equal(result.sessions.tableTennis, 2, 'session and match'); assert.equal(result.days.count, 6, 'table tennis counts as a training day');
  assert.equal(result.volume.sets, 16);
  assert.deepEqual(result.volume.load, { value:2 * 3 * 8 * 40 + 3 * 8 * 37.5, n:3 }, 'only entries with weight and exact repetitions');
  assert.deepEqual([result.intensity.rir, result.intensity.rirEntries, result.intensity.atZero], [1, 3, 1]);
  assert.equal(result.intensity.effort.n, 3, 'an effort of 14 is not on the scale'); assert.equal(result.intensity.effort.value, 7); assert.equal(result.intensity.effort.reason, 'previous-empty');
  assert.equal(result.rest.seconds, 120); assert.equal(result.rest.planned, null);
  assert.deepEqual(result.progress.map(row => [row.exercise, row.from, row.to, row.difference]), [['Bankdrücken', 37.5, 40, 2.5]]);
  assert.deepEqual(result.consistency.longestGap, { from:ago(17), to:ago(11), days:5 });
  const missing = Object.fromEntries(result.missing.map(item => [item.code, `${item.count}/${item.of}`]));
  assert.deepEqual(missing, { 'sessions-without-exercises':'1/4', 'without-reps':'1/5', 'without-weight':'2/5', 'without-rir':'2/5', 'without-rest':'2/5', 'without-effort':'2/5', 'without-duration':'4/5' });
  assert.equal(result.days.comparable, false, 'nothing was recorded before the window');
  passed('volume, intensity, effort, rest, progress and gaps');
}
{
  const plan = (day, exercise, sets) => ({ id:id(), createdAt:'2026-11-01', planName:day ? 'Pull' : 'Push', day, exercise, sets, reps:'8', rest:120 });
  const trainingPlans = [plan(0, 'Bankdrücken', 4), plan(0, 'Seitheben', 4), plan(2, 'Klimmzüge', 4), plan(4, 'Beinpresse', 4)];
  // Three finished weeks; the week from 7 December has no entry at all.
  const exerciseLogs = [log(27, 'Bankdrücken', 4), log(25, 'Klimmzüge', 2), log(13, 'Bankdrücken', 4), log(11, 'Klimmzüge', 2), log(13, 'Seitheben', 14), log(3, 'Bankdrücken', 40)];
  const fit = training({ trainingPlans, exerciseLogs }).planFit, of = muscle => fit.muscles.find(item => item.id === muscle);
  assert.deepEqual([fit.weeks, fit.weeksWithEntry], [3, 2]);
  assert.deepEqual([of('chest').documented, of('chest').status], [4, 'similar'], 'a week without any entry does not lower the average, the running week does not count');
  assert.deepEqual([of('lats').documented, of('lats').status], [2, 'less']); assert.deepEqual([of('shoulders').documented, of('shoulders').status], [7, 'more']); assert.equal(of('quads').status, 'no-entry');
  assert.ok(training({ trainingPlans, exerciseLogs:[log(27, 'Bankdrücken', 4)] }).planFit.muscles.every(item => item.status === 'too-few-weeks'));
  const late = trainingPlans.map(row => ({ ...row, createdAt:'2026-12-15' }));
  assert.equal(training({ trainingPlans:late, exerciseLogs }).planFit.weeks, 1, 'weeks before the plan existed are not judged');
  assert.deepEqual(training({ trainingPlans, exerciseLogs }).split.planned.map(item => [item.day, item.planName, item.groups[0], item.sets]), [[0,'Push','Brust',8],[2,'Pull','Rücken',4],[4,'Pull','Quadrizeps',4]]);
  passed('plan and documented volume: gaps stay gaps');
}
{
  const exerciseLogs = [40, 42, 44].flatMap((weight, index) => [log(20 - index * 7, 'Bankdrücken', 3, { weight })]).concat(log(6, 'Bankdrücken', 3, { reps:'5', weight:60 }), log(5, 'Klimmzüge', 3, { weight:10 }));
  const rows = training({ exerciseLogs }).relative;
  assert.deepEqual([...rows].map(([date, value]) => [date, Number(value.toFixed(2))]), [[ago(20), -4.76], [ago(13), 0], [ago(6), 4.76]], 'other repetitions and rare exercises are left out');
  assert.equal(relativeWeights([], ago(27), TODAY).size, 0);
  passed('weights are only compared with the same exercise at the same repetitions');
}

console.log('Sleep');
const night = (days, bedtime, wake, extra = {}) => ({ id:id(), date:ago(days), bedtime, wake, quality:'Okay', ...extra });
const sleep = (data, periodDays = 28) => buildSleepIntelligence(data, { today:TODAY, periodDays });
{
  const empty = sleep({}); assert.equal(empty.duration.value, null); assert.equal(empty.regularity.bed.typical, null); assert.deepEqual(empty.missing.map(item => item.code), ['days-without-night']);
  const data = frozen({
    sleepEntries:[night(0, '23:00', '07:00'), night(1, '00:00', '09:00', { quality:'Erholt' }), night(2, '23:30', '07:30', { latency:30, awake:0 }), night(3, '22:30', '06:30', { quality:'' }), night(4, '23:00', '07:00'), night(5, 'kaputt', '07:00')],
    huaweiHealthEntries:[{ date:ago(0), sleepHours:6 }, { date:ago(6), sleepHours:7.5 }, { date:ago(7), sleepHours:0 }],
  });
  const result = sleep(data);
  assert.equal(result.records, 6); assert.deepEqual(result.sources, { manual:5, imported:1, differing:1 });
  assert.equal(result.duration.value, 8, 'mean of 8, 9, 7.5, 8, 8 and 7.5 hours'); assert.equal(result.duration.estimated, 5);
  assert.equal(result.regularity.bed.typical, '23:12'); assert.equal(result.regularity.wake.typical, '07:24');
  assert.deepEqual(result.quality, { counts:[{ name:'Erholt', nights:1 }, { name:'Okay', nights:3 }, { name:'Müde', nights:0 }], missing:2 });
  assert.equal(result.missing.find(item => item.code === 'days-without-night').count, 22);
  passed('manual entries win, broken values are skipped, gaps are named');
}
{
  const nights = Array.from({ length:12 }, (_, index) => night(index, '23:00', index % 2 ? '05:00' : '08:00'));
  const result = sleep({ sleepEntries:nights });
  const better = new Map(result.nights.map(item => [item.date, item.hours > 7 ? 4 + (item.date > ago(4) ? 1 : 0) : 2])), compared = compareAfterNights(result.nights, better);
  assert.deepEqual([compared.a.n, compared.b.n, compared.visible, compared.shorter, compared.longer], [6, 6, true, 6, 9]); assert.ok(compared.difference > 0);
  assert.equal(compareAfterNights(result.nights, new Map([[ago(1), 3]])).reason, 'too-few-days'); assert.equal(compareAfterNights([], better).reason, 'too-few-days');
  const weekend = sleep({ sleepEntries:Array.from({ length:28 }, (_, index) => night(index, '23:00', weekdayOf(ago(index)) > 4 ? '09:00' : '06:30')) });
  assert.deepEqual([weekend.regularity.freeDays.wakeLater, weekend.regularity.freeDays.hoursMore], [150, 2.5]);
  passed('comparison after shorter and longer nights, weekend difference');
}

console.log('Nutrition');
{
  assert.equal(new Set(FOODS.map(food => food.n)).size, 30); assert.ok(FOODS.every(food => [food.k, food.p, food.c, food.f, food.b].every(value => Number.isFinite(value) && value >= 0)));
  for (const food of FOODS) assert.ok(food.p + food.c + food.f <= 100.5, food.n);
  assert.equal(findFood('skyr').n, 'Skyr natur'); assert.equal(findFood('Hahnchen').n, 'Hähnchenbrust (roh)'); assert.equal(findFood(''), null); assert.equal(findFood('xyz'), null);
  const own = { customFoods:[{ id:'c1', name:'Skyr Vanille', kcal:80, protein:9, carbs:9, fat:0.2, fiber:null }, null, { name:'' }] };
  assert.equal(findFood('Skyr Vanille', own).own, true); assert.equal(customFoods(own).length, 1);
  const item = (name, grams) => { const food = findFood(name, own); return { name:food.n, grams, kcal:food.k, p:food.p, c:food.c, f:food.f, b:food.b, source:food.own ? 'label' : 'table' }; };
  assert.deepEqual(mealTotals([item('Haferflocken', 50), item('Banane', 100)]), { kcal:275, protein:7.9, carbs:52.2, fat:3.8, fiber:7.6 });
  const mixed = [item('Haferflocken', 50), item('Skyr Vanille', 200)]; assert.equal(mealTotals(mixed).fiber, null, 'one unknown value makes the sum unknown, not smaller'); assert.equal(mealTotals(mixed).protein, 24.8);
  assert.equal(mealTotals([]).kcal, null); assert.deepEqual([mealSource([]), mealSource(mixed), mealSource([mixed[0]]), mealSource([mixed[1]])], ['none', 'mixed', 'table', 'label']);
  assert.deepEqual(readCustomFood({ name:' Riegel ', kcal:'400', protein:'20,5', carbs:'', fat:'10', fiber:'' }).food, { name:'Riegel', kcal:400, protein:20.5, carbs:null, fat:10, fiber:null });
  for (const bad of [{ name:'x', kcal:1 }, { name:'Riegel' }, { name:'Riegel', kcal:-1 }, { name:'Riegel', kcal:'viel' }, { name:'Riegel', kcal:950 }, { name:'Riegel', protein:60, carbs:60 }]) assert.ok(readCustomFood(bad).error, JSON.stringify(bad));
  passed('food table, own foods and unknown values');
}
const meal = (days, extra = {}) => ({ id:id(), date:ago(days), meal:'Frühstück', foods:'Haferflocken', ...extra });
const nutrition = (data, periodDays = 28) => buildNutritionIntelligence(data, { today:TODAY, periodDays });
{
  const empty = nutrition({}); assert.equal(empty.perDay.value, null); assert.ok(empty.nutrients.every(item => item.perMeal === null && item.perDay === null)); assert.ok(empty.weeks.every(week => week.meals === null && week.groups === null));
  assert.equal(valueSource({ foods:'Pizza' }), 'none'); assert.equal(valueSource({ protein:20 }), 'entered'); assert.equal(valueSource({ protein:20, foodItems:[{}] }), 'table'); assert.equal(valueSource({ protein:20, valueSource:'label' }), 'label'); assert.equal(valueSource({ valueSource:'label' }), 'none', 'a label without values is no label');
  const data = frozen({ nutritionEntries:[
    ...[0, 1, 2, 3, 4].map(days => meal(days, { time:'07:' + (days * 10 || '00'), protein:20, carbs:50, fat:10, fiber:8, foodItems:[{ name:'Haferflocken', grams:50 }] })),
    meal(0, { meal:'Mittagessen', foods:'Pizza', time:'' }), meal(1, { meal:'Mittagessen', foods:'Reis mit Hähnchen und Brokkoli', protein:40, carbs:60, fat:10 }), meal(2, { meal:'Snack', foods:'Irgendwas', foodGroups:['fruit','kaputt'] }), meal(30, { protein:10 }), { id:'future', date:'2027-02-01', meal:'Snack', foods:'x' },
  ] }), result = nutrition(data), of = key => result.nutrients.find(item => item.key === key);
  assert.equal(result.meals, 8); assert.equal(result.days.count, 5); assert.equal(result.perDay.value, 1.6); assert.equal(result.perDay.reason, 'too-few-before');
  assert.deepEqual([of('protein').meals, of('protein').perMeal, of('protein').days, of('protein').perDay], [6, 23.3, 3, 33.3], 'days with an unvalued meal are left out of the daily average');
  assert.deepEqual([of('fiber').meals, of('fiber').days, of('fiber').perDay], [5, 2, null], 'two complete days are not an average');
  const breakfast = result.kinds.find(kind => kind.name === 'Frühstück'); assert.deepEqual([breakfast.meals, breakfast.time.typical, breakfast.time.spread], [5, '07:20', 12]);
  const group = Object.fromEntries(result.groups.map(item => [item.id, item.meals])); assert.deepEqual(group, { grains:6, fruit:1, vegetables:1, protein:1, dairy:0, legumes:0, nuts:0 });
  assert.deepEqual(result.sources, { label:0, mixed:0, table:5, entered:1, none:2 }); assert.deepEqual(result.recognised, { ticked:1, fromText:6 });
  assert.deepEqual(Object.fromEntries(result.missing.map(item => [item.code, item.count])), { 'days-without-meal':23, 'without-values':2, 'without-fiber':1, 'without-group':1, 'without-time':3 });
  assert.ok(!JSON.stringify(result).includes('kcal'), 'energy is not evaluated');
  passed('regularity, variety, sources and complete days');
}

console.log('Drinks');
const hydration = (data, periodDays = 28) => buildHydrationIntelligence(data, { today:TODAY, periodDays });
{
  const data = { waterByDate:{ [TODAY]:500 }, settings:{ waterTarget:1500 } };
  const first = addDrink(data, { id:'d1', date:TODAY, time:'08:30', amount:'250', kind:'Tee' }, TODAY); assert.deepEqual(first.entry, { id:'d1', date:TODAY, time:'08:30', amount:250, kind:'Tee' }); assert.equal(data.waterByDate[TODAY], 750, 'the older daily total grows');
  addDrink(data, { id:'d2', date:ago(1), amount:300 }, TODAY); assert.equal(data.drinkEntries[1].kind, 'Wasser');
  const before = JSON.stringify(data);
  for (const bad of [{ amount:0 }, { amount:5 }, { amount:2500 }, { amount:'viel' }, { amount:250.5 }, { amount:250, date:'2027-01-01' }, { amount:250, date:'2026-02-31' }, { amount:250, time:'25:00' }]) assert.ok(addDrink(data, { id:'x', date:TODAY, ...bad }, TODAY).error, JSON.stringify(bad));
  assert.equal(JSON.stringify(data), before, 'invalid input changes nothing');
  assert.equal(removeDrink(data, 'nope'), false); assert.equal(removeDrink(data, 'd1'), true); assert.equal(data.waterByDate[TODAY], 500, 'the total from before stays');
  removeDrink(data, 'd2'); assert.ok(!(ago(1) in data.waterByDate), 'no drink left means no entry, not zero');
  const merged = { waterByDate:{ [TODAY]:200, [ago(1)]:900 }, drinkEntries:[{ id:'a', date:TODAY, amount:300 }, { id:'b', date:TODAY, amount:250 }, { id:'c', date:ago(1), amount:300 }, { id:'e', date:ago(2), amount:200 }] };
  assert.equal(alignDrinkTotals(merged), 2); assert.deepEqual(merged.waterByDate, { [TODAY]:550, [ago(1)]:900, [ago(2)]:200 }); assert.equal(alignDrinkTotals(merged), 0); assert.equal(alignDrinkTotals({}), 0);
  passed('adding, removing and merging keep the daily total correct');
}
{
  const empty = hydration({}); assert.equal(empty.average.value, null); assert.equal(empty.today.ml, null); assert.equal(empty.atOrientation, null); assert.ok(empty.week.every(day => day.ml === null));
  const data = frozen({ settings:{ waterTarget:1500 }, waterByDate:{ [ago(0)]:1000, [ago(1)]:1600, [ago(2)]:7000, [ago(3)]:0, [ago(40)]:1000, kaputt:5, '2027-01-01':900 }, drinkEntries:[{ id:'1', date:ago(0), time:'09:00', amount:300, kind:'Wasser' }, { id:'2', date:ago(0), time:'12:00', amount:300, kind:'Tee' }, { id:'3', date:ago(0), time:'19:00', amount:200, kind:'Cola' }, { id:'4', date:ago(1), time:'', amount:600, kind:'Wasser' }] }), result = hydration(data);
  assert.equal(result.days, 3); assert.equal(result.average.value, 3200); assert.equal(result.atOrientation, 2); assert.deepEqual(result.check, [{ date:ago(2), ml:7000 }]);
  assert.deepEqual(result.parts.map(part => part.ml), [300, 300, 200]); assert.deepEqual(result.kinds.map(kind => [kind.name, kind.ml]), [['Wasser', 900], ['Tee', 300], ['Anderes', 200]]);
  assert.deepEqual(result.entries, { count:4, timed:3, withoutDetailMl:8200 }); assert.equal(result.week[3].ml, null, 'a stored zero is no entry'); assert.equal(result.today.drinks.length, 3);
  passed('daily totals, times, kinds and values worth checking');
}

console.log('Routines');
{
  const data = { habits:[{ id:'r1', name:'Dehnen', days:[0, 2, 4], createdAt:'2026-12-01', remindAt:'18:00' }, { id:'r2', name:'Kreatin' }, { id:'r3', name:'Neu ohne Eintrag' }, { id:'r4', name:'Vitaminreich essen', kind:'routine' }, null, { id:'', name:'x' }],
    habitChecks:{ '2026-12-07':['r1'], '2026-12-09':['r1'], '2026-12-10':['r1'], [ago(5)]:['r2'], [ago(3)]:['r2'] }, supplementChecks:{ [ago(2)]:{ vitaminD:true, creatine:false } } };
  assert.deepEqual(listRoutines(data).map(row => [row.id, row.kind]), [['r1','routine'],['r2','supplement'],['r3','routine'],['r4','routine'],['supplement:vitaminD','supplement']]);
  assert.equal(listRoutines({ supplementChecks:{ x:{ creatine:false } } }).length, 0, 'no supplement is offered on its own');
  const result = () => buildRoutineIntelligence(data, { today:TODAY, periodDays:28 }), of = key => result().routines.find(row => row.id === key);
  // Mondays, Wednesdays and Fridays from 2 to 27 December: 11 planned days.
  let stretch = of('r1'); assert.deepEqual([stretch.due, stretch.dueDone, stretch.done, stretch.noEntry, stretch.rate], [11, 2, 3, 9, 18], 'the extra Thursday does not raise the rate'); assert.equal(stretch.today, 'off');
  assert.equal(setRoutineState(data, 'r1', '2026-12-11', 'skipped', TODAY), true); assert.equal(setRoutineNote(data, 'r1', '2026-12-11', '  krank   gewesen ', TODAY), true); stretch = of('r1');
  assert.deepEqual([stretch.due, stretch.skipped, stretch.noEntry], [10, 1, 8], 'left out on purpose is not missing'); assert.deepEqual(stretch.notes, [{ date:'2026-12-11', state:'skipped', note:'krank gewesen' }]);
  setRoutineState(data, 'r1', '2026-12-11', 'done', TODAY); assert.ok(data.habitChecks['2026-12-11'].includes('r1')); assert.deepEqual(data.routineLog, { '2026-12-11':{ r1:{ note:'krank gewesen' } } });
  setRoutineState(data, 'r1', '2026-12-11', 'none', TODAY); setRoutineNote(data, 'r1', '2026-12-11', '', TODAY); assert.deepEqual(data.routineLog, {}, 'empty notes leave nothing behind');
  assert.equal(of('r2').start, ago(5)); assert.deepEqual([of('r2').due, of('r2').rate, of('r2').today], [5, 40, 'open'], 'today is open, not missing'); assert.equal(of('r3').start, null); assert.equal(of('r3').rate, null); assert.equal(of('r3').noEntry, 0, 'never used means nothing is missing');
  assert.equal(setRoutineState(data, 'supplement:vitaminD', TODAY, 'done', TODAY), true); assert.equal(data.supplementChecks[TODAY].vitaminD, true); setRoutineState(data, 'supplement:vitaminD', TODAY, 'none', TODAY); assert.ok(!('vitaminD' in data.supplementChecks[TODAY]));
  for (const [key, date, state] of [['gibt es nicht', TODAY, 'done'], ['r1', '2027-01-01', 'done'], ['r1', TODAY, 'quatsch'], ['r1', '__proto__', 'done']]) assert.equal(setRoutineState(data, key, date, state, TODAY), false);
  passed('weekdays, extra check-ins, left out on purpose, notes, earlier supplement check-ins');
}
{
  const data = { habits:[{ id:'r1', name:'Lesen', remindAt:'18:00' }, { id:'r2', name:'Magnesium', remindAt:'18:00' }, { id:'r3', name:'Aus', remindAt:'99:99' }], habitChecks:{ [TODAY]:['r1'] }, settings:{ drinkReminders:['18:05', '18:05', 'x'], reminderSeen:{} } }, at = minutes => dueReminders(data, { today:TODAY, minutes });
  assert.deepEqual(at(1085).map(item => item.key), ['routine:r2', 'drink:18:05'], 'a routine with an entry is not mentioned'); assert.equal(at(1079).length, 0); assert.equal(at(1100).length, 0);
  assert.ok(!/nimm|einnehmen|dosis|trink\b/i.test(JSON.stringify(at(1085))), 'a reminder never tells anyone to take or drink something');
  data.settings.reminderSeen['routine:r2'] = TODAY; assert.deepEqual(at(1085).map(item => item.key), ['drink:18:05']);
  passed('reminders ask for an entry, once a day');
}

console.log('Recovery');
const checkin = values => ({ wellbeing:{ scale:2, ...values } }), recovery = (data, periodDays = 28) => buildRecoveryIntelligence(data, { today:TODAY, periodDays });
{
  const empty = recovery({}); assert.equal(empty.energy.value, null); assert.deepEqual(empty.observations, []); assert.equal(empty.load.longest, null); assert.ok(empty.relations.every(item => item.visible === null && item.reason === 'too-few-days'));
  assert.equal(checkinOn({ daily:{ a:{ focus:'Mathe' } } }, 'a'), null, 'the daily focus text is no check-in'); assert.equal(checkinOn({ daily:{ a:{ wellbeing:{ energy:0, stress:9 } } } }, 'a'), null);
  assert.deepEqual([statedFeeling({ recovery:'normal' }), statedFeeling({ recovery:'normal', recoveryStated:true }), statedFeeling({ recovery:'müde' }), statedFeeling({ recovery:'' }), statedFeeling({})], [null, 'normal', 'müde', null, null], 'the old preset is not an answer');
  const old = recovery({ daily:Object.fromEntries([1, 2, 3, 4].map(days => [ago(days), { wellbeing:{ energy:3, soreness:5 } }])) }); assert.equal(old.soreness.value, null); assert.equal(old.unclearSoreness, 4); assert.ok(!old.observations.some(item => item.code === 'soreness-high'), 'the old scale has no known direction');
  passed('presets and the old scale are not interpreted');
}
{
  const daily = { [ago(1)]:checkin({ energy:2, stress:4, soreness:5 }), [ago(2)]:checkin({ energy:2, stress:2, soreness:4 }), [ago(3)]:checkin({ energy:4, stress:2, soreness:1 }), [ago(8)]:{ restDay:true }, [ago(4)]:{ restDay:true } };
  const workoutSessions = [0, 1, 2, 3, 4, 5].map(days => session(days, { recovery:days < 3 ? 'müde' : 'normal' })), result = recovery({ daily, workoutSessions });
  assert.deepEqual(result.observations.map(item => [item.code, item.value, item.n]), [['energy-low', 2, 3], ['soreness-high', 2, 3], ['training-run', 6, 6], ['sessions-tired', 3, 3]]);
  assert.deepEqual([result.load.restDays, result.load.contradictions, result.load.longest.days], [2, 1, 6]); assert.equal(result.missing.find(item => item.code === 'sessions-without-feeling').count, 3); assert.equal(result.load.unclearDays, 21);
  const shorter = recovery({ sleepEntries:Array.from({ length:56 }, (_, days) => night(days, days < 28 ? '00:00' : '23:00', '07:00')) }); assert.deepEqual(shorter.observations.map(item => [item.code, item.value]), [['sleep-shorter', 1]]);
  assert.deepEqual(recovery({ workoutSessions:[session(10), session(11), session(12), session(13), session(14), session(15)] }).observations, [], 'a series that ended is no current observation');
  passed('observations only repeat recorded values');
}
{
  const days = Array.from({ length:28 }, (_, index) => index), trainedOn = days.filter(day => day % 2), exerciseLogs = trainedOn.map(day => log(day, 'Bankdrücken', 3, { weight:day % 4 === 1 ? 44 : 40 })), sleepEntries = days.map(day => night(day, day % 4 === 1 ? '22:00' : '00:30', '07:00'));
  const daily = Object.fromEntries(days.map(day => [ago(day), checkin({ energy:day % 4 === 1 ? 5 : 3, soreness:day % 2 ? 1 + day % 3 % 2 : 4 })]));
  const result = recovery({ exerciseLogs, sleepEntries, daily }), of = key => result.relations.find(item => item.id === key);
  assert.equal(of('sleep-weights').visible, true); assert.ok(of('sleep-weights').difference > 9); assert.equal(of('sleep-weights').days, 14); assert.equal(of('sleep-energy').visible, true); assert.equal(of('sleep-effort').reason, 'too-few-days'); assert.equal(of('training-soreness').visible, true); assert.ok(of('training-soreness').difference > 0);
  passed('relations between sleep, training weight, energy and sore muscles');
}

console.log('Overall analysis');
{
  const empty = buildHealthReview({}, { today:TODAY }); assert.deepEqual(empty.empty, HEALTH_AREAS.map(([key]) => key)); assert.deepEqual([empty.documented, empty.changes, empty.observations, empty.recoveryKnown], [[], [], [], false]); assert.ok(empty.open.every(item => item.value === null && item.change === null));
  const sleepEntries = Array.from({ length:56 }, (_, days) => night(days, days < 28 ? '22:30' : '23:30', '07:00')), waterByDate = Object.fromEntries(Array.from({ length:40 }, (_, days) => [ago(days), 1500]));
  const data = frozen({ sleepEntries, waterByDate, exerciseLogs:[log(1, 'Bankdrücken', 3)], nutritionEntries:[1, 2, 3, 4, 5, 6].map(days => meal(days)) }), review = buildHealthReview(data, { today:TODAY }), of = key => [...review.changes, ...review.open].find(item => item.id === key);
  assert.deepEqual(review.documented, ['sleep', 'hydration']); assert.deepEqual(review.partly, ['training', 'nutrition']); assert.deepEqual(review.empty, ['recovery', 'habits']);
  assert.deepEqual([of('sleep-hours').state, of('sleep-hours').change], ['more', 1]); assert.equal(of('drinks').state, 'same'); assert.deepEqual([of('training-days').state, of('training-days').reason], ['open', 'previous-empty']); assert.equal(of('meals').reason, 'previous-empty');
  assert.equal(review.recoveryKnown, false, 'no check-ins: nothing can be said about recovery'); assert.equal(review.sleepKnown, true);
  const old = buildHealthReview({ sleepEntries:sleepEntries.filter(row => row.date < ago(9)) }, { today:TODAY }).areas.find(area => area.id === 'sleep'); assert.deepEqual([old.level, old.stale], ['partial', true]);
  for (const periodDays of [7, 28, 90, 365]) assert.equal(buildHealthReview(data, { today:TODAY, periodDays }).period.days, periodDays);
  passed('period, coverage, gaps, changes and open questions');
}
{
  // Broken or hostile content from an imported backup must not break the analysis.
  const broken = { sleepEntries:[null, 5, { date:'x' }, { date:TODAY, bedtime:{}, wake:[] }], nutritionEntries:[{ date:TODAY, foods:null, foodItems:[null, { name:null }], protein:'viel', time:7 }], waterByDate:[1, 2], drinkEntries:{ a:1 }, habits:'x', habitChecks:[], supplementChecks:null, routineLog:7, daily:[{ wellbeing:1 }], workoutSessions:[{ date:TODAY, effort:'x', recovery:'constructor' }], exerciseLogs:[{ date:TODAY, exercise:'<b>', sets:-3, reps:{}, weight:'x' }], trainingPlans:[null, { exercise:'x', day:99 }], tableTennis:{ matches:'x' }, settings:null };
  const text = JSON.stringify(buildHealthReview(broken, { today:TODAY })); assert.ok(!/NaN|undefined|Infinity/.test(text)); passed('broken entries do not break the analysis');
}
console.log(`Health and performance tests passed (${counter} records created).`);
