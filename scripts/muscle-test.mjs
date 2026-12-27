/**
 * Project Infinity Phase 16 — exercise catalogue, muscle analysis, plan
 * comparison and body model tests. No browser and no network needed.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BACK_GENERAL, EXERCISES, exercisesForMuscle, explainAssignment, matchExercise, MUSCLE_GROUPS, MUSCLE_IDS, MUSCLES, muscleGroupFor, normalizeExerciseName, phase15MuscleGroup, resolveExercise } from '../src/data/exercise-catalog.js';
import { buildMuscleIntelligence, buildPlanComparison, parseReps, planRowStart } from '../src/data/muscle-intelligence.js';
import { cameraFor, describeRegions, LEVEL_COLORS, matrixFor, parseBodyModel, pickRegion, rayFor, VIEW_ANGLES, yawFor } from '../src/ui/body-3d.js';
import { MAP_MUSCLES, renderMuscleMap } from '../src/ui/muscle-map-2d.js';
import { createMuscleStudio, muscleLevels, preferredMode } from '../src/ui/muscle-studio.js';
import { REGIONS } from './build-body-model.mjs';

const TODAY = '2026-12-26'; // a Saturday
const ago = days => new Date(Date.parse(`${TODAY}T12:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
let counter = 0;
const log = (date, exercise, sets, extra = {}) => ({ id:`e${++counter}`, date, exercise, sets, reps:'8', weight:0, ...extra });
const analyse = (data, periodDays = 28) => buildMuscleIntelligence(data, { today:TODAY, periodDays });

const passed = name => console.log(`  ok  ${name}`);

console.log('Exercise catalogue');
{
  assert.equal(new Set(EXERCISES.map(item => item.id)).size, EXERCISES.length);
  const aliases = EXERCISES.flatMap(item => item.aliases.map(alias => [alias, item.id]));
  assert.equal(new Set(aliases.map(([alias]) => alias)).size, aliases.length, 'an alias may only occur once');
  for (const item of EXERCISES) {
    assert.ok(item.primary.length, item.id);
    for (const id of [...item.primary, ...item.secondary]) assert.ok(MUSCLE_IDS.includes(id) || id === BACK_GENERAL, `${item.id}: ${id}`);
    assert.ok(!item.primary.some(id => item.secondary.includes(id)), `${item.id}: a muscle is either direct or indirect`);
    assert.ok(MUSCLE_GROUPS.includes(item.group), item.id);
    assert.equal(matchExercise(item.name)?.id, item.id, `${item.name} must find itself`);
  }
  for (const id of MUSCLE_IDS) {
    assert.ok(exercisesForMuscle(id).primary.length, `${id} needs at least one direct exercise`);
    for (const key of ['name','latin','region','anatomy']) assert.ok(MUSCLES[id][key], `${id}.${key}`);
    assert.ok(MUSCLES[id].functions.length >= 2 && MUSCLE_GROUPS.includes(MUSCLES[id].group), id);
  }
  passed(`${EXERCISES.length} exercises and ${MUSCLE_IDS.length} muscles are complete and consistent`);
}
for (const [name, id] of [
  ['Bankdrücken','bench-press'],['BANKDRUECKEN mit Langhantel','bench-press'],['Schrägbankdrücken KH','incline-press'],['Enges Bankdrücken','close-grip-press'],['Bankdrücken (Strength)','bench-press'],
  ['Butterfly','chest-fly'],['Butterfly Reverse','rear-delt'],['Reverse Butterfly Maschine','rear-delt'],['Liegestütze','push-up'],['Pull-ups','pull-up'],['Push-ups','push-up'],['Triceps Pushdown','triceps-extension'],
  ['Schulterdrücken auf der Schrägbank','shoulder-press'],['Seitheben am Kabelzug','lateral-raise'],['Vorgebeugtes Seitheben','rear-delt'],['Upright Row','upright-row'],['Kabelrudern eng','row'],['Latzug zur Brust','lat-pulldown'],
  ['Latzug mit gestreckten Armen','straight-arm-pulldown'],['Klimmzüge','pull-up'],['Klimmzug','pull-up'],['Kreuzheben','deadlift'],['Rumänisches Kreuzheben','romanian-deadlift'],['Rückenstrecker','back-extension'],
  ['Beinstrecker','leg-extension'],['Beinbeuger Curl liegend','leg-curl'],['Leg Curls','leg-curl'],['Hammercurls','hammer-curl'],['SZ-Curls','curl'],['Unterarmstütz','plank'],['Beinpresse Waden','calf-raise'],['Wadenheben sitzend','calf-raise'],
  ['Abduktoren','hip-abduction'],['Adduktoren','hip-adduction'],['Hängendes Beinheben','leg-raise'],['Liegestu\u0308tze','push-up'],
]) assert.equal(matchExercise(name)?.id, id, name);
for (const name of ['', '   ', 'Laufband', 'Dehnen', 'Diplom', 'Absenken', 'Plattenlauf', 'Tischtennis', 'Throwing', null, undefined, '<b>', '🏋️']) assert.equal(matchExercise(name), null, String(name));
passed('names are recognised across spellings; unrelated words match nothing');
{
  // Every group the old rule got right stays as it was. Differences are listed.
  const unchanged = ['Bankdrücken','Schrägbankdrücken','Butterfly','Brustpresse','Bizeps Curls','Hammercurls','Trizeps Pushdown','French Press','Seitheben','Schulterdrücken','Frontheben','Reverse Fly','Face Pulls','Shrugs','Latzug','Klimmzüge','Rudern am Kabel','T-Bar Row','Beinpresse','Kniebeugen','Beinstrecker','Beinbeuger','RDL','Romanian Deadlift','Good Mornings','Wadenheben','Hip Thrust','Crunches','Plank','Leg Raise','Bauchpresse'];
  for (const name of unchanged) assert.equal(muscleGroupFor(name), phase15MuscleGroup(name), name);
  const corrected = [['Liegestütze','Nicht zugeordnet','Brust'],['Reverse Butterfly','Brust','Schultern'],['Enges Bankdrücken','Brust','Trizeps'],['Kreuzheben','Nicht zugeordnet','Rücken'],['Dips','Nicht zugeordnet','Trizeps'],['Hyperextensions','Nicht zugeordnet','Unterer Rücken'],['Rückenstrecker','Nicht zugeordnet','Unterer Rücken'],['Beinheben','Nicht zugeordnet','Bauch'],['Adduktoren','Nicht zugeordnet','Adduktoren'],['Wrist Curls','Bizeps','Unterarme'],['Absenken','Bauch','Nicht zugeordnet']];
  for (const [name, before, now] of corrected) { assert.equal(phase15MuscleGroup(name), before, name); assert.equal(muscleGroupFor(name), now, name); }
  passed(`${unchanged.length} earlier groups unchanged, ${corrected.length} documented corrections`);
}
{
  const of = (row, overrides) => { const { source, primary, group } = resolveExercise(row, overrides); return [source, primary.join(), group]; };
  assert.deepEqual(of({ exercise:'Bankdrücken', muscleGroup:'Brust' }), ['catalog','chest','Brust']);
  // Stored by the old automatic rule: the catalogue may correct it.
  assert.deepEqual(of({ exercise:'Reverse Butterfly', muscleGroup:'Brust' }), ['catalog','shoulders','Schultern']);
  // Picked by the user: stays, even if the catalogue disagrees.
  assert.deepEqual(of({ exercise:'Bankdrücken', muscleGroup:'Trizeps' }), ['manual','triceps','Trizeps']);
  assert.deepEqual(of({ exercise:'Reverse Butterfly', muscleGroup:'Brust', muscleGroupSource:'manual' }), ['manual','chest','Brust']);
  assert.deepEqual(of({ exercise:'Meine Maschine 7', muscleGroup:'Rücken' }), ['manual',BACK_GENERAL,'Rücken']);
  assert.deepEqual(of({ exercise:'Klimmzüge', muscleGroup:'Rücken' }), ['catalog','lats','Rücken']);
  assert.deepEqual(of({ exercise:'Meine Maschine 7', muscleGroup:'Nicht zugeordnet' }), ['none','','Nicht zugeordnet']);
  assert.deepEqual(of({ exercise:'Meine Maschine 7', muscleGroup:'<script>' }), ['none','','Nicht zugeordnet']);
  const saved = { [normalizeExerciseName('Meine Maschine 7')]:{ primary:['lats','lats','foo'], secondary:['lats','biceps'] }, kaputt:{ primary:'x' }, leer:null };
  assert.deepEqual(of({ exercise:'meine  maschine-7' }, saved), ['user','lats','Rücken']);
  assert.deepEqual(resolveExercise({ exercise:'Meine Maschine 7' }, saved).secondary, ['biceps']);
  assert.equal(resolveExercise({ exercise:'kaputt' }, saved).source, 'none');
  assert.equal(resolveExercise({ exercise:'constructor' }, saved).source, 'none');
  for (const row of [null, {}, { exercise:'Bankdrücken' }, { exercise:'x' }]) assert.ok(explainAssignment(resolveExercise(row)).length > 10);
  passed('own choices win over the catalogue, old automatic values can be corrected');
}

console.log('Muscle analysis');
{
  assert.deepEqual([parseReps('8', 3), parseReps('3x8', 3), parseReps('10/9/8', 3), parseReps('10, 9, 8', 3)].map(item => item.total), [24, 24, 27, 27]);
  for (const [text, sets] of [['8-12', 3], ['8-12', 2], ['8–12', 3], ['', 3], ['10/9', 3], ['4x8', 3], ['max', 3], ['0', 3], ['999', 3], [null, 3], ['8', null]]) assert.equal(parseReps(text, sets).total, null, String(text));
  passed('repetitions: only unambiguous results are counted, target ranges are not');
}
{
  const data = { exerciseLogs:[log(ago(3), 'Bankdrücken', 3), log(ago(3), 'Trizeps Pushdown', 2), log(ago(10), 'Klimmzüge', 4)] };
  const before = JSON.stringify(data), { muscles } = analyse(data);
  assert.equal(JSON.stringify(data), before);
  assert.deepEqual([muscles.chest.directSets, muscles.chest.indirectSets], [3, null]);
  assert.deepEqual([muscles.triceps.directSets, muscles.triceps.indirectSets], [2, 3]);
  assert.deepEqual([muscles.biceps.directSets, muscles.biceps.indirectSets, muscles.biceps.daysSinceDirect], [null, 4, null]);
  assert.deepEqual([muscles.lats.directDays, muscles.lats.daysSinceDirect, muscles.chest.reps], [1, 10, 24]);
  assert.ok(!Object.keys(muscles.chest).some(key => /total|sum/i.test(key)), 'no combined value may exist');
  passed('direct and indirect sets are separate and never added; source data unchanged');
}
{
  const empty = analyse({});
  assert.equal(empty.firstRecord, null); assert.equal(empty.totalSets, null);
  for (const item of Object.values(empty.muscles)) assert.deepEqual([item.directSets, item.indirectSets, item.reps, item.directDaysPerWeek, item.daysSinceDirect, item.planned.direct], [null, null, null, null, null, null], item.id);
  const noSets = analyse({ exerciseLogs:[log(ago(2), 'Bankdrücken', 0), log(ago(2), 'Beinpresse', '')] });
  assert.deepEqual([noSets.muscles.chest.directSets, noSets.muscles.chest.directEntries, noSets.muscles.chest.entriesWithoutSets, noSets.quality.withoutSets], [null, 1, 1, 2]);
  for (const broken of [{ exerciseLogs:null }, { exerciseLogs:[null, 5, {}, { date:'2026-02-31', exercise:'Bankdrücken', sets:3 }, log('2027-05-01', 'Bankdrücken', 3)] }]) assert.equal(analyse(broken).muscles.chest.directSets, null);
  assert.equal(analyse({ exerciseLogs:[log('2027-05-01', 'Bankdrücken', 3)] }).quality.invalidDates, 1);
  passed('missing entries, missing set counts and broken records never become zero');
}
{
  const twice = log(ago(1), 'Bankdrücken', 3);
  const { muscles, quality } = analyse({ exerciseLogs:[twice, { ...twice }, log(ago(1), 'Bankdrücken', 3)] });
  assert.equal(muscles.chest.directSets, 6); assert.equal(quality.duplicates, 1);
  passed('a record stored twice counts once, a repeated exercise counts twice');
}
{
  const at = days => log(ago(days), 'Bankdrücken', 3);
  const windows = data => Object.fromEntries(analyse(data).muscles.chest.windows.map(item => [item.days, item]));
  const full = windows({ exerciseLogs:[at(1), at(5), at(8), at(30), at(200)] });
  assert.deepEqual([full[7].now.directSets, full[7].before.directSets, full[7].change], [6, 3, 3]);
  assert.deepEqual([full[28].now.directSets, full[28].before.directSets, full[28].change], [9, 3, 6]);
  assert.deepEqual([full[90].now.directSets, full[90].change, full[90].reason], [12, null, 'previous-empty']);
  const young = windows({ exerciseLogs:[at(1), at(10)] });
  assert.deepEqual([young[7].before, young[7].reason], [null, 'not-documented-long-enough']);
  const other = windows({ exerciseLogs:[at(1), log(ago(9), 'Beinpresse', 3), log(ago(300), 'Beinpresse', 3)] });
  assert.deepEqual([other[7].change, other[7].reason], [null, 'previous-without-entry']);
  // Window edges: day 6 is inside seven days, day 7 belongs to the week before.
  const edge = windows({ exerciseLogs:[at(6), at(7), at(13), at(14)] });
  assert.deepEqual([edge[7].now.directSets, edge[7].before.directSets], [3, 6]);
  passed('7, 28 and 90 day changes compare equal windows or explain why not');
}
{
  const { muscles } = analyse({ exerciseLogs:[log(ago(13), 'Bankdrücken', 3), log(ago(9), 'Bankdrücken', 3), log(ago(2), 'Butterfly', 3)] });
  assert.equal(muscles.chest.directDaysPerWeek, 1.5, 'three days in fourteen documented days');
  assert.equal(analyse({ exerciseLogs:[log(ago(2), 'Bankdrücken', 3)] }).muscles.chest.directDaysPerWeek, null);
  const weeks = muscles.chest.weeks;
  assert.equal(weeks.length, 13); assert.equal(weeks[12].start, '2026-12-21'); assert.ok(weeks[12].running);
  assert.deepEqual([weeks[12].direct, weeks[11].direct, weeks[0].direct, weeks[0].documented], [3, 3, null, false]);
  passed('frequency uses the documented time span; weeks without entries stay empty');
}
{
  const { muscles } = analyse({ exerciseLogs:[
    log(ago(20), 'Bankdrücken', 3, { weight:40, reps:'8' }), log(ago(15), 'Bankdrücken', 3, { weight:50, reps:'5' }), log(ago(2), 'Bankdrücken', 3, { weight:45, reps:'8' }),
    log(ago(20), 'Liegestütze', 3, { reps:'10' }), log(ago(3), 'Liegestütze', 3, { reps:'14' }), log(ago(9), 'Butterfly', 3, { weight:20, reps:'12' }), log(ago(4), 'Butterfly', 3, { weight:25, reps:'10' }),
  ] });
  const of = name => muscles.chest.development.find(item => item.exercise === name);
  assert.deepEqual([of('Bankdrücken').change.kind, of('Bankdrücken').change.difference, of('Bankdrücken').weights.max], ['weight', 5, 50]);
  assert.deepEqual([of('Liegestütze').change.kind, of('Liegestütze').change.difference], ['reps', 4]);
  assert.equal(of('Butterfly').change, null);
  passed('progress compares the same exercise with the same repetitions only');
}
{
  const { muscles } = analyse({ exerciseLogs:[log(ago(3), 'Bankdrücken', 3)], workoutSessions:[{ id:'w', date:ago(3), type:'Gym · Push', recovery:'müde' }, { id:'v', date:ago(5), type:'Gym · Pull', recovery:'gut' }], daily:{ [ago(1)]:{ wellbeing:{ soreness:5 } }, [ago(2)]:{ wellbeing:{ soreness:4, scale:2 } }, [ago(9)]:{ wellbeing:{ soreness:1, scale:2 } } } });
  // The check-in without the explained scale (yesterday) is left out.
  assert.deepEqual(muscles.chest.recovery, { sessions:[{ date:ago(3), value:'müde' }], feelings:[{ date:ago(2), value:4 }] });
  assert.deepEqual(muscles.quads.recovery, { sessions:[], feelings:[] });
  const general = analyse({ exerciseLogs:[log(ago(1), 'Meine Maschine', 3, { muscleGroup:'Rücken' }), log(ago(1), 'Zirkel XY', 2)] });
  assert.equal(general.muscles[BACK_GENERAL].directSets, 3); assert.equal(general.muscles.lats.directSets, null);
  assert.deepEqual(general.unassigned.map(item => [item.key, item.entries]), [['zirkel xy', 1]]);
  passed('recovery only from the right days; unspecific back work is not guessed');
}

console.log('Plan and documented training');
{
  const uid = date => `${Date.parse(`${date}T12:00:00`).toString(36)}-ab12cd`;
  assert.deepEqual(planRowStart({ id:uid('2026-11-02') }, TODAY), { date:'2026-11-02', source:'id' });
  assert.deepEqual(planRowStart({ id:uid('2026-11-02'), createdAt:'2026-12-01' }, TODAY), { date:'2026-12-01', source:'recorded' });
  for (const id of ['p1', undefined, 'zzzzzzzz-ab12cd', '00000001-ab12cd']) assert.equal(planRowStart({ id }, TODAY).source, 'unknown', String(id));
  const plan = (id, day, exercise, sets, createdAt = '2026-01-01') => ({ id, planName:'Plan', day, exercise, sets, reps:'8-10', weight:null, createdAt });
  const data = {
    trainingPlans:[plan('a', 0, 'Bankdrücken', 3), plan('b', 1, 'Klimmzüge', 4), plan('c', 2, 'Beinpresse', 4), plan('d', 3, 'Seitheben', 3), plan('e', 6, 'Crunches', 3), plan('n', 1, 'Dips', 3, '2026-12-23')],
    trainingPlanChecks:{ '2026-12-24':['d'] },
    exerciseLogs:[log('2026-12-21', 'Bankdrücken Langhantel', 2, { weight:50 }), log('2026-12-24', 'Klimmzüge', 4), log('2026-12-24', 'Bizepscurls', 3)],
    workoutSessions:[{ id:'s', date:'2026-12-16', type:'Gym · Beine & Bauch' }, { id:'t', date:'2026-12-14', type:'Tischtennis' }],
  };
  const { weeks, totals } = buildPlanComparison(data, { today:TODAY, weeks:2 });
  const status = week => Object.fromEntries(week.rows.map(row => [row.exercise, row.status]));
  assert.deepEqual(status(weeks[0]), { 'Bankdrücken':'logged', 'Klimmzüge':'other-day', 'Beinpresse':'no-entry', 'Seitheben':'checked', 'Crunches':'open' });
  assert.equal(weeks[0].rows[0].setDifference, -1); assert.equal(weeks[0].rows[1].loggedDate, '2026-12-24');
  assert.deepEqual(weeks[0].extra.map(item => item.exercise), ['Bizepscurls']);
  assert.deepEqual([weeks[0].due, weeks[0].documented, weeks[0].noEntry, weeks[0].dueDays, weeks[0].documentedDays], [4, 2, 1, 4, 3]);
  assert.deepEqual(status(weeks[1]), { 'Bankdrücken':'no-entry', 'Klimmzüge':'no-entry', 'Beinpresse':'session-only', 'Seitheben':'no-entry', 'Crunches':'no-entry' });
  assert.equal(totals.due, 9);
  passed('logged, moved, ticked, open and missing plan exercises are told apart');
  const unknown = buildPlanComparison({ trainingPlans:[{ id:'p1', day:0, exercise:'Bankdrücken', sets:3 }, { id:'x', day:9, exercise:'Dips' }, null] }, { today:TODAY });
  assert.deepEqual([unknown.planRows, unknown.unknownStart, unknown.weeks[0].rows.length, unknown.weeks[1].rows.length], [1, 1, 1, 0]);
  assert.equal(buildPlanComparison({}, { today:TODAY }).totals, null);
  // Two rowing variants in the plan, one entry: it must not count twice.
  const rows = buildPlanComparison({ trainingPlans:[plan('r1', 0, 'Rudern eng', 3), plan('r2', 0, 'Rudern weit', 3)], exerciseLogs:[log('2026-12-21', 'Rudern weit', 3)] }, { today:TODAY, weeks:1 }).weeks[0].rows;
  assert.deepEqual(rows.map(row => [row.exercise, row.status]).sort(), [['Rudern eng','no-entry'],['Rudern weit','logged']]);
  passed('plans without a start date only cover this week; one entry never counts twice');
}

console.log('Body model');
const file = await readFile(new URL('../assets/models/body.bin', import.meta.url));
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), body = parseBodyModel(buffer);
{
  const { header, positions, normals, regions, indices } = body;
  assert.deepEqual(header.regions, ['body', ...MUSCLE_IDS]); assert.deepEqual(header.regions, REGIONS);
  assert.ok(file.byteLength < 400 * 1024, 'model stays small');
  assert.equal(header.min[0], 0); assert.ok(indices.every(index => index < header.vertices));
  const areas = new Array(REGIONS.length).fill(0); let outward = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(offset => [...positions.subarray(indices[i + offset] * 3, indices[i + offset] * 3 + 3)]);
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    assert.ok(regions[indices[i]] === regions[indices[i + 1]] && regions[indices[i]] === regions[indices[i + 2]], 'a triangle belongs to one muscle');
    areas[regions[indices[i]]] += Math.hypot(...n) / 2; if (n.reduce((sum, w, k) => sum + w * normals[indices[i] * 3 + k], 0) > 0) outward++;
  }
  REGIONS.forEach((id, index) => assert.ok(areas[index] > .003, `${id} is large enough to select (${(areas[index] * 1e4).toFixed(0)} cm²)`));
  assert.ok(outward / (indices.length / 3) > .995, 'faces point outwards');
  for (const broken of [new ArrayBuffer(8), buffer.slice(0, 5000), new TextEncoder().encode('<!DOCTYPE html><html></html>').buffer]) assert.throws(() => parseBodyModel(broken));
  passed(`all ${MUSCLE_IDS.length} muscles are present and closed; damaged files are rejected`);
}
{
  const size = { height:body.header.max[1] - body.header.min[1], width:body.header.max[0] * 2 }, middle = [0, size.height / 2, 0], places = describeRegions(body);
  const camera = (yaw, zoom = 1, target = middle, aspect = .8) => cameraFor({ yaw, pitch:.06, zoom, target }, aspect, size);
  const project = (matrix, p) => { const [x, y, , w] = [0, 1, 2, 3].map(row => matrix[row] * p[0] + matrix[row + 4] * p[1] + matrix[row + 8] * p[2] + matrix[row + 12]); return [x / w, y / w]; };
  // The picture shows the whole body in every view, also on a narrow phone.
  for (const yaw of [...Object.values(VIEW_ANGLES), .8, 2.4]) for (const aspect of [.55, .8, 1.6]) {
    const matrix = matrixFor(camera(yaw, 1, middle, aspect), aspect); let edge = 0;
    for (let i = 0; i < body.positions.length; i += 3) for (const side of [1, -1]) edge = Math.max(edge, ...project(matrix, [body.positions[i] * side, body.positions[i + 1], body.positions[i + 2]]).map(Math.abs));
    assert.ok(edge < 1 && edge > .8, `yaw ${yaw}, aspect ${aspect}: ${edge.toFixed(3)}`);
  }
  // Drawing and picking agree: a point that is drawn at (x, y) is found at (x, y).
  const tap = (yaw, point) => { const view = camera(yaw), [x, y] = project(matrixFor(view, .8), point); return pickRegion(body, rayFor(view, .8, x, y)); };
  for (const [view, points] of Object.entries({
    front:{ chest:[.09, 1.36, .1], abs:[.035, 1.18, .09], quads:[.11, .75, .05], biceps:[.25, 1.29, .05], shoulders:[.21, 1.42, .04], forearms:[.33, 1.08, .05], obliques:[.105, 1.12, .07], body:[0, 1.7, .09] },
    back:{ lats:[.11, 1.22, -.09], glutes:[.08, .92, -.1], hamstrings:[.1, .7, -.07], calves:[.11, .38, -.06], triceps:[.24, 1.3, -.05], traps:[.06, 1.48, -.08], upperBack:[.1, 1.38, -.1], midBack:[.025, 1.3, -.1], lowerBack:[.035, 1.08, -.1] },
  })) for (const [id, point] of Object.entries(points)) for (const side of [1, -1]) assert.equal(tap(VIEW_ANGLES[view], [point[0] * side, point[1], point[2]]), id, `${view} ${id} ${side}`);
  assert.equal(pickRegion(body, rayFor(camera(0), .8, -.95, .95)), null);
  passed('tapping finds the right muscle on both sides, from the front and the back');
  for (const id of MUSCLE_IDS) {
    // Turned to a muscle, enough of it must be visible to select it again.
    const place = places[id], view = camera(yawFor(place), 1.6, [0, place.center[1], 0]); let hits = 0;
    for (let x = -.9; x < .9; x += .06) for (let y = -.9; y < .9; y += .06) if (pickRegion(body, rayFor(view, .8, x, y)) === id) hits++;
    assert.ok(hits >= 5, `${id} is visible after turning (${hits})`);
  }
  passed('turning to a muscle really shows it');
}

console.log('Muscle page');
{
  assert.deepEqual([...MAP_MUSCLES].sort(), [...MUSCLE_IDS].sort());
  const css = await readFile(new URL('../assets/css/tokens.css', import.meta.url), 'utf8');
  for (const [level, color] of Object.entries(LEVEL_COLORS)) assert.ok(css.includes(`--ms-${level}: ${color};`), `2D and 3D use the same colour for ${level}`);
  const { muscles } = analyse({ exerciseLogs:[log(ago(1), 'Bankdrücken', 8), log(ago(1), 'Klimmzüge', 1), log(ago(1), 'Wadenheben', 0)] }), levels = muscleLevels(muscles);
  assert.deepEqual([levels.chest, levels.lats, levels.triceps, levels.calves, levels.quads], [4, 1, 'indirect', 1, 'none']);
  assert.ok(Object.values(muscleLevels(analyse({}).muscles)).every(level => level === 'none'));
  const map = renderMuscleMap({ levels, selected:'chest', describe:id => MUSCLES[id].name });
  assert.equal((map.match(/aria-pressed="true"/g) || []).length, 1); assert.ok(map.includes('is-indirect'));
  passed('2D map covers every muscle and shares the colours of the 3D body');
}
{
  const mode = options => preferredMode({ webgl:'ok', memory:8, cores:8, ...options });
  assert.deepEqual([mode({}), mode({ webgl:'none', setting:'3d' }), mode({ webgl:'slow' }), mode({ memory:2 }), mode({ cores:2 }), mode({ setting:'2d' }), mode({ webgl:'slow', setting:'3d' }), mode({ memory:undefined, cores:undefined })], ['3d','2d','2d','2d','2d','2d','3d','3d']);
  passed('weak devices start in 2D, an own choice wins, without WebGL it is always 2D');
}
{
  const evil = '<img src=x onerror=alert(1)>', data = { settings:{}, exerciseLogs:[log(ago(1), evil, 3, { reps:evil }), log(ago(1), 'Bankdrücken', 3, { reps:evil, weight:20 })], trainingPlans:[{ id:'"><u>x', planName:evil, day:0, exercise:evil, sets:3, reps:evil }] };
  const studio = value => createMuscleStudio({ getData:() => value, today:() => TODAY, period:() => 28 }).render();
  const html = studio(data);
  assert.ok(!html.includes('<img') && !html.includes('<u>')); assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('noch keinem Muskel zugeordnet'));
  const empty = studio({});
  for (const text of [html, empty]) assert.ok(!/undefined|NaN|\[object/.test(text), text.match(/.{40}(undefined|NaN|\[object).{20}/)?.[0]);
  assert.ok(empty.includes('kein Eintrag') && !/<b>0<\/b>/.test(empty) && !/verpasst|versäumt|geschwänzt/i.test(html + empty));
  passed('user text is escaped; an empty log shows no zeros and no blame');
}
console.log('Project Infinity Phase 16 muscle tests passed.');
