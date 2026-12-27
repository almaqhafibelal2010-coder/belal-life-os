/**
 * Project Infinity Phase 18 — AI Intelligence Studio.
 *
 * One question becomes one structured result: summary, documented facts,
 * statistics, developments, notable points, interpretation, limits, next steps
 * and sources. Six kinds of analysis decide which of these parts matter.
 *
 * Everything is calculated on this device from stored entries. Scope and
 * evidence come from the same functions that prepare a cloud request, so the
 * two can never disagree about what was used.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { count, date as longDate, number, shortDate, signed } from '../core/format.js';
import { isISODate } from '../core/utils.js';
import { answerLocally } from './ai-core.js';
import { prepareEvidenceData } from './evidence-ai.js';
import { above, datesFrom, daysBetween, inWindow, isRecord, list, numeric, shift, total, weekdayOf } from './health-core.js';
import { buildHealthReview } from './health-review.js';
import { describeMissing, describeObservation, describeRelation, relationLabel } from './health-texts.js';
import { collectNights } from './sleep-intelligence.js';
import { DOMAIN_IDS, DOMAIN_LABELS, classifyAIIntent } from './reasoning-engine.js';
import { STUDIO_FIGURES, compareFigure, describeFigure, developmentOf, longestGap, sideBySide, strongestExercise, timeline } from './studio-series.js';

export const STUDIO_MODES = Object.freeze([
  { id:'quick', name:'Kurzanalyse', icon:'spark', days:28, text:'Eine knappe Antwort auf eine konkrete Frage.' },
  { id:'deep', name:'Tiefenanalyse', icon:'layers', days:28, text:'Mehrere Bereiche im Zusammenhang, mit allen Belegen.' },
  { id:'trend', name:'Trend', icon:'trend', days:90, text:'Wie sich etwas über längere Zeit entwickelt hat.' },
  { id:'compare', name:'Vergleich', icon:'chart', days:28, text:'Zwei gleich lange Zeiträume nebeneinander.' },
  { id:'audit', name:'Datenprüfung', icon:'review', days:28, text:'Lücken, Widersprüche und unvollständige Einträge.' },
  { id:'plan', name:'Planungshilfe', icon:'calendar', days:28, text:'Was für die nächsten sieben Tage eingetragen ist.' },
]);
export const modeOf = id => STUDIO_MODES.find(mode => mode.id === id) ?? STUDIO_MODES[0];
export const STUDIO_PERIODS = Object.freeze([7, 28, 90, 365]);
export const STUDIO_AREAS = Object.freeze(DOMAIN_IDS.map(id => ({ id, label:DOMAIN_LABELS[id] })));
export const QUESTION_LIMIT = 900;
const PLAN_DAYS = 7;
const PLAN_AREAS = ['tasks', 'learning', 'training', 'goals'];
const AREA_PAGES = { training:'fitness', sleep:'sleep', recovery:'today', nutrition:'nutrition', hydration:'health', habits:'habits', learning:'academics', tasks:'planner', finance:'finance', tableTennis:'tennis', goals:'vision' };
const DAILY_AREAS = ['sleep', 'recovery', 'nutrition', 'hydration'];

// ---------------------------------------------------------------------------
// Scope: which kind of analysis, which areas, which period
// ---------------------------------------------------------------------------

const plain = text => String(text ?? '').toLocaleLowerCase('de-DE').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const MODE_WORDS = [
  ['audit', /\b(?:luecken?|widersprue?ch\w*|datenqualitaet|datenpruefung|unvollstaendig\w*)\b|\bfehl(?:en|t)\b.*\b(?:eintraege?|eintrag|daten)\b|\b(?:eintraege?|daten)\b.*\bfehl(?:en|t)\b|\bpruef\w*\b.*\b(?:daten|eintraege)\b/],
  ['compare', /\bvergleich\w*|\bverglichen\b|\bgegenueber\b|\bunterschied\w*|\b(?:als|wie) (?:davor|vorher|letzte[nr]?|im letzten|vor einem)\b/],
  ['trend', /\btrends?\b|\bentwickl\w*|\bentwickelt\b|\bverlauf\b|\blangfristig\w*|\bueber die zeit\b/],
  ['plan', /\bplan(?:e|en|ung)\b|\bpriorisier\w*|\bprioritaet\w*|\b(?:naechste|kommende)[nr]? (?:tage?n?|woche)\b|\bsteht\b.*\ban\b/],
  ['deep', /\bganzheitlich\w*|\bgesamt\w*|\bzusammenhae?ng\w*|\bausfuehrlich\w*|\bumfassend\w*|\btiefen\w*|\b(?:alle|welche) (?:lebens)?bereiche\b|\bvollstaendig\w*/],
];
/** Picks the kind of analysis from the wording; "quick" when nothing points elsewhere. */
export const detectMode = question => MODE_WORDS.find(([, pattern]) => pattern.test(plain(question)))?.[0] ?? 'quick';

/**
 * Turns question, chosen areas and chosen period into one sentence that also
 * the server can read. What the question itself says always wins over a choice.
 */
export function scopeQuestion({ question = '', mode = null, areas = [], periodDays = null, previous = null }) {
  const text = String(question).replace(/\s+/g, ' ').trim().slice(0, QUESTION_LIMIT), chosen = mode ?? (text ? detectMode(text) : 'quick'), own = classifyAIIntent(text);
  const picked = areas.filter(id => DOMAIN_IDS.includes(id));
  // A follow-up such as "und davor?" keeps the areas of the last question; an audit or a plan has areas of its own.
  const follows = !picked.length && !own.domains.length && previous?.areas?.length > 0 && !['deep', 'audit', 'plan'].includes(chosen);
  const extra = picked.length ? picked : chosen === 'plan' ? PLAN_AREAS : own.domains.length ? [] : ['deep', 'audit'].includes(chosen) ? DOMAIN_IDS : follows ? previous.areas : [];
  const missing = extra.filter(id => !own.domains.some(domain => domain.id === id));
  const days = STUDIO_PERIODS.includes(periodDays) ? periodDays : follows && STUDIO_PERIODS.includes(previous.days) && mode === null && chosen === 'quick' ? previous.days : modeOf(chosen).days;
  const build = ids => [text || 'Auswertung.', ...(ids.length ? [ids.length === DOMAIN_IDS.length ? 'Ausgewählt: alle Bereiche.' : `Ausgewählt: ${ids.map(id => DOMAIN_LABELS[id]).join(', ')}.`] : []), ...(own.period.source === 'default' ? [`Zeitraum: letzte ${days} Tage.`] : [])].join(' ');
  // A word such as "planen" only stands for tasks as long as no area is named, so then all of them are named.
  const first = build(missing), complete = extra.every(id => classifyAIIntent(first).domains.some(domain => domain.id === id));
  const message = complete ? first : build(extra), route = classifyAIIntent(message);
  return { text, mode:chosen, message, areas:route.domains.map(domain => domain.id), days:route.periodDays, adjusted:route.period.adjusted, inherited:Boolean(follows), needsArea:route.needsClarification };
}

/** A development can only start with the first entry; at least three weeks are needed. */
function documentedPart(values, period) {
  const first = [...values.keys()].filter(date => date >= period.start && date <= period.end).sort()[0];
  return first && first <= shift(period.end, -20) ? { start:first, end:period.end } : period;
}

/** The second period of a comparison. It must be over before the first one starts. */
export function otherPeriod(now, against = 'previous') {
  const length = daysBetween(now.start, now.end) + 1;
  if (against === 'year') return { start:shift(now.start, -364), end:shift(now.end, -364), label:'ein Jahr davor', name:'Ein Jahr davor' };
  if (isISODate(against)) {
    const end = shift(against, length - 1);
    return end < now.start ? { start:against, end, label:`ab ${longDate(against)}`, name:`Ab ${longDate(against)}` } : { error:`Der zweite Zeitraum überschneidet sich mit dem ersten. Wähle ein Datum bis zum ${longDate(shift(now.start, -length))}.` };
  }
  return { start:shift(now.start, -length), end:shift(now.start, -1), label:'im Zeitraum davor', name:'Zeitraum davor' };
}

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

/** Averages of whole numbers get two places, amounts such as millilitres none. */
export const precision = item => item.kind === 'level' && item.digits > 0 ? 2 : item.digits;
const unitText = item => item.unit ? ` ${item.unit}` : '';
const amountText = (item, value) => `${number(value, precision(item))}${unitText(item)}`;
const enumerate = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
const describeNow = (item, now) => item.kind === 'level'
  ? `${item.label}: im Schnitt ${amountText(item, now.value)} an ${count(now.n, 'Tag', 'Tagen')} mit Eintrag`
  : `${item.label}: ${amountText(item, now.value)} an ${count(now.n, 'Tag', 'Tagen')}`;
const describeChange = (row, label) => row.state === 'same' ? `${row.figure.label}: ${amountText(row.figure, row.now.value)}, etwa gleich wie ${label} (${amountText(row.figure, row.before.value)}).`
  : `${row.figure.label}: ${amountText(row.figure, row.now.value)}, ${label} ${amountText(row.figure, row.before.value)} (${signed(row.change)}${unitText(row.figure)}).`;
const OPEN_REASONS = { 'no-entries':'keine Einträge in diesem Zeitraum', 'too-few-now':'zu wenige Einträge in diesem Zeitraum', 'previous-empty':'keine Einträge im Vergleichszeitraum', 'too-few-before':'zu wenige Einträge im Vergleichszeitraum' };
const describeDevelopment = item => {
  const { figure:row, first, last, direction, weekly } = item, name = weekly ? `${row.label} pro Woche mit Eintrag` : row.label;
  if (!direction) return `${row.label}: Für eine Entwicklung liegen am Anfang oder am Ende des Zeitraums zu wenige Einträge vor.`;
  const values = `Anfang ${amountText(row, first)}, zuletzt ${amountText(row, last)}`;
  return direction === 'flat' ? `${name}: keine deutliche Richtung (${values}).` : `${name}: ${direction === 'up' ? 'gestiegen' : 'gesunken'} (${values}).`;
};

// ---------------------------------------------------------------------------
// Data audit
// ---------------------------------------------------------------------------

const outside = (rows, test) => rows.filter(row => isRecord(row) && test(row));
function auditEntries(data, areas, period, review, pack) {
  const has = id => areas.includes(id), recent = key => list(data[key]).filter(row => inWindow(row?.date, period.start, period.end)), found = [], unused = new Set(pack.coverage.filter(item => item.level === 'none').map(item => item.domain));
  const add = (area, kind, text) => found.push({ area, kind, text });
  const say = (area, kind, rows, text, one = 'Eintrag', many = 'Einträgen') => { if (rows.length) add(area, kind, `Bei ${count(rows.length, one, many)} ${text}`); };
  review.areas.filter(area => has(area.id)).forEach(area => area.missing.filter(item => item.count > 0 && !unused.has(area.id)).forEach(item => add(area.id, /^(days|routine|rest)/.test(item.code) ? 'gap' : 'incomplete', describeMissing(item))));
  for (const id of DAILY_AREAS.filter(has)) {
    const gap = longestGap(review.modules[id].dates, period);
    if (gap && gap.days >= 3) add(id, 'gap', `Längste Lücke: ${count(gap.days, 'Tag', 'Tage')}, vom ${shortDate(gap.from)} bis ${shortDate(gap.to)}`);
  }
  if (has('sleep')) {
    const odd = collectNights(data).filter(night => inWindow(night.date, period.start, period.end) && (night.hours < 3 || night.hours > 14));
    if (odd.length) add('sleep', 'check', `Ungewöhnliche Schlafdauer, bitte prüfen: ${odd.slice(0, 3).map(night => `${shortDate(night.date)} (${number(night.hours)} h)`).join(', ')}`);
  }
  if (has('hydration') && review.modules.hydration.check.length) add('hydration', 'check', `Ungewöhnlich hohe Trinkmenge, bitte prüfen: ${review.modules.hydration.check.slice(0, 3).map(day => `${shortDate(day.date)} (${number(day.ml / 1000)} l)`).join(', ')}`);
  if (has('training')) {
    const typical = new Map();
    list(data.exerciseLogs).filter(row => above(row?.weight) !== null).forEach(row => typical.set(row.exercise, [...(typical.get(row.exercise) ?? []), numeric(row.weight)]));
    const odd = recent('exerciseLogs').filter(row => { const all = typical.get(row.exercise) ?? []; return above(row.weight) !== null && all.length >= 5 && numeric(row.weight) > 2 * [...all].sort((a, b) => a - b)[all.length >> 1]; });
    if (odd.length) add('training', 'check', `Mehr als das Doppelte deines üblichen Gewichts, bitte prüfen: ${odd.slice(0, 3).map(row => `${row.exercise} am ${shortDate(row.date)} (${number(row.weight)} kg)`).join(', ')}`);
  }
  if (has('learning')) { say('learning', 'incomplete', outside(recent('studySessions'), row => above(row.duration) === null), 'fehlt die Dauer.', 'Lernblock', 'Lernblöcken'); say('learning', 'incomplete', outside(recent('studySessions'), row => !row.subjectId && !row.subjectName && !row.subject), 'fehlt das Fach.', 'Lernblock', 'Lernblöcken'); }
  if (has('tasks')) say('tasks', 'incomplete', outside(list(data.tasks), row => !row.done && !isISODate(row.date)), 'fehlt das Datum.', 'offenen Aufgabe', 'offenen Aufgaben');
  if (has('finance')) { say('finance', 'incomplete', outside(recent('financeEntries'), row => above(row.amount) === null), 'fehlt der Betrag.', 'Buchung', 'Buchungen'); say('finance', 'incomplete', outside(recent('financeEntries'), row => !row.category), 'fehlt die Kategorie.', 'Buchung', 'Buchungen'); }
  if (has('goals')) say('goals', 'incomplete', outside(list(data.goals), row => numeric(row.progress) === null), 'fehlt der Fortschritt.', 'Ziel', 'Zielen');
  // "invalid dates" and the notes about contradictions come from the evidence pack.
  pack.notices.filter(item => item.text && (item.kind === 'conflict' || item.code === 'invalid-dates')).forEach(item => add(item.domain, 'conflict', item.text.replace(/^[^:]{3,20}: /, '')));
  return found;
}

// ---------------------------------------------------------------------------
// Planning support: only what is written down
// ---------------------------------------------------------------------------

function planAhead(data, today, eventsOn, start) {
  const days = datesFrom(today, shift(today, PLAN_DAYS - 1)), end = days.at(-1), tasks = list(data.tasks).filter(row => row?.title);
  const planRows = list(data.trainingPlans).filter(isRecord), dayNumber = date => new Date(`${date}T12:00:00`).getDay();
  const open = tasks.filter(row => !row.done), overdue = open.filter(row => isISODate(row.date) && row.date < today).sort((a, b) => a.date.localeCompare(b.date));
  const exams = list(data.assessments).filter(row => isISODate(row?.date) && row.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const study = list(data.studySessions).filter(row => inWindow(row?.date, start, today) && above(row.duration) !== null);
  const week = days.map(date => ({ date, events:list(eventsOn(date)).filter(event => event?.title), tasks:open.filter(row => row.date === date), exams:exams.filter(row => row.date === date), exercises:planRows.filter(row => numeric(row.day) === dayNumber(date)) }));
  const studyDays = Array.from({ length:7 }, (_, index) => { const rows = study.filter(row => weekdayOf(row.date) === index); return { index, minutes:total(rows.map(row => numeric(row.duration))), days:new Set(rows.map(row => row.date)).size }; });
  return { week, end, open, overdue, exams, study, studyDays, goals:list(data.goals).filter(goal => goal?.title && (numeric(goal.progress) ?? 0) < 100) };
}
const minutesBetween = (from, to) => { const parse = text => /^\d{1,2}:\d{2}$/.test(text || '') ? Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]) : null, a = parse(from), b = parse(to); return a === null || b === null || b <= a ? null : b - a; };

// ---------------------------------------------------------------------------
// The analysis
// ---------------------------------------------------------------------------

/**
 * @param {object} data     the stored data; it is never changed
 * @param {object} request  { question, mode, areas, periodDays, against, previous }
 * @param {object} context  { today, eventsOn(date) } — events come from the calendar
 */
export function runStudio(data = {}, request = {}, { today, eventsOn = () => [] }) {
  const scope = scopeQuestion(request), mode = modeOf(scope.mode), base = { mode:mode.id, modeName:mode.name, question:scope.text, message:scope.message };
  if (scope.needsArea) return { ...base, ok:false, reason:'area', text:'In der Frage steckt kein Lebensbereich, den ich erkenne. Wähle unten einen Bereich oder nenne ihn in der Frage, zum Beispiel Schlaf, Training oder Lernen.' };
  const now = { start:shift(today, -(scope.days - 1)), end:today }, before = otherPeriod(now, mode.id === 'compare' ? request.against : 'previous');
  if (before.error) return { ...base, ok:false, reason:'period', text:before.error };

  const { data:clean } = prepareEvidenceData(data, today), local = answerLocally(data, scope.message, today), pack = local.evidence, areas = scope.areas;
  const review = buildHealthReview(clean, { today, periodDays:scope.days }), healthAreas = review.areas.filter(area => areas.includes(area.id));
  const exercise = areas.includes('training') ? strongestExercise(clean) : null;
  const figures = [...STUDIO_FIGURES.filter(item => areas.includes(item.area)), ...(exercise ? [exercise] : [])].map(item => ({ item, values:item.read(clean) }));
  const rows = figures.map(({ item, values }) => compareFigure(item, values, now, before)).filter(row => row.now.n || row.before.n);
  const changed = rows.filter(row => row.state === 'more' || row.state === 'less'), known = figures.filter(({ item }) => rows.some(row => row.figure === item && row.now.n));
  const coverage = pack.coverage.map(item => ({ id:item.domain, label:item.label, level:item.level, levelLabel:item.levelLabel, stale:item.stale, records:item.records, activeDays:item.activeDays, kind:item.kind, last:item.last, page:AREA_PAGES[item.domain] }));
  const thin = coverage.filter(item => item.level === 'insufficient' || item.level === 'none');
  const observations = areas.includes('recovery') || areas.includes('sleep') || mode.id === 'deep' ? review.observations.map(describeObservation) : [];
  const relations = areas.length > 1 && areas.includes('recovery') ? review.relations.visible.map(item => `${relationLabel(item)}: ${describeRelation(item)}`) : [];

  const result = { ...base, ok:true, areas, areaLabels:areas.map(id => DOMAIN_LABELS[id]), allAreas:areas.length === DOMAIN_IDS.length, inherited:scope.inherited, adjusted:scope.adjusted,
    period:{ ...now, days:scope.days }, other:mode.id === 'compare' ? before : null, evidence:pack, sources:coverage, confidence:pack.confidence,
    summary:[], facts:[], stats:rows, developments:[], findings:[], interpretation:[], limits:[], steps:[], charts:[], audit:null, plan:null, protocol:mode.id === 'deep' ? local.body : '' };
  const step = (text, page, label = 'Öffnen', extra = {}) => { if (result.steps.length < 5 && !result.steps.some(item => item.text === text)) result.steps.push({ text, page, label, ...extra }); };
  const lineChart = ({ item, values }) => { const { column, items } = timeline(item, values, now); return { kind:'series', title:item.label, unit:unitText(item), digits:item.digits, type:item.chart, column, items, zero:item.chart === 'column', note:item.kind === 'level' && column !== 'Tag' ? 'Durchschnitt der Tage mit Eintrag' : '' }; };
  const oncePerArea = list => list.filter((entry, index) => list.findIndex(other => other.item.area === entry.item.area) === index);
  // Rough order of interest: what the question names first, then the best documented figure.
  const facts = local.sections?.facts ?? [], interpretation = local.sections?.interpretation ?? [], limits = local.sections?.limits ?? [];

  if (mode.id === 'quick') {
    const lead = oncePerArea(known).slice(0, 3).map(({ item }) => rows.find(row => row.figure === item));
    result.summary = lead.map(row => `${describeNow(row.figure, row.now)}${row.reason ? '' : row.state === 'same' ? ', etwa wie davor' : `, davor ${amountText(row.figure, row.before.value)}`}.`);
    result.facts = facts.slice(0, 6); result.findings = [...observations, ...changed.filter(row => !lead.includes(row)).map(row => describeChange(row, before.label))].slice(0, 3);
    result.interpretation = interpretation.slice(0, 3); result.charts = known.slice(0, 1).map(lineChart); result.stats = rows.slice(0, 4);
  }
  if (mode.id === 'deep') {
    const good = coverage.filter(item => item.level === 'good').map(item => item.label);
    result.summary = [good.length ? `Gut dokumentiert: ${enumerate(good)}.` : 'In keinem Bereich gibt es genug Einträge für eine sichere Auswertung.', ...changed.slice(0, 2).map(row => describeChange(row, before.label)), ...observations.slice(0, 1)];
    // What the question asked for must not hide behind "weitere".
    const rank = text => /^(?:Gut|Teilweise oder kaum) dokumentiert|^Ohne Einträge/.test(text) ? 0 : text.startsWith('Zur Erholung') ? 1 : 2;
    result.facts = facts; result.interpretation = [...interpretation].sort((a, b) => rank(a) - rank(b)); result.findings = [...observations, ...relations];
    result.developments = rows.filter(row => !row.reason).map(row => describeChange(row, before.label));
    result.charts = oncePerArea(known).slice(0, 6).map(lineChart);
    const muscles = pack.cards.filter(card => card.metric === 'TRN-10');
    if (muscles.length > 1) result.charts.push({ kind:'ranking', title:'Dokumentierte Sätze nach Muskelgruppe', unit:' Sätze', digits:1, items:muscles.map(card => ({ name:card.name, value:card.value })) });
  }
  if (mode.id === 'trend') {
    const lines = figures.map(({ item, values }) => developmentOf(item, values, documentedPart(values, now))).filter(item => item.nFirst || item.nLast), clear = lines.filter(item => item.direction === 'up' || item.direction === 'down'), open = lines.filter(item => !item.direction);
    result.summary = clear.length ? clear.slice(0, 3).map(describeDevelopment) : [lines.length > open.length ? 'Im Zeitraum zeigt sich keine deutliche Richtung.' : 'Für eine Entwicklung liegen noch zu wenige Einträge vor.'];
    result.developments = lines.filter(item => item.direction).map(describeDevelopment); result.findings = observations;
    result.facts = facts.slice(0, 6); result.interpretation = ['Verglichen wird das erste mit dem letzten Drittel, gerechnet ab dem ersten Eintrag im Zeitraum. Eine Richtung nenne ich nur, wenn der Unterschied größer ist als die üblichen Schwankungen.'];
    if (open.length) result.interpretation.push(`Zu wenige Einträge für eine Richtung: ${enumerate(open.map(item => item.figure.label))}.`);
    result.charts = known.filter(({ item, values }) => describeFigure(item, values, now).n >= 3).slice(0, 6).map(lineChart);
  }
  if (mode.id === 'compare') {
    const usable = rows.filter(row => !row.reason), open = rows.filter(row => row.reason);
    result.summary = usable.length ? [changed.length ? `${number(changed.length)} von ${number(usable.length)} vergleichbaren Werten haben sich verändert.` : `Alle ${number(usable.length)} vergleichbaren Werte sind etwa gleich geblieben.`, ...changed.slice(0, 3).map(row => describeChange(row, before.label))] : ['Für einen Vergleich reichen die Einträge in einem der beiden Zeiträume nicht aus.'];
    result.developments = usable.filter(row => row.state === 'same').map(row => describeChange(row, before.label));
    result.facts = usable.map(row => ({ text:`${describeNow(row.figure, row.now)}. ${before.label[0].toUpperCase()}${before.label.slice(1)}: ${amountText(row.figure, row.before.value)} an ${count(row.before.n, 'Tag', 'Tagen')}.`, evidence:[] }));
    result.interpretation = ['Ein Unterschied kann an dir liegen oder daran, wie regelmäßig du eingetragen hast. Die Tage mit Eintrag stehen deshalb immer dabei.'];
    if (open.length) result.interpretation.push(`Nicht vergleichbar: ${open.map(row => `${row.figure.label} (${OPEN_REASONS[row.reason]})`).join(', ')}.`);
    result.charts = figures.filter(({ item }) => usable.some(row => row.figure === item)).slice(0, 6).map(({ item, values }) => { const { column, items } = sideBySide(item, values, now, before); return { kind:'compare', title:item.label, unit:unitText(item), digits:item.digits, type:'column', column, items, series:['Dieser Zeitraum', before.name] }; });
  }
  if (mode.id === 'audit') {
    const found = auditEntries(clean, areas, now, review, pack), groups = coverage.map(area => ({ ...area, items:found.filter(item => item.area === area.id) })), of = kind => found.filter(item => item.kind === kind).length;
    result.audit = { groups, conflicts:of('conflict'), checks:of('check'), gaps:of('gap'), incomplete:of('incomplete') };
    result.summary = [thin.length ? `${enumerate(thin.map(item => item.label))}: ${thin.length === 1 ? 'Hier reichen' : 'In diesen Bereichen reichen'} die Einträge nicht für eine Auswertung.` : 'In allen geprüften Bereichen gibt es genug Einträge für eine Auswertung.',
      of('conflict') + of('check') ? `${count(of('conflict') + of('check'), 'Stelle ist', 'Stellen sind')} widersprüchlich oder ungewöhnlich und einen Blick wert.` : 'Widersprüche oder auffällige Werte habe ich nicht gefunden.'];
    result.facts = coverage.map(item => ({ text:`${item.label}: ${item.level === 'none' ? 'keine Einträge' : item.kind === 'daily' || item.kind === 'activity' ? `Einträge an ${number(item.activeDays)} von ${number(scope.days)} Tagen` : count(item.records, 'Eintrag', 'Einträge')}`, evidence:[] }));
    result.interpretation = ['Eine Lücke heißt nur, dass nichts eingetragen wurde. Sie sagt nicht, dass nichts stattgefunden hat.'];
    const daily = coverage.filter(item => item.kind === 'daily' || item.kind === 'activity');
    if (daily.some(item => item.activeDays)) result.charts = [{ kind:'ranking', title:`Tage mit Eintrag, von ${number(scope.days)}`, unit:'', digits:0, of:scope.days, items:daily.map(item => ({ name:item.label, value:item.activeDays })).sort((a, b) => b.value - a.value) }];
    result.stats = [];
  }
  if (mode.id === 'plan') {
    const usualDays = Math.max(28, scope.days), plan = planAhead(clean, today, eventsOn, shift(today, 1 - usualDays)), events = plan.week.flatMap(day => day.events), due = plan.week.flatMap(day => day.tasks), soon = plan.exams.filter(row => row.date <= plan.end);
    result.plan = plan;
    const parts = [events.length && count(events.length, 'Termin', 'Termine'), due.length && count(due.length, 'offene Aufgabe', 'offene Aufgaben'), soon.length && count(soon.length, 'Prüfung', 'Prüfungen')].filter(Boolean);
    result.summary = [parts.length ? `Bis ${longDate(plan.end)} eingetragen: ${enumerate(parts)}.` : 'Für die nächsten sieben Tage ist noch nichts eingetragen.', ...(plan.overdue.length ? [`${count(plan.overdue.length, 'Aufgabe ist', 'Aufgaben sind')} überfällig.`] : []), ...(plan.exams.length ? [`Nächste Prüfung: ${plan.exams[0].title}${plan.exams[0].subjectName ? ` (${plan.exams[0].subjectName})` : ''} am ${longDate(plan.exams[0].date)}, ${daysBetween(today, plan.exams[0].date) === 0 ? 'heute' : `in ${count(daysBetween(today, plan.exams[0].date), 'Tag', 'Tagen')}`}.`] : [])];
    result.facts = facts.filter(fact => fact.evidence.some(ref => /^(TSK|LRN|GOL|TRN)/.test(ref))).slice(0, 8);
    const usual = plan.studyDays.filter(day => day.days >= 2).sort((a, b) => b.minutes / b.days - a.minutes / a.days);
    if (usual.length) result.findings.push(`Gelernt hast du in den letzten ${number(usualDays)} Tagen am häufigsten ${enumerate([...usual].sort((a, b) => b.days - a.days).slice(0, 2).map(day => ['montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags', 'sonntags'][day.index]))}.`);
    const counted = plan.week.map(day => ({ date:day.date, count:day.events.length })), full = [...counted].sort((a, b) => b.count - a.count)[0], free = counted.filter(day => !day.count);
    if (full.count >= 3) result.findings.push(`Die meisten Termine liegen am ${longDate(full.date)}: ${number(full.count)}.`);
    if (free.length && events.length) result.findings.push(`Ohne eingetragenen Termin: ${enumerate(free.map(day => shortDate(day.date)))}.`);
    result.interpretation = ['Die Übersicht enthält nur, was du eingetragen hast. Ob ein Tag wirklich frei ist, weißt nur du.'];
    result.charts = events.length ? [{ kind:'series', title:'Termine in den nächsten sieben Tagen', unit:'', digits:0, type:'column', column:'Tag', zero:true, items:plan.week.map(day => { const minutes = day.events.map(event => minutesBetween(event.start, event.end)).filter(value => value !== null); return { text:`${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][weekdayOf(day.date)]}, ${longDate(day.date)}`, tick:['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][weekdayOf(day.date)], value:day.events.length || null, none:'kein Termin eingetragen', note:minutes.length ? `zusammen ${number(total(minutes) / 60)} h` : '' }; }) }] : [];
    if (plan.study.length) result.charts.push({ kind:'ranking', title:`Lernzeit nach Wochentag, letzte ${number(usualDays)} Tage`, unit:' min', digits:0, items:plan.studyDays.filter(day => day.minutes).map(day => ({ name:['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][day.index], value:day.minutes })) });
    result.stats = rows.filter(row => ['study-minutes', 'training-sessions', 'tasks-done'].includes(row.figure.id));
    if (plan.overdue.length) step(`${count(plan.overdue.length, 'überfällige Aufgabe', 'überfällige Aufgaben')} erledigen, verschieben oder löschen`, 'planner', 'Zum Kalender');
    for (const exam of plan.exams.slice(0, 2)) {
      const learned = plan.study.some(row => row.subjectId && row.subjectId === exam.subjectId || row.subjectName && row.subjectName === exam.subjectName), title = `${exam.subjectName ? `${exam.subjectName}: ` : ''}${exam.title} vorbereiten`.slice(0, 120);
      if (daysBetween(today, exam.date) <= 28 && !plan.open.some(row => row.title === title)) step(learned ? `Nächsten Lernschritt für „${exam.title}“ festlegen` : `Für „${exam.title}“ ist noch keine Lernzeit eingetragen`, 'academics', 'Aufgabe anlegen', { task:title });
    }
    if (!plan.goals.length) step('Ein Ziel eintragen, damit die Planung eine Richtung hat', 'vision', 'Ziel anlegen');
  }

  if (mode.id !== 'plan') {
    const stale = coverage.filter(item => item.stale && item.level !== 'none');
    if (result.audit?.conflicts || result.audit?.checks) { const first = result.audit.groups.find(group => group.items.some(item => item.kind === 'conflict' || item.kind === 'check')); step(`Auffällige Einträge in ${first.label} prüfen`, first.page); }
    [...thin, ...stale].slice(0, 3).forEach(item => step(`${item.label}: ${item.level === 'none' ? 'ersten Eintrag anlegen' : item.stale ? 'aktuellen Eintrag ergänzen' : 'regelmäßiger eintragen'}, damit eine Auswertung möglich ist`, item.page));
    if (healthAreas.some(area => area.id === 'recovery' && area.level === 'partial')) step('Check-in für heute eintragen', 'today', 'Zum Check-in');
    if (mode.id === 'quick' && rows.some(row => !row.reason)) step('Die Entwicklung über 90 Tage ansehen', null, 'Trend zeigen', { rerun:{ mode:'trend', periodDays:90 } });
    if (mode.id === 'trend' || mode.id === 'deep') step('Mit dem Zeitraum davor vergleichen', null, 'Vergleichen', { rerun:{ mode:'compare', periodDays:scope.days } });
    if (mode.id === 'compare' && thin.length) step('Prüfen, wo Einträge fehlen', null, 'Daten prüfen', { rerun:{ mode:'audit', periodDays:scope.days } });
  }
  // The rule for the rating always stays visible, even in a short answer.
  result.limits = mode.id === 'quick' ? [...limits.slice(0, 2), limits.at(-1)].filter((text, index, all) => text && all.indexOf(text) === index) : limits;
  if (!result.facts.length && mode.id !== 'plan') result.empty = true;
  return result;
}

// ---------------------------------------------------------------------------
// Suggestions: only for areas with entries
// ---------------------------------------------------------------------------

export function suggestAnalyses(data, today) {
  const { data:clean } = prepareEvidenceData(data, today), start = shift(today, -89), items = [];
  const filled = new Set(STUDIO_FIGURES.filter(item => describeFigure(item, item.read(clean), { start, end:today }).n >= 3).map(item => item.area));
  const add = (area, question, mode, areas, periodDays) => { if (!area || filled.has(area)) items.push({ question, mode, areas, periodDays }); };
  add('sleep', 'Wie hat sich mein Schlaf entwickelt?', 'trend', ['sleep'], 90);
  add('training', 'Wie war mein Training im Vergleich zum Zeitraum davor?', 'compare', ['training'], 28);
  add('recovery', 'Wie hängen Schlaf, Training und Erholung zusammen?', 'deep', ['training', 'sleep', 'recovery'], 90);
  add('learning', 'Wie viel habe ich zuletzt gelernt?', 'quick', ['learning'], 28);
  add('nutrition', 'Was steht in meinem Ernährungsprotokoll?', 'quick', ['nutrition'], 28);
  add('finance', 'Wie haben sich meine Ausgaben entwickelt?', 'trend', ['finance'], 90);
  if (filled.size > 2) add(null, 'Erstelle eine ganzheitliche Analyse aller Bereiche.', 'deep', [], 28);
  if (filled.size) add(null, 'Wo fehlen Einträge oder gibt es Widersprüche?', 'audit', [], 28);
  add(null, 'Was steht als Nächstes an?', 'plan', [], 28);
  return items;
}

/** Coverage of all areas for the overview of data sources. */
export const sourceOverview = (data, today, periodDays = 28) => answerLocally(data, `Ausgewählt: alle Bereiche. Zeitraum: letzte ${periodDays} Tage.`, today).evidence.coverage
  .map(item => ({ id:item.domain, label:item.label, level:item.level, levelLabel:item.levelLabel, stale:item.stale, records:item.records, activeDays:item.activeDays, kind:item.kind, last:item.last, page:AREA_PAGES[item.domain] }));
