/** Phase 18 — AI Intelligence Studio: scope, figures over time, the six kinds of analysis, history and page. */
import assert from 'node:assert/strict';
import { addDays, toISO } from '../src/core/utils.js';
import { applyConfirmedAIAction } from '../src/data/ai-core.js';
import { evidenceToWire, rebuildEvidencePack } from '../src/data/evidence-ai.js';
import { classifyAIIntent } from '../src/data/reasoning-engine.js';
import { QUESTION_LIMIT, STUDIO_AREAS, STUDIO_MODES, STUDIO_PERIODS, detectMode, otherPeriod, runStudio, scopeQuestion, sourceOverview, suggestAnalyses } from '../src/data/studio.js';
import { STUDIO_FIGURES, compareFigure, describeFigure, developmentOf, longestGap, sideBySide, strongestExercise, timeline } from '../src/data/studio-series.js';
import { HISTORY_LIMIT, conversationsOf, forgetAll, forgetAnalysis, keepHistory, readStudio, rememberAnalysis } from '../src/data/studio-history.js';
import { createStudio, renderResult } from '../src/ui/studio.js';

const TODAY = '2026-12-27', ago = days => toISO(addDays(TODAY, -days)), figure = id => STUDIO_FIGURES.find(item => item.id === id), last = days => ({ start:ago(days - 1), end:TODAY });
let serial = 0, checks = 0;
const id = () => `t${serial++}`, passed = text => { checks++; console.log(`  ok  ${text}`); };
const run = (data, request, events = () => []) => runStudio(data, request, { today:TODAY, eventsOn:events });
const night = (days, wake = '07:00') => ({ id:id(), date:ago(days), bedtime:'23:00', wake, latency:0, awake:0, quality:'Gut' });
const everything = result => JSON.stringify(result);

function makeData() {
  const days = [...Array(84).keys()];
  return {
    workoutSessions:days.filter(day => day % 4 === 0).map(day => ({ id:id(), date:ago(day), type:'Gym', title:'GEHEIM-Titel', notes:'GEHEIM-Notiz' })),
    exerciseLogs:days.filter(day => day % 4 === 0).map(day => ({ id:id(), date:ago(day), exercise:'Bankdrücken', sets:day < 28 ? 6 : 3, reps:'8', weight:60 - Math.floor(day / 14) * 2.5, notes:'GEHEIM-Notiz' })),
    sleepEntries:days.filter(day => day % 6).map(day => night(day, day < 28 ? '07:00' : '05:30')),
    nutritionEntries:days.filter(day => day % 2).map(day => ({ id:id(), date:ago(day), meal:'Mittagessen', foods:'GEHEIM-Essen', kcal:600, protein:30, carbs:60, fat:20 })),
    waterByDate:Object.fromEntries(days.filter(day => day % 3).map(day => [ago(day), 1500])),
    studySessions:days.filter(day => day % 7 === 0).map(day => ({ id:id(), date:ago(day), subjectId:'m', subjectName:'Mathematik', duration:60 })),
    tasks:[{ id:id(), title:'Referat vorbereiten', date:ago(3), done:false }, { id:id(), title:'Blatt 7', date:TODAY, done:false }, { id:id(), title:'Alt', date:ago(2), done:true }],
    assessments:[{ id:id(), title:'Klausur Analysis', subjectId:'m', subjectName:'Mathematik', type:'Klausur', date:ago(-10) }],
    financeEntries:[{ id:id(), date:ago(2), type:'Ausgabe', amount:12.5, title:'GEHEIM-Buchung', category:'Essen' }, { id:id(), date:ago(40), type:'Ausgabe', amount:20, title:'GEHEIM-Buchung', category:'Essen' }],
    daily:Object.fromEntries(days.filter(day => day % 5).map(day => [ago(day), { wellbeing:{ energy:3, stress:2, soreness:2 } }])),
    goals:[{ id:id(), title:'Abitur', progress:40 }], journal:[{ date:TODAY, text:'GEHEIM-Journal' }], profile:{ name:'GEHEIM-Name' }, settings:{},
  };
}

console.log('Scope of a question');
{
  for (const [question, mode] of [['Wie war mein Schlaf?', 'quick'],
    ['Analysiere meinen bisherigen Monat und zeige mir, welche Bereiche gut dokumentiert sind, welche Veränderungen sichtbar sind und wo ich noch auf meine Regeneration achten sollte.', 'deep'], ['Wie hat sich mein Schlaf entwickelt?', 'trend'], ['Vergleiche mein Training', 'compare'], ['Habe ich mehr gelernt als davor?', 'compare'], ['Wo fehlen Einträge?', 'audit'], ['Gibt es Widersprüche in meinen Daten?', 'audit'], ['Was steht als Nächstes an?', 'plan'], ['Hilf mir, die Woche zu planen', 'plan'], ['Erstelle eine ganzheitliche Analyse', 'deep']]) assert.equal(detectMode(question), mode, question);
  passed('the wording picks the kind of analysis');
  const ids = STUDIO_AREAS.map(area => area.id);
  for (let mask = 1; mask < 2 ** ids.length; mask += 7) for (const mode of STUDIO_MODES) {
    const areas = ids.filter((_, index) => mask >> index & 1), days = STUDIO_PERIODS[mask % 4], scope = scopeQuestion({ question:'', mode:mode.id, areas, periodDays:days });
    // Recovery is always read together with sleep and training.
    const expected = new Set([...areas, ...(areas.includes('recovery') ? ['sleep', 'training'] : [])]);
    assert.deepEqual(new Set(scope.areas), expected, `${mode.id} ${areas}`); assert.equal(scope.days, days); assert.equal(scope.needsArea, false);
  }
  passed('every selection of areas and every period arrives exactly as chosen');
  const own = scopeQuestion({ question:'Wie war mein Schlaf in den letzten 7 Tagen?', periodDays:90, areas:['training'] });
  assert.equal(own.days, 7); assert.deepEqual(new Set(own.areas), new Set(['sleep', 'training']));
  const long = scopeQuestion({ question:'x'.repeat(3000), mode:'deep', areas:ids, periodDays:365 }); assert.ok(long.message.length <= 1200 && long.text.length === QUESTION_LIMIT);
  passed('a period in the question wins, long questions stay within the limit of the server');
  assert.equal(run({}, { question:'Hallo' }).reason, 'area');
  const previous = { areas:['sleep'], days:90 }, follow = scopeQuestion({ question:'Und wie sieht es insgesamt aus?', mode:'quick', previous });
  assert.deepEqual(follow.areas, ['sleep']); assert.equal(follow.inherited, true);
  assert.equal(scopeQuestion({ question:'Wo fehlen Einträge?', previous }).areas.length, ids.length); assert.equal(scopeQuestion({ question:'Wie war mein Training?', previous }).inherited, false);
  passed('a follow-up keeps the area, a question without any area asks back');
  const now = last(28);
  assert.deepEqual([otherPeriod(now).start, otherPeriod(now).end], [ago(55), ago(28)]);
  const year = otherPeriod(now, 'year'); assert.equal(new Date(`${year.start}T12:00:00`).getDay(), new Date(`${now.start}T12:00:00`).getDay()); assert.equal(year.end < now.start, true);
  assert.equal(otherPeriod(now, ago(100)).end, ago(73)); assert.ok(otherPeriod(now, ago(30)).error); assert.ok(!otherPeriod(now, ago(55)).error);
  passed('comparison periods are equally long and never overlap');
}

console.log('Figures over time');
{
  const sleep = figure('sleep-hours'), sets = figure('training-sets'), values = sleep.read({ sleepEntries:[night(0), night(1, '05:00'), night(3)] });
  const stats = describeFigure(sleep, values, last(7));
  assert.equal(stats.n, 3); assert.equal(stats.value, 7.33); assert.equal(stats.median, 8); assert.deepEqual(stats.low, { value:6, date:ago(1) }); assert.equal(stats.perWeek, null);
  assert.deepEqual(describeFigure(sleep, new Map(), last(7)), { n:0, value:null, mean:null, median:null, low:null, high:null, spread:null, perWeek:null });
  assert.deepEqual(timeline(sleep, values, last(4)).items.map(item => item.value), [8, null, 6, 8]);
  assert.equal(describeFigure(sleep, sleep.read({ sleepEntries:[night(0), night(1, '05:00')] }), last(7)).median, 7, 'an even number of days: the middle of both');
  passed('days without an entry are gaps, never zeros');
  assert.equal(timeline(sets, new Map(), last(7)).items.length, 7); assert.equal(timeline(sets, new Map(), last(28)).items.length, 28);
  const weeks = timeline(sets, new Map([[TODAY, 3], [ago(6), 2], [ago(7), 9], [ago(89), 1]]), last(90)); assert.equal(weeks.column, 'Woche'); assert.equal(weeks.items.at(-1).value, 5); assert.equal(weeks.items.at(-2).value, 9); assert.match(weeks.items[0].note, /nur 6 Tage/);
  assert.equal(weeks.items.reduce((sum, item) => sum + (item.value ?? 0), 0), 15);
  const months = timeline(sets, new Map([['2026-02-10', 4]]), last(365)); assert.equal(months.column, 'Monat'); assert.ok(months.items.some(item => item.text === 'Februar 2026' && item.value === 4 && !item.note)); assert.match(months.items.at(-1).note, /nur 27 Tage/);
  passed('days, weeks and months add up and mark incomplete parts');
  const both = sideBySide(sets, new Map([[ago(27), 1], [TODAY, 2], [ago(55), 3], [ago(28), 4]]), last(28), otherPeriod(last(28)));
  assert.deepEqual(both.items.map(item => item.values), [[1, 3], [null, null], [null, null], [2, 4]]);
  passed('two periods are laid over each other from the same starting point');
  const compare = (now, before) => compareFigure(sleep, new Map([...now.map((value, index) => [ago(index), value]), ...before.map((value, index) => [ago(index + 28), value])]), last(28), otherPeriod(last(28)));
  assert.equal(compare([8, 8, 8], [7, 7, 7]).state, 'more'); assert.equal(compare([8, 8, 8], [7.9, 7.9, 7.9]).state, 'same'); assert.equal(compare([7, 7, 7], [8, 8, 8]).change, -1);
  assert.deepEqual([compare([], [8, 8, 8]).reason, compare([8], [8, 8, 8]).reason, compare([8, 8, 8], []).reason, compare([8, 8, 8], [8]).reason], ['no-entries', 'too-few-now', 'previous-empty', 'too-few-before']);
  assert.equal(compare([8], [8, 8, 8]).change, null);
  passed('changes need enough entries on both sides and a minimum size');
  const line = value => new Map([...Array(90).keys()].map(day => [ago(day), value(day)]));
  assert.equal(developmentOf(sleep, line(day => 8 - day / 60), last(90)).direction, 'up'); assert.equal(developmentOf(sleep, line(day => 7 + day / 60), last(90)).direction, 'down');
  assert.equal(developmentOf(sleep, line(day => 7.5 + (day % 2 ? 1 : -1)), last(90)).direction, 'flat');
  const thin = developmentOf(sleep, new Map([[TODAY, 8], [ago(80), 5]]), last(90)); assert.equal(thin.direction, null); assert.equal(thin.reason, 'too-few');
  // A real difference of averages that is small against the ups and downs is no direction.
  assert.equal(developmentOf(sleep, line(day => 7 + (day % 2 ? 3 : -3) + (day < 45 ? 1.2 : 0)), last(90)).direction, 'flat');
  passed('a direction needs entries at both ends and more than the usual ups and downs');
  assert.deepEqual(longestGap([ago(9), ago(8), ago(3)], last(28)), { from:ago(7), to:ago(4), days:4 }); assert.equal(longestGap([], last(28)), null);
  assert.equal(strongestExercise({ exerciseLogs:[{ date:TODAY, exercise:'Rudern', weight:40 }] }), null);
  passed('the time before the first entry is no gap');
  assert.equal(figure('drinks').read({ waterByDate:{ [TODAY]:0, [ago(1)]:500 } }).size, 1); assert.equal(figure('study-minutes').read({ studySessions:[{ date:TODAY, duration:0 }, { date:'kaputt', duration:30 }, null] }).size, 0);
  passed('zero amounts and broken rows are no measurements');
}

console.log('Six kinds of analysis');
{
  const data = makeData(), before = JSON.stringify(data);
  for (const mode of STUDIO_MODES) for (const days of STUDIO_PERIODS) {
    const result = run(data, { question:'', mode:mode.id, areas:STUDIO_AREAS.map(area => area.id), periodDays:days }), html = renderResult(result);
    assert.equal(result.ok, true); assert.ok(result.summary.length && result.limits.length && result.sources.length === 11, mode.id);
    assert.ok(!/undefined|NaN|\[object|Infinity\b|>null/.test(html), `${mode.id} ${days}`); assert.ok(!/GEHEIM/.test(everything(result) + html), `${mode.id} shows nothing private`);
    for (const chart of result.charts) if (chart.kind !== 'ranking') for (const item of chart.items) for (const value of item.values ?? [item.value]) assert.ok(value === null || Number.isFinite(value));
  }
  assert.equal(JSON.stringify(data), before);
  passed('all kinds and periods work, stay readable, leave out private texts and never change the data');
  const known = question => { const result = run(data, { question }), refs = new Set(result.evidence.cards.map(card => card.ref)); assert.ok(result.facts.flatMap(fact => fact.evidence).every(ref => refs.has(ref))); return result; };
  const quick = known('Wie war mein Schlaf?'); assert.deepEqual(quick.areas, ['sleep']); assert.equal(quick.charts.length, 1); assert.match(quick.summary[0], /^Schlafdauer: im Schnitt 8 h an 23 Tagen mit Eintrag, davor 6,5 h\.$/);
  passed('quick: one short answer with evidence, one chart');
  const trend = run(data, { question:'Wie hat sich mein Schlaf entwickelt?' }); assert.equal(trend.period.days, 90); assert.match(trend.summary[0], /gestiegen \(Anfang 6,5 h, zuletzt 8 h\)/); assert.ok(!/weil|dadurch|deshalb hast/.test(trend.summary.join()));
  passed('trend: direction with both values');
  const compare = run(data, { question:'Vergleiche mein Training', mode:'compare', against:'previous' }), sets = compare.stats.find(row => row.figure.id === 'training-sets');
  assert.deepEqual([sets.now.value, sets.before.value, sets.change], [42, 21, 21]); assert.ok(compare.charts.every(chart => chart.series.length === 2)); assert.equal(compare.other.end, ago(28));
  assert.equal(run(data, { question:'Vergleiche mein Training', against:ago(5) }).reason, 'period');
  const unfair = run(data, { question:'Vergleiche meinen Schlaf', against:'year' }); assert.match(unfair.summary[0], /reichen die Einträge/); assert.equal(unfair.charts.length, 0);
  passed('comparison: same length, open where one side has no entries');
  const deep = run(data, { question:'Erstelle eine ganzheitliche Analyse' }); assert.equal(deep.allAreas, true); assert.ok(deep.charts.length >= 5 && deep.protocol.length > 100 && deep.facts.length > 10);
  const recovery = deep.interpretation.findIndex(text => text.startsWith('Zur Erholung')); assert.ok(recovery >= 0 && recovery < 5, 'the part about recovery is visible without unfolding');
  passed('deep: all areas with facts, charts and the full protocol');
}

console.log('Data audit');
{
  const data = makeData();
  data.sleepEntries.push({ ...night(0), bedtime:'23:00', wake:'00:30' }); data.studySessions.push({ id:id(), date:ago(1), duration:0 }); data.tasks.push({ id:id(), title:'Ohne Datum', done:false }); data.exerciseLogs.push({ id:id(), date:ago(1), exercise:'Bankdrücken', sets:3, reps:'8', weight:600 });
  data.waterByDate[ago(1)] = 25000; data.financeEntries.push({ id:id(), date:ago(1), type:'Ausgabe', amount:0, title:'x', category:'' }); data.nutritionEntries = data.nutritionEntries.filter(row => row.date < ago(9) || row.date > ago(3));
  const result = run(data, { question:'Wo fehlen Einträge?' }), text = area => result.audit.groups.find(group => group.id === area).items.map(item => `${item.kind}:${item.text}`).join('\n');
  assert.match(text('sleep'), /check:Ungewöhnliche Schlafdauer/); assert.match(text('learning'), /fehlt die Dauer/); assert.match(text('tasks'), /fehlt das Datum/); assert.match(text('training'), /check:.*600 kg/); assert.match(text('hydration'), /check:.*25 l/); assert.match(text('finance'), /fehlt der Betrag/); assert.match(text('nutrition'), /gap:Längste Lücke: 9 Tage, vom 17\.12\. bis 25\.12\./);
  assert.ok(result.audit.checks >= 3); assert.match(result.summary[1], /einen Blick wert/); assert.match(result.interpretation[0], /sagt nicht, dass nichts stattgefunden hat/); assert.ok(result.steps.some(step => /Auffällige Einträge/.test(step.text)));
  passed('finds gaps, incomplete and unusual entries and says what a gap means');
  const twice = makeData(); twice.studySessions.push({ ...twice.studySessions[0] }); assert.ok(run(twice, { question:'Gibt es Widersprüche beim Lernen?' }).audit.conflicts >= 1);
  const empty = run({}, { mode:'audit' }); assert.ok(empty.audit.groups.every(group => group.level === 'none' && !group.items.length)); assert.equal(empty.charts.length, 0); assert.ok(!/versäumt|ausgelassen/.test(everything(empty)));
  passed('double entries are contradictions, an empty app has neither gaps nor blame');
}

console.log('Planning support');
{
  const data = makeData(), events = date => date === TODAY ? [{ title:'Training', start:'17:00', end:'18:30' }, { title:'Einkaufen' }] : [], result = run(data, { question:'Was steht als Nächstes an?' }, events);
  assert.equal(result.mode, 'plan'); assert.equal(result.plan.week.length, 7); assert.equal(result.plan.overdue.length, 1); assert.match(result.summary[0], /2 Termine und 1 offene Aufgabe/); assert.match(result.summary.join(' '), /Klausur Analysis \(Mathematik\) am 06\.01\.2027, in 10 Tagen/);
  assert.match(result.charts[0].items[0].note, /zusammen 1,5 h/); assert.equal(result.charts[0].items[1].value, null); assert.match(result.interpretation[0], /Ob ein Tag wirklich frei ist, weißt nur du/);
  const step = result.steps.find(item => item.task); assert.equal(step.task, 'Mathematik: Klausur Analysis vorbereiten');
  const more = applyConfirmedAIAction(data, { type:'create_task', title:step.task, date:TODAY, requiresConfirmation:true }); assert.ok(!run(more, { question:'Was steht als Nächstes an?' }, events).steps.some(item => item.task));
  assert.match(run({}, { mode:'plan' }).summary[0], /noch nichts eingetragen/);
  passed('shows only what is written down and proposes a task once');
}

console.log('Same scope on the device and on the server');
{
  const data = makeData();
  for (const mode of STUDIO_MODES) {
    const result = run(data, { question:'', mode:mode.id, areas:['sleep', 'finance'], periodDays:28 }), wire = evidenceToWire(result.evidence);
    assert.deepEqual(rebuildEvidencePack(JSON.parse(JSON.stringify(wire)), result.message, { today:TODAY }).cards.map(card => card.ref), result.evidence.cards.map(card => card.ref)); assert.ok(!JSON.stringify(wire).includes('GEHEIM'));
    assert.deepEqual(result.evidence.domains.map(domain => domain.id), classifyAIIntent(result.message).domains.map(domain => domain.id));
  }
  passed('the server accepts the evidence of every kind of analysis');
}

console.log('History');
{
  const entry = (over = {}) => ({ id:id(), at:`2026-12-${String(1 + serial % 27).padStart(2, '0')}T10:00:00.000Z`, mode:'quick', question:'Wie war mein Schlaf?', areas:['sleep', 'unbekannt'], days:28, summary:['Kurz.'], confidence:'Gute Datenabdeckung', source:'local', extra:'weg', ...over });
  let settings = { theme:'x' }; for (let index = 0; index < HISTORY_LIMIT + 5; index++) settings = rememberAnalysis(settings, entry());
  assert.equal(settings.theme, 'x'); assert.equal(readStudio(settings).history.length, HISTORY_LIMIT); assert.deepEqual(readStudio(settings).history[0].areas, ['sleep']); assert.ok(!JSON.stringify(settings).includes('weg'));
  const gone = readStudio(settings).history[0].id; assert.ok(!readStudio(forgetAnalysis(settings, gone)).history.some(row => row.id === gone)); assert.equal(readStudio(forgetAll(settings)).history.length, 0);
  const off = keepHistory(settings, false); assert.equal(rememberAnalysis(off, entry()), off); assert.equal(readStudio(off).history.length, HISTORY_LIMIT); assert.equal(readStudio(forgetAll(off)).keep, false);
  for (const broken of [undefined, null, {}, { aiStudio:5 }, { aiStudio:{ history:'x' } }, { aiStudio:{ history:[null, 5, {}, entry({ mode:'fremd' }), entry({ at:'nie' })] } }]) assert.deepEqual(readStudio(broken).history, []);
  assert.equal(settings.aiStudio.history.length, HISTORY_LIMIT, 'the stored list itself stays short');
  passed('limited, deletable, can be switched off, survives damaged data');
  const threads = conversationsOf([entry({ id:'c', at:'2026-12-03T10:00:00Z' }), entry({ id:'b', thread:'a', at:'2026-12-02T10:00:00Z' }), entry({ id:'a', thread:'a', at:'2026-12-01T10:00:00Z' })].map(row => ({ ...row, thread:row.thread ?? row.id })));
  assert.deepEqual(threads.map(thread => thread.entries.map(row => row.id)), [['c'], ['a', 'b']]);
  passed('questions of one conversation stay together in order');
}

console.log('Page');
{
  const nodes = {}, listeners = {}, root = { addEventListener:(type, handler) => { listeners[type] = handler; }, querySelector:selector => nodes[selector] ?? null, getElementById:() => ({ dataset:{ view:'ai' } }) };
  let data = { ...makeData(), settings:{ aiStudio:{ version:1, history:[{ id:'<b>', at:'2026-12-01T10:00:00Z', mode:'quick', question:'<img src=x onerror=alert(1)>', days:28, areas:[], summary:['<script>1</script>'] }] }, personalMemory:[{ id:'m', category:'goal', text:'Ruhig bleiben' }] } };
  const saved = [], added = []; let html = '';
  const studio = createStudio({ getData:() => data, today:() => TODAY, eventsOn:() => [], newId:id, toast() {}, confirm:() => true, open() {}, rerender:() => { html = studio.render(); }, update:change => { data = { ...data, settings:change(data.settings) }; saved.push(1); }, addTask:title => added.push(title) }, root);
  studio.mount(); html = studio.render();
  const click = (name, dataset) => listeners.click({ target:{ closest:selector => selector === `[data-studio-${name}]` ? { dataset } : null } });
  for (const mode of STUDIO_MODES) assert.ok(html.includes(`mode:${mode.id}`)); for (const area of STUDIO_AREAS) assert.ok(html.includes(`area:${area.id}`));
  assert.ok(!html.includes('studioConsent') && html.includes('Es wird nichts gesendet')); assert.equal(saved.length, 0);
  passed('offers all kinds and areas; without a server there is no consent box');
  for (const view of ['history', 'sources', 'access']) { click('view', { studioView:view }); assert.ok(!/<img|<script|undefined|NaN/.test(html), view); }
  assert.ok(html.includes('Ruhig bleiben') && html.includes('Noch nicht aktiviert')); click('view', { studioView:'sources' }); assert.match(html, /Trainingsplan und Protokoll[\s\S]*Kreatin-Protokoll[\s\S]*Zusammenhänge/);
  passed('history, data sources, memory and access are safe and complete');
  studio.ask('Wie war mein Schlaf?'); assert.equal(readStudio(data.settings).history.length, 2); assert.equal(readStudio(data.settings).history[0].question, 'Wie war mein Schlaf?'); assert.match(studio.render(), /studioHeading/);
  studio.ask('Aufgabe: Mathe üben'); assert.deepEqual(added, []); click('confirm', {}); assert.deepEqual(added, ['Mathe üben']); assert.equal(readStudio(data.settings).history.length, 2);
  assert.throws(() => applyConfirmedAIAction({ tasks:[] }, { type:'create_task', title:'Ohne Bestätigung', date:TODAY })); assert.throws(() => applyConfirmedAIAction({ tasks:[] }, { type:'delete_all', title:'x', date:TODAY, requiresConfirmation:true }));
  studio.ask('</textarea><img src=x>', { start:false }); assert.ok(!/<img/.test(studio.render()), 'a question stays text in the field');
  passed('an analysis is remembered, a task only after the confirmation');
  const items = suggestAnalyses({}, TODAY); assert.deepEqual(items.map(item => item.mode), ['plan']); assert.ok(suggestAnalyses(makeData(), TODAY).length >= 6); assert.ok(sourceOverview({}, TODAY).every(item => item.level === 'none'));
  for (const item of suggestAnalyses(makeData(), TODAY)) assert.equal(run(makeData(), { ...item }).ok, true, item.question);
  passed('suggestions only name areas with entries, and each one works');
}
console.log(`Project Infinity Phase 18 studio tests passed (${checks} groups).`);
