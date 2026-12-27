import { buildPersonalMemoryContext } from './personal-memory.js';
import { buildReasoningPlan, classifyAIIntent } from './reasoning-engine.js';
import { buildEvidencePack, composeLocalSections, evidenceToWire, prepareEvidenceData } from './evidence-ai.js';
import { muscleGroupFor } from './exercise-catalog.js';
import { detectFoodGroups, FOOD_GROUP_LABELS } from './food-catalog.js';
import { buildMuscleIntelligence, buildPlanComparison } from './muscle-intelligence.js';
import { buildHealthModules, HEALTH_AREAS } from './health-review.js';
import { sleepDurationHours } from '../core/utils.js';
/**
 * Project Infinity 11 — Personal Intelligence Core.
 * Local-first, explainable analysis across training, nutrition, sleep, hydration,
 * habits, learning and tasks. No medical diagnosis or supplement instructions.
 */
const DAY = 86400000;
const list = value => Array.isArray(value) ? value : [];
const number = value => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const positive = value => Math.max(0, number(value) ?? 0);
const day = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const todayDefault = () => day(new Date());
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const inRange = (date, start, end) => typeof date === 'string' && date >= start && date <= end;
const rounded = (value, digits = 1) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const formatHours = value => value === null ? '—' : `${value.toFixed(1).replace('.', ',')} h`;
function macroSummary(totals = {}) {
  const labels = [['kcal','kcal'],['protein','g Protein'],['carbs','g Kohlenhydrate'],['fat','g Fett']];
  const parts = labels.filter(([key]) => totals[key]?.entries)
    .map(([key,label]) => `${totals[key].total} ${label} (${totals[key].entries} Einträge)`);
  return parts.length ? parts.join(', ') : 'keine Makrowerte erfasst';
}

function rangeFor(periodDays, today) {
  const end = new Date(`${today}T12:00:00`);
  const start = new Date(end.getTime() - (periodDays - 1) * DAY);
  return { start: day(start), end: today, days: periodDays };
}

function pearson(pairs) {
  const valid = pairs.filter(pair => Number.isFinite(pair[0]) && Number.isFinite(pair[1]));
  if (valid.length < 10) return { n: valid.length, r: null, reason: 'insufficient-samples' };
  const meanX = average(valid.map(pair => pair[0]));
  const meanY = average(valid.map(pair => pair[1]));
  const numerator = valid.reduce((sum, pair) => sum + (pair[0] - meanX) * (pair[1] - meanY), 0);
  const spreadX = Math.sqrt(valid.reduce((sum, pair) => sum + (pair[0] - meanX) ** 2, 0));
  const spreadY = Math.sqrt(valid.reduce((sum, pair) => sum + (pair[1] - meanY) ** 2, 0));
  if (!spreadX || !spreadY) return { n: valid.length, r: null, reason: 'no-variation' };
  return { n: valid.length, r: Math.max(-1, Math.min(1, numerator / (spreadX * spreadY))), reason: null };
}

export function buildPersonalAnalysis(data = {}, periodDays = 28, today = todayDefault()) {
  const range = rangeFor([7, 28, 90, 365].includes(periodDays) ? periodDays : 28, today);
  const recent = key => list(data[key]).filter(row => inRange(row?.date, range.start, range.end));

  // Training: actual logged sets and sessions only. No target-volume prescription.
  const workoutSessions = recent('workoutSessions');
  const exerciseLogs = recent('exerciseLogs');
  const setsByMuscle = {};
  let totalSets = 0;
  let unassignedExercises = 0;
  let painNotes = 0;
  const perDaySets = new Map();
  const exerciseNames = new Set();
  const exerciseHistory = new Map();
  const sessionTypes = {};
  let rirEntries = 0;
  for (const session of workoutSessions) {
    const type = String(session?.type || session?.title || 'Nicht kategorisiert');
    sessionTypes[type] = (sessionTypes[type] || 0) + 1;
  }
  for (const row of exerciseLogs) {
    const sets = positive(row?.sets);
    totalSets += sets;
    perDaySets.set(row.date, (perDaySets.get(row.date) || 0) + sets);
    const group = muscleGroupFor(row, data.settings?.exerciseMuscles);
    if (group === 'Nicht zugeordnet') unassignedExercises++;
    setsByMuscle[group] = (setsByMuscle[group] || 0) + sets;
    if (row?.exercise) {
      const name = String(row.exercise);
      exerciseNames.add(name);
      const weight = number(row.weight);
      if (weight !== null && weight > 0) {
        const history = exerciseHistory.get(name) || [];
        history.push({ date:row.date, weight, reps:String(row.reps || '').trim() });
        exerciseHistory.set(name, history);
      }
    }
    if (number(row?.rir) !== null) rirEntries++;
    if (/schmerz|weh|zieht|reiz|beschwer|verletz/i.test(String(row?.notes || ''))) painNotes++;
  }
  const trainingDays = new Set([...workoutSessions.map(row => row.date), ...exerciseLogs.map(row => row.date)]).size;
  const muscleGroups = Object.entries(setsByMuscle).filter(([,sets]) => sets > 0)
    .sort((a,b) => b[1] - a[1]).map(([name,sets]) => ({ name, sets: rounded(sets, 1), weeklyAverage: rounded(sets / (range.days / 7), 1) }));
  const exerciseLoads = [...exerciseHistory.entries()].map(([exercise,history]) => {
    history.sort((a,b) => a.date.localeCompare(b.date));
    const first = history[0], latest = history[history.length - 1];
    const comparable = first !== latest && first.reps && latest.reps && first.reps === latest.reps;
    return { exercise, entries:history.length, latestWeight:latest.weight, latestReps:latest.reps || null,
      comparableChange:comparable ? rounded(latest.weight - first.weight, 2) : null, comparableReps:comparable ? latest.reps : null };
  }).sort((a,b) => b.entries - a.entries).slice(0,12);

  // Planned routine template vs. completed logs: compare names only when the
  // user recorded both; do not infer missed sessions from absent check-ins.
  const trainingPlans = list(data.trainingPlans);
  const plannedSetsByMuscle = {};
  let plannedSets = 0;
  const plannedDays = {};
  const normalizedExercise = value => String(value || '').toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const loggedExerciseNames = new Set(exerciseLogs.map(row => normalizedExercise(row.exercise)).filter(Boolean));
  for (const row of trainingPlans) {
    const sets = positive(row?.sets);
    plannedSets += sets;
    const group = muscleGroupFor(row, data.settings?.exerciseMuscles);
    plannedSetsByMuscle[group] = (plannedSetsByMuscle[group] || 0) + sets;
    const dayIndex = number(row?.day);
    const dayName = Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex <= 6
      ? ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][dayIndex]
      : 'Tag nicht festgelegt';
    plannedDays[dayName] = plannedDays[dayName] || { exercises:0, sets:0, plans:new Set() };
    plannedDays[dayName].exercises++;
    plannedDays[dayName].sets += sets;
    if (row?.planName) plannedDays[dayName].plans.add(String(row.planName));
  }
  const plannedExerciseDetails = trainingPlans.map(row => {
    const dayIndex = number(row?.day);
    return {
      planName: String(row?.planName || 'Trainingsplan'),
      day: Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex <= 6
        ? ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][dayIndex] : 'Tag nicht festgelegt',
      exercise: String(row?.exercise || 'Unbenannte Übung'),
      sets: positive(row?.sets), reps: String(row?.reps || 'nicht eingetragen'),
      restSeconds: number(row?.rest), plannedWeight: number(row?.weight),
      muscleGroup: muscleGroupFor(row, data.settings?.exerciseMuscles),
    };
  }).sort((a,b) => ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].indexOf(a.day) - ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].indexOf(b.day));
  const plannedGroupRows = Object.entries(plannedSetsByMuscle).filter(([,sets]) => sets > 0)
    .sort((a,b) => b[1] - a[1]).map(([name,sets]) => ({ name, sets:rounded(sets,1) }));
  const plannedDayRows = Object.entries(plannedDays).map(([name,value]) => ({
    name, exercises:value.exercises, sets:rounded(value.sets,1), plans:[...value.plans],
  }));
  const planCheckins = Object.entries(data.trainingPlanChecks || {}).filter(([date,ids]) =>
    inRange(date, range.start, range.end) && Array.isArray(ids)
  );
  const completedPlanCheckins = planCheckins.reduce((sum,[,ids]) => sum + ids.length, 0);
  const matchedPlannedExercises = trainingPlans.filter(row => loggedExerciseNames.has(normalizedExercise(row?.exercise))).length;

  // Sleep: Huawei daily metrics and manual logs are de-duplicated by date;
  // a manual log takes precedence when both sources cover the same date.
  const sleepByDate = new Map();
  for (const row of list(data.huaweiHealthEntries)) {
    if (!inRange(row?.date, range.start, range.end)) continue;
    const hours = sleepDurationHours(row);
    if (hours !== null && hours > 0 && hours < 24) sleepByDate.set(row.date, { hours, source: 'Huawei' });
  }
  for (const row of recent('sleepEntries')) {
    const hours = sleepDurationHours(row);
    if (hours !== null && hours > 0 && hours < 24) sleepByDate.set(row.date, { hours, source: 'Life OS' });
  }
  const sleepValues = [...sleepByDate.values()].map(item => item.hours);
  const sleepAverage = average(sleepValues);
  const sleepBelowEight = sleepValues.filter(hours => hours < 8).length;
  const sleepWithinEightTen = sleepValues.filter(hours => hours >= 8 && hours <= 10).length;
  const sleepQuality = recent('sleepEntries').reduce((result,row) => {
    const key = String(row?.quality || '').toLocaleLowerCase('de-DE');
    if (key) result[key] = (result[key] || 0) + 1;
    return result;
  }, {});

  // Nutrition: existing free-text logs plus optional explicit food-group tags.
  const meals = recent('nutritionEntries');
  const mealDays = new Set(meals.map(row => row.date));
  const foodGroupCounts = Object.fromEntries(Object.keys(FOOD_GROUP_LABELS).map(key => [key, 0]));
  let explicitTaggedMeals = 0;
  let heuristicTaggedMeals = 0;
  for (const row of meals) {
    const detection = detectFoodGroups(row);
    if (detection.source === 'explicit') explicitTaggedMeals++;
    if (detection.source === 'text-heuristic') heuristicTaggedMeals++;
    for (const group of detection.groups) foodGroupCounts[group]++;
  }
  const detectedGroups = Object.entries(foodGroupCounts).filter(([,count]) => count > 0)
    .map(([key,count]) => ({ key, label: FOOD_GROUP_LABELS[key], meals: count }));
  const macroKeys = ['kcal','protein','carbs','fat'];
  const loggedMacroTotals = Object.fromEntries(macroKeys.map(key => {
    const values = meals.map(row => number(row?.[key])).filter(value => value !== null && value >= 0);
    return [key, { total: rounded(values.reduce((sum,value) => sum + value, 0), key === 'kcal' ? 0 : 1), entries: values.length }];
  }));
  const macroCompleteMeals = meals.filter(row => macroKeys.every(key => number(row?.[key]) !== null)).length;

  // Hydration: waterByDate is a daily total, not a time-stamped drinking log.
  const waterRecords = Object.entries(data.waterByDate || {}).filter(([date,value]) =>
    inRange(date, range.start, range.end) && number(value) !== null && number(value) >= 0
  ).map(([date,value]) => ({ date, ml: number(value) }));
  const waterAverage = average(waterRecords.map(row => row.ml));
  const waterTarget = number(data.settings?.waterTarget);
  const waterDaysAtOrAbovePersonalTarget = waterTarget && waterTarget > 0
    ? waterRecords.filter(row => row.ml >= waterTarget).length : null;

  // Generic habits are observed only if the user already created them.
  const habits = list(data.habits);
  const habitChecks = data.habitChecks && typeof data.habitChecks === 'object' ? data.habitChecks : {};
  const supplementHabits = habits.filter(habit => /kreatin|creatine/i.test(String(habit?.name || habit?.title || '')));
  const creatineMarkedDates = new Set();
  for (const habit of supplementHabits) {
    Object.entries(habitChecks).forEach(([date,ids]) => {
      if (inRange(date, range.start, range.end) && Array.isArray(ids) && ids.includes(habit.id)) creatineMarkedDates.add(date);
    });
  }
  Object.entries(data.supplementChecks || {}).forEach(([date,checks]) => {
    if (inRange(date, range.start, range.end) && checks && checks.creatine === true) creatineMarkedDates.add(date);
  });
  const habitLog = creatineMarkedDates.size
    ? [{ name:'Kreatin-Check-in', markedDays:creatineMarkedDates.size, dates:[...creatineMarkedDates].sort(), source:'combined-checkins' }]
    : [];

  // Cross-domain associations use matched daily records. They are descriptive,
  // require at least ten paired days, and never imply cause and effect.
  const sleepEnergyPairs = [];
  const sleepTrainingPairs = [];
  const hydrationTrainingPairs = [];
  for (let cursor = new Date(`${range.start}T12:00:00`); day(cursor) <= range.end; cursor = new Date(cursor.getTime() + DAY)) {
    const date = day(cursor);
    const sleep = sleepByDate.get(date)?.hours;
    const daySets = perDaySets.get(date);
    const energy = number(data.daily?.[date]?.wellbeing?.energy);
    const waterEntry = waterRecords.find(row => row.date === date);
    if (sleep !== undefined && energy !== null) sleepEnergyPairs.push([sleep, energy]);
    if (sleep !== undefined && daySets !== undefined) sleepTrainingPairs.push([sleep, daySets]);
    if (waterEntry && daySets !== undefined) hydrationTrainingPairs.push([waterEntry.ml, daySets]);
  }
  const associations = [
    { label: 'Schlafdauer ↔ subjektive Energie', ...pearson(sleepEnergyPairs) },
    { label: 'Schlafdauer ↔ Trainingssätze', ...pearson(sleepTrainingPairs) },
    { label: 'Wasserprotokoll ↔ Trainingssätze', ...pearson(hydrationTrainingPairs) },
  ];

  return {
    period: range,
    training: {
      plannedExercises: trainingPlans.length,
      plannedSets: rounded(plannedSets,1),
      plannedMuscleGroups: plannedGroupRows,
      plannedDays: plannedDayRows,
      plannedExerciseDetails,
      planCheckinDays: planCheckins.length,
      completedPlanCheckins,
      matchedPlannedExercises,
      sessions: workoutSessions.length,
      days: trainingDays,
      coveragePercent: rounded((trainingDays / range.days) * 100, 0),
      exerciseEntries: exerciseLogs.length,
      namedExercises: exerciseNames.size,
      totalSets: rounded(totalSets, 1),
      weeklyAverageSets: rounded(totalSets / (range.days / 7), 1),
      muscleGroups,
      sessionTypes: Object.entries(sessionTypes).map(([name,count]) => ({name,count})),
      averageSetsPerTrainingDay: trainingDays ? rounded(totalSets / trainingDays, 1) : null,
      exerciseLoads,
      rirEntries,
      unassignedExercises,
      painNotes,
      hasDetailedLogs: exerciseLogs.length > 0,
    },
    sleep: {
      nights: sleepValues.length,
      coveragePercent: rounded((sleepValues.length / range.days) * 100, 0),
      averageHours: rounded(sleepAverage, 2),
      belowEightHours: sleepBelowEight,
      withinEightToTenHours: sleepWithinEightTen,
      qualityEntries: sleepQuality,
      sources: [...new Set([...sleepByDate.values()].map(item => item.source))],
    },
    nutrition: {
      entries: meals.length,
      loggedDays: mealDays.size,
      averageEntriesPerLoggedDay: mealDays.size ? rounded(meals.length / mealDays.size, 1) : null,
      foodGroups: detectedGroups,
      loggedMacroTotals,
      macroCompleteMeals,
      explicitTaggedMeals,
      heuristicTaggedMeals,
      unclassifiedMeals: meals.length - explicitTaggedMeals - heuristicTaggedMeals,
      hasPortionDetails: meals.filter(row => String(row?.portion || '').trim() || (Array.isArray(row?.foodItems) && row.foodItems.length > 0)).length,
      coveragePercent: rounded((mealDays.size / range.days) * 100, 0),
    },
    hydration: {
      loggedDays: waterRecords.length,
      averageMlOnLoggedDays: rounded(waterAverage, 0),
      personalTargetMl: waterTarget,
      daysAtOrAbovePersonalTarget: waterDaysAtOrAbovePersonalTarget,
      timingAvailable: false,
      coveragePercent: rounded((waterRecords.length / range.days) * 100, 0),
    },
    habits: { supplementLog: habitLog },
    associations,
    dataQuality: {
      note: 'Nur tatsächlich gespeicherte Werte; Lücken werden nicht als Nullwerte interpretiert.',
      trainingDetail: exerciseLogs.length ? 'Satzdaten vorhanden' : 'Keine detaillierten Übungseinträge',
      foodGroupMethod: explicitTaggedMeals ? 'Explizite Lebensmittelgruppen vorhanden' : heuristicTaggedMeals ? 'Nur grobe Texterkennung' : 'Keine Lebensmittelgruppen erkennbar',
      hydrationDetail: 'Nur Tagesgesamtsummen; keine Trinkzeitpunkte',
      sleepDetail: sleepValues.length ? 'Schlafdauer vorhanden; manuelle Bett-/Aufstehzeiten bleiben Schätzwerte' : 'Keine gültigen Schlafdauern',
    },
    safety: {
      isMedicalAdvice: false,
      creatine: 'Ein Gewohnheits-Check-in dokumentiert nur einen Eintrag. Er ist keine Empfehlung zur Einnahme, Dosierung oder täglichen Verwendung.',
    },
  };
}

/**
 * Local overview for the AI workspace. Since Phase 15 this object is no longer
 * transmitted: cloud requests only carry a question-specific evidence pack.
 */
export function buildAIContext(data = {}, today = todayDefault(), periodDays = 7) {
  const start = rangeFor(periodDays, today).start;
  const recent = key => list(data[key]).filter(row => inRange(row?.date, start, today));
  const tasks = list(data.tasks);
  const todayTasks = tasks.filter(row => row?.date === today);
  const openTasks = tasks.filter(row => !row?.done);
  const overdue = openTasks.filter(row => row?.date && row.date < today);
  const studies = recent('studySessions');
  const finances = recent('financeEntries');
  const minutes = studies.reduce((sum,row) => sum + positive(row.duration), 0);
  const subjects = {};
  studies.forEach(row => { const name = String(row.subjectName || row.subject || 'Ohne Fach'); subjects[name] = (subjects[name] || 0) + positive(row.duration); });
  const topSubject = Object.entries(subjects).sort((a,b) => b[1] - a[1])[0] || null;
  const upcoming = list(data.assessments).filter(row => row?.date >= today).sort((a,b) => a.date.localeCompare(b.date)).slice(0,5).map(row => ({date:row.date,subject:row.subjectName || row.subject || row.title || 'Termin'}));
  const goals = list(data.goals).slice(0,20).map(row => ({title:String(row.title || 'Ziel').slice(0,100),progress:Math.max(0,Math.min(100,positive(row.progress)))}));
  const personal = buildPersonalAnalysis(data, 28, today);
  return {
    period: { from: start, to: today },
    tasks: { today: todayTasks.length, open: openTasks.length, overdue: overdue.length },
    learning: { sessions: studies.length, minutes, topSubject: topSubject ? {name:topSubject[0],minutes:topSubject[1]} : null },
    training: { sessions: recent('workoutSessions').length, exerciseEntries: recent('exerciseLogs').length },
    recovery: { sleepEntries: recent('sleepEntries').length },
    nutrition: { entries: recent('nutritionEntries').length },
    personalAnalysis: {
      period: personal.period,
      training: personal.training,
      sleep: personal.sleep,
      nutrition: personal.nutrition,
      hydration: personal.hydration,
      habits: personal.habits,
      associations: personal.associations,
      dataQuality: personal.dataQuality,
    },
    finance: { entries: finances.length },
    tableTennis: { matches: list(data.tableTennis?.matches).length, ratingHistory: list(data.tableTennis?.ratingHistory).length },
    goals,
    personalMemory: buildPersonalMemoryContext(data.settings?.personalMemory),
    upcomingAssessments: upcoming,
    dataCoverage: {
      learning: studies.length > 0,
      training: personal.training.plannedExercises > 0 || personal.training.exerciseEntries > 0 || personal.training.sessions > 0,
      recovery: personal.sleep.nights > 0,
      nutrition: personal.nutrition.entries > 0,
      hydration: personal.hydration.loggedDays > 0,
      finance: finances.length > 0,
      tasks: tasks.length > 0,
    },
    privacy: { source: 'user-recorded-local-data', containsRawJournal: false, containsFullProfile: false, containsRawFoodNotes: false },
  };
}

function fullAnalysisText(analysis, domainIds) {
  const has = id => domainIds.includes(id);
  const t = analysis.training;
  const s = analysis.sleep;
  const f = analysis.nutrition;
  const w = analysis.hydration;
  const period = `${analysis.period.start} bis ${analysis.period.end}`;
  const sections = [`Gesamtanalyse für ${period} (${analysis.period.days} Tage).`];
  if (has('training')) sections.push((t.exerciseEntries || t.plannedExercises)
    ? `TRAINING: ${t.plannedExercises} Übungen im hinterlegten Plan (${t.plannedSets} geplante Sätze über ${t.plannedDays.length} Wochentage). ${t.plannedDays.map(item => `${item.name}: ${item.exercises} Übungen / ${item.sets} Sätze`).join('; ') || 'Keine geplante Wochenverteilung gespeichert'}. Geplante Muskelgruppen: ${t.plannedMuscleGroups.map(item => `${item.name} ${item.sets}`).join(', ') || 'nicht automatisch zugeordnet'}. Übungsdetails: ${t.plannedExerciseDetails.slice(0,14).map(item => `${item.day} · ${item.exercise}: ${item.sets} Sätze × ${item.reps} Wdh. · Pause ${item.restSeconds ?? '—'} s${item.plannedWeight === null ? '' : ` · Planlast ${item.plannedWeight} kg`}`).join('; ') || 'keine'}. ${t.matchedPlannedExercises} geplante Übungsnamen tauchen auch in den tatsächlichen Trainingslogs auf. ${t.completedPlanCheckins} Plan-Häkchen an ${t.planCheckinDays} Check-in-Tagen markiert. ${t.sessions} Trainingseinheiten, ${t.days} Trainingstage und ${t.totalSets} dokumentierte Arbeitssätze. Die durchschnittliche Satzmenge liegt bei ${t.weeklyAverageSets} pro Woche und ${t.averageSetsPerTrainingDay ?? '—'} pro Trainingstag. Einheitstypen: ${t.sessionTypes.map(item => `${item.name} (${item.count})`).join(', ') || 'nicht kategorisiert'}. Muskelgruppen nach protokollierten Sätzen: ${t.muscleGroups.slice(0,7).map(group => `${group.name} ${group.sets}`).join(', ') || 'keine Zuordnung'}. ${t.unassignedExercises} Übungseinträge sind nicht zugeordnet. ${t.exerciseLoads.length ? `Für ${t.exerciseLoads.length} Übungen liegen Gewichtsprotokolle vor; vergleichbare Wiederholungsangaben sind erforderlich, bevor eine Lastveränderung sinnvoll verglichen wird.` : 'Für eine Last-/Leistungsentwicklung fehlen noch vergleichbare Gewichtsprotokolle.'} ${t.painNotes ? `${t.painNotes} Notizen enthalten mögliche Schmerz- oder Beschwerdebegriffe; Belastung nicht durch Schmerzen erzwingen.` : 'In den erfassten Notizen wurden keine entsprechenden Schmerzbegriffe erkannt.'}`
    : `TRAINING: ${t.plannedExercises} Übungen sind als Planvorlage gespeichert (${t.plannedSets} geplante Sätze). ${t.sessions} Einheiten sind protokolliert, aber detaillierte Übungssätze fehlen. Eine Muskelgruppen- oder Volumenanalyse ist deshalb noch nicht belastbar.`);
  if (has('sleep')) sections.push(s.nights
    ? `SCHLAF: ${formatHours(s.averageHours)} durchschnittlich aus ${s.nights} gültigen Nächten; ${s.belowEightHours} erfasste Nächte lagen unter 8 Stunden und ${s.withinEightToTenHours} lagen zwischen 8 und 10 Stunden. Für Jugendliche werden regelmäßig 8–10 Stunden empfohlen. Subjektive Schlafbewertungen: ${Object.entries(s.qualityEntries).map(([name,count]) => `${name} ${count}`).join(', ') || 'nicht eingetragen'}. Das ist eine Orientierung, keine Diagnose; die Datenqualität hängt von manuellen oder Wearable-Einträgen ab.`
    : 'SCHLAF: Keine auswertbaren Schlafdauern im Zeitraum. Ohne Schlafzeiten kann die KI nicht beurteilen, wie regelmäßig oder ausreichend du schläfst.');
  if (has('nutrition')) sections.push(f.entries
    ? `ERNÄHRUNG: ${f.entries} Mahlzeiten an ${f.loggedDays} Tagen eingetragen. Im Mittel ${f.averageEntriesPerLoggedDay} Einträge pro protokolliertem Tag. Erkannt wurden diese Lebensmittelgruppen: ${f.foodGroups.map(group => `${group.label} (${group.meals})`).join(', ') || 'keine'}. Protokollierte Makros (Summe der Einträge): ${macroSummary(f.loggedMacroTotals)}. Makros sind bei ${f.macroCompleteMeals} von ${f.entries} Mahlzeiten vollständig hinterlegt. Das zeigt nur erfasste Werte; Portionsgrößen, nicht protokollierte Mahlzeiten und tatsächliche Nährstoffversorgung lassen sich daraus nicht sicher ableiten.`
    : 'ERNÄHRUNG: Keine Mahlzeiten protokolliert. Eine Aussage zur Vielfalt oder Regelmäßigkeit wäre geraten.');
  if (has('hydration')) sections.push(w.loggedDays
    ? `TRINKEN: An ${w.loggedDays} Tagen ist eine Tagesmenge erfasst. Der Durchschnitt dieser Tage beträgt ${w.averageMlOnLoggedDays} ml. Dein persönlicher Tracker-Orientierungswert beträgt ${w.personalTargetMl ?? '—'} ml; an ${w.daysAtOrAbovePersonalTarget ?? '—'} der erfassten Tage wurde er erreicht. Das bewertet nur den App-Zielwert, nicht deinen medizinischen Flüssigkeitsbedarf. Erfasst wird nur der Wasser-Tracker; andere Getränke und Trinkzeitpunkte sind nicht enthalten.`
    : 'TRINKEN: Keine Tagesmengen gespeichert. Ohne Einträge kann ich weder Regelmäßigkeit noch Trinkmenge einschätzen.');
  if (has('habits') && analysis.habits.supplementLog.length) {
    sections.push(`KREATIN-/SUPPLEMENT-CHECK-IN: Es gibt ${analysis.habits.supplementLog.length} passende Gewohnheitsmarkierung(en). Dokumentiert sind ${analysis.habits.supplementLog.map(item => `${item.name}: ${item.markedDays} markierte Tage`).join('; ')}. Das ist ausschließlich ein Protokoll deiner Häkchen und kein Nachweis einer Einnahme. Ich leite daraus keine Empfehlung zur Einnahme, Dosierung oder täglichen Verwendung ab.`);
  } else if (has('habits')) {
    sections.push('KREATIN-/SUPPLEMENT-CHECK-IN: Keine entsprechende Gewohnheit gefunden. Ich leite aus fehlenden Daten weder Einnahme noch Nichteinnahme ab und empfehle keine Supplement-Einnahme.');
  }
  const relationships = analysis.associations.filter(item => item.r !== null);
  if (domainIds.length > 1) sections.push(relationships.length
    ? `ZUSAMMENHÄNGE: ${relationships.map(item => `${item.label}: r=${item.r.toFixed(2)} bei ${item.n} gepaarten Tagen`).join('; ')}. Das sind statistische Beobachtungen, keine Ursache-Wirkungs-Nachweise.`
    : 'ZUSAMMENHÄNGE: Noch nicht genügend gleichzeitige Tageswerte für eine vorsichtige Korrelationsanalyse.');
  const quality = [['training','trainingDetail'],['nutrition','foodGroupMethod'],['hydration','hydrationDetail'],['sleep','sleepDetail']].filter(([id]) => has(id)).map(([,key]) => analysis.dataQuality[key]);
  if (quality.length) sections.push(`DATENQUALITÄT: ${quality.join('; ')}. Fehlende Werte werden nicht ergänzt.`);
  sections.push('WICHTIG: Diese Auswertung ist ein persönliches Daten- und Gewohnheitsfeedback, keine medizinische Diagnose und kein Ersatz für ärztliche Beratung.');
  return sections.join('\n\n');
}

/** Short figures for the answer footer, limited to the domains in question. */
function scopedFacts(analysis, context, domainIds) {
  const days = `${analysis.period.days} Tage`;
  const facts = {
    training: `${analysis.training.sessions} Trainings / ${days}`,
    sleep: `${analysis.sleep.nights} Nächte erfasst`,
    nutrition: `${analysis.nutrition.entries} Mahlzeiten erfasst`,
    hydration: `${analysis.hydration.loggedDays} Trinktage erfasst`,
    learning: `${context.learning.sessions} Lerneinheiten / ${days}`,
    tasks: `${context.tasks.open} offene Aufgaben`,
    finance: `${context.finance.entries} Buchungen / ${days}`,
    goals: `${context.goals.length} Ziele gespeichert`,
  };
  return domainIds.filter(id => facts[id]).slice(0,4).map(id => facts[id]);
}

function answerLocallyBase({ data, message, today, route, analysis, periodContext }) {
  const query = String(message || '').trim().toLocaleLowerCase('de-DE');
  const context = buildAIContext(data, today);
  const periodLabel = `${analysis.period.days} Tage`;
  const domainIds = route.domains.map(domain => domain.id);
  const bodyDomains = domainIds.filter(id => ['training','sleep','nutrition','hydration','habits'].includes(id));
  const facts = scopedFacts(analysis, periodContext, domainIds);
  if (!query) return { title:'Stell eine konkrete Frage.', body:'Ich kann Training, Schlaf, Ernährung, Trinkprotokolle, Gewohnheiten, Lernzeiten und Aufgaben anhand deiner gespeicherten Einträge auswerten.', facts, mode:'local' };

  // Without a recognised topic no personal record is evaluated. The looser word
  // patterns below would otherwise match parts of unrelated words.
  if (route.needsClarification) return generalAnswer();
  const wantsFullText = /gesamt|komplett|ganzheit|alles analys|vollständig|vollstaendig|körper|koerper|gesundheit|performance/.test(query);
  if (wantsFullText && bodyDomains.length > 1) {
    return { title:`Ganzheitliche Personal-Intelligence-Analyse · ${periodLabel}`, body:fullAnalysisText(analysis, bodyDomains), facts, mode:'local' };
  }
  if (/zusammenhang|korrelation|zusammen|wechselwirkung|beeinfluss|hängt|haengt/.test(query)
      && (/schlaf|erholung|recovery/.test(query) || /trink|wasser|hydrat/.test(query))
      && /train|fitness|muskel|satz|übung|uebung/.test(query)) {
    const available = analysis.associations.filter(item => item.r !== null);
    const body = available.length
      ? `${available.map(item => `${item.label}: r=${item.r.toFixed(2)} bei ${item.n} gepaarten Tagen`).join('\n')}. Das sind explorative Korrelationen aus protokollierten Tagen, kein Beleg dafür, dass ein Bereich den anderen verursacht.`
      : `Für eine vorsichtige Zusammenhangsanalyse im gewählten Zeitraum (${periodLabel}) fehlen noch mindestens zehn gepaarte Tage mit vollständigen Messwerten. Vorhandene Lücken werden nicht aufgefüllt.`;
    return { title:`Bereichsübergreifende Analyse · ${periodLabel}`, body, facts, mode:'local' };
  }
  if (/kreatin|creatine|supplement/.test(query)) {
    const habits = analysis.habits.supplementLog;
    const body = habits.length
      ? habits.map(item => `${item.name}: ${item.markedDays} Tage mit aktivem Check-in im ausgewählten Zeitraum.`).join(' ') + ' Ein Check-in ist kein Nachweis einer Einnahme. Das System gibt keine Empfehlung zur Einnahme oder Dosierung. Besprich Supplemente in deinem Alter mit einem Elternteil und einer Ärztin/einem Arzt.'
      : 'In deinen bestehenden Gewohnheiten ist keine Kreatin-/Creatine-Markierung vorhanden. Ich kann daher keine täglichen Einträge zählen. Das System gibt keine Empfehlung zur Einnahme oder Dosierung. Besprich Supplemente in deinem Alter mit einem Elternteil und einer Ärztin/einem Arzt.';
    return { title:'Supplement-Protokoll · nur Dokumentation', body, facts:[], mode:'local' };
  }
  if (route.intent === 'cross_domain_analysis' && bodyDomains.length > 1) {
    return { title:`Analyse mehrerer Bereiche · ${periodLabel}`, body:fullAnalysisText(analysis, bodyDomains), facts, mode:'local' };
  }
  if (domainIds.includes('training') && route.intent !== 'holistic_review') {
    const t = analysis.training;
    const body = (t.exerciseEntries || t.plannedExercises)
      ? `GEPLANTER PLAN: ${t.plannedExercises} Übungsvorlagen mit ${t.plannedSets} geplanten Sätzen in ${t.plannedDays.length} Wochentagen. ${t.plannedDays.map(item => `${item.name}: ${item.exercises} Übungen / ${item.sets} Sätze`).join('; ') || 'Noch kein Plan hinterlegt'}. Geplante Muskelgruppen: ${t.plannedMuscleGroups.map(item => `${item.name} ${item.sets}`).join(', ') || 'nicht automatisch zugeordnet'}. Übungen: ${t.plannedExerciseDetails.slice(0,14).map(item => `${item.day} · ${item.exercise}: ${item.sets}×${item.reps}, Pause ${item.restSeconds ?? '—'} s${item.plannedWeight === null ? '' : `, Planlast ${item.plannedWeight} kg`}`).join('; ') || 'keine'}. Aus dem Plan wurden ${t.matchedPlannedExercises} Übungsnamen auch in tatsächlichen Trainingslogs gefunden. ABGESCHLOSSENES TRAINING: ${t.sessions} Einheiten an ${t.days} Trainingstagen, ${t.totalSets} dokumentierte Arbeitssätze und ${t.weeklyAverageSets} Sätze pro Woche. Ø ${t.averageSetsPerTrainingDay ?? '—'} Sätze je Trainingstag. Einheitstypen: ${t.sessionTypes.map(item => `${item.name} (${item.count})`).join(', ') || 'keine Zuordnung'}. Verteilung nach protokollierten Sätzen: ${t.muscleGroups.map(group => `${group.name}: ${group.sets}`).join('; ') || 'keine'}. Gewichtsprotokolle: ${t.exerciseLoads.length} Übungen; RIR erfasst bei ${t.rirEntries} Einträgen. ${t.unassignedExercises} Übungseinträge sind nicht zugeordnet; ${t.painNotes} Notizen enthalten mögliche Schmerz-/Beschwerdebegriffe. ${t.completedPlanCheckins} Plan-Häkchen an ${t.planCheckinDays} Check-in-Tagen markiert. Die Zahlen beschreiben nur deine Einträge; sie bewerten nicht automatisch, ob dein Plan optimal ist.`
      : `${t.sessions} Trainingseinheiten eingetragen, aber keine detaillierten Übungssätze. Ergänze deine tatsächlichen Übungen, Muskelgruppen, Sätze und Wiederholungen, damit der Trainingsplan genauer analysiert werden kann.`;
    return { title:`Trainingsanalyse · ${periodLabel}`, body, facts, mode:'local' };
  }
  if (domainIds.includes('sleep') && route.intent !== 'holistic_review') {
    const s = analysis.sleep;
    const body = s.nights
      ? `Durchschnitt: ${formatHours(s.averageHours)} aus ${s.nights} auswertbaren Nächten. ${s.belowEightHours} Nächte lagen unter 8 Stunden; ${s.withinEightToTenHours} zwischen 8 und 10 Stunden. Für Jugendliche gilt regelmäßig 8–10 Stunden als Orientierung. Schlafqualität und Tagesgefühl sollten zusätzlich berücksichtigt werden; bei manuellen Einträgen ist die berechnete Dauer eine Schätzung.`
      : 'Es fehlen gültige Schlafdauer-Einträge. Erfasse Schlafens- und Aufwachzeit oder importiere entsprechende Tageswerte. Ohne diese Daten ist keine sinnvolle Schlafanalyse möglich.';
    return { title:`Schlaf- und Erholungsanalyse · ${periodLabel}`, body, facts, mode:'local' };
  }
  if (domainIds.includes('nutrition') && route.intent !== 'holistic_review') {
    const f = analysis.nutrition;
    const body = f.entries
      ? `${f.entries} Mahlzeiten an ${f.loggedDays} Tagen protokolliert. Erkannte Lebensmittelgruppen: ${f.foodGroups.map(group => `${group.label} (${group.meals} Einträge)`).join(', ') || 'keine eindeutigen Gruppen'}. ${f.hasPortionDetails} Einträge enthalten Portions-/Lebensmitteldetails. Protokollierte Makros (Summe): ${macroSummary(f.loggedMacroTotals)}. Vollständig erfasste Makros: ${f.macroCompleteMeals}/${f.entries} Mahlzeiten. Das ist eine grobe Protokollanalyse und keine vollständige Nährstoffbilanz; Portionsgrößen und Nährwerte fehlen teilweise oder vollständig.`
      : 'Es sind keine Mahlzeiten dokumentiert. Ohne Einträge kann ich nicht beurteilen, welche Lebensmittelgruppen vorkommen oder wie regelmäßig du isst.';
    return { title:`Ernährungsprotokoll · ${periodLabel}`, body, facts, mode:'local' };
  }
  if (domainIds.includes('hydration') && route.intent !== 'holistic_review') {
    const w = analysis.hydration;
    const body = w.loggedDays
      ? `An ${w.loggedDays} Tagen ist eine Trinkmenge erfasst. Der Durchschnitt beträgt ${w.averageMlOnLoggedDays} ml pro protokolliertem Tag. Dein eingestellter App-Orientierungswert liegt bei ${w.personalTargetMl ?? '—'} ml; an ${w.daysAtOrAbovePersonalTarget ?? '—'} erfassten Tagen wurde dieser erreicht. Das ist kein medizinischer Bedarfscheck. Das System kennt außerdem keine Trinkzeitpunkte und keine nicht erfassten Getränke.`
      : 'Keine Trinkmengen gespeichert. Der Wasser-Tracker muss regelmäßig genutzt werden, damit sich wenigstens die protokollierten Tagesmengen vergleichen lassen.';
    return { title:`Trinkprotokoll · ${periodLabel}`, body, facts, mode:'local' };
  }
  if (domainIds.includes('tasks') && route.intent !== 'holistic_review') {
    return { title:'Aufgabenübersicht', body:`${context.tasks.open} offene Aufgaben insgesamt; ${context.tasks.overdue} davon sind überfällig. ${context.tasks.today} Aufgaben sind für heute eingetragen.`, facts, mode:'local' };
  }
  if (domainIds.includes('learning') && route.intent !== 'holistic_review') {
    const learning = periodContext.learning, subject = learning.topSubject;
    return { title:`Lernanalyse · ${periodLabel}`, body:`Im Zeitraum von ${periodLabel}n sind ${learning.sessions} Lerneinheiten mit insgesamt ${learning.minutes} Minuten dokumentiert.${subject ? ` Am häufigsten dokumentiertes Fach: ${subject.name} (${subject.minutes} Minuten).` : ' Es ist noch kein Fach in den Lernprotokollen erfasst.'}`, facts, mode:'local' };
  }
  if (domainIds.includes('goals') && route.intent !== 'holistic_review') {
    return { title:'Zielübersicht', body:`${context.goals.length} Ziele sind gespeichert.${context.goals.length ? ` Beispiel: ${context.goals[0].title} (${context.goals[0].progress}% dokumentierter Fortschritt).` : ''}`, facts, mode:'local' };
  }
  if (/woche|überblick|status|zusammenfass/.test(query)) {
    const nextAssessment = context.upcomingAssessments[0];
    return { title:'Wochenüberblick', body:`${context.tasks.open} offene Aufgaben, ${context.learning.minutes} Lernminuten und ${context.training.sessions} Trainingseinheiten in den letzten sieben Tagen. In den letzten 28 Tagen: ${analysis.sleep.nights} auswertbare Nächte, ${analysis.nutrition.entries} Mahlzeiteneinträge und ${analysis.hydration.loggedDays} protokollierte Trinktage.${nextAssessment ? ` Nächster eingetragener Leistungsnachweis: ${nextAssessment.subject} am ${nextAssessment.date}.` : ''}`, facts, mode:'local' };
  }
  if (route.intent === 'holistic_review') return { title:`Ganzheitliche Personal-Intelligence-Analyse · ${periodLabel}`, body:fullAnalysisText(analysis, bodyDomains), facts, mode:'local' };
  return { title:`${route.domains.map(domain => domain.label).join(' & ')} · ${periodLabel}`, body:'', facts, mode:'local' };
}

function generalAnswer() {
  return {
    title:'Lokale Personal Intelligence',
    body:'Ich habe in deiner Frage keinen Lebensbereich erkannt und deshalb keine persönlichen Daten ausgewertet. Stelle eine konkrete Frage zu Training, Muskelgruppen, Schlaf, Ernährung, Wasser, Kreatin-Check-ins, Lernen, Aufgaben, Finanzen, Tischtennis oder Zielen, oder bitte um eine ganzheitliche 28-Tage-Analyse. Für freie komplexe Gespräche mit einem Sprachmodell ist weiterhin ein sicherer Backend-Server nötig.',
    facts:[], mode:'local'
  };
}

/** Collects everything one question needs: scope, period and cleaned records. */
function prepareQuestion(data, message, today) {
  const route = classifyAIIntent(message);
  const prepared = prepareEvidenceData(data || {}, today);
  const analysis = buildPersonalAnalysis(prepared.data, route.periodDays, today);
  const dayBefore = day(new Date(new Date(`${analysis.period.start}T12:00:00`).getTime() - DAY));
  const previous = buildPersonalAnalysis(prepared.data, route.periodDays, dayBefore);
  const training = route.domains.some(domain => domain.id === 'training');
  const muscles = training ? buildMuscleIntelligence(prepared.data, { today, periodDays:route.periodDays }) : null;
  const plan = training ? buildPlanComparison(prepared.data, { today, weeks:Math.floor(route.periodDays / 7) }) : null;
  const health = route.domains.some(domain => HEALTH_AREAS.some(([id]) => id === domain.id)) ? buildHealthModules(prepared.data, { today, periodDays:route.periodDays }) : null;
  analysis.recovery = { checkins:health?.recovery.records ?? 0 };
  const evidence = buildEvidencePack(message, { ...prepared, analysis, previous, muscles, plan, health }, { today });
  return { route, data:prepared.data, analysis, evidence };
}

/** Evidence pack for one question. Nothing is transmitted by this call. */
export function buildEvidenceForQuestion(data, message, today = todayDefault()) {
  return prepareQuestion(data, message, today).evidence;
}

export function answerLocally(data, message, today = todayDefault()) {
  const prepared = prepareQuestion(data, message, today);
  const periodContext = buildAIContext(prepared.data, today, prepared.route.periodDays);
  const result = answerLocallyBase({ ...prepared, message, today, periodContext });
  result.reasoning = buildReasoningPlan(message, prepared.analysis, periodContext);
  result.evidence = prepared.evidence;
  result.sections = prepared.route.needsClarification ? null : composeLocalSections(prepared.evidence, message);
  return result;
}

export function createTaskProposal(message, today = todayDefault()) {
  const match = String(message || '').trim().match(/^(?:aufgabe|task)\s*:\s*(.{2,120})$/i);
  if (!match) return null;
  return { type:'create_task', title:match[1].trim(), date:today, requiresConfirmation:true, description:'Neue Aufgabe für heute anlegen.' };
}

export function applyConfirmedAIAction(data, proposal, idFactory = () => globalThis.crypto?.randomUUID?.() || `ai-${Date.now()}-${Math.random().toString(36).slice(2,8)}`) {
  if (!proposal || proposal.type !== 'create_task' || proposal.requiresConfirmation !== true || !proposal.title) throw new Error('Nicht erlaubte oder unvollständige KI-Aktion.');
  const next = { ...data, tasks:[...list(data.tasks)] };
  next.tasks.push({ id:idFactory(), title:String(proposal.title).slice(0,120), date:proposal.date, done:false, source:'infinity-ai' });
  return next;
}

export function cloudAIAvailability(config = globalThis.LifeOSAIConfig, auth = globalThis.LifeOSAuth) {
  return Boolean(config && config.enabled === true && config.endpoint === '/api/ai' && auth && typeof auth.getAccessToken === 'function');
}

const CLOUD_TIMEOUT_MS = 35000;
const CLOUD_ERRORS = {
  401:'Anmeldung nicht gültig.', 403:'Zugriff für dieses Konto nicht freigegeben.', 413:'Die Anfrage enthält zu viele Daten.',
  422:'Der Server hat die Datengrundlage abgelehnt.', 429:'Das Anfrage-Limit wurde erreicht.',
  502:'Die KI-Antwort war nicht verfügbar oder nicht ausreichend belegt und wurde verworfen.',
  503:'Der OpenAI-Dienst ist noch nicht aktiviert oder vollständig konfiguriert.', 504:'Der KI-Dienst hat nicht rechtzeitig geantwortet.',
};

/**
 * Calls only the same-origin authenticated gateway, with explicit per-request
 * consent and a Phase 15 evidence pack. Everything that can fail locally is
 * checked before the first network access.
 */
export async function requestCloudAI(message, evidence, consent, fetcher = globalThis.fetch) {
  if (consent !== true) throw new Error('Für die Cloud-Anfrage ist eine ausdrückliche Freigabe erforderlich.');
  if (!cloudAIAvailability()) throw new Error('OpenAI ist vorbereitet, aber Backend-Konfiguration oder Anmeldung fehlen. Es wurde nichts übertragen.');
  if (typeof fetcher !== 'function') throw new Error('Fetch ist nicht verfügbar.');
  if (!evidence || !Array.isArray(evidence.cards)) throw new Error('Für die Cloud-Anfrage fehlt die Datengrundlage. Es wurde nichts übertragen.');
  if (evidence.needsClarification) throw new Error('Die Frage nennt keinen erkennbaren Lebensbereich. Es wurde nichts übertragen.');
  if (!evidence.cards.length) throw new Error('Zu dieser Frage sind keine Einträge dokumentiert. Es wurde nichts übertragen.');
  if (globalThis.navigator?.onLine === false) throw new Error('Keine Internetverbindung. Es wurde nichts übertragen.');
  const token = await globalThis.LifeOSAuth.getAccessToken();
  if (typeof token !== 'string' || token.length < 20) throw new Error('Keine gültige Anmeldung. Es wurde nichts übertragen.');
  const response = await fetcher('/api/ai', {
    method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','Authorization':`Bearer ${token}`},
    body:JSON.stringify({ message:String(message).slice(0,1200), context:{ evidencePack:evidenceToWire(evidence) } }),
    ...(typeof AbortSignal?.timeout === 'function' ? { signal:AbortSignal.timeout(CLOUD_TIMEOUT_MS) } : {}),
  });
  if (!response.ok) throw new Error(CLOUD_ERRORS[response.status] || `KI-Server antwortet mit Status ${response.status}.`);
  const result = await response.json().catch(() => null);
  const allowed = new Set(evidence.cards.map(card => card.ref));
  const texts = value => Array.isArray(value) && value.length > 0 && value.every(entry => typeof entry === 'string');
  const sections = result?.sections;
  const valid = typeof result?.answer === 'string' && texts(sections?.interpretation) && texts(sections?.limits)
    && Array.isArray(sections.facts) && sections.facts.length > 0
    && sections.facts.every(fact => typeof fact?.text === 'string' && Array.isArray(fact.evidence) && fact.evidence.length > 0 && fact.evidence.every(ref => allowed.has(ref)));
  if (!valid) throw new Error('Ungültige Antwort vom KI-Server.');
  return { answer:result.answer.slice(0,6000), sections:{ facts:sections.facts, interpretation:sections.interpretation, limits:sections.limits } };
}

/** One protocol: a figure, rows and a note about what the figure does not say. */
const protocol = (title, big, rows, note) => `<section class="mlx-card st-protocol-card"><h3 class="card-title">${title}</h3>${big ? `<p class="st-big">${escape(big)}</p>` : ''}${rows}<p class="mlx-hint">${escape(note)}</p></section>`;
const protocolRows = (title, rows, empty) => `<h4>${title}</h4>${rows.length ? `<ul class="st-rows">${rows.map(([name, value, detail]) => `<li><span>${escape(name)}${detail ? `<small>${escape(detail)}</small>` : ''}</span><b>${escape(value)}</b></li>`).join('')}</ul>` : `<p class="mlx-hint">${empty}</p>`}`;

/** What is written down, area by area, and how the areas relate. Part of the page "INFINITY AI". */
export function renderProtocols(data, today = todayDefault()) {
  const { training, sleep, nutrition, hydration, habits, associations, dataQuality, period } = buildPersonalAnalysis(data, 28, today), creatine = habits.supplementLog[0]?.markedDays ?? 0;
  const days = (count, coverage) => `${count} von ${period.days} Tagen mit Eintrag (${coverage} %).`;
  return `<div class="st-section"><h2>Protokolle der letzten 28 Tage</h2></div><div class="st-columns">
    ${protocol('Trainingsplan und Protokoll', '', `
      ${protocolRows('Geplante Woche', training.plannedDays.map(item => [item.name, `${item.sets} Sätze`, `${item.exercises} Übungen`]), 'Noch kein Wochenplan hinterlegt.')}
      ${protocolRows('Übungsdetails', training.plannedExerciseDetails.slice(0, 8).map(item => [item.exercise, `${item.sets} Sätze`, [item.day, item.planName, `${item.reps} Wiederholungen`, item.restSeconds ? `${item.restSeconds} s Pause` : '', item.plannedWeight === null ? '' : `${formatNumber(item.plannedWeight)} kg geplant`].filter(Boolean).join(', ')]), 'Noch keine Übungsvorlagen.')}
      ${protocolRows('Tatsächlich erfasste Sätze', training.muscleGroups.slice(0, 6).map(group => [group.name, `${group.sets} Sätze`]), 'Noch keine Übungssätze erfasst.')}
      ${protocolRows('Gewichte', training.exerciseLoads.slice(0, 4).map(item => [item.exercise, `${formatNumber(item.latestWeight)} kg`, `${item.entries} Einträge${item.comparableChange === null ? '' : `, ${item.comparableChange > 0 ? '+' : ''}${formatNumber(item.comparableChange)} kg bei ${item.comparableReps} Wiederholungen`}`]), 'Noch keine vergleichbaren Gewichte erfasst.')}`,
      'Plan, Einträge und Gewichte werden getrennt ausgewertet. Ein fehlender Eintrag gilt nicht als ausgelassene Einheit. Ob das Volumen optimal ist, folgt daraus nicht.')}
    ${protocol('Schlafauswertung', sleep.nights ? formatHours(sleep.averageHours) : 'Keine Einträge', '', `${days(sleep.nights, sleep.coveragePercent)} ${sleep.belowEightHours} Nächte unter 8 Stunden, ${sleep.withinEightToTenHours} Nächte mit 8 bis 10 Stunden. Für Jugendliche gelten regelmäßig 8 bis 10 Stunden als Orientierung.`)}
    ${protocol('Wasserprotokoll', hydration.loggedDays ? `${formatNumber(hydration.averageMlOnLoggedDays)} ml` : 'Keine Einträge', '', `${days(hydration.loggedDays, hydration.coveragePercent)} Der Wert ist der Durchschnitt dieser Tage.${hydration.personalTargetMl ? ` Dein eigener Orientierungswert: ${formatNumber(hydration.personalTargetMl)} ml.` : ''} Er sagt nichts über deinen Bedarf oder nicht eingetragene Getränke.`)}
    ${protocol('Kreatin-Protokoll', `${creatine} ${creatine === 1 ? 'Tag' : 'Tage'} abgehakt`, '', 'Ein Häkchen bestätigt nur den Eintrag in der App, keine tatsächliche Einnahme. Das ist keine Einnahme- oder Dosierungsempfehlung.')}
    ${protocol('Erfasste Lebensmittelgruppen', '', protocolRows('Mahlzeiten mit dieser Gruppe', nutrition.foodGroups.map(group => [group.label, String(group.meals)]), 'Noch keine Gruppen sicher erkannt.'), `Summen aus den Einträgen: ${macroSummary(nutrition.loggedMacroTotals)}. Bei ${nutrition.macroCompleteMeals} von ${nutrition.entries} Mahlzeiten sind alle vier Werte eingetragen. Die Gruppen zeigen, was vorkommt, nicht wie viel, und bewerten keinen Bedarf.`)}
    ${protocol('Zusammenhänge', '', protocolRows('Paare aus gleichen Tagen', associations.map(item => [item.label, item.r === null ? item.reason === 'no-variation' ? 'zu gleichförmig' : 'noch zu wenige Tage' : `r = ${formatNumber(item.r)}`, item.r === null && item.reason !== 'no-variation' ? `noch ${Math.max(0, 10 - item.n)} gemeinsame Tage nötig` : `${item.n} gemeinsame Tage`]), 'Noch keine gemeinsamen Tage.'), 'Zusammenhänge erscheinen erst ab zehn gemeinsamen Tagen. Sie belegen keine Ursache.')}
  </div><section class="mlx-card"><h3 class="card-title">Datenqualität</h3><ul class="st-notes">${[dataQuality.trainingDetail, dataQuality.foodGroupMethod, dataQuality.hydrationDetail, dataQuality.sleepDetail].map(text => `<li>${escape(text)}</li>`).join('')}</ul><p class="mlx-hint">Unvollständige Einträge werden nicht ergänzt oder geschätzt.</p></section>`;
}
const formatNumber = value => Number(value).toLocaleString('de-DE', { maximumFractionDigits:2 });

export const escapeAIHTML = escape;
