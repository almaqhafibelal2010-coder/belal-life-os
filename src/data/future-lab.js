/**
 * Project Infinity — Future Lab simulation engine (Phase 5).
 * Deterministic scenario models. Projections are arithmetic scenarios, not predictions.
 */
const arr = value => Array.isArray(value) ? value : [];
const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const n = (value, fallback = 0) => finite(value) ? Number(value) : fallback;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value, digits = 1) => Number(Number(value).toFixed(digits));
const de = value => Number(value).toLocaleString('de-DE', {maximumFractionDigits:2});

export function getFutureLabBaselines(data = {}, today = new Date().toISOString().slice(0,10)) {
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - 27 * 86400000).toISOString().slice(0,10);
  const study = arr(data.studySessions).filter(x => x?.date >= cutoff && x?.date <= today)
    .map(x => n(x.duration, NaN)).filter(x => Number.isFinite(x) && x >= 0);
  const finances = arr(data.financeEntries).filter(x => x?.date >= cutoff && x?.date <= today);
  const expenses = finances.filter(x => ['expense','ausgabe'].some(tag => String(x.type || x.kind || '').toLowerCase().includes(tag)) || Number(x.amount) < 0)
    .reduce((sum, x) => sum + Math.abs(n(x.amount)), 0);
  const incomes = finances.filter(x => ['income','einnahme'].some(tag => String(x.type || x.kind || '').toLowerCase().includes(tag)) || (Number(x.amount) > 0 && !['expense','ausgabe'].some(tag => String(x.type || x.kind || '').toLowerCase().includes(tag))))
    .reduce((sum, x) => sum + Math.max(0, n(x.amount)), 0);
  const workoutDays = new Set(arr(data.workoutSessions).filter(x => x?.date >= cutoff && x?.date <= today).map(x => x.date)).size;
  const exerciseSets = arr(data.exerciseLogs).filter(x => x?.date >= cutoff && x?.date <= today)
    .reduce((sum, x) => sum + Math.max(0, n(x.sets)), 0);
  return {
    studyHoursPerWeek: round(study.reduce((a,b)=>a+b,0) / 60 / 4, 2),
    studySamples: study.length,
    financeIncome28d: round(incomes, 2),
    financeExpense28d: round(expenses, 2),
    financeSamples: finances.length,
    workoutDays28d: workoutDays,
    exerciseSets28d: exerciseSets,
    trainingSessionsPerWeek: round(workoutDays / 4, 1),
  };
}

function simulateStudy(input, baseline, weeks) {
  const target = clamp(n(input.studyHours, 5), 0, 40);
  const adherence = clamp(n(input.adherence, 80), 0, 100) / 100;
  const weekly = target * adherence;
  const points = Array.from({length: weeks + 1}, (_, i) => ({week:i, hours:round(weekly*i,1)}));
  return {
    model:'study', title:'Lernentwicklung', unit:'h', horizon:weeks,
    headline:`${de(round(weekly*weeks,1))} h`,
    description:`Bei ${de(target)} geplanten Stunden pro Woche und ${Math.round(adherence*100)} % Umsetzung ergeben sich rechnerisch ${de(round(weekly*weeks,1))} Stunden in ${weeks} Wochen.`,
    baseline:baseline.studySamples ? `${de(baseline.studyHoursPerWeek)} h/Woche dokumentierter Ausgangswert` : 'Noch keine ausreichenden Lernzeitdaten als Ausgangswert',
    assumptions:[`Geplante Lernzeit: ${de(target)} h/Woche`,`Umsetzung: ${Math.round(adherence*100)} %`,`Keine automatische Notenprognose; Lernstunden sind kein Notenersatz.`],
    points, totals:{plannedHours:round(weekly*weeks,1), targetHours:round(target*weeks,1), adherence:Math.round(adherence*100)}
  };
}

function simulateSavings(input, baseline, weeks) {
  const start = clamp(n(input.startBalance,0),0,10000000);
  const monthly = clamp(n(input.monthlySaving,50),0,100000);
  const months = Math.max(1, Math.ceil(weeks/4.345));
  const points = Array.from({length:months+1},(_,i)=>({week:Math.min(weeks,Math.round(i*4.345)),balance:round(start+monthly*i,2)}));
  return {
    model:'savings',title:'Sparverlauf',unit:'€',horizon:weeks,
    headline:`${(start+monthly*months).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}`,
    description:`Ohne Zinsen, Rendite oder Inflation: Startbetrag plus ${monthly.toLocaleString('de-DE')} € pro Monat über rund ${months} Monate.`,
    baseline:baseline.financeSamples ? `Im 28-Tage-Datenfenster erfasst: ${baseline.financeIncome28d.toLocaleString('de-DE')} € Einnahmen und ${baseline.financeExpense28d.toLocaleString('de-DE')} € Ausgaben.` : 'Keine Finanzhistorie im betrachteten Datenfenster.',
    assumptions:[`Startbetrag: ${start.toLocaleString('de-DE')} €`,`Monatlicher Sparbetrag: ${monthly.toLocaleString('de-DE')} €`,`Keine Zinsen, Wertentwicklung, Gebühren oder Inflation eingerechnet.`],
    points,totals:{startBalance:start,monthlySaving:monthly,months,finalBalance:round(start+monthly*months,2),added:round(monthly*months,2)}
  };
}

function simulateTime(input, weeks) {
  const available = clamp(n(input.availableHours,15),0,112);
  const study = clamp(n(input.timeStudy,5),0,available);
  const training = clamp(n(input.timeTraining,4),0,available);
  const other = clamp(n(input.timeOther,3),0,available);
  const allocated = study+training+other;
  const remainder = available-allocated;
  const weekly = {study,training,other,unallocated:remainder};
  return {
    model:'time',title:'Zeitbudget',unit:'h/Woche',horizon:weeks,
    headline:`${de(round(allocated,1))} / ${de(round(available,1))} h`,
    description: allocated<=available
      ? `Die geplanten Blöcke belegen ${de(round(allocated,1))} von ${de(round(available,1))} verfügbaren Stunden. ${de(round(remainder,1))} Stunden bleiben unverplant.`
      : `Die Planung überschreitet das angegebene Zeitbudget um ${de(round(-remainder,1))} Stunden pro Woche.`,
    baseline:'Manuelle Szenarioannahmen; keine automatische Kalenderverfügbarkeit.',
    assumptions:[`Verfügbares Zeitbudget: ${de(available)} h/Woche`,`Lernen: ${de(study)} h · Training: ${de(training)} h · Sonstiges: ${de(other)} h`,`Nicht verplant: ${de(round(remainder,1))} h/Woche`,`Zeitblöcke sind Planungswerte, keine Empfehlung zur Belastung.`],
    points:Array.from({length:weeks+1},(_,i)=>({week:i,study:round(study*i,1),training:round(training*i,1),other:round(other*i,1)})),
    totals:{available,allocated:round(allocated,1),remainder:round(remainder,1),overbooked:remainder<0,weekly}
  };
}

function simulateTraining(input, baseline, weeks) {
  const sessions = clamp(n(input.sessions,4),0,14);
  const sets = clamp(n(input.sets,8),0,30);
  const progression = clamp(n(input.progression,0),-10,10);
  const weekly = sessions*sets;
  const points = Array.from({length:weeks+1},(_,i)=>({week:i,sets:round(weekly*Math.pow(1+progression/100,i),1)}));
  const final = points.at(-1)?.sets || 0;
  return {
    model:'training',title:'Trainingsumfang',unit:'Arbeitssätze/Woche',horizon:weeks,
    headline:`${de(round(final,1))} Sätze/Woche`,
    description:`Rechnerisches Volumenmodell aus ${sessions} Einheiten und ${sets} Sätzen pro Einheit. Die optionale Veränderung wird Woche für Woche fortgeschrieben.`,
    baseline:baseline.exerciseSets28d ? `${baseline.exerciseSets28d} protokollierte Sätze in den letzten 28 Tagen; ${baseline.workoutDays28d} Trainingstage.` : 'Noch keine ausreichende Trainingshistorie als Ausgangswert.',
    assumptions:[`${sessions} Einheiten pro Woche`,`Ausgangswert: ${de(weekly)} Arbeitssätze/Woche`,`Wöchentliche Änderung: ${de(progression)} %`,`Keine Aussage über Muskelaufbau, Regeneration oder gesundheitliche Eignung.`],
    points,totals:{sessions,setsPerSession:sets,startingWeeklySets:weekly,finalWeeklySets:round(final,1),progression}
  };
}

export function simulateScenario(data = {}, input = {}) {
  const today = input.today || new Date().toISOString().slice(0,10);
  const weeks = clamp(Math.round(n(input.weeks,12)),4,52);
  const baseline = getFutureLabBaselines(data,today);
  const model = ['study','savings','time','training'].includes(input.model) ? input.model : 'study';
  const result = model==='study' ? simulateStudy(input,baseline,weeks)
    : model==='savings' ? simulateSavings(input,baseline,weeks)
    : model==='time' ? simulateTime(input,weeks)
    : simulateTraining(input,baseline,weeks);
  return {...result,generatedAt:new Date().toISOString(),kind:'scenario-not-prediction',confidence:'not-calculated',dataBaseline:baseline};
}

export function compareScenarios(scenarios = []) {
  return arr(scenarios).slice(-3).map(item => ({
    id:item.id,name:item.name,model:item.result?.title || item.model,
    headline:item.result?.headline || '—',description:item.result?.description || ''
  }));
}
