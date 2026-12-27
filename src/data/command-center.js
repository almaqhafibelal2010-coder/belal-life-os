/**
 * Phase 8 — Command Center intelligence.
 * Deterministic, local-only summaries from recorded Life OS data.
 * No inferred measurements, forecasts, or external data transfer.
 */
const DAY_MS = 86400000;
const iso = d => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0,10);
const dateObj = s => new Date(`${s}T12:00:00`);
const safeNum = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const arr = v => Array.isArray(v) ? v : [];

export function buildCommandCenter(data, today = iso(new Date())) {
  const tasks = arr(data?.tasks);
  const goals = arr(data?.goals);
  const study = arr(data?.studySessions);
  const workouts = arr(data?.workoutSessions);
  const todayTasks = tasks.filter(t => t?.date === today);
  const openToday = todayTasks.filter(t => !t.done);
  const overdue = tasks.filter(t => t?.date && t.date < today && !t.done);
  const completedToday = todayTasks.filter(t => t.done).length;
  const start = iso(new Date(dateObj(today).getTime() - 6 * DAY_MS));
  const weekStudy = study.filter(s => s?.date >= start && s?.date <= today);
  const weekWorkouts = workouts.filter(s => s?.date >= start && s?.date <= today);
  const studyMinutes = weekStudy.reduce((n,s) => n + Math.max(0,safeNum(s.duration)), 0);
  const goalRows = goals.map(g => ({...g, progress: Math.max(0,Math.min(100,safeNum(g.progress)))}));
  const nextGoal = goalRows.filter(g => g.title).sort((a,b) => a.progress-b.progress)[0] || null;
  const assessment = arr(data?.assessments).filter(a => a?.date && a.date >= today).sort((a,b)=>a.date.localeCompare(b.date))[0] || null;
  const domains = [
    ['Lernen', study.filter(s=>s?.date>=start&&s?.date<=today).length],
    ['Training', weekWorkouts.length],
    ['Aufgaben', tasks.filter(t=>t?.date>=start&&t?.date<=today).length],
    ['Ziele', goalRows.length],
    ['Journal', arr(data?.journal).filter(j=>j?.date>=start&&j?.date<=today).length],
    ['Schlaf', arr(data?.sleepEntries).filter(s=>s?.date>=start&&s?.date<=today).length],
  ];
  let recommendation;
  if (overdue.length) recommendation = {title:`${overdue.length} überfällige ${overdue.length===1?'Aufgabe':'Aufgaben'} klären`, detail:'Prüfe, ob sie noch relevant sind. Verschiebe oder erledige sie bewusst.', kind:'review'};
  else if (openToday.length) recommendation = {title:openToday[0].title || 'Offene Aufgabe', detail:'Beginne mit einer konkreten Aufgabe aus deiner heutigen Liste.', kind:'task', taskId:openToday[0].id};
  else if (assessment) recommendation = {title:`Nächster Leistungsnachweis: ${assessment.subjectName || assessment.subject || assessment.title || 'Termin'}`, detail:`Eingetragen für ${assessment.date}. Prüfe, ob ein Lernschritt im Kalender steht.`, kind:'assessment'};
  else if (nextGoal) recommendation = {title:`Nächster Schritt für: ${nextGoal.title}`, detail:`Ziel-Fortschritt ist mit ${nextGoal.progress}% dokumentiert. Lege einen kleinen konkreten Schritt fest.`, kind:'goal'};
  else recommendation = {title:'Lege einen klaren nächsten Schritt fest', detail:'Erfasse eine Aufgabe oder ein Ziel. Das System erfindet keine Prioritäten ohne Datengrundlage.', kind:'capture'};
  const completionRate = todayTasks.length ? Math.round(completedToday / todayTasks.length * 100) : null;
  return {
    today, start, todayTasks:todayTasks.length, openToday:openToday.length, overdue:overdue.length,
    completedToday, completionRate, studyMinutes, studyEntries:weekStudy.length,
    workoutCount:weekWorkouts.length, goals:goalRows.length, nextGoal, assessment,
    domains, recommendation,
  };
}
