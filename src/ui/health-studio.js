/**
 * Project Infinity Phase 17 — page "Health & Performance".
 *
 * One tab per module plus an overview that brings all of them together. The
 * host (legacy-app.js) calls render() for the markup and mount() after it is in
 * the page. Cards, tables and charts use the styles of the muscle page (.ms16).
 */
import { chart } from './charts.js';
import { icon } from './icons.js';
import { count, date, number, shortDate, signed } from '../core/format.js';
import { escapeHTML as escape } from '../core/utils.js';
import { VISIBLE_EFFECT, checkinOn, clockMinutes, datesFrom, MIN_SAMPLES, shift, weekdayOf } from '../data/health-core.js';
import { buildHealthReview } from '../data/health-review.js';
import { describeMissing, describeObservation, describeRelation, REASON_TEXTS, relationLabel, REVIEW_LIMITS } from '../data/health-texts.js';
import { addDrink, DRINK_KINDS, DRINK_LIMITS, removeDrink } from '../data/hydration-intelligence.js';
import { ROUTINE_STATES, setRoutineNote, setRoutineState } from '../data/routine-intelligence.js';

export const HEALTH_TABS = Object.freeze([['overview', 'Überblick'], ['training', 'Training'], ['nutrition', 'Ernährung'], ['sleep', 'Schlaf'], ['hydration', 'Trinken'], ['habits', 'Routinen'], ['recovery', 'Erholung']]);
const QUICK_DRINKS = [200, 250, 330, 500];
const MAX_REMINDERS = 6;
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const NONE = 'kein Eintrag';

const weekday = value => WEEKDAYS[weekdayOf(value)];
const days = value => count(value, 'Tag', 'Tage');
const sets = value => count(value, 'Satz', 'Sätze');
const minutesText = value => value < 60 ? `${number(value, 0)} min` : `${number(Math.floor(value / 60), 0)} h ${String(Math.round(value % 60)).padStart(2, '0')} min`;

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

const card = (title, text, body, attributes = '') => `<section class="ms16-card" ${attributes}><div class="ms16-head"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}</div>${body}</section>`;
const tile = (label, value, note = '') => `<div class="ms16-tile"><span>${label}</span><b${value === null ? ' class="is-empty"' : ''}>${value ?? NONE}</b>${note ? `<small>${note}</small>` : ''}</div>`;
const tiles = items => `<div class="ms16-tiles">${items.join('')}</div>`;
const lines = (items, empty = '') => items.length ? `<ul class="ms16-plain">${items.map(item => `<li>${item}</li>`).join('')}</ul>` : empty ? `<p class="ms16-empty">${empty}</p>` : '';
const note = text => `<p class="ms16-note">${text}</p>`;
const table = (columns, rows, className = '') => `<div class="ms16-scroll"><table class="ms16-table ${className}"><thead><tr>${columns.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const pageButton = (page, label) => `<button type="button" class="l8-btn" data-page="${page}">${label}</button>`;
const askButton = question => `<button type="button" class="l8-btn" data-health-ask="${escape(question)}">INFINITY AI fragen</button>`;
const actions = items => `<div class="hp17-actions">${items.join('')}</div>`;
const compared = (item, unit, digits = 1) => item.change === null || item.change === undefined ? (item.value === null ? '' : `Kein Vergleich: ${REASON_TEXTS[item.reason]}`) : `davor ${number(item.previous, digits)}${unit} (${signed(item.change, digits)})`;
const missingCard = item => item.missing.length ? card('Was noch fehlt', 'Freiwillige Angaben, die eine Auswertung genauer machen.', lines(item.missing.map(describeMissing).filter(Boolean))) : '';

const columnChart = ({ items, label, unit, digits = 1, column = 'Woche ab' }) => chart({ items, label, unit, digits, column });
const weekItems = (weeks, read, extra = () => '') => weeks.map(week => ({ text:`Woche ab ${date(week.start)}${week.running ? ' (läuft noch)' : ''}`, tick:shortDate(week.start), value:read(week), note:extra(week) }));

// ---------------------------------------------------------------------------
// Check-in, also used on the start page
// ---------------------------------------------------------------------------

const SCALES = [['energy', 'Energie', 'sehr wenig', 'sehr viel'], ['focus', 'Fokus', 'sehr wenig', 'sehr viel'], ['stress', 'Stress', 'entspannt', 'sehr hoch'], ['soreness', 'Muskelkater', 'keiner', 'stark']];
/** Nothing is preselected; an empty answer is not stored. */
export function renderCheckin(data, today) {
  const saved = checkinOn(data, today) ?? {}, rest = data.daily?.[today]?.restDay === true;
  return `<form id="life8Checkin" class="l8-checkin-grid hp17-checkin">${SCALES.map(([name, label, low, high]) => `<label class="l8-field"><span>${label}</span><select name="${name}"><option value="">Nicht angegeben</option>${[1, 2, 3, 4, 5].map(value => `<option value="${value}" ${saved[name] === value ? 'selected' : ''}>${value}${value === 1 ? ` · ${low}` : value === 5 ? ` · ${high}` : ''}</option>`).join('')}</select></label>`).join('')}
    <label class="hp17-check"><input type="checkbox" name="restDay" value="1" ${rest ? 'checked' : ''}> Heute ist ein Erholungstag</label>
    <button class="l8-btn primary wide" type="submit">Check-in speichern</button></form><small class="l8-muted">Alles ist freiwillig. Was du offen lässt, wird nicht gespeichert. Deine Angaben bleiben lokal auf diesem Gerät.</small>`;
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

const LEVELS = { good:['check', 'Gut dokumentiert'], partial:['clock', 'Teilweise dokumentiert'], insufficient:['info', 'Kaum dokumentiert'], none:['minus', 'Keine Einträge'] };
const changeText = item => `${number(item.previous, 2)} → ${number(item.value, 2)} ${escape(item.unit)}`.trim();
const STATES = { more:['rise', 'mehr'], less:['fall', 'weniger'], same:['steady', 'etwa gleich'] };

function renderOverview(review) {
  const { period, areas, changes, open, relations, observations, modules } = review;
  const names = ids => ids.map(id => areas.find(area => area.id === id).label).join(', ');
  if (review.empty.length === areas.length) return card('Noch keine Einträge', `Zwischen ${date(period.start)} und ${date(period.end)} ist nichts eingetragen. Sobald du etwas dokumentierst, erscheint hier die Auswertung.`, actions([`<button type="button" class="l8-btn primary" data-health-tab="hydration">Getränk eintragen</button>`, `<button type="button" class="l8-btn" data-health-tab="recovery">Check-in machen</button>`, pageButton('sleep', 'Schlaf eintragen'), pageButton('nutrition', 'Mahlzeit eintragen')]));
  const gaps = areas.filter(area => area.missing.length && area.level !== 'none').map(area => `<details class="ms16-details"><summary>${escape(area.label)}: ${count(area.missing.length, 'Lücke', 'Lücken')}</summary>${lines(area.missing.map(describeMissing).filter(Boolean))}</details>`).join('');
  return `${card('Was ist dokumentiert?', `${date(period.start)} bis ${date(period.end)}. ${review.documented.length ? `Gut dokumentiert: ${names(review.documented)}.` : 'Noch kein Bereich ist durchgehend dokumentiert.'}`,
      `<ul class="ms16-list hp17-areas">${areas.map(area => `<li class="is-${area.level}"><div><button type="button" class="hp17-link" data-health-tab="${area.id}">${escape(area.label)}</button><small>${area.level === 'none' ? (area.lastDate ? `Letzter Eintrag am ${date(area.lastDate)}` : 'Noch nie eingetragen') : `Einträge an ${number(area.activeDays)} von ${number(period.days)} Tagen${area.stale ? `, zuletzt am ${date(area.lastDate)}` : ''}`}</small></div><span class="hp17-level">${icon(LEVELS[area.level][0])}${LEVELS[area.level][1]}</span></li>`).join('')}</ul>`)}
    ${card('Was hat sich verändert?', `Verglichen mit ${date(period.previousStart)} bis ${date(period.previousEnd)}. Beide Zeiträume sind ${days(period.days)} lang.`,
      `${changes.length ? table(['Wert', 'Davor → jetzt', 'Einordnung'], changes.map(item => [escape(item.label), changeText(item), `<span class="hp17-level">${icon(STATES[item.state][0])}${STATES[item.state][1]}</span>`])) : '<p class="ms16-empty">Für einen Vergleich reichen die Einträge noch nicht.</p>'}
      ${open.length ? `<details class="ms16-details"><summary>Noch nicht vergleichbar (${open.length})</summary>${lines(open.map(item => `${escape(item.label)}: ${REASON_TEXTS[item.reason]}`))}</details>` : ''}`)}
    ${card('Worauf bei der Erholung achten?', '', `${recoveryPoints(modules.recovery, review.recoveryKnown || review.sleepKnown)}`)}
    ${card('Mögliche Zusammenhänge', 'Verglichen werden nur deine eigenen Tage.', relationList(modules.recovery.relations, relations.tooFew.length === modules.recovery.relations.length))}
    ${gaps ? card('Was fehlt?', 'Lücken in den Bereichen mit Einträgen.', gaps) : ''}
    ${card('Wie sicher ist das?', '', `${lines(REVIEW_LIMITS)}<details class="ms16-details"><summary>So wird ausgewertet</summary>${lines([`Durchschnitte ab ${MIN_SAMPLES.average} Einträgen, Regelmäßigkeit ab ${MIN_SAMPLES.regularity}.`, `Vergleiche zwischen Tagen nur mit je ${MIN_SAMPLES.group} Tagen oder mehr.`, `„Deutlich“ heißt: Der Unterschied ist mindestens halb so groß (${number(VISIBLE_EFFECT)}) wie die übliche Schwankung deiner Werte. Das ist kein statistischer Beweis.`, 'Trinkmenge, Mahlzeiten und Routinen werden nicht als gut oder schlecht bewertet.'])}</details>`)}`;
}

function recoveryPoints(recovery, known) {
  const texts = recovery.observations.map(describeObservation);
  if (texts.length) return `${lines(texts)}${note('Diese Punkte wiederholen nur deine Einträge. Kommt mehreres zusammen oder fühlst du dich nicht gut, kann ein ruhigerer Tag helfen.')}`;
  return `<p class="ms16-empty">${known ? 'In deinen Einträgen fällt gerade nichts auf. Dein eigenes Gefühl zählt trotzdem mehr als diese Auswertung.' : 'Dazu lässt sich noch nichts sagen, weil Check-ins und Nächte fehlen. Das heißt nicht, dass alles in Ordnung ist.'}</p>`;
}
function relationList(relations, onlyGaps) {
  return `${onlyGaps ? '<p class="ms16-empty">Dafür gibt es noch zu wenige gemeinsame Tage.</p>' : ''}<ul class="ms16-list">${relations.map(item => `<li><div><b>${escape(relationLabel(item))}</b><small>${escape(describeRelation(item))}</small></div></li>`).join('')}</ul>${note('Ein Unterschied zeigt nicht, was die Ursache ist.')}`;
}

const PLAN_STATUS = { 'too-few-weeks':'noch zu wenige Wochen', 'no-entry':'kein Eintrag', less:'weniger als geplant', more:'mehr als geplant', similar:'passt zum Plan' };
function renderTraining({ training:item, recovery }, period) {
  const { volume, intensity, planFit, planTotals, split, consistency } = item;
  const groups = list => list.length ? list.map(escape).join(', ') : 'ohne Zuordnung';
  return `${card('Training', `${days(period.days)}. Gezählt werden nur eingetragene Einheiten und Übungen.`, `${tiles([
      tile('Tage mit Training', item.days.count || null, item.days.comparable ? `davor ${number(item.days.previous)}` : ''),
      tile('Pro Woche', item.days.perWeek === null ? null : number(item.days.perWeek), item.days.perWeek === null ? '' : 'im Schnitt'),
      tile('Sätze', volume.sets === null ? null : number(volume.sets), item.days.comparable && volume.previousSets !== null ? `davor ${number(volume.previousSets)}` : ''),
      tile('Bewegtes Gewicht', volume.load.value === null ? null : `${number(volume.load.value, 0)} kg`, volume.load.value === null ? '' : `aus ${count(volume.load.n, 'Eintrag', 'Einträgen')} mit Gewicht`),
    ])}${columnChart({ items:weekItems(item.weeks, week => week.documented ? week.sets : null, week => week.documented ? `${count(week.days, 'Trainingstag', 'Trainingstage')}` : ''), label:'Sätze pro Woche', unit:' Sätze' })}
      ${lines([consistency.fullWeeks ? `In ${number(consistency.weeksWithEntry)} von ${number(consistency.fullWeeks)} vollen Wochen ist Training eingetragen.` : '', consistency.longestGap?.days ? `Längster Abstand ohne Eintrag: ${days(consistency.longestGap.days)} (${shortDate(consistency.longestGap.from)} bis ${shortDate(consistency.longestGap.to)}).` : '', item.dates.length ? `Eingetragene Wochentage: ${consistency.weekdays.map((value, day) => value ? `${WEEKDAYS[day]} ${value}×` : '').filter(Boolean).join(', ')}.` : ''].filter(Boolean))}
      ${actions(['<button type="button" class="l8-btn primary" data-action="log-workout">Training eintragen</button>', pageButton('athlete', 'Muskeln und Übungen'), askButton(`Analysiere mein Training der letzten ${period.days} Tage.`)])}`)}
    ${card('Plan und Protokoll', planFit.planned ? `Eingetragene Sätze pro Woche, gemittelt über ${count(planFit.weeksWithEntry, 'volle Woche', 'volle Wochen')} mit Training.` : 'Dein Trainingsplan enthält noch keine Übungen.', planFit.planned ? `${planFit.muscles.length ? table(['Muskel', 'Geplant', 'Eingetragen', 'Einordnung'], planFit.muscles.map(row => [escape(row.name), number(row.planned), row.documented === null ? '–' : number(row.documented), PLAN_STATUS[row.status]])) : '<p class="ms16-empty">Im Plan fehlen Satzzahlen, deshalb ist kein Vergleich möglich.</p>'}
      ${planTotals ? lines([`Für ${number(planTotals.documented)} von ${number(planTotals.due)} geplanten Übungen gibt es einen passenden Eintrag.`]) : ''}${note('Weniger Einträge als geplant kann auch heißen, dass nicht alles eingetragen wurde.')}` : pageButton('training', 'Trainingsplan öffnen'))}
    ${card('Aufteilung', 'Welche Muskelgruppen du am selben Tag trainiert hast.', `${split.documented.length ? `<ul class="ms16-list">${split.documented.slice(0, 6).map(row => `<li><div><b>${groups(row.groups)}</b><small>zuletzt am ${date(row.lastDate)}</small></div><strong>${days(row.days)}</strong></li>`).join('')}</ul>` : '<p class="ms16-empty">Noch keine Übungen eingetragen.</p>'}
      ${split.planned.length ? `<h4>Laut Plan</h4>${lines(split.planned.map(row => `${WEEKDAYS[row.day] ?? ''}: ${escape(row.planName)}, ${count(row.exercises, 'Übung', 'Übungen')}${row.sets === null ? '' : `, ${sets(row.sets)}`}`))}` : ''}`)}
    ${card('Anstrengung und Pausen', 'Nur, was du selbst angegeben hast.', `${tiles([
      tile('Reserve (RIR)', intensity.rir === null ? null : number(intensity.rir), intensity.rirEntries ? `${count(intensity.rirEntries, 'Eintrag', 'Einträge')} mit Angabe` : ''),
      tile('Anstrengung', intensity.effort.n >= MIN_SAMPLES.average ? `${number(intensity.effort.value)} von 10` : null, intensity.effort.n ? `${count(intensity.effort.n, 'Einheit', 'Einheiten')} mit Angabe` : ''),
      tile('Trainingszeit', intensity.minutes === null ? null : minutesText(intensity.minutes), intensity.minutesEntries ? `aus ${count(intensity.minutesEntries, 'Einheit', 'Einheiten')}` : ''),
      tile('Satzpause', item.rest.seconds === null ? null : `${number(item.rest.seconds, 0)} s`, item.rest.planned === null ? '' : `geplant ${number(item.rest.planned, 0)} s`),
    ])}${note('Life OS geht nicht davon aus, dass du bis zum Muskelversagen trainierst. Ohne Angabe bleibt die Anstrengung offen.')}`)}
    ${card('Entwicklung der Übungen', 'Nur gleiche Übung bei gleicher Wiederholungszahl.', item.progress.length ? `<ul class="ms16-list">${item.progress.slice(0, 8).map(row => `<li><div><b>${escape(row.exercise)}</b><small>${number(row.from, 2)} → ${number(row.to, 2)} kg bei ${number(row.reps)} Wdh. (${shortDate(row.since)} bis ${shortDate(row.until)})</small></div><strong>${signed(row.difference)} kg</strong></li>`).join('')}</ul>` : '<p class="ms16-empty">Dafür braucht es dieselbe Übung an zwei Tagen mit gleicher Wiederholungszahl und Gewicht.</p>')}
    ${card('Training und Schlaf', '', relationList(recovery.relations.filter(row => ['sleep-weights', 'sleep-effort'].includes(row.id)), false))}
    ${missingCard(item)}`;
}

function renderNutrition({ nutrition:item }, period) {
  const unseen = item.groups.filter(group => !group.meals).map(group => escape(group.label)), regular = item.kinds.filter(kind => kind.time.typical);
  const { sources } = item;
  return `${card('Ernährung', `${days(period.days)}. Beschrieben wird dein Tagebuch, ohne Ziel und ohne Wertung.`, `${tiles([
      tile('Tage mit Mahlzeit', item.days.count || null, item.days.count ? `von ${number(period.days)} Tagen` : ''),
      tile('Mahlzeiten pro Tag', item.perDay.n >= MIN_SAMPLES.average ? number(item.perDay.value) : null, item.perDay.n >= MIN_SAMPLES.average ? 'an Tagen mit Eintrag' : ''),
      tile('Lebensmittelgruppen', item.meals ? `${number(item.groups.length - unseen.length)} von ${number(item.groups.length)}` : null, item.meals ? 'erkannt' : ''),
      tile('Verschiedene Lebensmittel', item.foods.different || null, item.foods.different ? 'aus der Lebensmittelsuche' : ''),
    ])}${columnChart({ items:weekItems(item.weeks, week => week.meals, week => week.meals ? `${days(week.days)}, ${count(week.groups, 'Gruppe', 'Gruppen')}` : ''), label:'Mahlzeiten pro Woche', unit:' Mahlzeiten' })}
      ${actions([pageButton('nutrition', 'Mahlzeit eintragen'), askButton(`Analysiere meine Ernährung der letzten ${period.days} Tage.`)])}`)}
    ${card('Vielfalt', 'Wie oft jede Lebensmittelgruppe vorkommt.', item.meals ? `${table(['Gruppe', 'Mahlzeiten', 'Tage', 'Zuletzt'], item.groups.filter(group => group.meals).map(group => [escape(group.label), number(group.meals), number(group.days), shortDate(group.last)]))}
      ${lines([unseen.length ? `Nicht erkannt oder nicht eingetragen: ${unseen.join(', ')}.` : '', item.foods.most.length ? `Am häufigsten: ${item.foods.most.slice(0, 5).map(food => `${escape(food.name)} (${number(food.count)}×)`).join(', ')}.` : '', item.recognised.fromText ? `Bei ${count(item.recognised.fromText, 'Mahlzeit', 'Mahlzeiten')} wurde die Gruppe aus dem Text erkannt. Das kann danebenliegen.` : ''].filter(Boolean))}` : '<p class="ms16-empty">Noch keine Mahlzeit eingetragen.</p>')}
    ${card('Regelmäßigkeit', '', regular.length ? table(['Mahlzeit', 'Übliche Zeit', 'Schwankung', 'Tage'], regular.map(kind => [escape(kind.name), `${kind.time.typical} Uhr`, `± ${number(kind.time.spread, 0)} min`, number(kind.days)])) : `<p class="ms16-empty">Dafür braucht es mindestens ${MIN_SAMPLES.regularity} Mahlzeiten derselben Art mit Uhrzeit.</p>`)}
    ${card('Nährstoffe', 'Durchschnitte nur aus Mahlzeiten mit bekannten Werten.', `${item.nutrients.some(row => row.meals) ? table(['Nährstoff', 'Pro Mahlzeit', 'Pro Tag'], item.nutrients.map(row => [escape(row.label), row.perMeal === null ? '–' : `${number(row.perMeal)} g <small>(${number(row.meals)})</small>`, row.perDay === null ? '–' : `${number(row.perDay)} g <small>(${days(row.days)})</small>`])) : '<p class="ms16-empty">Noch keine Nährwerte eingetragen.</p>'}
      ${lines([sources.label ? `${count(sources.label, 'Mahlzeit', 'Mahlzeiten')} mit Werten von der Packung` : '', sources.table + sources.mixed ? `${count(sources.table + sources.mixed, 'Mahlzeit', 'Mahlzeiten')} ganz oder teilweise geschätzt aus der Lebensmittelliste` : '', sources.entered ? `${count(sources.entered, 'älterer Eintrag', 'ältere Einträge')} ohne bekannte Quelle` : '', sources.none ? `${count(sources.none, 'Mahlzeit', 'Mahlzeiten')} ohne Nährwerte, nicht mitgerechnet` : ''].filter(Boolean))}
      ${note('Pro Tag zählen nur Tage, an denen jede eingetragene Mahlzeit einen Wert hat. Was nicht eingetragen ist, fehlt trotzdem. Die Zahlen sagen nicht, ob du genug bekommst.')}`)}
    ${missingCard(item)}`;
}

function renderSleep({ sleep:item, recovery }, period) {
  const { duration, regularity, quality, sources } = item, enough = duration.n >= MIN_SAMPLES.average;
  return `${card('Schlaf', `${days(period.days)}. Jede Nacht gehört zu dem Tag, an dem du aufgewacht bist.`, `${tiles([
      tile('Schlafdauer', enough ? `${number(duration.value)} h` : null, enough ? compared(duration, ' h') : duration.n ? `erst ${count(duration.n, 'Nacht', 'Nächte')}` : ''),
      tile('Nächte', duration.n || null, duration.n ? `von ${number(period.days)}` : ''),
      tile('Einschlafen', regularity.bed.typical ? `${regularity.bed.typical} Uhr` : null, regularity.bed.typical ? `± ${number(regularity.bed.spread, 0)} min` : ''),
      tile('Aufwachen', regularity.wake.typical ? `${regularity.wake.typical} Uhr` : null, regularity.wake.typical ? `± ${number(regularity.wake.spread, 0)} min` : ''),
    ])}${columnChart({ items:weekItems(item.weeks, week => week.hours, week => week.nights ? count(week.nights, 'Nacht', 'Nächte') : ''), label:'Schlafdauer pro Woche', unit:' h' })}
      ${lines([enough ? `Kürzeste Nacht ${number(duration.shortest)} h, längste ${number(duration.longest)} h.` : '', regularity.freeDays ? `Am Wochenende wachst du im Schnitt ${number(Math.abs(regularity.freeDays.wakeLater), 0)} Minuten ${regularity.freeDays.wakeLater >= 0 ? 'später' : 'früher'} auf als unter der Woche.` : '', quality.counts.some(row => row.nights) ? `Deine Angaben zur Qualität: ${quality.counts.filter(row => row.nights).map(row => `${escape(row.name)} ${number(row.nights)}×`).join(', ')}.` : '', duration.estimated ? `Bei ${count(duration.estimated, 'Nacht', 'Nächten')} ist die Dauer aus den Uhrzeiten berechnet. Wachzeiten sind darin enthalten.` : ''].filter(Boolean))}
      ${actions([pageButton('sleep', 'Schlaf eintragen'), askButton(`Analysiere meinen Schlaf der letzten ${period.days} Tage.`)])}`)}
    ${card('Schlaf, Training und Energie', '', relationList(recovery.relations.filter(row => row.id.startsWith('sleep-')), false))}
    ${sources.imported ? card('Quellen', '', lines([`${count(sources.manual, 'Nacht', 'Nächte')} selbst eingetragen, ${number(sources.imported)} aus importierten Daten.`, sources.differing ? `Bei ${count(sources.differing, 'Nacht', 'Nächten')} weichen Eintrag und Import um mehr als eine Stunde ab. Dein eigener Eintrag gilt.` : ''].filter(Boolean))) : ''}
    ${missingCard(item)}`;
}

function renderHydration({ hydration:item }, period, data, today) {
  const enough = item.average.n >= MIN_SAMPLES.average, itemised = item.parts.length || item.kinds.length;
  const reminders = Array.isArray(data.settings?.drinkReminders) ? data.settings.drinkReminders.filter(time => clockMinutes(time) !== null) : [];
  return `${card('Heute getrunken', '', `<p class="hp17-hero"><b>${item.today.ml === null ? NONE : `${number(item.today.ml, 0)} ml`}</b></p>
      <div class="hp17-quick" role="group" aria-label="Wasser jetzt eintragen">${QUICK_DRINKS.map(amount => `<button type="button" class="l8-btn" data-drink="${amount}">+ ${amount} ml</button>`).join('')}</div>
      <details class="ms16-details" data-keep="drink-form"><summary>Anderes Getränk, andere Zeit oder anderer Tag</summary><form class="ms16-form" data-drink-form><label>Tag<input type="date" name="date" value="${today}" max="${today}" required></label><label>Uhrzeit (optional)<input type="time" name="time"></label><label>Menge in ml<input type="number" name="amount" min="${DRINK_LIMITS.min}" max="${DRINK_LIMITS.max}" step="1" required inputmode="numeric"></label><label>Getränk<select name="kind">${DRINK_KINDS.map(name => `<option>${escape(name)}</option>`).join('')}</select></label><button type="submit" class="l8-btn primary">Eintragen</button></form></details>
      ${item.recent.length ? `<details class="ms16-details" data-keep="drink-list"><summary>Letzte Getränke (${item.recent.length})</summary><ul class="ms16-list">${item.recent.map(row => `<li><div><b>${number(row.amount, 0)} ml ${escape(row.kind)}</b><small>${date(row.date)}${clockMinutes(row.time) === null ? '' : `, ${escape(row.time)} Uhr`}</small></div><button type="button" class="ms16-delete" data-drink-remove="${escape(row.id)}" aria-label="${number(row.amount, 0)} ml ${escape(row.kind)} vom ${date(row.date)} löschen">${icon('trash')}</button></li>`).join('')}</ul></details>` : ''}`)}
    ${card('Letzte 7 Tage', '', columnChart({ items:item.week.map(day => ({ text:`${weekday(day.date)}, ${date(day.date)}`, tick:weekday(day.date), value:day.ml })), label:'Trinkmenge pro Tag', unit:' ml', digits:0, column:'Tag' }))}
    ${card('Verlauf', `${days(period.days)}`, `${tiles([
      tile('Pro Tag mit Eintrag', enough ? `${number(item.average.value, 0)} ml` : null, enough ? compared(item.average, ' ml', 0) : ''),
      tile('Tage mit Eintrag', item.days || null, item.days ? `von ${number(period.days)}` : ''),
      item.orientation ? tile('Orientierungswert', `${number(item.orientation, 0)} ml`, item.atOrientation === null ? 'selbst gewählt' : `an ${days(item.atOrientation)} erreicht`) : '',
    ])}${period.days > 7 ? columnChart({ items:weekItems(item.weeks, week => week.ml, week => week.days ? days(week.days) : ''), label:'Durchschnitt pro Tag mit Eintrag', unit:' ml', digits:0 }) : ''}
      ${itemised ? lines([item.parts.length ? `Tageszeit: ${item.parts.map(part => `${part.label} ${number(part.ml, 0)} ml`).join(', ')}.` : '', item.kinds.length ? `Getränke: ${item.kinds.map(kind => `${escape(kind.name)} ${number(kind.ml, 0)} ml`).join(', ')}.` : '', item.entries.withoutDetailMl ? `${number(item.entries.withoutDetailMl, 0)} ml stammen aus Tagessummen ohne Uhrzeit und Getränk.` : ''].filter(Boolean)) : ''}
      ${item.check.length ? lines([`Bitte prüfen: ${item.check.slice(0, 5).map(day => `${date(day.date)} mit ${number(day.ml, 0)} ml`).join(', ')}. So hohe Werte sind oft Tippfehler.`]) : ''}
      ${note('Wie viel du brauchst, hängt unter anderem von Körper, Bewegung, Hitze, Essen und Gesundheit ab. Der Orientierungswert ist keine Vorgabe, und mehr ist nicht automatisch besser. Sehr viel in kurzer Zeit zu trinken kann schaden.')}
      ${actions([pageButton('settings', 'Orientierungswert ändern'), askButton(`Wie habe ich in den letzten ${period.days} Tagen getrunken?`)])}`)}
    ${card('Erinnerungen', 'Sie erscheinen nur, solange die App geöffnet ist.', `${reminders.length ? `<ul class="ms16-list">${reminders.map(time => `<li><div><b>${escape(time)} Uhr</b></div><button type="button" class="ms16-delete" data-reminder-remove="${escape(time)}" aria-label="Erinnerung um ${escape(time)} Uhr löschen">${icon('trash')}</button></li>`).join('')}</ul>` : ''}${reminders.length < MAX_REMINDERS ? '<form class="ms16-form" data-reminder-form><label>Uhrzeit<input type="time" name="time" required></label><button type="submit" class="l8-btn">Erinnerung hinzufügen</button></form>' : ''}`)}
    ${missingCard(item)}`;
}

function renderRoutines({ habits:item }, period, data, today, day) {
  if (!item.routines.length) return card('Routinen', 'Hier kannst du selbst gewählte Routinen und Check-ins abhaken.', actions(['<button type="button" class="l8-btn primary" data-action="add-habit">Routine anlegen</button>']));
  const states = item.routines.map(routine => ({ routine, state:routine.recent.find(entry => entry.date === day), saved:data.routineLog?.[day]?.[routine.id]?.note ?? '' }));
  return `${card('Check-in', 'Trage ein, was stimmt. Die letzten 7 Tage kannst du nachtragen.', `<div class="ms16-tabs" role="group" aria-label="Tag wählen">${datesFrom(shift(today, -6), today).reverse().map((value, index) => `<button type="button" data-routine-day="${value}" aria-pressed="${value === day}">${index === 0 ? 'Heute' : index === 1 ? 'Gestern' : `${weekday(value)} ${shortDate(value)}`}</button>`).join('')}</div>
      <ul class="ms16-list hp17-routines">${states.map(({ routine, state, saved }) => { const done = state.state === 'done', skipped = state.state === 'skipped'; return `<li><div><b>${escape(routine.name)}</b><small>${routine.kind === 'supplement' ? 'Supplement-Check-in' : 'Routine'} · ${state.state === 'before' ? 'noch kein Eintrag' : ROUTINE_STATES[state.state]}${routine.days.length ? ` · ${routine.days.map(value => WEEKDAYS[value]).join(', ')}` : ''}</small>
        <div class="hp17-states"><button type="button" class="l8-btn" data-routine="${escape(routine.id)}" data-state="done" aria-pressed="${done}">${icon('check')}Erledigt</button><button type="button" class="l8-btn" data-routine="${escape(routine.id)}" data-state="skipped" aria-pressed="${skipped}">Ausgelassen</button>${routine.earlier ? '' : `<button type="button" class="l8-btn" data-action="edit-habit" data-id="${escape(routine.id)}" aria-label="${escape(routine.name)} bearbeiten">Bearbeiten</button>`}</div>
        <details class="ms16-details" data-keep="note-${escape(routine.id)}"><summary>${saved ? `Notiz: ${escape(saved)}` : 'Notiz'}</summary><form class="ms16-form" data-note-form="${escape(routine.id)}"><label>Notiz für diesen Tag<input name="note" maxlength="160" value="${escape(saved)}"></label><button type="submit" class="l8-btn">Speichern</button></form></details></div></li>`; }).join('')}</ul>
      ${actions(['<button type="button" class="l8-btn" data-action="add-habit">Routine anlegen</button>', askButton(`Wie regelmäßig waren meine Routinen in den letzten ${period.days} Tagen?`)])}`)}
    ${card('Verlauf', `${days(period.days)}. „Ohne Eintrag“ heißt nicht, dass etwas ausgefallen ist.`, `${table(['Routine', 'Erledigt', 'Ausgelassen', 'Ohne Eintrag', 'Anteil'], item.routines.map(routine => [escape(routine.name), number(routine.done), number(routine.skipped), number(routine.noEntry), routine.rate === null ? '–' : `${number(routine.rate, 0)} %`]))}
      ${note('Der Anteil gilt für vorgesehene Tage ab dem ersten Check-in, ohne bewusst ausgelassene. Er erscheint ab 5 Tagen.')}
      ${item.routines.filter(routine => routine.withoutEntry.length).map(routine => `<details class="ms16-details"><summary>${escape(routine.name)}: Tage ohne Eintrag</summary><p class="ms16-empty">${routine.withoutEntry.map(shortDate).join(' · ')}${routine.noEntry > routine.withoutEntry.length ? ' …' : ''}</p></details>`).join('')}
      ${lines(item.routines.flatMap(routine => routine.notes.map(entry => ({ ...entry, name:routine.name }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(entry => `${date(entry.date)}, ${escape(entry.name)}: ${escape(entry.note)}`))}`)}
    ${card('Hinweis zu Supplementen', '', '<p class="ms16-empty">Life OS hält nur fest, was du selbst einträgst. Es empfiehlt keine Supplemente und keine Mengen. Besprich so etwas mit deinen Eltern und einer Ärztin, einem Arzt oder einer Apotheke, besonders wenn du unter 18 bist.</p>')}`;
}

function renderRecovery({ recovery:item, sleep, training }, period, data, today) {
  const { load } = item, enough = value => value.n >= MIN_SAMPLES.average, trained = new Set(training.dates);
  const scale = (label, value) => tile(label, enough(value) ? `${number(value.value)} von 5` : null, enough(value) ? compared(value, '') : value.n ? `erst ${count(value.n, 'Angabe', 'Angaben')}` : '');
  return `${card('Check-in für heute', '', renderCheckin(data, today))}
    ${card('Worauf achten?', 'Aus deinen letzten Einträgen.', recoveryPoints(item, enough(item.energy) || enough(sleep.duration)))}
    ${card('Deine Angaben', `${days(period.days)}, ${count(item.records, 'Check-in', 'Check-ins')}. Es gibt bewusst keinen Gesamtwert für Erholung.`, `${tiles([scale('Energie', item.energy), scale('Stress', item.stress), scale('Muskelkater', item.soreness), tile('Schlafdauer', enough(sleep.duration) ? `${number(sleep.duration.value)} h` : null)])}
      ${lines(item.feelings.filter(row => row.sessions).map(row => `${escape(row.label)}: ${count(row.sessions, 'Einheit', 'Einheiten')}`))}
      ${actions([askButton(`Worauf sollte ich bei meiner Regeneration achten? Nutze die letzten ${period.days} Tage.`)])}`)}
    ${card('Belastung und Erholungstage', '', `${tiles([
      tile('Trainingstage', load.trainingDays || null), tile('Erholungstage', load.restDays || null, load.restDays ? 'selbst markiert' : ''),
      tile('Ohne Angabe', number(load.unclearDays), 'weder Training noch Erholung'), tile('Längste Serie', load.longest ? days(load.longest.days) : null, load.longest ? `bis ${shortDate(load.longest.to)}` : ''),
    ])}<h4>Erholungstag nachtragen</h4><ul class="ms16-list">${datesFrom(shift(today, -6), today).reverse().map(value => { const rest = data.daily?.[value]?.restDay === true; return `<li><div><b>${weekday(value)}, ${date(value)}</b><small>${trained.has(value) ? 'Training eingetragen' : rest ? 'Erholungstag' : 'keine Angabe'}${trained.has(value) && rest ? ' und als Erholungstag markiert' : ''}</small></div><button type="button" class="l8-btn" data-rest-day="${value}" aria-pressed="${rest}" aria-label="${weekday(value)}, ${date(value)} als Erholungstag">${rest ? icon('check') : ''}Erholungstag</button></li>`; }).join('')}</ul>`)}
    ${card('Mögliche Zusammenhänge', '', relationList(item.relations, false))}
    ${missingCard(item)}`;
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

/** host: { getData, today, now, period, periodButtons, save, rerender, askAI, newId, confirm, toast } */
export function createHealthStudio(host) {
  const state = { tab:'overview', day:null, open:new Set() };
  let root = null;

  function render() {
    const data = host.getData(), today = host.today(), review = buildHealthReview(data, { today, periodDays:host.period() }), { modules, period } = review;
    if (!state.day || state.day > today || state.day < shift(today, -6)) state.day = today;
    const body = {
      overview:() => renderOverview(review), training:() => renderTraining(modules, period), nutrition:() => renderNutrition(modules, period), sleep:() => renderSleep(modules, period),
      hydration:() => renderHydration(modules, period, data, today), habits:() => renderRoutines(modules, period, data, today, state.day), recovery:() => renderRecovery(modules, period, data, today),
    }[state.tab]();
    return `<div class="l8-page hp17"><div class="l8-page-head"><div><h1>Health &amp; Performance</h1><p>Training, Ernährung, Schlaf, Trinken, Routinen und Erholung in einer Auswertung.</p></div><div class="l8-period-group">${host.periodButtons()}</div></div>
      <div class="ms16" data-health-studio><nav class="ms16-tabs hp17-tabs" aria-label="Bereiche">${HEALTH_TABS.map(([id, label]) => `<button type="button" data-health-tab="${id}" aria-pressed="${id === state.tab}">${label}</button>`).join('')}</nav>
      ${state.tab === 'overview' ? actions([askButton(period.days === 28 ? 'Analysiere meinen bisherigen Monat und zeige mir, welche Bereiche gut dokumentiert sind, welche Veränderungen sichtbar sind und wo ich noch auf meine Regeneration achten sollte.' : `Analysiere alle meine Bereiche der letzten ${period.days} Tage und zeige mir, was gut dokumentiert ist, was sich verändert hat und worauf ich bei der Regeneration achten sollte.`)]) : ''}${body}</div></div>`;
  }

  /** Saves, draws the page again and puts the focus back. */
  function commit(message, focus) {
    host.save(message); host.rerender();
    if (focus) root?.querySelector(focus)?.focus({ preventScroll:true });
  }
  const drink = values => { const result = addDrink(host.getData(), { id:host.newId(), ...values }, host.today()); if (result.error) host.toast(result.error); return result.entry; };

  function onClick(event) {
    const target = event.target.closest('button');
    if (!target) return;
    const { dataset } = target, data = host.getData(), today = host.today(), quote = value => CSS.escape(value);
    if (dataset.healthAsk) host.askAI(dataset.healthAsk);
    else if (dataset.drink) { const entry = drink({ date:today, time:host.now(), amount:dataset.drink }); if (entry) commit(`${entry.amount} ml eingetragen.`, `[data-drink="${dataset.drink}"]`); }
    else if (dataset.drinkRemove) { if (host.confirm('Dieses Getränk löschen?') && removeDrink(data, dataset.drinkRemove)) commit('Getränk gelöscht.', '[data-drink]'); }
    else if (dataset.reminderRemove) { data.settings = { ...data.settings, drinkReminders:data.settings.drinkReminders.filter(time => time !== dataset.reminderRemove) }; commit('Erinnerung gelöscht.', '[data-reminder-form] input'); }
    else if (dataset.routineDay) { state.day = dataset.routineDay; host.rerender(); root?.querySelector(`[data-routine-day="${state.day}"]`)?.focus({ preventScroll:true }); }
    else if (dataset.routine) { const next = target.getAttribute('aria-pressed') === 'true' ? 'none' : dataset.state; if (setRoutineState(data, dataset.routine, state.day, next, today)) commit(next === 'none' ? 'Eintrag entfernt.' : 'Eingetragen.', `[data-routine="${quote(dataset.routine)}"][data-state="${dataset.state}"]`); }
    else if (dataset.restDay) {
      const day = { focus:'', ...data.daily?.[dataset.restDay] };
      if (day.restDay) delete day.restDay; else day.restDay = true;
      data.daily = { ...data.daily, [dataset.restDay]:day }; commit(day.restDay ? 'Erholungstag eingetragen.' : 'Erholungstag entfernt.', `[data-rest-day="${dataset.restDay}"]`);
    }
  }
  function onSubmit(event) {
    const form = event.target, data = host.getData(), values = Object.fromEntries(new FormData(form));
    if (form.matches('[data-drink-form]')) { event.preventDefault(); if (drink(values)) commit('Getränk eingetragen.', '[data-drink-form] [name="amount"]'); }
    else if (form.matches('[data-note-form]')) { event.preventDefault(); if (setRoutineNote(data, form.dataset.noteForm, state.day, values.note, host.today())) commit('Notiz gespeichert.', `[data-note-form="${CSS.escape(form.dataset.noteForm)}"] input`); }
    else if (form.matches('[data-reminder-form]')) {
      event.preventDefault();
      if (clockMinutes(values.time) === null) return;
      data.settings = { ...data.settings, drinkReminders:[...new Set([...(Array.isArray(data.settings?.drinkReminders) ? data.settings.drinkReminders : []), values.time])].sort().slice(0, MAX_REMINDERS) };
      commit('Erinnerung gespeichert.', '[data-reminder-form] input');
    }
  }

  return {
    render,
    /** Opens a tab; unknown names are ignored. */
    open(tab) { if (HEALTH_TABS.some(([id]) => id === tab)) state.tab = tab; },
    /** Called by the host after every page render; without the page it only lets go. */
    mount(container) {
      root = container?.querySelector('[data-health-studio]') ?? null;
      if (!root) return;
      const tabs = root.querySelector('.hp17-tabs'), active = tabs.querySelector('[aria-pressed="true"]');
      tabs.scrollLeft = active.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
      root.addEventListener('click', onClick); root.addEventListener('submit', onSubmit);
      root.querySelectorAll('details[data-keep]').forEach(item => { const key = item.dataset.keep; item.open = state.open.has(key); item.addEventListener('toggle', () => item.open ? state.open.add(key) : state.open.delete(key)); });
    },
  };
}
