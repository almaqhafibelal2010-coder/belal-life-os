/**
 * Project Infinity — Digital Twin domain model (Phase 3).
 * Pure, read-only projection of existing Life OS records into a common event
 * vocabulary. It never mutates the legacy data object or invents measurements.
 */
const ARR = (value) => Array.isArray(value) ? value : [];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const num = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const validDate = (value) => typeof value === 'string' && DATE_RE.test(value);
const daysBetween = (start, end) => {
  const a = Date.parse(`${start}T00:00:00Z`), b = Date.parse(`${end}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b-a)/86400000)) : 0;
};
const makeRecord = (domain, type, row, title, value = null, unit = '', source = 'Life OS') => {
  const date = row?.date;
  if (!validDate(date)) return null;
  return {
    id: String(row.id || `${domain}:${type}:${date}:${title}`), domain, type, date,
    timestamp: Date.parse(`${date}T12:00:00Z`), title: String(title || type),
    value: num(value), unit, source: String(row.source || source),
    evidence: 'recorded',
  };
};

export function buildDigitalTwin(data = {}, options = {}) {
  const today = validDate(options.today) ? options.today : new Date().toISOString().slice(0,10);
  const period = [30, 90, 365, 0].includes(Number(options.period)) ? Number(options.period) : 90;
  const start = period ? new Date(Date.parse(`${today}T00:00:00Z`) - (period - 1) * 86400000).toISOString().slice(0,10) : '0000-01-01';
  const records = [];
  const add = (record) => { if (record && record.date >= start && record.date <= today) records.push(record); };
  const sleepHours = (row) => {
    const direct = num(row.sleepHours);
    if (direct !== null && direct > 0 && direct <= 24) return direct;
    const minutes = num(row.durationMinutes ?? row.sleepMinutes);
    if (minutes !== null && minutes > 0 && minutes <= 1440) return minutes / 60;
    if (row.bedtime && row.wake && /^\d{1,2}:\d{2}$/.test(row.bedtime) && /^\d{1,2}:\d{2}$/.test(row.wake)) {
      const [bh,bm] = row.bedtime.split(':').map(Number), [wh,wm] = row.wake.split(':').map(Number);
      let mins = (wh*60+wm) - (bh*60+bm); if (mins < 0) mins += 1440;
      return mins > 0 ? mins/60 : null;
    }
    return null;
  };

  ARR(data.sleepEntries).forEach(row => add(makeRecord('recovery','sleep',row,'Schlafdauer',sleepHours(row),'h')));
  ARR(data.huaweiHealthEntries).forEach(row => {
    add(makeRecord('recovery','huawei-sleep',row,'Huawei-Schlafdauer',row.sleepHours,'h'));
    add(makeRecord('recovery','steps',row,'Schritte',row.steps,'Schritte'));
    add(makeRecord('recovery','resting-heart-rate',row,'Ruhepuls',row.restingHeartRate,'bpm'));
    add(makeRecord('recovery','active-minutes',row,'Aktivminuten',row.activeMinutes,'min'));
  });
  ARR(data.workoutSessions).forEach(row => add(makeRecord('performance','workout',row,row.title || row.type || 'Training',1,'Einheit')));
  ARR(data.exerciseLogs).forEach(row => add(makeRecord('performance','exercise',row,row.exercise || 'Übung',row.sets,'Sätze')));
  ARR(data.studySessions).forEach(row => add(makeRecord('learning','study',row,row.subjectName || row.subject || row.title || 'Lerneinheit',row.duration,'min')));
  ARR(data.assessments).forEach(row => add(makeRecord('learning','assessment',row,row.title || row.subjectName || row.subject || 'Prüfung',row.grade,'Note')));
  ARR(data.grades).forEach(row => add(makeRecord('learning','grade',row,row.subjectName || row.subject || row.title || 'Note',row.grade,'Note')));
  ARR(data.nutritionEntries).forEach(row => add(makeRecord('nutrition','meal',row,row.meal || row.foods || 'Mahlzeit',row.kcal,'kcal')));
  ARR(data.financeEntries).forEach(row => add(makeRecord('finance','transaction',row,row.title || row.category || 'Buchung',row.amount,'EUR')));
  ARR(data.tableTennis?.matches).forEach(row => add(makeRecord('table-tennis','match',row,`Match · ${row.result || 'erfasst'}`,1,'Match')));
  ARR(data.tableTennis?.ratingHistory).forEach(row => add(makeRecord('table-tennis','rating',row,'QTTR',row.rating,'Punkte')));
  ARR(data.journal).forEach(row => add(makeRecord('reflection','journal',row,row.title || 'Journal-Eintrag',null,'')));
  ARR(data.dailySummaries).forEach(row => add(makeRecord('daily-life','daily-summary',row,'Tagesabschluss',row.tasksDone,'Aufgaben')));
  ARR(data.tasks).forEach(row => add(makeRecord('daily-life','task',row,row.title || 'Aufgabe',row.done ? 1 : 0,'erledigt')));
  Object.entries(data.habitChecks || {}).forEach(([date, ids]) => {
    if (!validDate(date) || !Array.isArray(ids)) return;
    ids.forEach(id => add(makeRecord('daily-life','habit-check',{date,id},`Routine: ${id}`,1,'Check-in')));
  });

  records.sort((a,b) => b.timestamp-a.timestamp || a.domain.localeCompare(b.domain));
  const domainMeta = [
    ['recovery','Schlaf & Recovery','Schlafprotokolle und Huawei-Messwerte','sleep'],
    ['performance','Training & Performance','Einheiten und protokollierte Arbeitssätze','fitness'],
    ['learning','Schule & Lernen','Lernzeiten, Prüfungen und Noten','academics'],
    ['nutrition','Ernährung','Gespeicherte Mahlzeiten und Nährwerte','nutrition'],
    ['finance','Finanzen','Erfasste Einnahmen und Ausgaben','finance'],
    ['table-tennis','Tischtennis','Matches und QTTR-Verlauf','tennis'],
    ['reflection','Reflexion','Journal-Einträge','journal'],
    ['daily-life','Alltag & Routinen','Aufgaben, Check-ins und Tagesabschlüsse','today'],
  ];
  const domains = domainMeta.map(([id,label,description,page]) => {
    const rows = records.filter(record => record.domain === id);
    const dates = [...new Set(rows.map(record => record.date))];
    return { id,label,description,page,count:rows.length,activeDays:dates.length,lastDate:dates[0] || null,records:rows };
  });
  const links = [
    {from:'recovery',to:'performance',label:'Schlaf ↔ Training',reason:'Gemeinsame Zeitachse; mögliche zeitliche Zusammenhänge prüfen.'},
    {from:'performance',to:'nutrition',label:'Training ↔ Ernährung',reason:'Trainings- und Mahlzeiteneinträge am selben Tag vergleichen.'},
    {from:'recovery',to:'learning',label:'Schlaf ↔ Lernen',reason:'Schlafdaten und protokollierte Lernzeit gegenüberstellen.'},
    {from:'learning',to:'daily-life',label:'Lernen ↔ Alltag',reason:'Lernblöcke, Aufgaben und Termine in einen Tageskontext setzen.'},
    {from:'table-tennis',to:'performance',label:'Tischtennis ↔ Training',reason:'Matchhistorie und Krafttraining als getrennte Leistungsquellen betrachten.'},
    {from:'finance',to:'daily-life',label:'Finanzen ↔ Alltag',reason:'Buchungen mit Zeiträumen und persönlichen Projekten verbinden.'},
  ];
  const observedDays = [...new Set(records.map(record => record.date))].length;
  const coverage = domains.map(({id,label,activeDays,count}) => ({id,label,activeDays,count,ratio:period ? Math.round(activeDays/period*100) : null}));
  return {
    schemaVersion: 1, generatedAt: new Date().toISOString(), period, start, end: today,
    totalRecords: records.length, observedDays, domains, links, coverage,
    timeline: records.slice(0,40),
    quality: {kind:'recorded-data-only',missingValues:'not inferred',causality:'not established',storage:'local-first'},
  };
}
