/**
 * Project Infinity Phase 16 — muscle page: body model, details, plan comparison.
 *
 * The host (legacy-app.js) calls render() for the markup and mount() after it is
 * in the page. The 3D code and model are loaded on first use only. If they
 * cannot be used, the 2D map shows the same information.
 */
import { chart } from './charts.js';
import { icon } from './icons.js';
import { BACK_GENERAL, exercisesForMuscle, explainAssignment, MUSCLE_IDS, MUSCLES, muscleName, normalizeExerciseName, resolveExercise } from '../data/exercise-catalog.js';
import { buildMuscleIntelligence, buildPlanComparison, VOLUME_RULES } from '../data/muscle-intelligence.js';
import { count, date, number, shortDate, signed } from '../core/format.js';
import { escapeHTML as escape } from '../core/utils.js';
import { renderMuscleMap } from './muscle-map-2d.js';

const PLAN_WEEKS = 4;
const VIEWS = [['front', 'Vorne'], ['back', 'Hinten'], ['left', 'Links'], ['right', 'Rechts']];
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const weekday = value => WEEKDAYS[new Date(`${value}T12:00:00`).getDay()];
const sets = value => count(value, 'Satz', 'Sätze');
const ago = days => days === 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`;
const NONE = 'kein Eintrag';

/**
 * Colour level of a muscle. Direct work is graded against the muscle with the
 * most direct sets in the period; it is a comparison, not a rating.
 */
export function muscleLevels(muscles) {
  const highest = Math.max(0, ...Object.values(muscles).map(item => item.directSets ?? 0));
  return Object.fromEntries(MUSCLE_IDS.map(id => {
    const item = muscles[id];
    if (item.directEntries) return [id, item.directSets === null ? 1 : Math.max(1, Math.ceil(item.directSets / highest * 4))];
    return [id, item.indirectEntries ? 'indirect' : 'none'];
  }));
}

/** 3D only where it is likely to run well; a choice by the user wins. */
export function preferredMode({ setting, webgl, memory, cores }) {
  if (webgl === 'none') return '2d';
  if (setting === '2d' || setting === '3d') return setting;
  return webgl === 'slow' || (memory && memory <= 2) || (cores && cores <= 2) ? '2d' : '3d';
}

let detected = null;
function detectDevice() {
  if (detected) return detected;
  const probe = options => { try { const gl = document.createElement('canvas').getContext('webgl', options); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return Boolean(gl); } catch { return false; } };
  const webgl = probe({ failIfMajorPerformanceCaveat:true }) ? 'ok' : probe({}) ? 'slow' : 'none';
  return detected = { webgl, memory:navigator.deviceMemory, cores:navigator.hardwareConcurrency };
}

const summarize = item => [item.directEntries ? (item.directSets === null ? 'direkte Einträge ohne Satzzahl' : `${sets(item.directSets)} direkt`) : 'kein direkter Eintrag', item.indirectSets === null ? '' : `${sets(item.indirectSets)} indirekt`].filter(Boolean).join(', ');

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

const head = (title, text = '') => `<div class="ms16-head"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}</div>`;
const tile = (label, value, note = '') => `<div class="ms16-tile"><span>${label}</span><b${value === NONE ? ' class="is-empty"' : ''}>${value}</b>${note ? `<small>${note}</small>` : ''}</div>`;

const REASONS = {
  'not-documented-long-enough':'noch nicht lange genug dokumentiert', 'previous-empty':'davor kein Training eingetragen',
  'previous-without-entry':'davor kein direkter Eintrag', 'now-without-entry':'aktuell kein direkter Eintrag',
};
const windowTable = windows => `<div class="ms16-scroll"><table class="ms16-table"><thead><tr><th scope="col">Zeitraum</th><th scope="col">Direkt</th><th scope="col">Davor</th><th scope="col">Veränderung</th><th scope="col">Indirekt</th></tr></thead><tbody>${windows.map(item => `<tr><th scope="row">${item.days} Tage</th><td>${item.now.directSets === null ? '–' : number(item.now.directSets)}</td><td>${item.before?.directSets == null ? '–' : number(item.before.directSets)}</td><td>${item.change === null ? `<small>${REASONS[item.reason]}</small>` : signed(item.change)}</td><td>${item.now.indirectSets === null ? '–' : number(item.now.indirectSets)}</td></tr>`).join('')}</tbody></table></div>`;

/** Direct and assisting sets side by side. A week without any entry stays empty. */
function weekChart(weeks) {
  return chart({ items:weeks.map(week => ({ text:`Woche ab ${date(week.start)}${week.running ? ' (läuft noch)' : ''}`, tick:shortDate(week.start), values:week.documented ? [week.direct, week.indirect] : [null, null], none:week.documented ? 'für diesen Muskel kein Eintrag' : 'kein Training eingetragen' })),
    label:'Sätze pro Woche', series:['Direkte Sätze', 'Indirekte Sätze'], colors:['var(--ms-direct)', 'var(--ms-indirect)'], unit:'', digits:1, column:'Woche ab', empty:'In den letzten 13 Wochen gibt es für diesen Muskel keinen Eintrag mit Satzzahl.' });
}

function developmentList(items) {
  if (!items.length) return '<p class="ms16-empty">Noch keine Übung mit diesem Hauptmuskel eingetragen.</p>';
  return `<ul class="ms16-list">${items.slice(0, 6).map(item => {
    const change = item.change && (item.change.kind === 'weight'
      ? `${number(item.change.from, 2)} → ${number(item.change.to, 2)} kg bei ${escape(item.change.reps)} Wdh. (${shortDate(item.change.since)} bis ${shortDate(item.change.until)})`
      : `${item.change.from} → ${item.change.to} Wdh. bei ${sets(item.change.sets)} ohne Gewicht (${shortDate(item.change.since)} bis ${shortDate(item.change.until)})`);
    const weights = item.weights ? (item.weights.min === item.weights.max ? `${number(item.weights.max, 2)} kg` : `${number(item.weights.min, 2)} bis ${number(item.weights.max, 2)} kg`) : 'kein Gewicht eingetragen';
    return `<li><div><b>${escape(item.exercise)}</b><small>${count(item.entries, 'Eintrag', 'Einträge')} · ${weights}</small><small>${change || 'Noch kein Vergleich möglich. Dafür braucht es zwei Tage mit gleicher Wiederholungszahl.'}</small></div>${item.change ? `<strong>${signed(item.change.difference)} ${item.change.kind === 'weight' ? 'kg' : 'Wdh.'}</strong>` : ''}</li>`;
  }).join('')}</ul>`;
}

const RECOVERY = { gut:'gut erholt', normal:'normal', 'müde':'müde', pause:'Regeneration / Pause' };
function recoveryBlock({ sessions, feelings }) {
  const lines = [...sessions.map(item => `Einheit am ${date(item.date)}: ${escape(RECOVERY[item.value] ?? item.value)}`), ...feelings.map(item => `Muskelkater am ${date(item.date)}: ${item.value} von 5 (ganzer Körper)`)];
  return `${lines.length ? `<ul class="ms16-plain">${lines.map(line => `<li>${line}</li>`).join('')}</ul>` : '<p class="ms16-empty">Keine Erholungsangaben zu den letzten Trainingstagen dieses Muskels.</p>'}
    <p class="ms16-note">Allgemeiner Hinweis: Nach anstrengendem Training brauchen Muskeln Zeit, oft werden etwa zwei Tage genannt. Wie lange es bei dir dauert, hängt von Umfang, Schlaf und Gewöhnung ab. Bei anhaltenden Schmerzen mach Pause und frag eine Fachperson.</p>`;
}

function renderDetails(model, id) {
  const item = model.muscles[id], general = id === BACK_GENERAL, info = MUSCLES[id];
  const { primary, secondary } = exercisesForMuscle(id);
  const names = entries => entries.length ? entries.map(entry => escape(entry.name)).join(', ') : 'keine im Katalog';
  const planned = [item.planned.direct === null ? '' : `${sets(item.planned.direct)} direkt`, item.planned.indirect === null ? '' : `${sets(item.planned.indirect)} indirekt`].filter(Boolean).join(', ');
  return `<header class="ms16-title"><small>Ausgewählter Muskel</small><h2>${escape(muscleName(id))}</h2>${general ? '<p>Einträge, die nur „Rücken“ nennen. Sie werden keiner genauen Region zugerechnet.</p>' : `<p>${escape(info.latin)}</p>`}</header>
    <section aria-label="Deine Daten"><h3 class="ms16-kind">Deine Daten · ${model.period.days} Tage</h3>
      <div class="ms16-tiles">
        ${tile('Direkte Sätze', item.directSets === null ? (item.directEntries ? 'ohne Satzzahl' : NONE) : number(item.directSets), item.entriesWithoutSets && item.directSets !== null ? `${count(item.entriesWithoutSets, 'Eintrag', 'Einträge')} ohne Satzzahl` : '')}
        ${tile('Indirekte Sätze', item.indirectSets === null ? NONE : number(item.indirectSets), 'getrennt gezählt')}
        ${tile('Trainingstage', item.directDays ? number(item.directDays) : NONE, item.directDaysPerWeek === null ? '' : `Ø ${number(item.directDaysPerWeek)} pro Woche`)}
        ${tile('Zuletzt direkt', item.lastDirect ? ago(item.daysSinceDirect) : NONE, item.lastDirect ? date(item.lastDirect) : '')}
      </div>
      <ul class="ms16-plain">${item.reps === null ? '' : `<li>${number(item.reps)} Wiederholungen, gezählt aus ${item.repsEntries} von ${count(item.directEntries, 'Eintrag', 'Einträgen')}</li>`}${item.rir === null ? '' : `<li>Im Schnitt ${number(item.rir)} Wiederholungen Reserve (${count(item.rirEntries, 'Eintrag', 'Einträge')})</li>`}${planned ? `<li>Laut Planvorlage pro Woche: ${planned}</li>` : ''}</ul>
      <h4>Vergleich mit dem Zeitraum davor</h4>${windowTable(item.windows)}
      <h4>Sätze pro Woche</h4>${weekChart(item.weeks)}
      <h4>Entwicklung der Übungen</h4>${developmentList(item.development)}
      ${item.history.length ? `<details class="ms16-details"><summary>Letzte Einträge (${item.history.length})</summary><ul class="ms16-list">${item.history.map(row => `<li><div><b>${escape(row.exercise)}</b><small>${date(row.date)} · ${row.sets === null ? 'ohne Satzzahl' : sets(row.sets)}${row.reps ? ` · ${escape(row.reps)} Wdh.` : ''}${row.weight ? ` · ${number(row.weight, 2)} kg` : ''} · ${row.direct ? 'direkt' : 'indirekt'}</small></div>${row.id ? `<button type="button" class="ms16-delete" data-action="atlas-delete-exercise" data-id="${escape(row.id)}" aria-label="${escape(row.exercise)} vom ${date(row.date)} löschen">${icon('trash')}</button>` : ''}</li>`).join('')}</ul></details>` : ''}
      <h4>Erholung</h4>${recoveryBlock(item.recovery)}
    </section>
    ${general ? '' : `<section aria-label="Anatomie"><h3 class="ms16-kind">Anatomie · allgemeine Information</h3>
      <dl class="ms16-facts"><dt>Lage</dt><dd>${escape(info.region)}</dd><dt>Einordnung</dt><dd>${escape(info.anatomy)}</dd><dt>Hauptfunktionen</dt><dd>${info.functions.map(escape).join('; ')}</dd><dt>Übungen als Hauptmuskel</dt><dd>${names(primary)}</dd><dt>Übungen als Hilfsmuskel</dt><dd>${names(secondary)}</dd></dl></section>`}`;
}

function renderOverview(model, selected) {
  const rows = model.ids.map(id => model.muscles[id]).sort((a, b) => (b.directSets ?? -1) - (a.directSets ?? -1) || (b.indirectSets ?? -1) - (a.indirectSets ?? -1));
  const levels = muscleLevels(model.muscles);
  return `<section class="ms16-card">${head('Alle Muskelgruppen', `${model.period.days} Tage. Wähle eine Gruppe für die Details.`)}<div class="ms16-scroll"><table class="ms16-table ms16-overview"><thead><tr><th scope="col">Muskel</th><th scope="col">Direkt</th><th scope="col">Indirekt</th><th scope="col">Tage</th><th scope="col">Zuletzt direkt</th></tr></thead><tbody>${rows.map(item => `<tr><th scope="row"><button type="button" data-muscle-select="${item.id}" aria-pressed="${item.id === selected}"><i class="ms16-swatch is-${levels[item.id] ?? 1}"></i>${escape(muscleName(item.id))}</button></th><td>${item.directSets === null ? '–' : number(item.directSets)}</td><td>${item.indirectSets === null ? '–' : number(item.indirectSets)}</td><td>${item.directDays || '–'}</td><td>${item.lastDirect ? ago(item.daysSinceDirect) : '–'}</td></tr>`).join('')}</tbody></table></div><p class="ms16-note">Ein Strich heißt: kein Eintrag. Er heißt nicht, dass du nicht trainiert hast.</p></section>`;
}

const STATUS = {
  logged:['check', 'Eingetragen'], 'other-day':['check', 'An einem anderen Tag eingetragen'], checked:['check', 'Im Plan abgehakt, ohne Satzdaten'],
  'session-only':['info', 'Einheit eingetragen, ohne Übungen'], open:['clock', 'Steht noch an'], 'no-entry':['minus', 'Kein Eintrag'],
};
function renderPlan(plan, index) {
  if (!plan.planRows) return `<section class="ms16-card">${head('Plan und Training')}<p class="ms16-empty">Dein Trainingsplan enthält noch keine Übungen. Lege welche an, dann erscheint hier der Vergleich.</p><button type="button" class="l8-btn" data-page="training">Trainingsplan öffnen</button></section>`;
  const week = plan.weeks[index], { totals } = plan;
  const label = (item, position) => position === 0 ? 'Diese Woche' : position === 1 ? 'Letzte Woche' : `Ab ${shortDate(item.start)}`;
  const days = [...new Set(week.rows.map(row => row.date))];
  const row = item => {
    const [mark, text] = STATUS[item.status];
    const planned = [item.plannedSets === null ? '' : sets(item.plannedSets), item.plannedReps ? `${escape(item.plannedReps)} Wdh.` : '', item.plannedWeight ? `${number(item.plannedWeight, 2)} kg` : ''].filter(Boolean).join(' · ') || 'ohne Vorgaben';
    const logged = item.loggedDate ? [item.loggedSets === null ? 'ohne Satzzahl' : sets(item.loggedSets), item.loggedReps ? `${escape(item.loggedReps)} Wdh.` : '', item.loggedWeight ? `${number(item.loggedWeight, 2)} kg` : ''].filter(Boolean).join(' · ') : '';
    return `<li class="is-${item.status}">${icon(mark)}<div><b>${escape(item.exercise)}</b><small>Geplant: ${planned}</small>${logged ? `<small>Eingetragen: ${logged}${item.status === 'other-day' ? ` am ${weekday(item.loggedDate)}, ${shortDate(item.loggedDate)}` : ''}${item.setDifference ? ` (${signed(item.setDifference)} ${Math.abs(item.setDifference) === 1 ? 'Satz' : 'Sätze'})` : ''}</small>` : ''}</div><span>${text}</span></li>`;
  };
  return `<section class="ms16-card" data-plan>${head('Plan und Training', totals ? `Letzte ${count(totals.weeks, 'Woche', 'Wochen')}: Für ${totals.documented} von ${totals.due} geplanten Übungen gibt es einen passenden Eintrag. An ${totals.documentedDays} von ${totals.dueDays} geplanten Tagen ist etwas dokumentiert.` : 'Bisher war noch keine geplante Übung fällig.')}
    <div class="ms16-tabs" role="group" aria-label="Woche wählen">${plan.weeks.map((item, position) => `<button type="button" data-plan-week="${position}" aria-pressed="${position === index}">${label(item, position)}</button>`).join('')}</div>
    ${days.length ? days.map(day => `<div class="ms16-day"><h4>${weekday(day)}, ${date(day)} · ${escape([...new Set(week.rows.filter(item => item.date === day).map(item => item.planName))].join(', '))}</h4><ul class="ms16-plan">${week.rows.filter(item => item.date === day).map(row).join('')}</ul></div>`).join('') : '<p class="ms16-empty">Für diese Woche gibt es keinen Vergleich, weil der Plan damals noch nicht angelegt war oder sein Startdatum unbekannt ist.</p>'}
    ${week.extra.length ? `<div class="ms16-day"><h4>Zusätzlich eingetragen</h4><ul class="ms16-plain">${week.extra.map(item => `<li>${weekday(item.date)}: ${escape(item.exercise)}${item.sets === null ? '' : `, ${sets(item.sets)}`}</li>`).join('')}</ul></div>` : ''}
    <p class="ms16-note">„Kein Eintrag“ beschreibt nur dein Protokoll. Verglichen wird mit deinem heutigen Plan; gelöschte Planübungen fehlen.${plan.unknownStart ? ` Bei ${count(plan.unknownStart, 'Planübung', 'Planübungen')} ist das Startdatum unbekannt, deshalb zählt dort nur diese Woche.` : ''}</p></section>`;
}

function renderAssignments(data, model, open) {
  const seen = new Map(), overrides = data.settings?.exerciseMuscles;
  for (const row of [...(data.exerciseLogs || []), ...(data.trainingPlans || []).map(item => ({ exercise:item?.exercise }))]) {
    const key = normalizeExerciseName(row?.exercise);
    if (key && !seen.has(key)) seen.set(key, { key, name:String(row.exercise).trim(), result:resolveExercise(row, overrides) });
  }
  const items = [...seen.values()].sort((a, b) => (a.result.source === 'none' ? 0 : 1) - (b.result.source === 'none' ? 0 : 1) || a.name.localeCompare(b.name, 'de'));
  if (!items.length) return '';
  const options = empty => `<option value="">${empty}</option>${MUSCLE_IDS.map(id => `<option value="${id}">${escape(MUSCLES[id].name)}</option>`).join('')}`;
  const names = ids => ids.map(muscleName).map(escape).join(', ');
  return `<section class="ms16-card"><details class="ms16-details" data-assignments ${open || model.unassigned.length ? 'open' : ''}><summary>${model.unassigned.length ? `${count(model.unassigned.length, 'Übung ist', 'Übungen sind')} noch keinem Muskel zugeordnet` : 'Zuordnung der Übungen ansehen und ändern'}</summary>
    <ul class="ms16-list">${items.map(({ key, name, result }) => `<li><div><b>${escape(name)}</b>${result.primary.length ? `<small>Hauptmuskel: ${names(result.primary)}${result.secondary.length ? ` · Hilfsmuskel: ${names(result.secondary)}` : ''}</small>` : ''}<small>${escape(explainAssignment(result))}</small></div>${result.source === 'user' ? `<button type="button" class="ms16-delete" data-assignment-remove="${escape(key)}" aria-label="Eigene Zuordnung für ${escape(name)} entfernen">${icon('trash')}</button>` : ''}</li>`).join('')}</ul>
    <form class="ms16-form" data-assignment-form><label>Übung<select name="exercise" required>${items.map(({ key, name }) => `<option value="${escape(key)}">${escape(name)}</option>`).join('')}</select></label><label>Hauptmuskel<select name="primary" required>${options('Bitte wählen')}</select></label><label>Weiterer Hauptmuskel<select name="primary">${options('Keiner')}</select></label><label>Hilfsmuskel<select name="secondary">${options('Keiner')}</select></label><label>Weiterer Hilfsmuskel<select name="secondary">${options('Keiner')}</select></label><button type="submit" class="l8-btn primary">Zuordnung speichern</button></form></details></section>`;
}

function renderQuality(model, plan) {
  const { quality } = model, issues = [
    [quality.unassigned, 'Eintrag ohne zugeordneten Muskel', 'Einträge ohne zugeordneten Muskel'], [quality.generic, 'Eintrag, der nur einen Körperbereich nennt', 'Einträge, die nur einen Körperbereich nennen'],
    [quality.withoutSets, 'Eintrag ohne Satzzahl', 'Einträge ohne Satzzahl'], [quality.withoutReps, 'Eintrag ohne eindeutige Wiederholungen', 'Einträge ohne eindeutige Wiederholungen'],
    [quality.duplicates, 'doppelt gespeicherter Datensatz, einmal gezählt', 'doppelt gespeicherte Datensätze, einmal gezählt'], [quality.invalidDates, 'Eintrag mit ungültigem oder zukünftigem Datum, nicht gezählt', 'Einträge mit ungültigem oder zukünftigem Datum, nicht gezählt'],
    [plan.unknownStart, 'Planübung ohne bekanntes Startdatum', 'Planübungen ohne bekanntes Startdatum'],
  ].filter(([value]) => value);
  return `<section class="ms16-card">${head('Datengrundlage', model.firstRecord ? `${count(model.entries, 'Übungseintrag', 'Übungseinträge')} an ${count(model.trainingDays, 'Tag', 'Tagen')} im gewählten Zeitraum. Erster Eintrag überhaupt: ${date(model.firstRecord)}.` : 'Es ist noch keine Übung eingetragen.')}
    ${issues.length ? `<ul class="ms16-plain">${issues.map(([value, one, many]) => `<li>${count(value, one, many)}</li>`).join('')}</ul>` : model.entries ? '<p class="ms16-empty">Keine Auffälligkeiten in den Einträgen.</p>' : ''}
    <details class="ms16-details"><summary>So wird gezählt</summary><ul class="ms16-plain">${VOLUME_RULES.map(rule => `<li>${escape(rule)}</li>`).join('')}</ul><p class="ms16-note">Die Zuordnung ist eine vereinfachte Einteilung für den Trainingsüberblick. Sie misst nicht, wie stark ein Muskel gearbeitet hat, und ist keine medizinische Aussage.</p></details>
    <button type="button" class="l8-btn" data-ask-ai>Mit INFINITY AI auswerten</button></section>`;
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

/**
 * host: { getData, today, period, save(message), rerender, askAI(question) }
 */
export function createMuscleStudio(host) {
  const state = { selected:null, planWeek:0, mode:null, assignmentsOpen:false, notice:'' };
  let model, plan, root = null, viewer = null, loading = null;

  const load = () => {
    const data = host.getData(), today = host.today();
    model = buildMuscleIntelligence(data, { today, periodDays:host.period() });
    plan = buildPlanComparison(data, { today, weeks:PLAN_WEEKS });
    if (!state.selected || !model.muscles[state.selected]) state.selected = Object.values(model.muscles).filter(item => item.lastDirect).sort((a, b) => b.lastDirect.localeCompare(a.lastDirect) || (b.directSets ?? 0) - (a.directSets ?? 0))[0]?.id ?? 'chest';
  };
  const describe = id => escape(`${MUSCLES[id].name}: ${summarize(model.muscles[id])}`);
  const caption = () => `<b>${escape(muscleName(state.selected))}</b><span>${escape(summarize(model.muscles[state.selected]))}</span>`;
  const figureOptions = () => ({ levels:muscleLevels(model.muscles), selected:state.selected, describe });
  const mode = () => state.mode ?? preferredMode({ setting:host.getData().settings?.muscleView, ...detectDevice() });

  function render() {
    load();
    return `<div class="ms16" data-muscle-studio>
      <div class="ms16-main">
        <section class="ms16-card ms16-stage" aria-label="Muskelmodell">
          <div class="ms16-toolbar"><div class="ms16-tabs" role="group" aria-label="Darstellung"><button type="button" data-body-mode="3d">3D</button><button type="button" data-body-mode="2d">2D</button></div>
            <div class="ms16-tabs" role="group" aria-label="Ansicht" data-only-3d>${VIEWS.map(([id, label]) => `<button type="button" data-body-view="${id}">${label}</button>`).join('')}</div></div>
          <div class="ms16-figure" data-figure></div>
          <div class="ms16-zoom" data-only-3d><button type="button" data-body-zoom="1.25" aria-label="Vergrößern">${icon('plus')}</button><button type="button" data-body-zoom="0.8" aria-label="Verkleinern">${icon('minus')}</button><button type="button" data-body-reset>Zurücksetzen</button></div>
          <p class="ms16-caption" data-caption aria-live="polite">${caption()}</p>
          <div class="ms16-legend"><span><i class="is-none"></i>Kein Eintrag</span><span><i class="is-indirect"></i>Nur indirekt</span><span><i class="is-1"></i><i class="is-2"></i><i class="is-3"></i><i class="is-4"></i>Direkte Sätze, wenige bis viele</span></div>
          <p class="ms16-note" data-figure-note></p>
        </section>
        <section class="ms16-card ms16-info" data-details aria-label="Muskeldetails">${renderDetails(model, state.selected)}</section>
        <div class="ms16-list-slot" data-overview>${renderOverview(model, state.selected)}</div>
      </div>
      <div data-plan-slot>${renderPlan(plan, state.planWeek)}</div>
      ${renderAssignments(host.getData(), model, state.assignmentsOpen)}
      ${renderQuality(model, plan)}
    </div>`;
  }

  function showFigure() {
    if (!root) return;
    const current = mode(), figure = root.querySelector('[data-figure]'), note = root.querySelector('[data-figure-note]');
    root.querySelectorAll('[data-body-mode]').forEach(button => { button.setAttribute('aria-pressed', String(button.dataset.bodyMode === current)); button.disabled = button.dataset.bodyMode === '3d' && detectDevice().webgl === 'none'; });
    figure.classList.toggle('is-map', current === '2d');
    root.querySelectorAll('[data-only-3d]').forEach(element => { element.hidden = current !== '3d'; });
    if (current === '2d') {
      figure.innerHTML = renderMuscleMap(figureOptions());
      note.textContent = `${state.notice || (detectDevice().webgl === 'none' ? 'Dieses Gerät unterstützt kein 3D.' : '')} Vereinfachte Körperkarte, keine medizinische Abbildung.`.trim();
      return;
    }
    note.textContent = 'Seitlich ziehen dreht den Körper, zwei Finger oder die Tasten zoomen, Antippen wählt einen Muskel. Vereinfachtes Modell, keine medizinische Abbildung.';
    if (viewer) { figure.replaceChildren(viewer.element); viewer.update(figureOptions()); markView(); return; }
    figure.innerHTML = '<p class="ms16-loading" role="status">3D-Körper wird geladen …</p>';
    loading ??= import('./body-3d.js').then(module => module.createBodyViewer({ onSelect:id => select(id, 'figure'), onView:markView, onLost:() => fallback('Die 3D-Darstellung wurde vom Gerät beendet.'), label:() => `3D-Körper. Ausgewählt: ${muscleName(state.selected)}. Pfeiltasten drehen, Plus und Minus zoomen.` }));
    loading.then(created => { viewer = created; showFigure(); viewer.reveal(state.selected); }, error => { console.warn('3D body unavailable:', error); loading = null; fallback('3D konnte auf diesem Gerät nicht gestartet werden.'); });
  }
  function fallback(message) { viewer = null; loading = null; state.mode = '2d'; state.notice = `${message} Du siehst die 2D-Karte.`; showFigure(); }
  function markView() { root?.querySelectorAll('[data-body-view]').forEach(button => button.setAttribute('aria-pressed', String(viewer?.view() === button.dataset.bodyView))); }

  function select(id, origin) {
    if (!model.muscles[id]) return;
    state.selected = id;
    root.querySelector('[data-details]').innerHTML = renderDetails(model, id);
    root.querySelector('[data-caption]').innerHTML = caption();
    root.querySelectorAll('[data-overview] [data-muscle-select]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.muscleSelect === id)));
    if (mode() === '2d') { showFigure(); if (origin === 'map') root.querySelector(`.ms16-region[data-muscle-select="${id}"]`)?.focus({ preventScroll:true }); }
    else { viewer?.update(figureOptions()); if (origin !== 'figure') viewer?.reveal(id); }
    if (origin === 'list') root.querySelector('.ms16-stage').scrollIntoView({ block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function onClick(event) {
    const target = event.target.closest('button, [data-muscle-select]');
    if (!target) return;
    const { dataset } = target;
    if (dataset.muscleSelect) select(dataset.muscleSelect, target.closest('[data-overview]') ? 'list' : 'map');
    else if (dataset.bodyMode) {
      state.mode = dataset.bodyMode; state.notice = '';
      const data = host.getData(); data.settings = { ...data.settings, muscleView:dataset.bodyMode }; host.save(); showFigure();
    }
    else if (dataset.bodyView) viewer?.show(dataset.bodyView);
    else if (dataset.bodyZoom) viewer?.zoom(Number(dataset.bodyZoom));
    else if ('bodyReset' in dataset) viewer?.reset();
    else if (dataset.planWeek) { state.planWeek = Number(dataset.planWeek); const slot = root.querySelector('[data-plan-slot]'); slot.innerHTML = renderPlan(plan, state.planWeek); slot.querySelector(`[data-plan-week="${state.planWeek}"]`).focus({ preventScroll:true }); }
    else if (dataset.assignmentRemove) {
      const data = host.getData(), { [dataset.assignmentRemove]:_removed, ...rest } = data.settings?.exerciseMuscles || {};
      data.settings = { ...data.settings, exerciseMuscles:rest }; state.assignmentsOpen = true; host.save('Eigene Zuordnung entfernt.'); host.rerender();
    }
    else if ('askAi' in dataset) host.askAI(`Analysiere mein Training und meine Muskelgruppen der letzten ${model.period.days} Tage.`);
  }
  function onSubmit(event) {
    if (!event.target.matches('[data-assignment-form]')) return;
    event.preventDefault();
    const form = new FormData(event.target), key = String(form.get('exercise'));
    const primary = [...new Set(form.getAll('primary').filter(id => MUSCLE_IDS.includes(id)))], secondary = [...new Set(form.getAll('secondary').filter(id => MUSCLE_IDS.includes(id) && !primary.includes(id)))];
    if (!key || !primary.length) return;
    const data = host.getData();
    data.settings = { ...data.settings, exerciseMuscles:{ ...data.settings?.exerciseMuscles, [key]:{ primary, secondary } } };
    state.assignmentsOpen = true; host.save('Zuordnung gespeichert.'); host.rerender();
  }
  const onKey = event => { const region = event.target.closest?.('.ms16-region'); if (region && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); select(region.dataset.muscleSelect, 'map'); } };

  return {
    render,
    /** Called by the host after every page render; without the page it only lets go. */
    mount(container) {
      root = container?.querySelector('[data-muscle-studio]') ?? null;
      if (!root) return;
      root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit); root.addEventListener('keydown', onKey);
      root.querySelector('[data-assignments]')?.addEventListener('toggle', event => { state.assignmentsOpen = event.target.open; });
      showFigure();
    },
  };
}
