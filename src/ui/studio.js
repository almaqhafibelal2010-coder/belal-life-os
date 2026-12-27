/**
 * Project Infinity Phase 18 — page "INFINITY AI".
 *
 * Four views: ask, history, data sources, memory and access. The calculation
 * lives in src/data/studio.js; this file only draws it and passes on what the
 * user does. Nothing is written without a click, and the cloud is only used
 * for a single request after the box was ticked for exactly that request.
 */
import { buildAIContext, buildPersonalAnalysis, cloudAIAvailability, createTaskProposal, renderProtocols, requestCloudAI } from '../data/ai-core.js';
import { COVERAGE_LABELS, renderEvidencePanel } from '../data/evidence-ai.js';
import { renderPersonalMemory } from '../data/personal-memory.js';
import { buildReasoningPlan, renderReasoningPanel } from '../data/reasoning-engine.js';
import { conversationsOf, forgetAll, forgetAnalysis, keepHistory, readStudio, rememberAnalysis } from '../data/studio-history.js';
import { QUESTION_LIMIT, STUDIO_AREAS, STUDIO_MODES, STUDIO_PERIODS, modeOf, precision, runStudio, sourceOverview, suggestAnalyses } from '../data/studio.js';
import { shift } from '../data/health-core.js';
import { count, date as longDate, number, shortDate, signed } from '../core/format.js';
import { escapeHTML as escape, fmtDate } from '../core/utils.js';
import { chart, ranking } from './charts.js';
import { icon } from './icons.js';

const VIEWS = [['ask', 'spark', 'Analyse'], ['history', 'history', 'Verlauf'], ['sources', 'database', 'Datenlage'], ['access', 'lock', 'Gedächtnis']];
const AREA_ICONS = { training:'dumbbell', sleep:'moon', recovery:'pulse', nutrition:'meal', hydration:'water', habits:'repeat', learning:'book', tasks:'check', finance:'wallet', tableTennis:'racket', goals:'flag' };
const AUDIT_KINDS = { conflict:['info', 'Widerspruch'], check:['search', 'Prüfen'], gap:['calendar', 'Lücke'], incomplete:['edit', 'Unvollständig'] };
const STATE_ICONS = { more:'rise', less:'fall', same:'steady' };
const items = texts => texts.map(text => `<li>${escape(text)}</li>`).join('');
const periodName = days => days === 365 ? '1 Jahr' : `${days} Tage`;
const when = at => new Date(at).toLocaleString('de-DE', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
const level = item => `<span class="st-level is-${item.level}"><i></i>${escape(item.levelLabel ?? COVERAGE_LABELS[item.level])}${item.stale ? ', veraltet' : ''}</span>`;
const lastEntry = item => item.last ? `, zuletzt ${longDate(item.last)}` : '';
const SHORT_LEVELS = { good:'Gut', partial:'Teilweise', insufficient:'Zu wenig', none:'Keine' };
const amount = (row, part) => part.n ? `${number(part.value, precision(row.figure))}${row.figure.unit ? ` ${row.figure.unit}` : ''}` : '–';

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

function drawChart(spec) {
  const options = { items:spec.items, label:spec.title, unit:spec.unit, digits:spec.digits, type:spec.type, zero:spec.zero !== false, column:spec.column, empty:'Für diesen Zeitraum gibt es keine Einträge.' };
  const body = spec.kind === 'ranking' ? ranking(spec.items, { unit:spec.unit, digits:spec.digits, of:spec.of }) : chart(spec.kind === 'compare' ? { ...options, series:spec.series, colors:['var(--gold)', 'var(--data-before)'] } : options);
  return `<section class="mlx-card st-chart"><div class="card-head"><div><h3 class="card-title">${escape(spec.title)}</h3>${spec.note ? `<p class="card-subtitle">${escape(spec.note)}</p>` : ''}</div></div>${body}</section>`;
}

function statsTable(result) {
  if (!result.stats.length) return '';
  const compared = result.stats.some(row => !row.reason), edge = (row, part) => part ? `${number(part.value, precision(row.figure))} <small>${shortDate(part.date)}</small>` : '–';
  const other = result.other?.label ?? 'davor';
  const main = `<div class="mlx-scroll"><table class="mlx-table st-stats"><thead><tr><th scope="col">Kennzahl</th><th scope="col">Zeitraum</th><th scope="col">${escape(other[0].toUpperCase() + other.slice(1))}</th><th scope="col">Veränderung</th></tr></thead><tbody>${result.stats.map(row => `<tr><th scope="row">${escape(row.figure.label)}</th><td><b>${amount(row, row.now)}</b><small>${count(row.now.n, 'Tag', 'Tage')}</small></td><td>${amount(row, row.before)}<small>${count(row.before.n, 'Tag', 'Tage')}</small></td><td>${row.reason ? '<span class="st-open">nicht vergleichbar</span>' : `<span class="st-change">${icon(STATE_ICONS[row.state])}${row.state === 'same' ? 'etwa gleich' : signed(row.change)}</span>`}</td></tr>`).join('')}</tbody></table></div>`;
  const spread = `<details class="mlx-details"><summary>Mittelwert, Median und Streuung</summary><div class="mlx-scroll"><table class="mlx-table"><thead><tr><th scope="col">Je Tag mit Eintrag</th><th scope="col">Mittel</th><th scope="col">Median</th><th scope="col">Niedrigster</th><th scope="col">Höchster</th><th scope="col">Streuung</th></tr></thead><tbody>${result.stats.filter(row => row.now.n).map(row => `<tr><th scope="row">${escape(row.figure.label)}</th><td>${number(row.now.mean, row.figure.digits ? 2 : 1)}</td><td>${number(row.now.median, row.figure.digits ? 2 : 1)}</td><td>${edge(row, row.now.low)}</td><td>${edge(row, row.now.high)}</td><td>${row.now.spread === null ? '–' : `± ${number(row.now.spread, row.figure.digits ? 2 : 1)}`}</td></tr>`).join('')}</tbody></table></div></details>`;
  return `<section class="mlx-card"><h3 class="card-title">Statistische Werte</h3>${compared || result.mode !== 'quick' ? main : ''}${result.stats.some(row => row.now.n) ? spread : ''}</section>`;
}

const auditView = audit => `<div class="st-audit">${audit.groups.map(group => `<section class="mlx-card"><div class="card-head"><h3 class="card-title">${icon(AREA_ICONS[group.id])}${escape(group.label)}</h3>${level(group)}</div>
    ${group.items.length ? `<ul class="st-issues">${group.items.map(item => `<li data-kind="${item.kind}">${icon(AUDIT_KINDS[item.kind][0])}<div><small>${AUDIT_KINDS[item.kind][1]}</small>${escape(item.text)}</div></li>`).join('')}</ul>` : `<p class="mlx-hint">${group.level === 'none' ? 'Hier ist noch nichts eingetragen.' : 'Keine Lücken oder Widersprüche gefunden.'}</p>`}
    <button type="button" class="btn quiet" data-page="${group.page}">Bereich öffnen</button></section>`).join('')}</div>`;

const planView = plan => `<section class="mlx-card"><h3 class="card-title">Die nächsten sieben Tage</h3><ol class="st-week">${plan.week.map((day, index) => {
  const rows = [...day.exams.map(row => ['book', row.title, row.type || 'Prüfung']), ...day.events.map(row => ['calendar', row.title, row.start ? `${row.start}${row.end ? ` bis ${row.end}` : ''}` : 'ohne Uhrzeit']), ...day.tasks.map(row => ['check', row.title, 'Aufgabe']), ...(day.exercises.length ? [['dumbbell', `${count(day.exercises.length, 'Übung', 'Übungen')} im Trainingsplan`, 'Planvorlage']] : [])];
  return `<li><div class="st-day"><b>${index === 0 ? 'Heute' : escape(fmtDate(day.date, { weekday:'long' }))}</b><small>${escape(fmtDate(day.date, { day:'numeric', month:'long' }))}</small></div>${rows.length ? `<ul>${rows.map(([symbol, title, note]) => `<li>${icon(symbol)}<span>${escape(title)}</span><small>${escape(note)}</small></li>`).join('')}</ul>` : '<p class="mlx-hint">Nichts eingetragen</p>'}</li>`;
}).join('')}</ol></section>`;

const textBlock = (title, texts, symbol) => texts.length ? `<section class="st-block"><h3>${icon(symbol)}${title}</h3><ul>${items(texts.slice(0, 5))}</ul>${texts.length > 5 ? `<details class="mlx-details"><summary>${number(texts.length - 5)} weitere</summary><ul>${items(texts.slice(5))}</ul></details>` : ''}</section>` : '';
const factLine = fact => `<li>${escape(fact.text)}${fact.evidence.map(ref => `<span class="ai15-ref">${escape(ref)}</span>`).join('')}</li>`;
const factBlock = facts => `<section class="st-block"><h3>${icon('file')}Dokumentierte Fakten</h3>${facts.length ? `<ul>${facts.slice(0, 6).map(factLine).join('')}</ul>${facts.length > 6 ? `<details class="mlx-details"><summary>${number(facts.length - 6)} weitere</summary><ul>${facts.slice(6).map(factLine).join('')}</ul></details>` : ''}` : '<p class="mlx-hint">Dazu ist im Zeitraum nichts eingetragen.</p>'}</section>`;

export function renderResult(result, { notice = '', cloud = null } = {}) {
  if (!result.ok) return `<section class="mlx-card st-empty">${icon('info')}<p>${escape(result.text)}</p></section>`;
  const mode = modeOf(result.mode), facts = cloud?.facts ?? result.facts, interpretation = cloud?.interpretation ?? result.interpretation, limits = cloud?.limits ?? result.limits;
  return `<article class="st-result" aria-labelledby="studioHeading">
    <header class="st-head"><div class="st-tags"><span class="pill">${icon(mode.icon)}${mode.name}</span><span class="pill">${longDate(result.period.start)} bis ${longDate(result.period.end)}</span>${result.other ? `<span class="pill">gegen ${longDate(result.other.start)} bis ${longDate(result.other.end)}</span>` : ''}<span class="pill">${result.allAreas ? 'Alle Bereiche' : escape(result.areaLabels.join(', '))}</span>${cloud ? `<span class="pill">${icon('cloud')}Mit Cloud-KI</span>` : ''}</div>
      <h2 id="studioHeading" tabindex="-1">${escape(result.question || mode.name)}</h2>
      ${result.inherited ? '<p class="mlx-hint">Bereich und Zeitraum aus deiner letzten Frage übernommen.</p>' : ''}${result.adjusted ? `<p class="mlx-hint">Ausgewertet wird in festen Zeiträumen. Am nächsten kommen ${periodName(result.period.days)}.</p>` : ''}
      ${notice ? `<p class="ai15-notice" role="status">${escape(notice)}</p>` : ''}</header>
    <section class="mlx-card st-summary"><div class="st-summary-head"><h3>Zusammenfassung</h3>${level({ level:result.confidence.level, levelLabel:result.confidence.label })}</div>${cloud ? `<p>${escape(cloud.answer)}</p>` : result.summary.length ? result.summary.map(text => `<p>${escape(text)}</p>`).join('') : '<p>Zu dieser Frage ist im Zeitraum nichts eingetragen.</p>'}</section>
    ${result.plan ? planView(result.plan) : ''}${result.audit ? auditView(result.audit) : ''}
    ${result.charts.length ? `<div class="st-charts${result.charts.length === 1 ? ' is-one' : ''}">${result.charts.map(drawChart).join('')}</div>` : ''}
    ${statsTable(result)}
    <section class="mlx-card st-blocks">${factBlock(facts)}${textBlock('Entwicklungen', result.developments, 'trend')}${textBlock('Auffälligkeiten', result.findings, 'search')}${textBlock('Einordnung', interpretation, 'compass')}${textBlock('Grenzen der Aussage', limits, 'info')}</section>
    ${result.steps.length ? `<section class="mlx-card st-steps"><h3 class="card-title">Nächste sinnvolle Schritte</h3><ul>${result.steps.map((step, index) => `<li><span>${escape(step.text)}</span><button type="button" class="btn small" ${step.task || step.rerun ? `data-studio-step="${index}"` : `data-page="${step.page}"`}>${escape(step.label)}</button></li>`).join('')}</ul></section>` : ''}
    ${result.protocol ? `<details class="mlx-card st-protocol"><summary>Ausführliche Protokollauswertung</summary><p>${escape(result.protocol)}</p></details>` : ''}
    <details class="mlx-card st-sources"><summary>Verwendete Datenquellen und Belege</summary>${renderEvidencePanel(result.evidence)}</details>
  </article>`;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * @param host { getData, update(change, message), today, eventsOn, newId, toast, confirm, open(page), rerender, addTask(title) }
 *             `update` receives a function that gets the settings and returns new ones
 */
export function createStudio(host, root = document) {
  const state = { view:'ask', mode:null, areas:[], days:null, against:'previous', date:'', question:'', result:null, cloud:null, notice:'', proposal:null, saved:'', thread:null, previous:null, busy:false };
  const find = selector => root.querySelector(selector), on = () => root.getElementById('appContent')?.dataset.view === 'ai';
  const history = () => readStudio(host.getData().settings);
  const chosenAgainst = () => state.against === 'date' ? state.date : state.against;

  const scopeView = () => `<div class="st-modes" role="group" aria-label="Art der Analyse">${STUDIO_MODES.map(mode => `<button type="button" data-studio-pick="mode:${mode.id}" aria-pressed="${state.mode === mode.id}">${icon(mode.icon)}<span>${mode.name}</span></button>`).join('')}</div>
      <p class="mlx-hint st-explain">${state.mode ? escape(modeOf(state.mode).text) : 'Ohne Auswahl richtet sich die Analyse nach deiner Frage.'}</p>
      <div class="st-areas" role="group" aria-label="Lebensbereiche">${STUDIO_AREAS.map(area => `<button type="button" data-studio-pick="area:${area.id}" aria-pressed="${state.areas.includes(area.id)}">${escape(area.label)}</button>`).join('')}</div>
      <div class="st-period"><div class="mlx-switch" role="group" aria-label="Zeitraum"><button type="button" data-studio-pick="days:" aria-pressed="${state.days === null}">Automatisch</button>${STUDIO_PERIODS.map(days => `<button type="button" data-studio-pick="days:${days}" aria-pressed="${state.days === days}">${periodName(days)}</button>`).join('')}</div>
      ${state.mode === 'compare' ? `<div class="st-against"><label for="studioAgainst">Vergleichen mit</label><select id="studioAgainst"><option value="previous"${state.against === 'previous' ? ' selected' : ''}>Zeitraum davor</option><option value="year"${state.against === 'year' ? ' selected' : ''}>Ein Jahr davor</option><option value="date"${state.against === 'date' ? ' selected' : ''}>Eigener Beginn</option></select>${state.against === 'date' ? `<label class="sr-only" for="studioDate">Beginn des zweiten Zeitraums</label><input type="date" id="studioDate" value="${escape(state.date)}" max="${host.today()}">` : ''}</div>` : ''}</div>`;

  const suggestionsView = () => `<section class="st-suggest"><h2>Vorschläge aus deinen Daten</h2><div>${suggestAnalyses(host.getData(), host.today()).map(item => `<button type="button" data-studio-ask="${escape(item.question)}" data-studio-mode="${item.mode}" data-studio-areas="${item.areas.join(',')}" data-studio-days="${item.periodDays}"><span class="mlx-symbol">${icon(modeOf(item.mode).icon)}</span><span><b>${escape(item.question)}</b><small>${modeOf(item.mode).name}</small></span></button>`).join('')}</div></section>`;
  const earlierView = () => {
    const rows = state.thread ? conversationsOf(history().history).find(thread => thread.id === state.thread)?.entries.filter(row => row.id !== state.saved) ?? [] : [];
    return rows.length ? `<section class="st-earlier" aria-label="Frühere Fragen in diesem Gespräch">${rows.map(row => `<details><summary>${escape(row.question || modeOf(row.mode).name)}</summary><div><ul>${items(row.summary)}</ul></div></details>`).join('')}</section>` : '';
  };
  const proposalView = () => state.proposal ? `<section class="mlx-card st-proposal"><div><h3 class="card-title">Neue Aufgabe für heute</h3><p>${escape(state.proposal)}</p></div><div class="mlx-actions"><button type="button" class="btn primary" data-studio-confirm>Aufgabe anlegen</button><button type="button" class="btn" data-studio-cancel>Abbrechen</button></div></section>` : '';
  const outputView = () => `${proposalView()}${state.busy ? '<section class="mlx-card st-empty" role="status"><span class="st-wait"></span><p>Anfrage wird mit deiner Freigabe gesendet …</p></section>' : ''}${state.result ? `${earlierView()}${renderResult(state.result, { notice:state.notice, cloud:state.cloud })}` : ''}${!state.result && !state.busy ? suggestionsView() : ''}`;

  const railView = () => {
    const recent = history().history.slice(0, 4);
    return `<aside class="st-rail"><section class="mlx-card"><div class="card-head"><h2 class="card-title">Datenlage</h2><button type="button" class="btn quiet" data-studio-view="sources">Alle</button></div><ul class="st-rail-list">${sourceOverview(host.getData(), host.today()).map(item => `<li><span>${escape(item.label)}</span>${level({ ...item, levelLabel:SHORT_LEVELS[item.level], stale:false })}</li>`).join('')}</ul><p class="mlx-hint">Datenabdeckung der letzten 28 Tage</p></section>
      ${recent.length ? `<section class="mlx-card"><div class="card-head"><h2 class="card-title">Zuletzt gefragt</h2><button type="button" class="btn quiet" data-studio-view="history">Verlauf</button></div><ul class="st-recent">${recent.map(row => `<li><button type="button" data-studio-again="${escape(row.id)}"><b>${escape(row.question || modeOf(row.mode).name)}</b><small>${modeOf(row.mode).name}, ${when(row.at)}</small></button></li>`).join('')}</ul></section>` : ''}</aside>`;
  };
  const askView = () => {
    const cloud = cloudAIAvailability();
    return `<div class="st-grid"><div class="st-main"><form id="studioForm" class="mlx-card st-composer"><label class="sr-only" for="studioQuestion">Deine Frage</label><textarea id="studioQuestion" maxlength="${QUESTION_LIMIT}" rows="2" placeholder="Was möchtest du über deine Daten wissen?">${escape(state.question)}</textarea>
        <div id="studioScope">${scopeView()}</div>
        <div class="st-send">${cloud ? '<label class="st-consent"><input type="checkbox" id="studioConsent"><span>Diese eine Frage zusätzlich an die Cloud-KI senden. Übertragen werden die Frage, Kennzahlen der gewählten Bereiche und passende Notizen aus dem Gedächtnis. Nicht übertragen werden Journaltexte, Profilangaben, Mahlzeitennotizen und Buchungstitel.</span></label>' : `<p class="mlx-hint">${icon('lock')}Die Auswertung läuft auf diesem Gerät. Es wird nichts gesendet.</p>`}<div class="mlx-actions"><button type="button" class="btn quiet" data-studio-new${state.thread ? '' : ' hidden'}>Neues Gespräch</button><button type="submit" class="btn primary">${icon('spark')}Auswerten</button></div></div></form>
      <div id="studioOutput" aria-live="polite">${outputView()}</div></div>${railView()}</div>`;
  };

  const historyView = () => {
    const { keep, history:rows } = history(), threads = conversationsOf(rows);
    return `<section class="mlx-card st-keep"><label class="mlx-check"><input type="checkbox" id="studioKeep"${keep ? ' checked' : ''}><span><b>Verlauf speichern</b><small>Gespeichert werden Frage, Auswahl und Kurzfassung. Alles bleibt in diesem Browser und in deinen eigenen Sicherungen.</small></span></label>${rows.length ? `<button type="button" class="btn danger" data-studio-clear>${icon('trash')}Verlauf löschen</button>` : ''}</section>
      ${threads.length ? threads.map(thread => `<section class="mlx-card st-conversation"><div class="card-head"><div><h2 class="card-title">${escape(thread.entries[0].question || modeOf(thread.entries[0].mode).name)}</h2><p class="card-subtitle">${when(thread.entries[0].at)}, ${count(thread.entries.length, 'Frage', 'Fragen')}</p></div></div>
        <ol>${thread.entries.map(row => `<li><div><small>${modeOf(row.mode).name}, ${periodName(row.days)}${row.source === 'cloud' ? ', mit Cloud-KI' : ''}</small>${thread.entries.length > 1 ? `<b>${escape(row.question || modeOf(row.mode).name)}</b>` : ''}<ul>${items(row.summary)}</ul></div><div class="mlx-actions"><button type="button" class="btn small" data-studio-again="${escape(row.id)}">Neu auswerten</button><button type="button" class="mlx-icon-button" data-studio-forget="${escape(row.id)}" aria-label="Diese Analyse löschen">${icon('trash')}</button></div></li>`).join('')}</ol></section>`).join('')
      : `<div class="mlx-empty">${keep ? 'Noch keine Analysen. Deine Fragen erscheinen hier, sobald du etwas auswertest.' : 'Der Verlauf ist ausgeschaltet.'}</div>`}`;
  };
  const sourcesView = () => `<section class="mlx-card"><div class="card-head"><div><h2 class="card-title">Datenquellen</h2><p class="card-subtitle">Was in den letzten 28 Tagen eingetragen ist. Die Einstufung folgt festen Regeln und bewertet nicht dich.</p></div><button type="button" class="btn" data-studio-ask="Wo fehlen Einträge oder gibt es Widersprüche?" data-studio-mode="audit" data-studio-areas="" data-studio-days="28">${icon('review')}Alles prüfen</button></div>
      <ul class="st-source-list">${sourceOverview(host.getData(), host.today()).map(item => `<li><span class="mlx-symbol">${icon(AREA_ICONS[item.id])}</span><div><b>${escape(item.label)}</b><small>${item.kind === 'daily' || item.kind === 'activity' ? `${number(item.activeDays)} von 28 Tagen` : count(item.records, 'Eintrag', 'Einträge')}${lastEntry(item)}</small></div>${level(item)}<button type="button" class="mlx-icon-button" data-page="${item.page}" aria-label="${escape(item.label)} öffnen">${icon('chevron')}</button></li>`).join('')}</ul></section>
      ${renderProtocols(host.getData(), host.today())}`;
  const accessView = () => {
    const cloud = cloudAIAvailability();
    const data = host.getData(), today = host.today();
    return `${renderPersonalMemory(data.settings?.personalMemory ?? [])}
      <div class="st-two"><section class="mlx-card"><h2 class="card-title">Was INFINITY AI darf</h2><ul class="st-rights"><li>${icon('check')}<span>Deine Einträge auf diesem Gerät auswerten</span></li><li>${icon('check')}<span>Eine neue Aufgabe vorschlagen. Schreib dafür „Aufgabe: …“</span></li><li>${icon('lock')}<span>Etwas speichern nur, wenn du es bestätigst</span></li><li>${icon('close')}<span>Einträge ändern oder löschen kann sie nicht</span></li></ul></section>
      <section class="mlx-card"><h2 class="card-title">Cloud-KI</h2><p class="st-status">${cloud ? 'Server und Anmeldung sind eingerichtet.' : 'Noch nicht aktiviert'}</p><p class="mlx-hint">${cloud ? 'Unter jeder Frage kannst du einzeln freigeben, dass sie gesendet wird. Die Freigabe wird nicht gespeichert.' : 'Die Schnittstelle zu OpenAI ist vorbereitet. Es fehlen noch ein geschützter Server, die Anmeldung und die Schlüssel auf dem Server. Im Browser wird nie ein Schlüssel gespeichert.'}</p></section></div>
      ${renderReasoningPanel(buildReasoningPlan('vollständige ganzheitliche Analyse', buildPersonalAnalysis(data, 28, today), buildAIContext(data, today, 28)))}`;
  };

  const render = () => `<div class="mlx-page st"><header class="page-heading"><div><h1>INFINITY AI</h1><p>Frag nach deinen Daten. Ausgewertet wird nur, was du eingetragen hast.</p></div></header>
      <nav class="mlx-switch st-views" aria-label="Ansichten von INFINITY AI">${VIEWS.map(([id, symbol, name]) => `<button type="button" data-studio-view="${id}" aria-pressed="${state.view === id}">${icon(symbol)}<span>${name}</span></button>`).join('')}</nav>
      ${{ ask:askView, history:historyView, sources:sourcesView, access:accessView }[state.view]()}</div>`;

  const readQuestion = () => { const field = find('#studioQuestion'); if (field) state.question = field.value; };
  const drawScope = focus => { const box = find('#studioScope'); if (!box) return; box.innerHTML = scopeView(); if (focus) box.querySelector(focus)?.focus(); };
  const drawOutput = () => { const box = find('#studioOutput'), fresh = find('[data-studio-new]'); if (box) box.innerHTML = outputView(); if (fresh) fresh.hidden = !state.thread; };
  const redraw = () => { readQuestion(); host.rerender(); };
  const showResult = () => {
    const heading = find('#studioHeading') ?? find('#studioOutput');
    heading?.scrollIntoView({ block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    heading?.focus?.({ preventScroll:true });
  };

  async function run(consent = false) {
    if (state.busy) return;
    const proposal = createTaskProposal(state.question, host.today());
    state.proposal = null; state.cloud = null; state.notice = '';
    if (proposal) { state.proposal = proposal.title; state.result = null; drawOutput(); find('[data-studio-confirm]')?.focus(); return; }
    if (state.mode === 'compare' && state.against === 'date' && !state.date) { host.toast('Wähle zuerst den Beginn des zweiten Zeitraums.'); find('#studioDate')?.focus(); return; }
    const result = runStudio(host.getData(), { question:state.question, mode:state.mode, areas:state.areas, periodDays:state.days, against:chosenAgainst(), previous:state.previous }, { today:host.today(), eventsOn:host.eventsOn });
    state.result = result; state.saved = '';
    if (result.ok && consent && cloudAIAvailability()) {
      state.busy = true; state.result = null; drawOutput();
      try {
        const answer = await requestCloudAI(result.message, result.evidence, true);
        state.cloud = { answer:answer.answer, ...answer.sections };
      } catch (error) {
        // A failing cloud request must never block the analysis on this device.
        const unclear = error?.name === 'TimeoutError' || error?.name === 'AbortError' || error instanceof TypeError;
        state.notice = `${unclear ? 'Der KI-Server war nicht erreichbar. Es ist nicht sicher, ob die Anfrage angekommen ist.' : error.message} Hier ist stattdessen die Auswertung auf diesem Gerät.`;
      } finally { state.busy = false; state.result = result; }
    }
    if (result.ok) {
      state.saved = host.newId(); state.thread ??= state.saved; state.previous = { areas:result.areas, days:result.period.days };
      host.update(settings => rememberAnalysis(settings, { id:state.saved, thread:state.thread, at:new Date().toISOString(), mode:result.mode, question:result.question, areas:result.areas, days:result.period.days, against:result.mode === 'compare' ? chosenAgainst() : 'previous', summary:state.cloud ? [state.cloud.answer] : result.summary, confidence:result.confidence.label, source:state.cloud ? 'cloud' : 'local' }));
    }
    if (!on() || state.view !== 'ask') return;
    drawOutput(); showResult();
  }

  /** Opens the page with a question from anywhere in the app. */
  function ask(question, { mode = null, areas = [], days = null, against = 'previous', start = true, fresh = true } = {}) {
    Object.assign(state, { view:'ask', question, mode, areas:[...areas], days, proposal:null, against:['previous', 'year'].includes(against) ? against : 'date', date:['previous', 'year'].includes(against) ? '' : against });
    if (fresh) Object.assign(state, { thread:null, previous:null, result:null });
    host.open('ai');
    if (start) run(); else { const field = find('#studioQuestion'); field?.focus(); field?.setSelectionRange(field.value.length, field.value.length); }
  }
  const numberOf = text => STUDIO_PERIODS.includes(Number(text)) ? Number(text) : null;

  function mount() {
    root.addEventListener('click', event => {
      const hit = name => event.target.closest?.(`[data-studio-${name}]`);
      let target;
      if ((target = hit('ask'))) return ask(target.dataset.studioAsk, { mode:target.dataset.studioMode || null, areas:(target.dataset.studioAreas || '').split(',').filter(Boolean), days:numberOf(target.dataset.studioDays) });
      if (!on()) return;
      if ((target = hit('view'))) { readQuestion(); state.view = target.dataset.studioView; host.rerender(); find(`.st-views [data-studio-view="${state.view}"]`)?.focus(); return; }
      if ((target = hit('pick'))) {
        const [kind, value] = target.dataset.studioPick.split(':');
        if (kind === 'mode') state.mode = state.mode === value ? null : value;
        if (kind === 'area') state.areas = state.areas.includes(value) ? state.areas.filter(id => id !== value) : [...state.areas, value];
        if (kind === 'days') state.days = numberOf(value);
        drawScope(`[data-studio-pick="${target.dataset.studioPick}"]`); return;
      }
      if ((target = hit('step'))) {
        const step = state.result?.steps[Number(target.dataset.studioStep)];
        if (step?.task) { state.proposal = step.task; drawOutput(); const button = find('[data-studio-confirm]'); button?.scrollIntoView({ block:'center' }); button?.focus({ preventScroll:true }); }
        if (step?.rerun) { const { areas, question } = state.result; ask(question, { mode:step.rerun.mode, areas, days:step.rerun.periodDays, fresh:false }); }
        return;
      }
      if (hit('confirm')) { const title = state.proposal; state.proposal = null; host.addTask(title); state.question = state.question.match(/^\s*(?:aufgabe|task)\s*:/i) ? '' : state.question; const field = find('#studioQuestion'); if (field) field.value = state.question; drawOutput(); return; }
      if (hit('cancel')) { state.proposal = null; drawOutput(); find('#studioQuestion')?.focus(); return; }
      if (hit('new')) { Object.assign(state, { thread:null, previous:null, result:null, question:'', mode:null, areas:[], days:null, against:'previous', date:'' }); host.rerender(); root.defaultView?.scrollTo(0, 0); find('#studioQuestion')?.focus(); return; }
      if ((target = hit('again'))) { const row = history().history.find(item => item.id === target.dataset.studioAgain); if (row) ask(row.question, { mode:row.mode, areas:row.areas, days:row.days, against:row.against }); return; }
      if ((target = hit('forget'))) { host.update(settings => forgetAnalysis(settings, target.dataset.studioForget), 'Analyse gelöscht.'); redraw(); return; }
      if (hit('clear') && host.confirm('Den ganzen Verlauf der Analysen löschen? Deine Einträge bleiben erhalten.')) { host.update(forgetAll, 'Verlauf gelöscht.'); state.thread = null; redraw(); }
    });
    root.addEventListener('change', event => {
      if (event.target.id === 'studioAgainst') { state.against = event.target.value; if (state.against === 'date' && !state.date) state.date = shift(host.today(), -2 * (state.days ?? 28) + 1); drawScope('#studioAgainst'); }
      if (event.target.id === 'studioDate') state.date = event.target.value;
      if (event.target.id === 'studioKeep') host.update(settings => keepHistory(settings, event.target.checked), event.target.checked ? 'Neue Analysen werden gespeichert.' : 'Neue Analysen werden nicht mehr gespeichert.');
    });
    root.addEventListener('submit', event => {
      if (event.target.id === 'dashAsk') { event.preventDefault(); const text = find('#dashQuestion').value.trim(); if (text) ask(text); else find('#dashQuestion').focus(); return; }
      if (event.target.id !== 'studioForm') return;
      event.preventDefault(); readQuestion();
      // The consent covers exactly one request and is cleared at once.
      const box = find('#studioConsent'), consent = box?.checked === true;
      if (box) box.checked = false;
      if (!state.question.trim() && !state.mode && !state.areas.length) { find('#studioQuestion').focus(); host.toast('Schreib eine Frage oder wähle eine Analyse.'); return; }
      run(consent);
    });
    root.addEventListener('keydown', event => { if (event.target.id === 'studioQuestion' && event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); event.target.form.requestSubmit(); } });
  }
  return { render, mount, ask };
}
