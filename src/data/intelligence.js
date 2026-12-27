/**
 * Project Infinity — Personal Intelligence Engine (Phase 4).
 * Deterministic, explainable analysis of locally stored Life OS records.
 * No network calls, no generated measurements, and no mutations of input data.
 */
const ARR = value => Array.isArray(value) ? value : [];
const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const number = value => finite(value) ? Number(value) : null;
const validISO = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const addDays = (iso, amount) => new Date(Date.parse(`${iso}T00:00:00Z`) + amount * 86400000).toISOString().slice(0, 10);
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const safeNonNegative = value => { const n = number(value); return n !== null && n >= 0 ? n : null; };

function sleepHours(row) {
  if (!row) return null;
  const direct = number(row.sleepHours);
  if (direct !== null && direct > 0 && direct <= 24) return direct;
  const minutes = number(row.durationMinutes ?? row.sleepMinutes);
  if (minutes !== null && minutes > 0 && minutes <= 1440) return minutes / 60;
  if (typeof row.bedtime === 'string' && typeof row.wake === 'string') {
    const parse = value => {
      const match = value.match(/^(\d{1,2}):(\d{2})$/);
      if (!match) return null;
      const h = Number(match[1]), m = Number(match[2]);
      return h <= 23 && m <= 59 ? h * 60 + m : null;
    };
    const start = parse(row.bedtime), end = parse(row.wake);
    if (start !== null && end !== null) {
      let duration = end - start;
      if (duration < 0) duration += 1440;
      if (duration > 0 && duration <= 1440) return duration / 60;
    }
  }
  return null;
}

function pearson(pairs) {
  const valid = pairs.filter(pair => Number.isFinite(pair[0]) && Number.isFinite(pair[1]));
  const n = valid.length;
  if (n < 7) return { n, r: null, reason: 'needs-more-paired-days' };
  const xMean = mean(valid.map(pair => pair[0]));
  const yMean = mean(valid.map(pair => pair[1]));
  const covariance = valid.reduce((sum, pair) => sum + (pair[0] - xMean) * (pair[1] - yMean), 0);
  const xSpread = Math.sqrt(valid.reduce((sum, pair) => sum + (pair[0] - xMean) ** 2, 0));
  const ySpread = Math.sqrt(valid.reduce((sum, pair) => sum + (pair[1] - yMean) ** 2, 0));
  if (!xSpread || !ySpread) return { n, r: null, reason: 'no-variation' };
  return { n, r: Math.max(-1, Math.min(1, covariance / (xSpread * ySpread))), reason: null };
}

function averageFor(rows, key) {
  return mean(rows.map(row => row[key]).filter(Number.isFinite));
}
function sumFor(rows, key) {
  const values = rows.map(row => row[key]).filter(Number.isFinite);
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function dayMetrics(data, date, sleepMap) {
  const exercise = ARR(data.exerciseLogs).filter(row => row?.date === date);
  const study = ARR(data.studySessions).filter(row => row?.date === date);
  const workout = ARR(data.workoutSessions).filter(row => row?.date === date);
  const meals = ARR(data.nutritionEntries).filter(row => row?.date === date);
  const huawei = ARR(data.huaweiHealthEntries).filter(row => row?.date === date);
  const checkin = data.daily?.[date]?.wellbeing || null;
  const imported = key => huawei.map(row => number(row?.[key])).filter(value => value !== null && value >= 0);
  const qttr = ARR(data.tableTennis?.ratingHistory).filter(row => row?.date === date).map(row => number(row.rating)).filter(value => value !== null && value > 0);
  const finance = ARR(data.financeEntries).filter(row => row?.date === date);
  const matches = ARR(data.tableTennis?.matches).filter(row => row?.date === date);
  const tasks = ARR(data.tasks).filter(row => row?.date === date);
  const sleep = sleepMap.get(date);
  const readCheckin = key => number(checkin?.[key]);
  const studyValues = study.map(row => safeNonNegative(row.duration)).filter(value => value !== null);
  const setValues = exercise.map(row => safeNonNegative(row.sets)).filter(value => value !== null);
  const amountValues = finance.map(row => number(row.amount)).filter(value => value !== null);
  return {
    date,
    sleep: sleep ?? null,
    study: studyValues.length ? studyValues.reduce((sum, value) => sum + value, 0) : null,
    sets: setValues.length ? setValues.reduce((sum, value) => sum + value, 0) : null,
    workouts: workout.length ? workout.length : null,
    meals: meals.length ? meals.length : null,
    energy: readCheckin('energy'),
    focus: readCheckin('focus'),
    stress: readCheckin('stress'),
    // Before Phase 17 the direction of this scale was not explained.
    soreness: checkin?.scale === 2 ? readCheckin('soreness') : null,
    steps: imported('steps').length ? imported('steps').reduce((sum, value) => sum + value, 0) : null,
    activeMinutes: imported('activeMinutes').length ? imported('activeMinutes').reduce((sum, value) => sum + value, 0) : null,
    restingHeartRate: imported('restingHeartRate').length ? mean(imported('restingHeartRate')) : null,
    qttr: qttr.length ? Math.max(...qttr) : null,
    matches: matches.length ? matches.length : null,
    financeEntries: finance.length ? finance.length : null,
    financeNet: amountValues.length ? amountValues.reduce((sum, value) => sum + value, 0) : null,
    tasks: tasks.length ? tasks.length : null,
  };
}

function periodMetrics(rows) {
  const count = key => rows.filter(row => Number.isFinite(row[key])).length;
  return {
    sleepAvg: { value: averageFor(rows, 'sleep'), unit: 'h', samples: count('sleep'), minSamples: 4, mode: 'average' },
    studyTotal: { value: sumFor(rows, 'study'), unit: 'min', samples: count('study'), minSamples: 2, mode: 'sum' },
    workoutsTotal: { value: sumFor(rows, 'workouts'), unit: 'Einheiten', samples: count('workouts'), minSamples: 2, mode: 'sum' },
    setsTotal: { value: sumFor(rows, 'sets'), unit: 'Sätze', samples: count('sets'), minSamples: 2, mode: 'sum' },
    mealsTotal: { value: sumFor(rows, 'meals'), unit: 'Mahlzeiten', samples: count('meals'), minSamples: 1, mode: 'sum' },
    energyAvg: { value: averageFor(rows, 'energy'), unit: '/5', samples: count('energy'), minSamples: 4, mode: 'average' },
    focusAvg: { value: averageFor(rows, 'focus'), unit: '/5', samples: count('focus'), minSamples: 4, mode: 'average' },
    activeMinutesTotal: { value: sumFor(rows, 'activeMinutes'), unit: 'min', samples: count('activeMinutes'), minSamples: 1, mode: 'sum' },
    stepsTotal: { value: sumFor(rows, 'steps'), unit: 'Schritte', samples: count('steps'), minSamples: 1, mode: 'sum' },
    qttrLatest: { value: [...rows].reverse().find(row => Number.isFinite(row.qttr))?.qttr ?? null, unit: 'Punkte', samples: count('qttr'), minSamples: 1, mode: 'latest' },
    matchesTotal: { value: sumFor(rows, 'matches'), unit: 'Matches', samples: count('matches'), minSamples: 1, mode: 'sum' },
  };
}

function comparePeriods(current, previous) {
  const labels = {
    sleepAvg: ['Schlafdauer', 'Die durchschnittlich dokumentierte Schlafdauer je erfasster Nacht.'],
    studyTotal: ['Lernzeit', 'Summe der gespeicherten Lernminuten.'],
    workoutsTotal: ['Trainingseinheiten', 'Anzahl der dokumentierten Trainingseinheiten.'],
    setsTotal: ['Arbeitssätze', 'Summe der erfassten Übungssätze.'],
    mealsTotal: ['Mahlzeiten', 'Anzahl gespeicherter Mahlzeiteneinträge.'],
    energyAvg: ['Energie-Check-in', 'Mittelwert deiner eigenen Energieeinschätzung.'],
    focusAvg: ['Fokus-Check-in', 'Mittelwert deiner eigenen Fokuseinschätzung.'],
    activeMinutesTotal: ['Aktivminuten', 'Summe importierter Aktivminuten.'],
    stepsTotal: ['Schritte', 'Summe importierter Schritte.'],
    qttrLatest: ['QTTR', 'Letzter dokumentierter QTTR-Wert im Zeitraum.'],
    matchesTotal: ['Tischtennis-Matches', 'Anzahl der dokumentierten Tischtennismatches.'],
  };
  return Object.entries(current).map(([key, now]) => {
    const before = previous[key];
    const comparable = now.value !== null && before.value !== null && now.samples >= now.minSamples && before.samples >= before.minSamples;
    const delta = comparable ? now.value - before.value : null;
    const percent = comparable && before.value !== 0 && now.mode !== 'latest' ? delta / Math.abs(before.value) * 100 : null;
    const unchanged = comparable && Math.abs(delta) < (now.mode === 'average' ? .05 : 1);
    return {
      key, label: labels[key][0], description: labels[key][1], unit: now.unit,
      current: now.value, previous: before.value, currentSamples: now.samples, previousSamples: before.samples,
      delta, percent, comparable, unchanged, mode: now.mode,
    };
  });
}

function trendFor(rows, key) {
  const values = rows.map((row, index) => Number.isFinite(row[key]) ? { x: index, y: row[key] } : null).filter(Boolean);
  if (values.length < 5) return { slopePerWeek: null, samples: values.length, direction: 'insufficient' };
  const mx = mean(values.map(value => value.x)), my = mean(values.map(value => value.y));
  const denominator = values.reduce((sum, value) => sum + (value.x - mx) ** 2, 0);
  if (!denominator) return { slopePerWeek: null, samples: values.length, direction: 'no-variation' };
  const slope = values.reduce((sum, value) => sum + (value.x - mx) * (value.y - my), 0) / denominator;
  const slopePerWeek = slope * 7;
  const scale = Math.max(.001, Math.abs(my) * .03);
  return { slopePerWeek, samples: values.length, direction: Math.abs(slopePerWeek) < scale ? 'stable' : slopePerWeek > 0 ? 'rising' : 'falling' };
}

function makeBuckets(rows, period) {
  const size = period >= 90 ? 7 : 1;
  const averages = ['sleep','energy','focus','stress','soreness','restingHeartRate','qttr'];
  const sums = ['study','sets','workouts','meals','steps','activeMinutes','matches'];
  const buckets = [];
  for (let index = 0; index < rows.length; index += size) {
    const group = rows.slice(index, index + size);
    const first = group[0], last = group[group.length - 1];
    const bucket = { label: first.date.slice(8,10) + '.' + first.date.slice(5,7), range: first.date === last.date ? first.date : `${first.date}–${last.date}` };
    averages.forEach(key => { const values = group.map(row => row[key]).filter(Number.isFinite); bucket[key] = mean(values); bucket[`${key}Samples`] = values.length; });
    sums.forEach(key => { const values = group.map(row => row[key]).filter(Number.isFinite); bucket[key] = values.length ? values.reduce((sum,value)=>sum+value,0) : null; bucket[`${key}Samples`] = values.length; });
    buckets.push(bucket);
  }
  return buckets;
}

export function analyzePersonalData(data = {}, options = {}) {
  const today = validISO(options.today) ? options.today : new Date().toISOString().slice(0,10);
  const period = [7,28,90,365].includes(Number(options.period)) ? Number(options.period) : 28;
  const start = addDays(today, -(period - 1));
  const previousStart = addDays(start, -period);
  const previousEnd = addDays(start, -1);
  const sleepMap = new Map();
  ARR(data.huaweiHealthEntries).forEach(row => { if (validISO(row?.date)) { const value = sleepHours(row); if (value !== null && !sleepMap.has(row.date)) sleepMap.set(row.date, value); } });
  ARR(data.sleepEntries).forEach(row => { if (validISO(row?.date)) { const value = sleepHours(row); if (value !== null) sleepMap.set(row.date, value); } });
  const currentDates = Array.from({length:period}, (_,index)=>addDays(start,index));
  const previousDates = Array.from({length:period}, (_,index)=>addDays(previousStart,index));
  const currentRows = currentDates.map(date => dayMetrics(data,date,sleepMap));
  const previousRows = previousDates.map(date => dayMetrics(data,date,sleepMap));
  const currentMetrics = periodMetrics(currentRows);
  const previousMetrics = periodMetrics(previousRows);
  const comparisons = comparePeriods(currentMetrics, previousMetrics);
  const observedDays = currentRows.filter(row => Object.keys(row).some(key => key !== 'date' && Number.isFinite(row[key]))).length;
  const dateCollections = [data.sleepEntries,data.huaweiHealthEntries,data.workoutSessions,data.exerciseLogs,data.studySessions,data.nutritionEntries,data.financeEntries,data.journal,data.grades,data.assessments,data.tableTennis?.matches,data.tableTennis?.ratingHistory];
  const totalEvents = dateCollections.reduce((sum,rows)=>sum+ARR(rows).filter(row=>validISO(row?.date)&&row.date>=start&&row.date<=today).length,0);
  const domainDefinitions = [
    ['recovery','Schlaf & Recovery',['sleep']],
    ['performance','Training',['workouts','sets']],
    ['learning','Lernen',['study','focus']],
    ['nutrition','Ernährung',['meals']],
    ['wellbeing','Check-ins',['energy','stress','soreness']],
    ['mobility','Huawei-Aktivität',['steps','activeMinutes','restingHeartRate']],
    ['table-tennis','Tischtennis',['qttr','matches']],
    ['finance','Finanzen',['financeEntries']],
  ];
  const coverage = domainDefinitions.map(([id,label,keys]) => {
    const count = currentRows.filter(row => keys.some(key => Number.isFinite(row[key]))).length;
    return { id,label,count,percent:Math.round(count/period*100),keys };
  });
  const pairDefinitions = [
    ['sleep-energy','Schlafdauer ↔ Energie','Gegenüberstellung der dokumentierten Schlafdauer und deines Energie-Check-ins am selben Datum.','sleep','energy'],
    ['sleep-focus','Schlafdauer ↔ Fokus','Schlafdauer und deine Fokuseinschätzung am selben Datum.','sleep','focus'],
    ['sleep-study','Schlafdauer ↔ Lernzeit','Schlafdauer und gespeicherte Lernminuten am selben Datum.','sleep','study'],
    ['sets-soreness','Arbeitssätze ↔ Muskelkater','Erfasste Arbeitssätze und dein Muskelkater-Check-in am selben Datum.','sets','soreness'],
    ['study-focus','Lernzeit ↔ Fokus','Lernminuten und deine Fokuseinschätzung am selben Datum.','study','focus'],
    ['steps-energy','Schritte ↔ Energie','Importierte Schritte und dein Energie-Check-in am selben Datum.','steps','energy'],
  ];
  const correlations = pairDefinitions.map(([id,label,description,x,y]) => {
    const pairs = currentRows.filter(row=>Number.isFinite(row[x])&&Number.isFinite(row[y])).map(row=>[row[x],row[y]]);
    return {id,label,description,x,y,...pearson(pairs)};
  });
  const trends = {
    sleep:trendFor(currentRows,'sleep'), study:trendFor(currentRows,'study'), sets:trendFor(currentRows,'sets'), matches:trendFor(currentRows,'matches'),
    energy:trendFor(currentRows,'energy'), focus:trendFor(currentRows,'focus'), activeMinutes:trendFor(currentRows,'activeMinutes'),
  };
  const comparableChanges = comparisons.filter(item=>item.comparable && !item.unchanged);
  const signals = [];
  const thresholds = {
    sleepAvg: { minAbs:.5, minPercent:8, title:'Schlafdauer hat sich verändert' },
    energyAvg: { minAbs:.5, minPercent:12, title:'Energie-Check-in hat sich verändert' },
    focusAvg: { minAbs:.5, minPercent:12, title:'Fokus-Check-in hat sich verändert' },
    studyTotal: { minAbs:45, minPercent:20, title:'Dokumentierte Lernzeit hat sich verändert' },
    workoutsTotal: { minAbs:1, minPercent:25, title:'Dokumentierte Trainingseinheiten haben sich verändert' },
    setsTotal: { minAbs:4, minPercent:25, title:'Dokumentierte Arbeitssätze haben sich verändert' },
  };
  for (const item of comparisons) {
    const threshold = thresholds[item.key];
    if (!threshold || !item.comparable) continue;
    if (Math.abs(item.delta) >= threshold.minAbs && (item.percent === null || Math.abs(item.percent) >= threshold.minPercent)) {
      signals.push({type:'period-change',key:item.key,title:threshold.title,direction:item.delta>0?'higher':'lower',current:item.current,previous:item.previous,delta:item.delta,percent:item.percent,unit:item.unit,currentSamples:item.currentSamples,previousSamples:item.previousSamples});
    }
  }
  correlations.filter(item=>item.r!==null&&Math.abs(item.r)>=.45).forEach(item=>signals.push({type:'co-movement',key:item.id,title:`Mögliches Muster: ${item.label}`,direction:item.r>0?'positive':'negative',r:item.r,n:item.n}));
  const invalidDateCount = dateCollections.reduce((sum,rows)=>sum+ARR(rows).filter(row=>!validISO(row?.date)).length,0);
  const dataQuality = {
    periodDays:period, observedDays, totalEvents,
    coveragePercent:Math.round(observedDays/period*100),
    invalidDateCount,
    notes:[
      'Es werden nur gespeicherte Datensätze ausgewertet.',
      'Fehlende Werte bleiben fehlend und werden nicht als Null interpretiert.',
      'Einträge mit ungültigem oder fehlendem Datum können nicht in Zeitvergleiche eingehen.',
      'Korrelationen beschreiben gemeinsames Auftreten und belegen keine Ursache.',
    ],
  };
  return {
    schemaVersion:1, generatedAt:new Date().toISOString(), today, period, start, end:today, previousStart, previousEnd,
    currentRows, previousRows, buckets:makeBuckets(currentRows,period), currentMetrics, previousMetrics,
    comparisons, correlations, trends, coverage, signals, totalEvents, observedDays, dataQuality,
    summary: observedDays===0 ? 'Noch keine auswertbaren Einträge im gewählten Zeitraum.' : `${observedDays} von ${period} Tagen enthalten mindestens einen dokumentierten Mess- oder Aktivitätswert.`,
  };
}
