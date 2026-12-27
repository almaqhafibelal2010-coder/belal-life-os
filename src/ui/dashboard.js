/**
 * Start page "Heute". One screen that answers three questions:
 * What is today about, how far am I, and what should I look at next?
 *
 * Only stored entries are shown. A missing entry stays open and is never
 * counted as "not done". Saving is handled by legacy-app.js through data-action.
 */
import { buildCommandCenter } from '../data/command-center.js';
import { buildHealthReview } from '../data/health-review.js';
import { describeObservation, describeRelation, relationLabel } from '../data/health-texts.js';
import { checkinOn, daysBetween, monday, shift, weekdayOf } from '../data/health-core.js';
import { escapeHTML as escape, fmtDate } from '../core/utils.js';
import { count, number, shortDate } from '../core/format.js';
import { icon } from './icons.js';
import { ring, sparkline } from './charts.js';
import { renderCheckin } from './health-studio.js';

const list = value => Array.isArray(value) ? value : [];
const LETTERS = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];
const greeting = hour => hour < 5 ? 'Gute Nacht' : hour < 11 ? 'Guten Morgen' : hour < 17 ? 'Guten Tag' : 'Guten Abend';
const clock = now => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const minutesOf = text => /^\d{1,2}:\d{2}$/.test(text || '') ? Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]) : null;
const duration = minutes => minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
/** ISO week number, as printed in German calendars. */
function weekNumber(date) {
  const thursday = new Date(`${shift(monday(date), 3)}T12:00:00`), first = new Date(thursday.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((thursday - first) / 86400000 - 3 + (first.getDay() + 6) % 7) / 7);
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

function summary(events, tasks, now) {
  const minutes = now.getHours() * 60 + now.getMinutes(), open = tasks.filter(task => !task.done).length;
  const running = events.find(event => event.from !== null && event.from <= minutes && (event.to ?? event.from) > minutes), next = events.find(event => event.from !== null && event.from > minutes);
  const parts = [events.length ? count(events.length, 'Termin', 'Termine') : '', open ? count(open, 'offene Aufgabe', 'offene Aufgaben') : ''].filter(Boolean);
  const day = parts.length ? `Heute ${events.length + open === 1 ? 'steht' : 'stehen'} ${parts.join(' und ')} an.` : tasks.length ? 'Alle Aufgaben für heute sind erledigt.' : 'Für heute ist noch nichts eingetragen.';
  if (running) return `${day} Gerade läuft: ${running.title}.`;
  return next ? `${day} Als Nächstes: ${next.title} um ${next.start} Uhr.` : day;
}

/** The day as one line. Overlapping events share the height. */
function dayLine(events, now) {
  const timed = events.filter(event => event.from !== null), minutes = now.getHours() * 60 + now.getMinutes();
  const from = Math.max(0, Math.min(7, now.getHours(), ...timed.map(event => Math.floor(event.from / 60)))), to = Math.min(24, Math.max(22, now.getHours() + 1, ...timed.map(event => Math.ceil((event.to ?? event.from + 60) / 60))));
  const at = value => ((value / 60 - from) / (to - from) * 100).toFixed(2), lanes = [];
  const placed = timed.map(event => {
    const end = Math.max(event.to ?? event.from + 60, event.from + 15);
    let lane = lanes.findIndex(busy => busy <= event.from);
    if (lane < 0) lane = lanes.push(0) - 1;
    lanes[lane] = end;
    return { event, end, lane };
  });
  const hours = Array.from({ length:to - from + 1 }, (_, index) => from + index);
  return `<div class="dash-line" style="--lanes:${Math.max(1, lanes.length)}" data-day-from="${from}" data-day-to="${to}">
      <div class="dash-track" aria-hidden="true">${hours.slice(1, -1).map(hour => `<i style="left:${at(hour * 60)}%"></i>`).join('')}
        ${placed.map(({ event, end, lane }) => `<span class="dash-block${end <= minutes ? ' is-past' : ''}" data-tone="${event.tone}" style="left:${at(event.from)}%;width:${((Math.min(end, to * 60) - event.from) / 60 / (to - from) * 100).toFixed(2)}%;--lane:${lane}"><b>${escape(event.title)}</b></span>`).join('')}
        <em class="dash-now" data-now style="left:${at(minutes)}%"${minutes < from * 60 || minutes > to * 60 ? ' hidden' : ''}></em></div>
      <div class="dash-hours" aria-hidden="true">${hours.filter(hour => (hour - from) % 3 === 0).map(hour => `<span style="left:${at(hour * 60)}%">${String(hour).padStart(2, '0')}</span>`).join('')}</div></div>`;
}

const eventRow = event => `<li class="${event.done ? 'is-done' : ''}"><span class="dash-time">${event.start ? escape(event.start) : 'flexibel'}</span><i class="dash-tone" data-tone="${event.tone}"></i><div><b>${escape(event.title)}</b><small>${escape([event.category || 'Termin', event.end && event.start ? `bis ${event.end}` : '', event.place].filter(Boolean).join(' · '))}</small></div><button type="button" class="dash-tick" data-action="toggle-event" data-key="${escape(event.key)}" aria-pressed="${event.done}" aria-label="${escape(event.title)} als erledigt markieren">${icon('check')}</button></li>`;
const taskRow = task => `<li class="${task.done ? 'is-done' : ''}"><button type="button" class="dash-tick" data-action="toggle-task" data-id="${escape(task.id)}" aria-pressed="${Boolean(task.done)}" aria-label="${escape(task.title)} abhaken">${icon('check')}</button><div><b>${escape(task.title)}</b></div><button type="button" class="module-delete" data-action="delete-task" data-id="${escape(task.id)}" aria-label="${escape(task.title)} löschen">${icon('trash')}</button></li>`;

function progressCard(tasks, routines, checkin) {
  const parts = [['Aufgaben', tasks.filter(task => task.done).length, tasks.length, 'data-page="planner"'], ['Routinen', routines.filter(item => item.today === 'done').length, routines.length, 'data-page="habits"'], ['Check-in', checkin ? 1 : 0, 1, 'data-dash-jump="dashCheckin"']].filter(([, , all]) => all > 0);
  const done = parts.reduce((sum, [, value]) => sum + value, 0), all = parts.reduce((sum, [, , value]) => sum + value, 0), share = Math.round(done / all * 100);
  return `<section class="mlx-card dash-progress" aria-label="Fortschritt heute"><h2>Dein Tag</h2>${ring(share, `${share} %`, `${done} von ${all}`)}
      <ul>${parts.map(([name, value, of, target]) => `<li><button type="button" ${target}><span>${name}</span><b>${of === 1 && name === 'Check-in' ? (value ? 'erledigt' : 'offen') : `${value} / ${of}`}</b></button></li>`).join('')}</ul></section>`;
}

/** Four figures, each drawn the way its data works. */
function figures(data, modules, today) {
  const start = monday(today), week = Array.from({ length:7 }, (_, index) => shift(start, index)), inWeek = row => row?.date >= start && row?.date <= today;
  const nights = new Map(modules.sleep.nights.map(night => [night.date, night.hours])), last = modules.sleep.nights.at(-1), recent = Array.from({ length:14 }, (_, index) => nights.get(shift(today, index - 13)) ?? null);
  const workouts = list(data.workoutSessions).filter(inWeek), trained = new Set(workouts.map(row => row.date));
  const study = week.map(date => list(data.studySessions).filter(row => row?.date === date).reduce((sum, row) => sum + Math.max(0, Number(row.duration) || 0), 0)), studied = study.reduce((sum, value) => sum + value, 0), most = Math.max(...study, 1);
  const { today:drinks, orientation } = modules.hydration, meals = list(data.nutritionEntries).filter(inWeek).length;
  const card = (target, symbol, name, value, note, drawing) => `<button type="button" class="dash-figure" ${target}><span class="dash-figure-name">${icon(symbol)}${name}</span><strong>${value}</strong><span class="dash-figure-plot">${drawing}</span><small>${note}</small></button>`;
  return `<div class="dash-figures">
      ${card('data-page="sleep"', 'moon', 'Schlaf zuletzt', last ? `${number(last.hours)}<em> h</em>` : '–', last ? `${last.date === today ? 'Letzte Nacht' : `Nacht zum ${shortDate(last.date)}`}, dazu 14 Tage` : 'Noch keine Nacht eingetragen', sparkline(recent))}
      ${card('data-page="fitness"', 'dumbbell', 'Training', number(workouts.length), workouts.length === 1 ? 'Einheit diese Woche' : 'Einheiten diese Woche', `<span class="dash-dots">${week.map((date, index) => `<i class="${trained.has(date) ? 'is-on' : ''}${date === today ? ' is-today' : ''}"><u></u>${LETTERS[index]}</i>`).join('')}</span>`)}
      ${card('data-page="academics"', 'book', 'Lernzeit', studied ? duration(studied).replace(/(h|min)/g, '<em>$1</em>') : '–', study[weekdayOf(today)] ? `diese Woche, heute ${duration(study[weekdayOf(today)])}` : 'diese Woche, heute noch offen', `<span class="dash-bars">${study.map((value, index) => `<i class="${index === weekdayOf(today) ? 'is-today' : ''}"><u style="height:${value ? Math.max(8, value / most * 100).toFixed(0) : 0}%"></u></i>`).join('')}</span>`)}
      ${card('data-health-tab="hydration"', 'water', 'Getrunken heute', drinks.ml ? `${number(drinks.ml / 1000, 2)}<em> l</em>` : '–', `${orientation ? `Orientierung ${number(orientation / 1000, 2)} l · ` : ''}${count(meals, 'Mahlzeit', 'Mahlzeiten')} diese Woche`, orientation ? `<span class="mlx-bar"><i style="width:${Math.min(100, (drinks.ml ?? 0) / orientation * 100).toFixed(0)}%"></i></span>` : '')}
    </div>`;
}

/** Up to two findings from the stored data, always with their period. Never a guess. */
export function pickFindings(review) {
  const period = `letzte ${review.period.days} Tage`, found = [];
  if (review.observations.length) found.push({ text:describeObservation(review.observations[0]), source:'Aus deinen Check-ins und Einträgen' });
  const change = review.changes.find(item => item.state !== 'same');
  if (change) found.push({ text:`${change.label}: zuletzt ${number(change.value, 2)}${change.unit ? ` ${change.unit}` : ''}, davor ${number(change.previous, 2)}.`, source:`${period[0].toUpperCase()}${period.slice(1)}, verglichen mit den ${review.period.days} Tagen davor` });
  if (review.relations.visible.length) found.push({ text:`${relationLabel(review.relations.visible[0])}: ${describeRelation(review.relations.visible[0])}`, source:`Aus deinen Einträgen, ${period}. Kein Beweis für eine Ursache.` });
  const gap = review.areas.find(area => area.level === 'insufficient' || (area.level === 'partial' && area.stale));
  if (gap) found.push({ text:`${gap.label}: Einträge an ${count(gap.activeDays, 'Tag', 'Tagen')} von ${review.period.days}. Für eine Auswertung ist das noch wenig.`, source:`Datenlage, ${period}` });
  return found.length ? found.slice(0, 2) : [{ text:'Sobald du etwas einträgst, steht hier, was in deinen Daten auffällt.', source:'Es wird nichts geschätzt.' }];
}
/** Suggestions only for areas that have entries. */
function suggestions(review) {
  const known = id => review.areas.find(area => area.id === id && area.level !== 'none'), items = [];
  if (known('sleep')) items.push(['Wie hat sich mein Schlaf entwickelt?', 'trend', 'sleep', 90]);
  if (known('training')) items.push(['Training mit davor vergleichen', 'compare', 'training', 28]);
  if (review.areas.some(area => area.level !== 'none')) items.push(['Wo fehlen Einträge?', 'audit', '', 28]);
  items.push(['Hilf mir, diese Woche zu planen', 'plan', '', 7]);
  return items.slice(0, 4).map(([text, mode, areas, days]) => `<button type="button" data-studio-ask="${escape(text)}" data-studio-mode="${mode}" data-studio-areas="${areas}" data-studio-days="${days}">${escape(text)}</button>`).join('');
}
function aiCard(review) {
  return `<section class="mlx-card dash-ai" aria-labelledby="dashAiTitle"><div class="dash-ai-head"><span>${icon('spark')}</span><div><h2 id="dashAiTitle">INFINITY AI</h2><p>Wertet nur aus, was du eingetragen hast.</p></div></div>
      <ul class="dash-findings">${pickFindings(review).map(item => `<li><p>${escape(item.text)}</p><small>${escape(item.source)}</small></li>`).join('')}</ul>
      <form id="dashAsk" class="dash-ask"><label class="sr-only" for="dashQuestion">Frage an INFINITY AI</label><input id="dashQuestion" name="question" maxlength="500" placeholder="Frag nach deinen Daten …" autocomplete="off"><button type="submit" aria-label="Frage stellen">${icon('arrow')}</button></form>
      <div class="dash-suggest">${suggestions(review)}</div></section>`;
}

function nextStep(center) {
  const { recommendation:step } = center, target = { goal:'vision', assessment:'academics' }[step.kind] ?? 'planner';
  const detail = step.detail.replace(/\d{4}-\d{2}-\d{2}/, date => shortDate(date));
  return `<div class="dash-next"><span class="mlx-symbol">${icon('compass')}</span><div><small>Nächster Schritt</small><b>${escape(step.title)}</b><p>${escape(detail)}</p></div>${step.kind === 'task' ? `<button type="button" class="btn" data-action="phase8-focus-task" data-id="${escape(step.taskId)}">Als Fokus</button>` : `<button type="button" class="btn" data-page="${target}">Ansehen</button>`}</div>`;
}

function goalsCard(data, center, today) {
  const goals = list(data.goals).filter(goal => goal?.title).slice(0, 3), exam = center.assessment, inDays = exam ? daysBetween(today, exam.date) : null;
  return `<section class="mlx-card"><div class="card-head"><h2 class="card-title">Ziele und Termine</h2><button type="button" class="btn quiet" data-page="vision">Alle Ziele</button></div>
      ${exam ? `<button type="button" class="dash-exam" data-page="academics"><span><b>${number(inDays)}</b>${inDays === 1 ? 'Tag' : 'Tage'}</span><div><b>${escape(exam.title)}</b><small>${escape([exam.subjectName, exam.type, fmtDate(exam.date, { weekday:'short', day:'numeric', month:'long' })].filter(Boolean).join(' · '))}</small></div>${icon('chevron')}</button>` : ''}
      ${goals.length ? `<ul class="dash-goals">${goals.map(goal => { const share = Math.max(0, Math.min(100, Number(goal.progress) || 0)); return `<li><div><b>${escape(goal.title)}</b><span>${share} %</span></div><span class="goal-progress"><i style="width:${share}%"></i></span></li>`; }).join('')}</ul>` : ''}
      ${!exam && !goals.length ? '<div class="empty-state"><strong>Noch keine Ziele oder Prüfungen</strong>Trage ein Ziel oder eine Klausur ein, dann steht sie hier.</div>' : ''}</section>`;
}

const ENTRIES = [['data-action="quick-add"', 'check', 'Aufgabe'], ['data-action="add-event"', 'calendar', 'Termin'], ['data-action="log-workout"', 'dumbbell', 'Training'], ['data-page="nutrition"', 'meal', 'Mahlzeit'], ['data-health-tab="hydration"', 'water', 'Getränk'], ['data-page="sleep"', 'moon', 'Schlaf'], ['data-action="add-study"', 'book', 'Lernzeit'], ['data-action="go-review"', 'review', 'Wochenreview']];

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/** context: { today, now, name, focus, events, areas } — events come from the calendar of legacy-app.js. */
export function renderDashboard(data, { today, now = new Date(), name = 'Belal', focus = '', events = [], areas = '' }) {
  const tasks = list(data.tasks).filter(task => task?.date === today), center = buildCommandCenter(data, today), review = buildHealthReview(data, { today, periodDays:28 });
  const day = events.map(event => ({ title:event.title, category:event.category, place:event.place, start:event.start, end:event.end, tone:event.color || 'gold', done:event.done, key:event.key, from:minutesOf(event.start), to:minutesOf(event.end) }));
  const routines = review.modules.habits.routines.filter(item => !item.earlier && ['done', 'open'].includes(item.today));
  return `<div class="dash" data-day="${today}">
    <header class="dash-hero"><div class="dash-hello"><h1><span data-greeting>${greeting(now.getHours())}</span>, ${escape(name)}</h1><p data-summary>${escape(summary(day, tasks, now))}</p>
        <label class="dash-focus"><span>${icon('target')}Fokus für heute</span><input id="dailyFocus" maxlength="180" placeholder="Was ist heute das Wichtigste?" value="${escape(focus)}" autocomplete="off"></label></div>
      <div class="dash-clock"><time data-clock>${clock(now)}</time><span>${escape(fmtDate(today, { weekday:'long' }))}</span><small>${escape(fmtDate(today, { day:'numeric', month:'long', year:'numeric' }))} · KW ${weekNumber(today)}</small></div></header>
    <nav class="dash-entries" aria-label="Schnell eintragen">${ENTRIES.map(([target, symbol, text]) => `<button type="button" ${target}>${icon(symbol)}<span>${text}</span></button>`).join('')}</nav>
    ${figures(data, review.modules, today)}
    <div class="dash-row dash-row-day">
      <section class="mlx-card dash-day"><div class="card-head"><h2 class="card-title">Tagesverlauf</h2><button type="button" class="btn quiet" data-page="planner">Kalender</button></div>
        ${dayLine(day, now)}
        ${day.length ? `<ul class="dash-list">${day.map(eventRow).join('')}</ul>` : '<p class="mlx-hint dash-none">Heute sind keine Termine eingetragen. Wiederkehrende und eigene Termine erscheinen hier automatisch.</p>'}</section>
      ${progressCard(tasks, routines, checkinOn(data, today) !== null)}
    </div>
    <div class="dash-row">
      ${aiCard(review)}
      <section class="mlx-card dash-tasks"><div class="card-head"><h2 class="card-title">Aufgaben heute</h2>${center.overdue ? `<span class="pill" data-state="warn">${icon('clock')}${number(center.overdue)} überfällig</span>` : tasks.length ? `<span class="pill">${number(center.completedToday)} von ${number(tasks.length)}</span>` : ''}</div>
        <ul class="dash-list">${tasks.map(taskRow).join('')}</ul>
        <form id="quickTaskForm" class="dash-add"><label class="sr-only" for="dashTask">Neue Aufgabe für heute</label><input id="dashTask" name="title" maxlength="160" placeholder="Neue Aufgabe für heute" autocomplete="off" required><button type="submit" aria-label="Aufgabe hinzufügen">${icon('plus')}</button></form>
        ${nextStep(center)}</section>
    </div>
    <div class="dash-row">
      ${goalsCard(data, center, today)}
      <section class="mlx-card" id="dashCheckin" tabindex="-1"><div class="card-head"><div><h2 class="card-title">Check-in</h2><p class="card-subtitle">Wie geht es dir heute? Eine kurze Selbsteinschätzung.</p></div></div>${renderCheckin(data, today)}</section>
    </div>
    <section class="mlx-card dash-coverage"><h2 class="card-title">Eingetragen in den letzten 7 Tagen</h2><dl>${center.domains.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${number(value)}</dd></div>`).join('')}</dl><p class="mlx-hint">Bei Zielen zählt der gespeicherte Bestand. Die Zahlen bewerten nichts.</p></section>
    <div class="mlx-section"><h2>Deine Bereiche</h2><button type="button" class="btn quiet" data-page="settings">Anpassen</button></div>
    <div class="dash-areas">${areas}</div>
  </div>`;
}

/** Keeps clock, greeting and the now marker current without drawing the page again. */
export function mountDashboard({ onNewDay = () => {}, today, root = document } = {}) {
  let shown = '';
  const tick = () => {
    const now = new Date(), text = clock(now), page = root.querySelector('.dash');
    if (!page || text === shown && page.querySelector('[data-clock]').textContent === text) return;
    shown = text;
    // Half written text is worth more than a new date.
    if (page.dataset.day !== today() && !root.activeElement?.matches('input, textarea, select')) { onNewDay(); return; }
    page.querySelector('[data-clock]').textContent = text;
    page.querySelector('[data-greeting]').textContent = greeting(now.getHours());
    const line = page.querySelector('[data-day-from]'), marker = page.querySelector('[data-now]'), from = Number(line.dataset.dayFrom), to = Number(line.dataset.dayTo), hour = now.getHours() + now.getMinutes() / 60;
    marker.hidden = hour < from || hour > to;
    marker.style.left = `${((hour - from) / (to - from) * 100).toFixed(2)}%`;
  };
  root.addEventListener('click', event => {
    const jump = event.target.closest?.('[data-dash-jump]');
    if (jump) { const card = root.getElementById(jump.dataset.dashJump); card?.scrollIntoView({ behavior:'smooth', block:'center' }); card?.focus({ preventScroll:true }); }
  });
  root.addEventListener('visibilitychange', tick);
  return setInterval(tick, 5000);
}
