/**
 * Project Infinity Phase 17 — routines and supplement check-ins.
 *
 * Uses the existing routines (`habits`, `habitChecks`) and the older supplement
 * check-ins (`supplementChecks`). New are weekdays, notes and the choice "left
 * out on purpose" (`routineLog`). A day without a check-in is reported as "no
 * entry", never as forgotten. Nothing here suggests taking anything.
 *
 * No DOM access, no storage access, no network requests. setRoutineState and
 * setRoutineNote change the data object they are given; the rest is pure.
 */
import { clockMinutes, datesFrom, inWindow, isRecord, list, round, shift, validDate, weekdayOf, weeksOf, windowFor } from './health-core.js';

export const ROUTINE_STATES = Object.freeze({ done:'abgehakt', skipped:'bewusst ausgelassen', none:'kein Eintrag', open:'heute noch offen', off:'nicht vorgesehen' });
const EARLIER_SUPPLEMENTS = { vitaminD:'Vitamin D', creatine:'Kreatin' };
const SUPPLEMENT_NAME = /kreatin|creatin|vitamin|supplement|magnesium|omega|eisen|zink|kalzium|calcium|proteinpulver|nahrungserg/i;
const PREFIX = 'supplement:';

/** Routines of the user plus older supplement check-ins that have entries. */
export function listRoutines(data = {}) {
  const own = list(data.habits).filter(row => isRecord(row) && row.id && String(row.name ?? '').trim()).map(row => ({
    id:String(row.id), name:String(row.name).trim(), detail:String(row.detail ?? ''), kind:row.kind === 'supplement' || (!row.kind && SUPPLEMENT_NAME.test(row.name)) ? 'supplement' : 'routine',
    days:list(row.days).map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6), createdAt:row.createdAt ?? null, remindAt:clockMinutes(row.remindAt) === null ? '' : row.remindAt, earlier:false,
  }));
  const earlier = Object.entries(EARLIER_SUPPLEMENTS).filter(([key]) => Object.values(isRecord(data.supplementChecks) ? data.supplementChecks : {}).some(day => day?.[key] === true))
    .map(([key, name]) => ({ id:PREFIX + key, name, detail:'Check-ins aus früheren Versionen', kind:'supplement', days:[], createdAt:null, remindAt:'', earlier:true }));
  return [...own, ...earlier];
}

const isDone = (data, id, date) => id.startsWith(PREFIX) ? data.supplementChecks?.[date]?.[id.slice(PREFIX.length)] === true : list(data.habitChecks?.[date]).includes(id);
const logOf = (data, id, date) => { const day = isRecord(data.routineLog) ? data.routineLog[date] : null; return isRecord(day) && Object.hasOwn(day, id) && isRecord(day[id]) ? day[id] : {}; };

/** First day on which a check-in could be expected; unknown if never used. */
function startOf(data, routine, today) {
  const source = routine.id.startsWith(PREFIX) ? data.supplementChecks : data.habitChecks;
  const first = Object.keys(isRecord(source) ? source : {}).filter(date => validDate(date, today) && isDone(data, routine.id, date)).sort()[0] ?? null;
  const created = validDate(routine.createdAt, today) ? routine.createdAt : null;
  return created && first ? (created < first ? created : first) : created ?? first;
}

export function stateOn(data, routine, date, today) {
  if (isDone(data, routine.id, date)) return 'done';
  if (logOf(data, routine.id, date).skipped === true) return 'skipped';
  if (routine.days.length && !routine.days.includes(weekdayOf(date))) return 'off';
  return date === today ? 'open' : 'none';
}

/** state: 'done', 'skipped' or 'none'. Returns false for unknown input. */
export function setRoutineState(data, id, date, state, today) {
  if (!validDate(date, today) || !['done', 'skipped', 'none'].includes(state) || !listRoutines(data).some(row => row.id === id)) return false;
  if (id.startsWith(PREFIX)) {
    const day = { ...(isRecord(data.supplementChecks?.[date]) ? data.supplementChecks[date] : {}) }, key = id.slice(PREFIX.length);
    if (state === 'done') day[key] = true; else delete day[key];
    data.supplementChecks = { ...(isRecord(data.supplementChecks) ? data.supplementChecks : {}), [date]:day };
  } else {
    const others = list(data.habitChecks?.[date]).filter(item => item !== id);
    data.habitChecks = { ...(isRecord(data.habitChecks) ? data.habitChecks : {}), [date]:state === 'done' ? [...others, id] : others };
  }
  writeLog(data, id, date, { skipped:state === 'skipped' });
  return true;
}
export function setRoutineNote(data, id, date, note, today) {
  if (!validDate(date, today) || !listRoutines(data).some(row => row.id === id)) return false;
  writeLog(data, id, date, { note:String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) });
  return true;
}
function writeLog(data, id, date, change) {
  const merged = { ...logOf(data, id, date), ...change }, log = { ...(isRecord(data.routineLog) ? data.routineLog : {}) }, day = { ...(isRecord(log[date]) ? log[date] : {}) };
  if (!merged.skipped) delete merged.skipped;
  if (!merged.note) delete merged.note;
  if (Object.keys(merged).length) day[id] = merged; else delete day[id];
  if (Object.keys(day).length) log[date] = day; else delete log[date];
  data.routineLog = log;
}

export function buildRoutineIntelligence(data = {}, { today, periodDays = 28 }) {
  const period = windowFor(today, periodDays), routines = listRoutines(data);
  const result = routines.map(routine => {
    const start = startOf(data, routine, today), from = start && start > period.start ? start : period.start;
    const states = start ? datesFrom(from, today).map(date => ({ date, state:stateOn(data, routine, date, today), note:String(logOf(data, routine.id, date).note ?? '') })) : [];
    const count = name => states.filter(item => item.state === name).length;
    // An extra check-in on a day that was not planned must not raise the rate.
    const planned = states.filter(item => !routine.days.length || routine.days.includes(weekdayOf(item.date)));
    const due = planned.filter(item => ['done', 'none'].includes(item.state)), done = due.filter(item => item.state === 'done');
    return {
      ...routine, start, today:stateOn(data, routine, today, today), done:count('done'), skipped:count('skipped'), noEntry:count('none'),
      due:due.length, dueDone:done.length, rate:due.length >= 5 ? round(done.length / due.length * 100, 0) : null,
      withoutEntry:states.filter(item => item.state === 'none').map(item => item.date).reverse().slice(0, 14), lastDone:states.filter(item => item.state === 'done').pop()?.date ?? null,
      notes:states.filter(item => item.note).reverse().slice(0, 5),
      recent:datesFrom(shift(today, -6), today).map(date => ({ date, state:start && date >= start ? stateOn(data, routine, date, today) : 'before' })),
      weeks:weeksOf(period).map(week => ({ ...week, done:states.filter(item => item.state === 'done' && inWindow(item.date, week.start, week.end)).length })),
    };
  });
  const checkDates = [...new Set(result.flatMap(routine => datesFrom(period.start, today).filter(date => isDone(data, routine.id, date))))].sort();
  const everChecked = [...Object.keys(isRecord(data.habitChecks) ? data.habitChecks : {}), ...Object.keys(isRecord(data.supplementChecks) ? data.supplementChecks : {})].filter(date => validDate(date, today) && routines.some(routine => isDone(data, routine.id, date))).sort();
  return {
    id:'habits', period, lastDate:everChecked[everChecked.length - 1] ?? null, records:result.reduce((sum, routine) => sum + routine.done, 0), dates:checkDates, routines:result,
    missing:[{ code:'routine-days-without-entry', count:result.reduce((sum, routine) => sum + routine.noEntry, 0), of:result.reduce((sum, routine) => sum + routine.due + routine.skipped, 0) }].filter(item => item.count > 0),
  };
}

/**
 * Reminders that are due now. They only work while the app is open. A routine
 * that already has an entry today is not mentioned again.
 */
export function dueReminders(data = {}, { today, minutes, windowMinutes = 10 }) {
  const seen = isRecord(data.settings?.reminderSeen) ? data.settings.reminderSeen : {};
  const due = (key, time) => { const at = clockMinutes(time); return at !== null && minutes >= at && minutes <= at + windowMinutes && seen[key] !== today; };
  const routines = listRoutines(data).filter(routine => routine.remindAt && stateOn(data, routine, today, today) === 'open' && due(`routine:${routine.id}`, routine.remindAt))
    .map(routine => ({ key:`routine:${routine.id}`, title:`Check-in: ${routine.name}`, body:'Trage ein, was für heute stimmt.' }));
  const drinks = [...new Set(list(data.settings?.drinkReminders))].filter(time => due(`drink:${time}`, time)).map(time => ({ key:`drink:${time}`, title:'Trinken eintragen', body:'Möchtest du etwas eintragen?' }));
  return [...routines, ...drinks];
}
