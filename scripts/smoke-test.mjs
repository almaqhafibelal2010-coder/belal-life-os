import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { makeDefaultData, loadData, STORE_KEY } from '../src/data/store.js';
import { buildDigitalTwin } from '../src/data/digital-twin.js';
import { analyzePersonalData } from '../src/data/intelligence.js';
import { renderPersonalIntelligence } from '../src/ui/intelligence-studio.js';
import { simulateScenario, getFutureLabBaselines } from '../src/data/future-lab.js';
import { renderFutureLab } from '../src/ui/future-lab.js';
import { buildCommandCenter } from '../src/data/command-center.js';
import { buildAIContext, buildPersonalAnalysis, answerLocally, createTaskProposal, applyConfirmedAIAction, cloudAIAvailability, requestCloudAI, renderProtocols, buildEvidenceForQuestion } from '../src/data/ai-core.js';
import { evidenceToWire } from '../src/data/evidence-ai.js';
import { handleAIRequest } from '../api/ai.js';
import { addPersonalMemory, deletePersonalMemory, buildPersonalMemoryContext, normalizePersonalMemory } from '../src/data/personal-memory.js';
import { classifyAIIntent, buildReasoningPlan, renderReasoningPanel } from '../src/data/reasoning-engine.js';
import { validateLifeOSBackup, summarizeLocalData, createSyncEnvelope, inspectSyncConfiguration, planSync } from '../src/data/sync.js';

const routeTraining = classifyAIIntent('Analysiere meinen Trainingsplan und meine Muskelgruppen für 90 Tage.');
assert.equal(routeTraining.intent, 'domain_analysis');
assert.equal(routeTraining.domains[0].id, 'training');
assert.equal(routeTraining.periodDays, 90);
const routeHolistic = classifyAIIntent('Erstelle eine ganzheitliche Analyse mit Zusammenhängen.');
assert.equal(routeHolistic.intent, 'holistic_review');
const reasonPlan = buildReasoningPlan('Analysiere Schlaf und Training', {training:{sessions:4,totalSets:42,exerciseEntries:12,plannedExercises:8},sleep:{nights:12},nutrition:{entries:0},hydration:{loggedDays:0},habits:{supplementLog:[]}}, {});
assert.equal(reasonPlan.route.domains.length, 2);
assert.equal(reasonPlan.evidence.length, 2);
assert.ok(['hoch','mittel','niedrig'].includes(reasonPlan.confidence));
assert.ok(renderReasoningPanel(reasonPlan).includes('So entsteht eine Auswertung'));
const memoryEntry = addPersonalMemory([], { category:'goal', text:'Langfristig gesund und ausgewogen trainieren.' });
assert.equal(memoryEntry.length, 1);
assert.equal(buildPersonalMemoryContext(memoryEntry).entries[0].category, 'goal');
assert.equal(buildPersonalMemoryContext(memoryEntry).count, 1);
assert.equal(deletePersonalMemory(memoryEntry, memoryEntry[0].id).length, 0);
assert.equal(normalizePersonalMemory([{id:'x',category:'bad',text:'<script>not code</script>'}])[0].category, 'other');
assert.ok(normalizePersonalMemory([{id:'x',text:'x'.repeat(500)}])[0].text.length <= 240);

const defaults = makeDefaultData();
assert.equal(STORE_KEY, 'belal-life-os-v3');
assert.ok(Array.isArray(defaults.tasks));
assert.deepEqual(defaults.settings.personalMemory, undefined, 'Personal memory is opt-in and starts empty');
assert.ok(Array.isArray(defaults.recurring));
assert.ok(Array.isArray(defaults.workoutSessions));
assert.ok(defaults.tableTennis && Array.isArray(defaults.tableTennis.ratingHistory));
assert.equal(defaults.profile.school, '');
assert.equal(defaults.settings.displayName, '');

const previous = { tasks: [{ id: 'preserve-me', title: 'Existing task' }], profile: { school: 'Existing school' }, settings: { displayName: 'Existing name' }, tableTennis: { currentRating: 917, matches: [] } };
globalThis.localStorage = { getItem(key) { return key === STORE_KEY ? JSON.stringify(previous) : null; } };
const loaded = loadData();
assert.equal(loaded.tasks[0].id, 'preserve-me');
assert.equal(loaded.profile.school, 'Existing school');
assert.equal(loaded.settings.displayName, 'Existing name');
assert.equal(loaded.tableTennis.currentRating, 917);
assert.ok(Array.isArray(loaded.habits));
assert.ok(Array.isArray(loaded.subjects));


const twin = buildDigitalTwin({
  sleepEntries:[{id:'s1',date:'2026-12-24',bedtime:'22:00',wake:'06:00'}],
  workoutSessions:[{id:'w1',date:'2026-12-24',title:'Krafttraining'}],
  exerciseLogs:[{id:'e1',date:'2026-12-24',exercise:'Bankdrücken',sets:3}],
  studySessions:[{id:'l1',date:'2026-12-23',subject:'Mathe',duration:45}],
  nutritionEntries:[{id:'n1',date:'2026-12-24',meal:'Frühstück',kcal:650}],
  financeEntries:[{id:'f1',date:'2026-12-22',title:'Buchung',amount:12}],
  tableTennis:{matches:[{id:'m1',date:'2026-12-21',result:'Sieg'}],ratingHistory:[{date:'2026-12-20',rating:917}]},
}, {today:'2026-12-25',period:30});
assert.equal(twin.totalRecords,8);
assert.equal(twin.domains.find(x=>x.id==='recovery').count,1);
assert.equal(twin.domains.find(x=>x.id==='performance').count,2);
assert.equal(twin.timeline[0].date,'2026-12-24');
assert.equal(twin.quality.kind,'recorded-data-only');

for (const file of ['api/ai.js', 'src/main.js', 'src/core/utils.js', 'src/data/store.js', 'src/data/digital-twin.js', 'src/data/intelligence.js', 'src/ui/intelligence-studio.js', 'src/data/future-lab.js', 'src/ui/future-lab.js', 'src/data/sync.js', 'src/ui/icons.js', 'src/data/reasoning-engine.js', 'sw.js']) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${file} syntax error: ${result.stderr}`);
}
const legacy = await readFile(new URL('../src/legacy-app.js', import.meta.url), 'utf8');
const legacyCheck = spawnSync(process.execPath, ['--check', '--input-type=commonjs'], { input: legacy, encoding: 'utf8' });
assert.equal(legacyCheck.status, 0, `legacy-app.js syntax error: ${legacyCheck.stderr}`);


const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
for (const name of ['tokens', 'modules', 'components', 'shell', 'dashboard', 'studio']) assert.ok(html.includes(`./assets/css/${name}.css`), `${name}.css must be linked.`);
const { renderSidebar, PAGES } = await import('../src/ui/shell.js');
assert.ok(new Set([...renderSidebar().matchAll(/data-page="([\w-]+)"/g)].map(match => match[1])).size >= 17, 'Existing navigation destinations should remain available.');
assert.equal(Object.keys(PAGES).length, 26, 'No page may get lost.');
const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
assert.ok(sw.includes("'./assets/css/tokens.css'"), 'New stylesheet must be cached for offline use.');
assert.ok(sw.includes("'./src/data/digital-twin.js'"), 'Digital Twin module must be cached for offline use.');
assert.ok(sw.includes("'./src/data/reasoning-engine.js'"), 'Reasoning Engine must be cached offline.');
assert.ok(sw.includes("'./src/data/intelligence.js'"), 'Intelligence Engine must be cached for offline use.');
assert.ok(sw.includes("'./src/ui/intelligence-studio.js'"), 'Intelligence Studio UI must be cached for offline use.');
assert.ok(sw.includes("'./src/data/future-lab.js'"), 'Future Lab engine must be cached for offline use.');
assert.ok(sw.includes("'./src/ui/future-lab.js'"), 'Future Lab UI must be cached for offline use.');
assert.ok(sw.includes("'./src/data/sync.js'"), 'Sync foundation must be cached for offline use.');
assert.ok(legacy.includes('renderPersonalIntelligence'), 'Personal Intelligence route must use the modular Phase 4 engine.');

assert.ok(legacy.includes('l8renderDigitalTwin'), 'Digital Twin page renderer must exist.');
assert.ok(legacy.includes("'digital-twin'"), 'Digital Twin navigation route must exist.');
const { renderWorkspace } = await import('../src/ui/shell.js');
assert.ok(renderWorkspace().includes('data-page="digital-twin"'), 'Digital Twin must be reachable from mobile More workspace.');

// Phase 4 deterministic analysis tests: period comparison, correlation threshold,
// missing-value handling, and immutable input data.
const today = '2026-12-25';
const reasoningData = {workoutSessions:[{date:today}],exerciseLogs:[{date:today,exercise:'Bankdrücken',sets:3}],sleepEntries:[{date:today,sleepHours:8}],nutritionEntries:[],waterByDate:{},tasks:[],studySessions:[],financeEntries:[],tableTennis:{matches:[{date:today}],ratingHistory:[]}};
const routedAnswer = answerLocally(reasoningData, 'Analysiere Training und Schlaf', today);
assert.equal(routedAnswer.reasoning.version, '14.0');
assert.deepEqual(routedAnswer.reasoning.route.domains.map(x=>x.id), ['training','sleep']);
assert.ok(routedAnswer.reasoning.evidence.length >= 2);

const synthetic = { sleepEntries:[], workoutSessions:[], exerciseLogs:[], studySessions:[], nutritionEntries:[], daily:{}, huaweiHealthEntries:[], tableTennis:{ratingHistory:[],matches:[]} };
for (let offset=13; offset>=0; offset--) {
  const date = new Date(Date.parse(`${today}T00:00:00Z`) - offset*86400000).toISOString().slice(0,10);
  const current = offset <= 6;
  synthetic.sleepEntries.push({id:`sleep-${offset}`,date,bedtime:'22:00',wake:current?'06:00':'04:00'});
  synthetic.studySessions.push({id:`study-${offset}`,date,duration:current?60+(6-offset)*10:30+(6-offset)*5});
  synthetic.workoutSessions.push({id:`workout-${offset}`,date,type:'Kraft'});
  synthetic.exerciseLogs.push({id:`exercise-${offset}`,date,exercise:'Bankdrücken',sets:current?4:2});
  synthetic.tableTennis.matches.push({id:`match-${offset}`,date,result:'Sieg'});
  synthetic.daily[date]={wellbeing:{energy:current?4+(6-offset)*.1:2+(6-offset)*.05,focus:current?4+(6-offset)*.1:3+(6-offset)*.05,stress:3,soreness:2}};
}
const syntheticBefore = JSON.stringify(synthetic);
const intelligence = analyzePersonalData(synthetic,{today,period:7});
assert.equal(intelligence.currentRows.length,7);
assert.equal(intelligence.currentMetrics.sleepAvg.value,8);
assert.equal(intelligence.previousMetrics.sleepAvg.value,6);
assert.equal(intelligence.comparisons.find(item=>item.key==='sleepAvg').delta,2);
assert.equal(intelligence.currentMetrics.studyTotal.value,630);
assert.equal(intelligence.currentMetrics.matchesTotal.value,7);
assert.ok(intelligence.correlations.find(item=>item.id==='study-focus').n>=7);
assert.ok(intelligence.correlations.find(item=>item.id==='study-focus').r !== null);
assert.equal(intelligence.dataQuality.observedDays,7);
assert.equal(JSON.stringify(synthetic),syntheticBefore,'Analysis must not mutate source data.');
const blankIntelligence = analyzePersonalData({}, {today,period:28});
assert.equal(blankIntelligence.totalEvents,0);
assert.equal(blankIntelligence.observedDays,0);
assert.equal(blankIntelligence.currentMetrics.sleepAvg.value,null);
const blankStudio = renderPersonalIntelligence({}, {today,period:28,lens:'overview'});
assert.ok(blankStudio.includes('data-intel-lens="overview"'));
assert.ok(blankStudio.includes('data-intel-lens="connections"'));
assert.ok(blankStudio.includes('Noch keine Messreihe'));
assert.equal(blankStudio.includes('NaN'),false);
const performanceStudio = renderPersonalIntelligence(synthetic,{today,period:7,lens:'performance'});
assert.ok(performanceStudio.includes('Tischtennis-Matches'));
const connectionsStudio = renderPersonalIntelligence(synthetic,{today,period:7,lens:'connections'});
assert.ok(connectionsStudio.includes('Pearson-Korrelation'));
const qualityStudio = renderPersonalIntelligence(synthetic,{today,period:7,lens:'quality'});
assert.ok(qualityStudio.includes('Abgedeckte Tage'));
assert.ok(qualityStudio.includes('7/7'));
for (const lens of ['overview','recovery','performance','learning','connections','quality']) {
  const page = renderPersonalIntelligence(synthetic,{today,period:7,lens});
  assert.ok(page.includes('data-intel-lens'), `Lens ${lens} should render the Intelligence Studio shell.`);
  assert.equal(page.includes('undefined'),false,`Lens ${lens} must not render undefined values.`);
}
const longRange = analyzePersonalData(synthetic,{today,period:365});
assert.equal(longRange.currentRows.length,365);
assert.equal(longRange.buckets.length,53);

console.log('Project Infinity Phase 1–4 smoke tests passed.');


// Phase 5 deterministic scenario tests.
const labData = {
  studySessions:[{date:'2026-12-01',duration:60},{date:'2026-12-05',duration:90}],
  financeEntries:[{date:'2026-12-10',type:'Einnahme',amount:120},{date:'2026-12-11',type:'Ausgabe',amount:25}],
  workoutSessions:[{date:'2026-12-03'},{date:'2026-12-09'}],
  exerciseLogs:[{date:'2026-12-03',sets:12},{date:'2026-12-09',sets:10}]
};
const labBefore=JSON.stringify(labData);
const studyScenario=simulateScenario(labData,{model:'study',weeks:12,studyHours:6,adherence:75,today:'2026-12-25'});
assert.equal(studyScenario.totals.plannedHours,54);
assert.equal(studyScenario.totals.targetHours,72);
assert.equal(studyScenario.kind,'scenario-not-prediction');
const timeScenario=simulateScenario(labData,{model:'time',weeks:4,availableHours:10,timeStudy:5,timeTraining:4,timeOther:3,today:'2026-12-25'});
assert.equal(timeScenario.totals.overbooked,true);
assert.equal(timeScenario.totals.remainder,-2);
const savingsScenario=simulateScenario(labData,{model:'savings',weeks:12,startBalance:100,monthlySaving:50,today:'2026-12-25'});
assert.equal(savingsScenario.totals.finalBalance,250);
assert.equal(savingsScenario.totals.months,3);
assert.equal(savingsScenario.dataBaseline.financeIncome28d,120);
assert.equal(savingsScenario.dataBaseline.financeExpense28d,25);
const trainingScenario=simulateScenario(labData,{model:'training',weeks:4,sessions:3,sets:8,progression:0,today:'2026-12-25'});
assert.equal(trainingScenario.totals.startingWeeklySets,24);
assert.equal(trainingScenario.totals.finalWeeklySets,24);
assert.equal(JSON.stringify(labData),labBefore,'Future Lab must not mutate source records.');
const labPage=renderFutureLab(labData,{model:'study',weeks:12,values:{studyHours:5,adherence:80}});
assert.ok(labPage.includes('Future'));
assert.ok(labPage.includes('data-future-save'));
assert.ok(labPage.includes('Simulation, keine Vorhersage'));
for (const model of ['study','time','savings','training']) {
  const view=renderFutureLab(labData,{model,weeks:12,values:{studyHours:5,adherence:80,availableHours:12,timeStudy:4,timeTraining:4,timeOther:2,startBalance:100,monthlySaving:50,sessions:3,sets:8,progression:0}});
  assert.equal(view.includes('undefined'),false,`Future Lab model ${model} must not render undefined values.`);
  assert.equal(view.includes('NaN'),false,`Future Lab model ${model} must not render NaN.`);
}
assert.equal(labPage.includes('NaN'),false);
const labBlank=renderFutureLab({}, {model:'savings',weeks:12,values:{startBalance:0,monthlySaving:50}});
assert.ok(labBlank.includes('Keine Finanzhistorie'));
const legacyPhase5=await readFile(new URL('../src/legacy-app.js',import.meta.url),'utf8');
assert.ok(legacyPhase5.includes("activePage==='future-lab'"));
assert.equal(PAGES['future-lab'][0],'Future Lab');
assert.ok(legacyPhase5.includes('data-future-save'));
console.log('Project Infinity Phase 5 smoke tests passed.');


// Phase 6: local-first sync contract, backup validation, diagnostics and conflict policy.
assert.equal(validateLifeOSBackup(defaults).valid, true);
assert.equal(validateLifeOSBackup({tasks:[],recurring:[],settings:{}}).valid, true);
assert.equal(validateLifeOSBackup({tasks:'bad',recurring:[],settings:{}}).valid, false);
const diagnostics = summarizeLocalData({tasks:[{id:'a'},{id:'b'}],workoutSessions:[{id:'w'}],daily:{'2026-12-25':{}}});
assert.equal(diagnostics.totalRecords, 4);
assert.ok(diagnostics.approximateBytes > 0);
const envelope = createSyncEnvelope(defaults,{deviceId:'test-device',revision:3});
assert.equal(envelope.schemaVersion,1);
assert.equal(envelope.revision,3);
assert.equal(envelope.payload.tasks.length,0);
assert.equal(inspectSyncConfiguration({}).status,'local-only');
assert.equal(inspectSyncConfiguration({url:'http://example.supabase.co',publicKey:'some-long-public-anon-key-value'}).configured,false);
assert.equal(inspectSyncConfiguration({url:'https://example.supabase.co',publicKey:'public-anon-key-value-long-enough'}).configured,true);
assert.equal(inspectSyncConfiguration({url:'https://example.supabase.co',publicKey:'service_role_secret_private_key'}).safeToExpose,false);
const serviceRoleJwt = `header.${Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')}.signature`;
assert.equal(inspectSyncConfiguration({url:'https://example.supabase.co',publicKey:serviceRoleJwt}).safeToExpose,false);
assert.equal(planSync(envelope,{...envelope,revision:3}).action,'in-sync');
assert.equal(planSync(envelope,{...envelope,revision:4}).action,'manual-review');
assert.equal(planSync(envelope,{...envelope,schemaVersion:2}).action,'migration-required');
assert.ok(legacy.includes('Cloud-Architektur'));
assert.ok(legacy.includes('summarizeLocalData'));
console.log('Project Infinity Phase 6 smoke tests passed.');


// Phase 8: explainable Command Center summaries and safe rendering.
const ccData = {
  tasks:[
    {id:'late',title:'Alte Aufgabe prüfen',date:'2026-12-24',done:false},
    {id:'today-1',title:'Mathe wiederholen',date:'2026-12-26',done:false},
    {id:'today-2',title:'Notizen sortieren',date:'2026-12-26',done:true}
  ],
  goals:[{id:'g1',title:'Langfristiges Ziel',area:'Lernen',progress:35}],
  studySessions:[{date:'2026-12-22',duration:45},{date:'2026-12-26',duration:60}],
  workoutSessions:[{date:'2026-12-25'}],
  journal:[{date:'2026-12-26'}],
  sleepEntries:[],
  assessments:[{date:'2027-01-10',subject:'Biologie'}]
};
const ccBefore=JSON.stringify(ccData);
const cc=buildCommandCenter(ccData,'2026-12-26');
assert.equal(cc.todayTasks,2);
assert.equal(cc.openToday,1);
assert.equal(cc.overdue,1);
assert.equal(cc.completedToday,1);
assert.equal(cc.studyMinutes,105);
assert.equal(cc.workoutCount,1);
assert.equal(cc.recommendation.kind,'review');
assert.equal(JSON.stringify(ccData),ccBefore,'Command Center must not mutate source data.');
// The start page took over the command center in Phase 18.
const { renderDashboard } = await import('../src/ui/dashboard.js');
const renderDashboardPage=(data,today)=>renderDashboard(data,{today,now:new Date(`${today}T10:00:00`)});
const ccHtml=renderDashboardPage(ccData,'2026-12-26');
for (const token of ['Nächster Schritt','data-studio-ask','dash']) assert.ok(ccHtml.includes(token));
assert.equal(ccHtml.includes('undefined'),false);
assert.equal(ccHtml.includes('NaN'),false);
const ccEmpty=renderDashboardPage({},'2026-12-26');
assert.ok(ccEmpty.includes('Lege einen klaren nächsten Schritt fest'));
assert.equal(ccEmpty.includes('undefined'),false);
assert.equal(ccEmpty.includes('NaN'),false);
const legacyPhase8=await readFile(new URL('../src/legacy-app.js',import.meta.url),'utf8');
assert.ok(legacyPhase8.includes('dashboard.renderDashboard(data'));
assert.ok(legacyPhase8.includes('phase8-focus-task'));
const mainPhase8=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
assert.ok(mainPhase8.includes("from './data/command-center.js'"));
console.log('Project Infinity Phase 8 smoke tests passed.');

const ccUnsafe=renderDashboardPage({tasks:[{id:'x',title:'<script>alert(1)</script>',date:'2026-12-26'}]},'2026-12-26');
assert.equal(ccUnsafe.includes('<script>alert(1)</script>'),false,'Command Center must escape user-controlled text.');
assert.ok(ccUnsafe.includes('&lt;script&gt;'));


// Phase 10 — Personal AI Core: local context, transparent fallbacks, explicit
// action confirmation, opt-in cloud boundary, and safe rendering.
const aiFixture = {
  tasks:[{id:'a',title:'Hausaufgaben',date:'2026-12-26',done:false},{id:'b',title:'Alt',date:'2026-12-20',done:false}],
  studySessions:[{date:'2026-12-24',duration:45,subject:'Mathe'},{date:'2026-12-25',duration:60,subject:'Mathe'}],
  workoutSessions:[{date:'2026-12-25',title:'Kraft'}],
  sleepEntries:[{date:'2026-12-24'}], nutritionEntries:[], financeEntries:[],
  goals:[{title:'Projekt',progress:40}], assessments:[{date:'2026-12-28',subject:'Biologie'}],
  journal:[{date:'2026-12-25',text:'PRIVATE JOURNAL TEXT'}], profile:{name:'PRIVATE PROFILE'}
};
const aiBefore=JSON.stringify(aiFixture);
const aiContext=buildAIContext(aiFixture,'2026-12-26');
assert.equal(aiContext.tasks.overdue,1);
assert.equal(aiContext.learning.minutes,105);
assert.equal(aiContext.learning.topSubject.name,'Mathe');
assert.equal(aiContext.training.sessions,1);
assert.equal(JSON.stringify(aiFixture),aiBefore,'AI context builder must not mutate source data.');
assert.equal(JSON.stringify(aiContext).includes('PRIVATE JOURNAL TEXT'),false);
assert.equal(JSON.stringify(aiContext).includes('PRIVATE PROFILE'),false);
assert.match(answerLocally(aiFixture,'Wie viel habe ich gelernt?','2026-12-26').body,/105 Minuten/);
assert.match(answerLocally(aiFixture,'Gib mir einen Wochenüberblick','2026-12-26').body,/Biologie/);
assert.equal(createTaskProposal('Aufgabe: Mathe wiederholen','2026-12-26').title,'Mathe wiederholen');
assert.equal(createTaskProposal('Bitte erledige Mathe','2026-12-26'),null);
const aiUpdated=applyConfirmedAIAction(aiFixture,createTaskProposal('Aufgabe: Mathe wiederholen','2026-12-26'),()=> 'new-ai-task');
assert.equal(aiUpdated.tasks.length,3);
assert.equal(aiFixture.tasks.length,2,'Confirmed action must return a new data object.');
assert.throws(()=>applyConfirmedAIAction(aiFixture,{type:'delete_all',requiresConfirmation:true}),/Nicht erlaubte/);
assert.equal(cloudAIAvailability({enabled:true,endpoint:'https://evil.example'}),false);
assert.equal(cloudAIAvailability({enabled:true,endpoint:'/api/ai'}),false,'Cloud requires an authenticated token provider.');
assert.equal(cloudAIAvailability({enabled:true,endpoint:'/api/ai'},{getAccessToken:async()=> 'valid-token'}),true);
let called=false;
await assert.rejects(()=>requestCloudAI('Hallo',{},false,async()=>{called=true;}),/ausdrückliche Freigabe/);
assert.equal(called,false,'No cloud request without consent.');
await assert.rejects(()=>requestCloudAI('Hallo',{},true,async()=>({ok:true,json:async()=>({answer:'x'})})),/Backend-Konfiguration oder Anmeldung fehlen/);
// All four views of the page "INFINITY AI" (src/ui/studio.js) as text.
const { createStudio } = await import('../src/ui/studio.js');
function renderStudioPages(data,today){
  const listeners={},views=[],root={addEventListener:(type,handler)=>{listeners[type]=handler;},querySelector:()=>null,getElementById:()=>({dataset:{view:'ai'}})};
  const studio=createStudio({getData:()=>data,today:()=>today,eventsOn:()=>[],rerender:()=>views.push(studio.render())},root);
  studio.mount();views.push(studio.render());
  for(const view of ['history','sources','access'])listeners.click({target:{closest:selector=>selector==='[data-studio-view]'?{dataset:{studioView:view}}:null}});
  return views.join('');
}
const aiMarkup=renderStudioPages(aiFixture,'2026-12-26');
assert.ok(aiMarkup.includes('INFINITY'));
assert.ok(aiMarkup.includes('Noch nicht aktiviert'));
assert.equal(aiMarkup.includes('PRIVATE JOURNAL TEXT'),false);
assert.equal(aiMarkup.includes('undefined'),false);
// Phase 11 — deep multi-domain Personal Intelligence.
const ai11Fixture = {
  workoutSessions:[{id:'s1',date:'2026-12-01',type:'Push'},{id:'s2',date:'2026-12-03',type:'Pull'}],
  exerciseLogs:[
    {date:'2026-12-01',exercise:'Chest Press',sets:3,weight:40,reps:'8',muscleGroup:'Brust',sessionId:'s1'},
    {date:'2026-12-08',exercise:'Chest Press',sets:3,weight:42,reps:'8',muscleGroup:'Brust',sessionId:'s2'},
    {date:'2026-12-03',exercise:'Lat Pulldown',sets:3,weight:35,reps:'10',notes:'',muscleGroup:'Rücken'},
  ],
  trainingPlans:[{id:'p1',planName:'Push',day:0,exercise:'Chest Press',sets:3,reps:'8-10'},{id:'p2',planName:'Pull',day:2,exercise:'Lat Pulldown',sets:3,reps:'8-12'}],
  trainingPlanChecks:{'2026-12-01':['p1']},
  sleepEntries:[{date:'2026-12-01',bedtime:'22:30',wake:'06:30',latency:15,awake:10,quality:'Erholt'}],
  nutritionEntries:[
    {date:'2026-12-01',meal:'Frühstück',foods:'Haferflocken, Skyr, Banane',portion:'Schüssel',foodItems:[{name:'Haferflocken',grams:60}],foodGroups:['fruit','dairy','grains'],kcal:420,protein:24,carbs:58,fat:10},
    {date:'2026-12-02',meal:'Mittagessen',foods:'Reis',foodGroups:[]},
    {date:'2026-12-03',meal:'Abendessen',foods:'Gemüse, Möhren, Hähnchen, Müsli',foodGroups:[]},
  ],
  waterByDate:{'2026-12-01':1800,'2026-12-02':2100},settings:{waterTarget:2000},
  habits:[{id:'creatine-habit',name:'Kreatin'}],habitChecks:{'2026-12-01':['creatine-habit']},
  supplementChecks:{'2026-12-01':{creatine:true}},
  daily:{'2026-12-01':{wellbeing:{energy:4}}},habits:[],habitChecks:{},tasks:[],studySessions:[],goals:[],assessments:[],journal:[{date:'2026-12-01',text:'PRIVATE'}],profile:{name:'PRIVATE'}
};
const ai11Before=JSON.stringify(ai11Fixture);
const ai11=buildPersonalAnalysis(ai11Fixture,28,'2026-12-26');
assert.equal(ai11.training.plannedExercises,2);
assert.equal(ai11.training.plannedSets,6);
assert.equal(ai11.training.exerciseEntries,3);
assert.equal(ai11.training.totalSets,9);
assert.equal(ai11.training.matchedPlannedExercises,2);
assert.equal(ai11.sleep.nights,1);
assert.ok(ai11.sleep.averageHours < 8 && ai11.sleep.averageHours > 7);
assert.equal(ai11.nutrition.entries,3);
assert.ok(ai11.nutrition.foodGroups.some(group=>group.key==='fruit'));
assert.equal(ai11.nutrition.foodGroups.find(group=>group.key==='protein')?.meals || 0,1,'Rice must not be falsely classified as a protein food; Hähnchen should be detected.');
assert.ok(ai11.nutrition.foodGroups.some(group=>group.key==='vegetables'),'Umlaut spelling should be normalized correctly for food groups.');
assert.ok(ai11.nutrition.foodGroups.some(group=>group.key==='grains'),'Müsli should be detected as a grain entry.');
assert.equal(ai11.nutrition.loggedMacroTotals.protein.total,24);
assert.equal(ai11.nutrition.macroCompleteMeals,1);
assert.equal(ai11.training.plannedExerciseDetails[0].exercise,'Chest Press');
assert.equal(ai11.sleep.coveragePercent,4);
assert.equal(ai11.hydration.coveragePercent,7);
assert.equal(ai11.hydration.loggedDays,2);
assert.equal(ai11.habits.supplementLog[0].markedDays,1,'Dedicated and generic creatine check-ins for one date must be deduplicated.');
assert.equal(JSON.stringify(ai11Fixture),ai11Before,'Phase 11 analysis must not mutate user data.');
const ai11Context=buildAIContext(ai11Fixture,'2026-12-26');
assert.equal(ai11Context.personalAnalysis.training.plannedExercises,2);
assert.equal(JSON.stringify(ai11Context).includes('PRIVATE'),false,'AI context must not contain raw journal or profile data.');
assert.match(answerLocally(ai11Fixture,'Erstelle eine vollständige Analyse','2026-12-26').body,/GEPLANTER PLAN|TRAINING:/);
assert.match(answerLocally(ai11Fixture,'Analysiere mein Training der letzten 7 Tage','2026-12-26').title,/7 Tage/);
assert.match(answerLocally(ai11Fixture,'Erstelle eine vollständige Analyse der letzten 90 Tage','2026-12-26').title,/90 Tage/);
assert.match(answerLocally(ai11Fixture,'Analysiere meinen Trainingsplan','2026-12-26').body,/Chest Press/);
assert.match(answerLocally(ai11Fixture,'Analysiere mein Ernährungsprotokoll','2026-12-26').body,/24 g Protein/);
assert.match(answerLocally(ai11Fixture,'Wie sieht mein Kreatinprotokoll aus?','2026-12-26').body,/1 Tage mit aktivem Check-in/);
const ai11Markup=renderStudioPages(ai11Fixture,'2026-12-26');
assert.ok(ai11Markup.includes('Personal Memory'));
assert.ok(ai11Markup.includes('Erfasste Lebensmittelgruppen'));
assert.ok(ai11Markup.includes('Kreatin-Protokoll'));
assert.ok(ai11Markup.includes('Übungsdetails'));
assert.equal(ai11Markup.includes('PRIVATE'),false);
const planOnly = { trainingPlans:[{id:'p',day:1,exercise:'Bankdrücken',sets:3,reps:'8-10',rest:120}], workoutSessions:[], exerciseLogs:[] };
assert.match(answerLocally(planOnly,'Erstelle eine vollständige Analyse','2026-12-26').body,/Bankdrücken/,'A saved plan must be analyzed even when no workout logs exist.');
console.log('Project Infinity Phase 11 Personal Intelligence tests passed.');


// Phase 12 — OpenAI gateway security and mocked integration tests.
const phase12Env = {
  LIFEOS_GATEWAY_ENABLED: 'true',
  OPENAI_API_KEY: 'test-secret-never-committed',
  OPENAI_MODEL: 'test-model',
  LIFEOS_ALLOWED_ORIGIN: 'https://lifeos.example',
  SUPABASE_URL: 'https://auth.example',
  SUPABASE_ANON_KEY: 'test-anon-key',
  LIFEOS_ALLOWED_USER_ID: 'user-123'
};
function fakeResponse() {
  return { statusCode: 0, headers: {}, body: '', setHeader(k,v){this.headers[k]=v;}, end(v){this.body=v || '';}, json(){return JSON.parse(this.body);} };
}
// Since Phase 15 the gateway only accepts a validated evidence pack. Before that
// it accepted any JSON object as context.
const phase12Today = new Date().toISOString().slice(0,10);
const phase12Evidence = evidenceToWire(buildEvidenceForQuestion({ workoutSessions:[{id:'w1',date:phase12Today,type:'Gym · Push'}] }, 'Analysiere mein Training der letzten 7 Tage.', phase12Today));
const phase12Answer = JSON.stringify({ facts:[{text:'Deine Testanalyse.',evidence_ids:['TRN-01']}], interpretation:['Zu wenige Einträge für einen Trend.'], limits:['Nur ein Eintrag.'] });
const baseRequest = { method:'POST', headers:{ origin:'https://lifeos.example', authorization:'Bearer abcdefghijklmnopqrstuvwxyz.1234567890' }, body:{ message:'Analysiere mein Training der letzten 7 Tage.', context:{ evidencePack:phase12Evidence } } };
let res = fakeResponse();
await handleAIRequest(baseRequest, res, {...phase12Env, LIFEOS_GATEWAY_ENABLED:'false'}, async()=>{ throw new Error('must not fetch while disabled'); });
assert.equal(res.statusCode, 503, 'Gateway must be disabled by default.');
res = fakeResponse();
await handleAIRequest({...baseRequest, headers:{...baseRequest.headers, origin:'https://attacker.example'}}, res, phase12Env, async()=>{ throw new Error('must reject wrong origin'); });
assert.equal(res.statusCode, 403, 'Origin allowlist must be enforced.');
res = fakeResponse();
await handleAIRequest({...baseRequest, headers:{origin:'https://lifeos.example'}}, res, phase12Env, async()=>{ throw new Error('must reject missing bearer'); });
assert.equal(res.statusCode, 401, 'Authenticated session must be required.');
res = fakeResponse();
await handleAIRequest(baseRequest, res, phase12Env, async(url)=>({ok:true,json:async()=>({id:'another-user'})}));
assert.equal(res.statusCode, 403, 'Only the allowlisted account may call the model.');
res = fakeResponse();
let providerCalled = false;
await handleAIRequest(baseRequest, res, phase12Env, async(url, options)=>{
  if (String(url).endsWith('/auth/v1/user')) return {ok:true,json:async()=>({id:'user-123'})};
  providerCalled = true;
  const payload = JSON.parse(options.body);
  assert.equal(payload.model, 'test-model');
  assert.equal(payload.store, false);
  assert.ok(payload.instructions.includes('Korrelation ist kein Kausalitätsnachweis'));
  assert.ok(options.headers.Authorization === `Bearer ${phase12Env.OPENAI_API_KEY}`);
  return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:phase12Answer}]}]})};
});
assert.equal(res.statusCode, 200);
assert.match(res.json().answer, /Deine Testanalyse\. \[TRN-01\]/);
assert.equal(providerCalled, true);
res = fakeResponse();
await handleAIRequest({...baseRequest, body:{message:'x'.repeat(1300),context:{}}}, res, phase12Env, async()=>({ok:true,json:async()=>({id:'user-123'})}));
assert.equal(res.statusCode, 400, 'Oversized message must be rejected.');
res = fakeResponse();
await handleAIRequest({...baseRequest, body:{message:'Kurz',context:{large:'x'.repeat(17000)}}}, res, phase12Env, async()=>({ok:true,json:async()=>({id:'user-123'})}));
assert.equal(res.statusCode, 413, 'Oversized structured context must be rejected.');
assert.equal(cloudAIAvailability({enabled:true,endpoint:'/api/ai'}, {}), false, 'Frontend cloud must remain disabled without an auth adapter.');
assert.equal(buildAIContext({settings:{personalMemory:memoryEntry}}, '2026-12-26').personalMemory.count, 1);
assert.match(renderStudioPages({settings:{personalMemory:memoryEntry}}, '2026-12-26'), /Personal Memory/);
console.log('Project Infinity Phase 13 Personal Memory tests passed.');
console.log('Project Infinity Phase 14 Reasoning Engine tests passed.');
console.log('Project Infinity Phase 12 OpenAI gateway tests passed (mocked; no live API call).');
