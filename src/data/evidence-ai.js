/**
 * Project Infinity Phase 15 — Evidence-Based AI (Phase 16: values per muscle and
 * plan comparison; Phase 17: recovery and values of the health modules).
 *
 * Builds a small, question-specific evidence pack from recorded Life OS data.
 *
 * Data flow:  records -> prepareEvidenceData -> buildEvidencePack (wire format)
 *             -> rebuildEvidencePack (labels, coverage levels, confidence)
 *
 * The wire format only carries metric IDs, numbers, dates and codes. Labels and
 * explanations always come from the catalogues below. The browser panel and the
 * server gateway use the same rebuild function, so the panel shows exactly what
 * an approved cloud request would contain, and unknown content is rejected.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { classifyAIIntent, DOMAIN_LABELS } from './reasoning-engine.js';
import { normalizePersonalMemory } from './personal-memory.js';
import { BACK_GENERAL, MUSCLE_IDS, muscleName } from './exercise-catalog.js';
import { clockText } from './health-core.js';
import { describeObservation } from './health-texts.js';
import { addDays, isISODate, sleepDurationHours, toISO } from '../core/utils.js';

export const EVIDENCE_VERSION = '17.0';
const MAX_CARDS = 140;
/** Values per single muscle are only added to focused questions. */
const MUSCLE_DETAIL_MAX_DOMAINS = 3;
const MAX_NOTES = 10;
const MAX_NOTICES = 40;
const NOTE_STALE_DAYS = 180;

const list = value => Array.isArray(value) ? value : [];
const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const numeric = value => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const positive = value => Math.max(0, numeric(value) ?? 0);
const round = (value, digits = 1) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
const sum = values => values.reduce((total, value) => total + value, 0);
const shift = (date, days) => toISO(addDays(date, days));
const dayDistance = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const germanDate = date => `${date.slice(8,10)}.${date.slice(5,7)}.${date.slice(0,4)}`;
const germanNumber = value => Number(value).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
/** Names typed by the user (exercise, subject) are reduced to short plain text. */
const cleanName = value => String(value ?? '').replace(/[^\p{L}\p{N} .,&+/()%·'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

export class EvidenceError extends Error {
  constructor(code) { super(`Evidence pack rejected: ${code}`); this.name = 'EvidenceError'; this.code = code; }
}
const reject = code => { throw new EvidenceError(code); };

// ---------------------------------------------------------------------------
// Catalogues
// ---------------------------------------------------------------------------

export const BASIS_LABELS = Object.freeze({ recorded:'dokumentiert', derived:'berechnet', estimated:'geschätzt', planned:'Planvorlage, kein Nachweis' });

const DIMENSIONS = {
  muscle: ['Brust','Schultern','Bizeps','Trizeps','Unterarme','Rücken','Trapezius','Bauch','Unterer Rücken','Gesäß','Quadrizeps','Beinbeuger','Adduktoren','Waden','Nicht zugeordnet'],
  singleMuscle: [...MUSCLE_IDS, BACK_GENERAL].map(muscleName),
  quality: ['Erholt','Okay','Müde'],
  macro: ['Energie (kcal)','Protein (g)','Kohlenhydrate (g)','Fett (g)'],
  nutrient: ['Protein','Kohlenhydrate','Fett','Ballaststoffe'],
  dayPart: ['Vormittag','Nachmittag','Abend'],
  routineKind: ['Routinen','Supplement-Check-ins'], // names of routines are private and never included
  feeling: ['Gut erholt','Normal','Müde','Regeneration / Pause'],
  foodGroup: ['Obst','Gemüse','Getreide / Vollkorn','Milchprodukte / Alternativen','Eiweißquellen','Hülsenfrüchte','Nüsse / Samen'],
  financeCategory: ['Alltag','Schule','Mobilität','Sport','Arbeit','Sparen','Sonstiges'],
  name: null, // free text, always passed through cleanName
};

/**
 * Metric catalogue. `basis` lists the allowed kinds of evidence (first = default),
 * `snapshot` marks values that describe the current state instead of the period,
 * `requires` lists domains that must all be selected for a cross-domain value.
 */
const metric = (id, domain, label, unit, options = {}) => [id, Object.freeze({ id, domain, label, unit, basis:['recorded'], min:0, max:100000, dimension:null, limit:1, headline:0, snapshot:false, requires:[domain], ...options })];
export const EVIDENCE_METRICS = Object.freeze(Object.fromEntries([
  metric('TRN-01','training','Protokollierte Trainingseinheiten','Einheiten',{headline:1}),
  metric('TRN-02','training','Tage mit Trainingseintrag','Tage',{headline:1,max:366}),
  metric('TRN-03','training','Dokumentierte Arbeitssätze','Sätze',{headline:1}),
  metric('TRN-04','training','Dokumentierte Sätze pro Woche (Mittel)','Sätze',{basis:['derived']}),
  metric('TRN-05','training','Übungseinträge','Einträge'),
  metric('TRN-06','training','Einheiten im vorherigen Vergleichszeitraum','Einheiten',{basis:['derived'],snapshot:true}),
  metric('TRN-07','training','Dokumentierte Sätze im vorherigen Vergleichszeitraum','Sätze',{basis:['derived'],snapshot:true}),
  metric('TRN-08','training','Tage seit dem letzten dokumentierten Training','Tage',{basis:['derived'],snapshot:true}),
  metric('TRN-10','training','Dokumentierte Sätze','Sätze',{basis:['derived'],dimension:'muscle',limit:14,headline:3}),
  metric('TRN-11','training','Zuletzt dokumentiertes Gewicht','kg',{dimension:'name',limit:5,max:2000}),
  metric('TRN-12','training','Gewichtsänderung bei gleicher Wiederholungszahl','kg',{basis:['derived'],dimension:'name',limit:5,min:-2000,max:2000,headline:2}),
  metric('TRN-20','training','Übungen in der Planvorlage','Übungen',{basis:['planned'],snapshot:true,headline:1}),
  metric('TRN-21','training','Sätze pro Woche laut Planvorlage','Sätze',{basis:['planned'],snapshot:true,headline:1}),
  metric('TRN-22','training','Sätze laut Planvorlage','Sätze',{basis:['planned'],snapshot:true,dimension:'muscle',limit:14}),
  metric('TRN-23','training','Abgehakte Planübungen','Häkchen'),
  metric('TRN-24','training','Fällige Planübungen in den ausgewerteten Kalenderwochen','Übungen',{basis:['derived'],headline:1}),
  metric('TRN-25','training','Davon mit passendem Trainingseintrag','Übungen',{basis:['derived'],headline:1}),
  metric('TRN-30','training','Direkte Sätze als Hauptmuskel','Sätze',{basis:['derived'],dimension:'singleMuscle',limit:18}),
  metric('TRN-31','training','Indirekte Sätze als Hilfsmuskel','Sätze',{basis:['derived'],dimension:'singleMuscle',limit:18}),
  metric('TRN-32','training','Tage seit dem letzten direkten Eintrag','Tage',{basis:['derived'],snapshot:true,dimension:'singleMuscle',limit:18}),
  metric('TRN-40','training','Bewegtes Gewicht (Sätze mal Wiederholungen mal Gewicht)','kg',{basis:['derived'],max:10000000}),
  metric('TRN-41','training','Mittlere eingetragene Reserve (RIR)','Wiederholungen',{basis:['derived'],max:10}),
  metric('TRN-42','training','Mittlere eingetragene Anstrengung (Skala 1 bis 10)','Punkte',{basis:['derived'],max:10}),
  metric('TRN-43','training','Eingetragene Trainingszeit','Minuten'),
  metric('TRN-44','training','Mittlere eingetragene Satzpause','Sekunden',{basis:['derived']}),
  metric('TRN-45','training','Volle Kalenderwochen mit Trainingseintrag','Wochen',{basis:['derived'],max:60}),
  metric('TRN-46','training','Längster Abstand ohne Trainingseintrag','Tage',{basis:['derived'],max:366}),
  metric('TRN-47','training','Eingetragene direkte Sätze pro Woche mit Training','Sätze',{basis:['derived'],dimension:'singleMuscle',limit:18}),
  metric('TRN-48','training','Direkte Sätze pro Woche laut Plan','Sätze',{basis:['planned'],snapshot:true,dimension:'singleMuscle',limit:18}),
  metric('SLP-01','sleep','Nächte mit auswertbarer Schlafdauer','Nächte',{headline:1,max:366}),
  metric('SLP-02','sleep','Durchschnittliche Schlafdauer','Stunden',{basis:['recorded','estimated'],headline:1,max:24}),
  metric('SLP-03','sleep','Erfasste Nächte unter 8 Stunden','Nächte',{basis:['derived'],headline:1,max:366}),
  metric('SLP-04','sleep','Erfasste Nächte mit 8 bis 10 Stunden','Nächte',{basis:['derived'],max:366}),
  metric('SLP-05','sleep','Durchschnittliche Schlafdauer im vorherigen Vergleichszeitraum','Stunden',{basis:['derived'],snapshot:true,max:24}),
  metric('SLP-06','sleep','Subjektive Schlafbewertung','Nächte',{dimension:'quality',limit:3,max:366}),
  metric('SLP-07','sleep','Mittlere subjektive Energie (Skala 1 bis 5)','Punkte',{max:5}),
  metric('SLP-08','sleep','Mittlere Schwankung der Einschlafzeit','Minuten',{basis:['derived'],max:720}),
  metric('SLP-09','sleep','Mittlere Schwankung der Aufwachzeit','Minuten',{basis:['derived'],max:720}),
  metric('SLP-10','sleep','Übliche Einschlafzeit','Uhr',{basis:['derived'],max:1439}),
  metric('SLP-11','sleep','Übliche Aufwachzeit','Uhr',{basis:['derived'],max:1439}),
  metric('SLP-12','sleep','Späteres Aufwachen am Wochenende','Minuten',{basis:['derived'],min:-1440,max:1440}),
  metric('REC-01','recovery','Tage mit Check-in zu Energie, Stress oder Muskelkater','Tage',{headline:1,max:366}),
  metric('REC-02','recovery','Mittlerer eingetragener Stress (Skala 1 bis 5)','Punkte',{basis:['derived'],headline:1,max:5}),
  metric('REC-03','recovery','Mittlerer eingetragener Muskelkater (Skala 1 bis 5)','Punkte',{basis:['derived'],headline:1,max:5}),
  metric('REC-04','recovery','Mittlerer Stress im vorherigen Vergleichszeitraum','Punkte',{basis:['derived'],snapshot:true,max:5}),
  metric('REC-05','recovery','Mittlerer Muskelkater im vorherigen Vergleichszeitraum','Punkte',{basis:['derived'],snapshot:true,max:5}),
  metric('REC-06','recovery','Mittlere Energie im Check-in (Skala 1 bis 5)','Punkte',{basis:['derived'],headline:1,max:5}),
  metric('REC-07','recovery','Mittlere Energie im vorherigen Vergleichszeitraum','Punkte',{basis:['derived'],snapshot:true,max:5}),
  metric('REC-08','recovery','Selbst markierte Erholungstage','Tage',{headline:1,max:366}),
  metric('REC-09','recovery','Tage ohne Angabe zu Training oder Erholung','Tage',{basis:['derived'],max:366}),
  metric('REC-10','recovery','Längste Serie von Tagen mit Trainingseintrag','Tage',{basis:['derived'],headline:1,max:366}),
  metric('REC-11','recovery','Einheiten nach eingetragenem Gefühl','Einheiten',{dimension:'feeling',limit:4}),
  metric('REC-20','recovery','Eingetragener Schlaf kürzer als im Zeitraum davor','Stunden',{basis:['derived'],max:24}),
  metric('REC-21','recovery','Check-ins mit niedriger Energie in den letzten 7 Tagen','Check-ins',{basis:['derived'],max:7}),
  metric('REC-22','recovery','Check-ins mit hohem Stress in den letzten 7 Tagen','Check-ins',{basis:['derived'],max:7}),
  metric('REC-23','recovery','Check-ins mit starkem Muskelkater in den letzten 7 Tagen','Check-ins',{basis:['derived'],max:7}),
  metric('REC-24','recovery','Aktuelle Serie von Tagen mit Trainingseintrag','Tage',{basis:['derived'],max:366}),
  metric('REC-25','recovery','Letzte Einheiten mit Angabe „Müde“','Einheiten',{basis:['derived'],max:5}),
  metric('REC-30','recovery','Trainingsgewichte nach längeren statt kürzeren Nächten','Prozentpunkte',{basis:['derived'],min:-1000,max:1000,requires:['recovery','sleep','training']}),
  metric('REC-31','recovery','Energie nach längeren statt kürzeren Nächten','Punkte',{basis:['derived'],min:-5,max:5,requires:['recovery','sleep']}),
  metric('REC-32','recovery','Anstrengung nach längeren statt kürzeren Nächten','Punkte',{basis:['derived'],min:-10,max:10,requires:['recovery','sleep','training']}),
  metric('REC-33','recovery','Muskelkater am Tag nach einem Training statt an anderen Tagen','Punkte',{basis:['derived'],min:-5,max:5,requires:['recovery','training']}),
  metric('NUT-01','nutrition','Protokollierte Mahlzeiten','Einträge',{headline:1}),
  metric('NUT-02','nutrition','Tage mit Mahlzeiteneintrag','Tage',{headline:1,max:366}),
  metric('NUT-03','nutrition','Mahlzeiten mit vollständigen Makrowerten','Einträge',{headline:1}),
  metric('NUT-04','nutrition','Summe der eingetragenen Werte','',{basis:['estimated'],dimension:'macro',limit:4,max:5000000}),
  metric('NUT-05','nutrition','Einträge mit Lebensmittelgruppe','Einträge',{basis:['recorded','derived'],dimension:'foodGroup',limit:7,headline:3}),
  metric('NUT-06','nutrition','Mittlere Menge pro Mahlzeit mit bekanntem Wert','g',{basis:['estimated'],dimension:'nutrient',limit:4}),
  metric('NUT-07','nutrition','Mittlere Menge an Tagen, deren Mahlzeiten alle einen Wert haben','g',{basis:['estimated'],dimension:'nutrient',limit:4}),
  metric('NUT-08','nutrition','Verschiedene Lebensmittel aus der Lebensmittelsuche','Lebensmittel'),
  metric('NUT-09','nutrition','Mahlzeiten ohne Nährwerte','Einträge',{basis:['derived']}),
  metric('NUT-10','nutrition','Mahlzeiten pro Tag mit Eintrag','Mahlzeiten',{basis:['derived']}),
  metric('NUT-11','nutrition','Mahlzeiten pro Tag mit Eintrag im vorherigen Vergleichszeitraum','Mahlzeiten',{basis:['derived'],snapshot:true}),
  metric('HYD-01','hydration','Tage mit Trinkeintrag','Tage',{headline:1,max:366}),
  metric('HYD-02','hydration','Durchschnitt der erfassten Trinktage','ml',{basis:['derived'],headline:1}),
  metric('HYD-03','hydration','Eingestellter Orientierungswert der App','ml',{snapshot:true}),
  metric('HYD-04','hydration','Erfasste Tage ab dem Orientierungswert','Tage',{basis:['derived'],headline:1,max:366}),
  metric('HYD-05','hydration','Durchschnitt der erfassten Trinktage im vorherigen Vergleichszeitraum','ml',{basis:['derived'],snapshot:true}),
  metric('HYD-06','hydration','Einzeln eingetragene Getränke','Einträge'),
  metric('HYD-07','hydration','Einzeln eingetragene Menge nach Tageszeit','ml',{basis:['derived'],dimension:'dayPart',limit:3,max:5000000}),
  metric('HYD-08','hydration','Tage mit ungewöhnlich hohem Eintrag, bitte prüfen','Tage',{basis:['derived'],max:366}),
  metric('HAB-01','habits','Tage mit mindestens einem Check-in','Tage',{headline:1,max:366}),
  metric('HAB-02','habits','Dokumentierte Check-ins','Check-ins',{headline:1}),
  metric('HAB-03','habits','Tage mit Kreatin-Check-in','Tage',{headline:1,max:366}),
  metric('HAB-04','habits','Erledigte Check-ins an vorgesehenen Tagen','Check-ins',{basis:['derived'],dimension:'routineKind',limit:2,headline:2}),
  metric('HAB-05','habits','Vorgesehene Check-ins ohne Eintrag','Check-ins',{basis:['derived'],dimension:'routineKind',limit:2}),
  metric('HAB-06','habits','Bewusst ausgelassene Check-ins','Check-ins'),
  metric('LRN-01','learning','Protokollierte Lerneinheiten','Einheiten',{headline:1}),
  metric('LRN-02','learning','Dokumentierte Lernzeit','Minuten',{headline:1,max:600000}),
  metric('LRN-03','learning','Tage mit Lerneintrag','Tage',{max:366}),
  metric('LRN-04','learning','Dokumentierte Lernzeit','Minuten',{dimension:'name',limit:6,headline:3,max:600000}),
  metric('LRN-05','learning','Lernzeit im vorherigen Vergleichszeitraum','Minuten',{basis:['derived'],snapshot:true,max:600000}),
  metric('LRN-06','learning','Eingetragene kommende Prüfungen','Prüfungen',{snapshot:true,headline:1}),
  metric('LRN-07','learning','Tage bis zur nächsten eingetragenen Prüfung','Tage',{basis:['derived'],snapshot:true,dimension:'name',limit:1,headline:1,max:4000}),
  metric('TSK-01','tasks','Offene Aufgaben','Aufgaben',{snapshot:true,headline:1}),
  metric('TSK-02','tasks','Davon überfällig','Aufgaben',{snapshot:true,headline:1}),
  metric('TSK-03','tasks','Heute eingetragene Aufgaben','Aufgaben',{snapshot:true}),
  metric('TSK-04','tasks','Erledigte Aufgaben mit Datum im Zeitraum','Aufgaben'),
  metric('FIN-01','finance','Erfasste Buchungen','Buchungen',{headline:1}),
  metric('FIN-02','finance','Summe der erfassten Einnahmen','€',{headline:1,max:100000000}),
  metric('FIN-03','finance','Summe der erfassten Ausgaben','€',{headline:1,max:100000000}),
  metric('FIN-04','finance','Erfasste Ausgaben','€',{dimension:'financeCategory',limit:7,max:100000000}),
  metric('TTN-01','tableTennis','Eingetragene Matches','Matches',{headline:1}),
  metric('TTN-02','tableTennis','Davon als Sieg eingetragen','Matches',{headline:1}),
  metric('TTN-03','tableTennis','Davon als Niederlage eingetragen','Matches'),
  metric('TTN-04','tableTennis','Zuletzt eingetragener QTTR-Wert','Punkte',{snapshot:true,headline:1,max:5000}),
  metric('TTN-05','tableTennis','QTTR-Veränderung zwischen erstem und letztem Eintrag im Zeitraum','Punkte',{basis:['derived'],headline:1,min:-5000,max:5000}),
  metric('GOL-01','goals','Gespeicherte Ziele','Ziele',{snapshot:true,headline:1}),
  metric('GOL-02','goals','Mittlerer eingetragener Fortschritt','%',{basis:['derived'],snapshot:true,headline:1,max:100}),
  metric('GOL-03','goals','Ziele mit 100 % Fortschritt','Ziele',{snapshot:true}),
  metric('ASC-01','sleep','Korrelation Schlafdauer und subjektive Energie (r)','',{basis:['derived'],min:-1,max:1}),
  metric('ASC-02','sleep','Korrelation Schlafdauer und Trainingssätze (r)','',{basis:['derived'],min:-1,max:1,requires:['sleep','training']}),
  metric('ASC-03','hydration','Korrelation Trinkmenge und Trainingssätze (r)','',{basis:['derived'],min:-1,max:1,requires:['hydration','training']}),
]));

/**
 * Notices describe gaps and contradictions. Only the code, a count and a date
 * are transmitted; the wording is fixed here.
 */
const amount = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const NOTICES = {
  'no-entries': { kind:'gap' },
  'stale': { kind:'gap', text:(label,{date}) => `${label}: Der letzte Eintrag ist vom ${germanDate(date)}. Neuere Angaben fehlen.` },
  'previous-empty': { kind:'gap', text:label => `${label}: Für den Zeitraum davor gibt es keine Einträge. Ein Vergleich ist nicht möglich.` },
  'training-no-sets': { kind:'gap', text:() => 'Training: Es sind Einheiten, aber keine Übungssätze dokumentiert. Volumen und Muskelgruppen lassen sich nicht auswerten.' },
  'training-plan-only': { kind:'gap', text:() => 'Training: Es liegt nur eine Planvorlage vor. Sie belegt nicht, dass trainiert wurde.' },
  'training-unassigned': { kind:'gap', text:(_,{count}) => `Training: Ohne zugeordnete Muskelgruppe: ${amount(count, 'Übungseintrag', 'Übungseinträge')}.` },
  'macros-incomplete': { kind:'gap', text:(_,{count}) => `Ernährung: Bei ${amount(count, 'Mahlzeit', 'Mahlzeiten')} fehlen Makrowerte. Die Summen sind deshalb zu niedrig.` },
  'groups-unknown': { kind:'gap', text:(_,{count}) => `Ernährung: Bei ${amount(count, 'Mahlzeit', 'Mahlzeiten')} ist keine Lebensmittelgruppe erkennbar.` },
  'subject-missing': { kind:'gap', text:(_,{count}) => `Lernen: Bei ${amount(count, 'Lerneinheit', 'Lerneinheiten')} fehlt das Fach.` },
  'invalid-dates': { kind:'gap', text:(label,{count}) => `${label}: Nicht ausgewertet wegen ungültigem oder zukünftigem Datum: ${amount(count, 'Eintrag', 'Einträge')}.` },
  'duplicates-removed': { kind:'conflict', text:(label,{count}) => `${label}: Doppelt gespeichert und nur einmal gezählt: ${amount(count, 'Datensatz', 'Datensätze')}.` },
  'possible-duplicates': { kind:'conflict', text:(label,{count}) => `${label}: Inhaltlich gleich und vielleicht doppelt erfasst, aber mitgezählt: ${amount(count, 'Eintrag', 'Einträge')}.` },
  'sleep-sources-differ': { kind:'conflict', text:(_,{count}) => `Schlaf: An ${amount(count, 'Tag', 'Tagen')} weichen manueller Eintrag und Huawei-Wert um mehr als eine Stunde ab. Verwendet wurde der manuelle Eintrag.` },
  'sleep-multiple': { kind:'conflict', text:(_,{count}) => `Schlaf: Für ${amount(count, 'Tag', 'Tage')} gibt es mehrere unterschiedliche manuelle Einträge. Verwendet wurde jeweils der zuletzt gespeicherte.` },
  'soreness-unclear': { kind:'gap', text:(_,{count}) => `Erholung: Bei ${amount(count, 'älteren Check-in', 'älteren Check-ins')} war die Skala „Muskelgefühl“ nicht erklärt. Diese Angaben werden nicht gedeutet.` },
  'sessions-without-feeling': { kind:'gap', text:(_,{count}) => `Erholung: Ohne bewusst gewählte Angabe zum Gefühl: ${amount(count, 'Einheit', 'Einheiten')}.` },
  'relations-too-few': { kind:'gap', text:(_,{count}) => `Erholung: Noch zu wenige gemeinsame Tage für ${amount(count, 'Vergleich', 'Vergleiche')} zwischen Schlaf, Training und Check-ins.` },
  'relations-none': { kind:'gap', text:(_,{count}) => `Erholung: Kein deutlicher Unterschied bei ${amount(count, 'Vergleich', 'Vergleichen')} zwischen Schlaf, Training und Check-ins.` },
  'recovery-unknown': { kind:'gap', text:() => 'Erholung: Für eine Einschätzung fehlen Check-ins. Das heißt nicht, dass alles in Ordnung ist.' },
  'rating-mismatch': { kind:'conflict', text:() => 'Tischtennis: Der aktuelle QTTR-Wert passt nicht zum letzten Verlaufseintrag. Verwendet wurde der Verlauf.' },
};

/** Fixed limitations per domain. They apply regardless of the amount of data. */
const DOMAIN_LIMITS = {
  training: 'Die Muskelgruppen werden teilweise aus dem Übungsnamen abgeleitet. Eine Übung kann für mehrere Muskeln zählen; direkte und indirekte Sätze werden nicht addiert. Eine Bewertung, ob das Volumen optimal ist, folgt daraus nicht.',
  sleep: 'Schlafdauern aus Bett- und Aufstehzeiten sind Schätzwerte. Die Auswertung ist keine Diagnose.',
  recovery: 'Energie, Stress und Muskelkater sind eigene Einschätzungen. Es gibt keinen berechneten Erholungswert und keine Diagnose. Unterschiede zwischen Tagen belegen keine Ursache.',
  nutrition: 'Die Werte stammen aus eingetragenen Mahlzeiten und Durchschnittswerten. Sie zeigen nicht die tatsächliche Versorgung.',
  hydration: 'Erfasst ist nur, was eingetragen wurde. Der Orientierungswert ist selbst gewählt und kein medizinischer Bedarf; mehr ist nicht automatisch besser.',
  habits: 'Ein Check-in belegt nur das Häkchen. Er ist kein Nachweis einer Einnahme und keine Empfehlung.',
  learning: 'Lernzeit sagt nichts über den Lernerfolg aus.',
  tasks: 'Aufgaben zeigen den heutigen Stand der App, keinen Verlauf.',
  finance: 'Nur erfasste Buchungen sind enthalten. Das ist keine Finanzberatung.',
  tableTennis: 'Der QTTR-Wert ist nur so aktuell wie der letzte Eintrag.',
  goals: 'Zielfortschritte sind selbst eingetragen und haben kein Datum.',
};

/** Memory categories that may accompany a question about these domains. */
const NOTE_DOMAINS = { training:['training'], nutrition:['nutrition','hydration'], schedule:['tasks','learning'], goal:['goals'] };

// ---------------------------------------------------------------------------
// Coverage and confidence
// ---------------------------------------------------------------------------

const COVERAGE_KIND = { sleep:'daily', recovery:'daily', nutrition:'daily', hydration:'daily', habits:'daily', training:'activity', learning:'activity', finance:'event', tableTennis:'event', tasks:'snapshot', goals:'snapshot' };
const STALE_AFTER_DAYS = { sleep:7, recovery:7, nutrition:7, hydration:7, habits:7, training:14, learning:14, finance:30, tableTennis:60 };
export const COVERAGE_LABELS = Object.freeze({ good:'Gute Datenabdeckung', partial:'Teilweise Datenabdeckung', insufficient:'Unzureichende Datenabdeckung', none:'Keine Einträge' });

/**
 * Transparent rule-based levels, documented in docs/AI-BACKEND-CONTRACT.md.
 * They describe how much was recorded, not how likely a statement is true.
 */
export function coverageLevel(domain, { activeDays = 0, records = 0, detail = true, stale = false } = {}, periodDays = 28) {
  if (!records) return 'none';
  const kind = COVERAGE_KIND[domain];
  let level = 'insufficient';
  if (kind === 'daily') {
    const ratio = activeDays / periodDays;
    if (ratio >= .6 && activeDays >= 5) level = 'good'; else if (ratio >= .2 && activeDays >= 3) level = 'partial';
  } else if (kind === 'activity') {
    // Nobody trains or studies every day, so weekly frequency is the yardstick.
    const perWeek = activeDays / (periodDays / 7);
    if (perWeek >= 2 && activeDays >= 3) level = 'good'; else if (perWeek >= .5 && activeDays >= 2) level = 'partial';
  } else if (kind === 'event') {
    if (records >= 8) level = 'good'; else if (records >= 3) level = 'partial';
  } else level = records >= 3 ? 'good' : 'partial';
  return level === 'good' && (stale || !detail) ? 'partial' : level;
}

function assessConfidence(coverage, notices) {
  const usable = coverage.filter(item => item.level === 'good' || item.level === 'partial').length;
  const conflicts = notices.filter(item => item.kind === 'conflict').length;
  const reasons = coverage.map(item => `${item.label}: ${COVERAGE_LABELS[item.level]}`);
  let level = 'insufficient';
  if (coverage.length && coverage.every(item => item.level === 'good') && !conflicts) level = 'good';
  else if (usable && usable / coverage.length >= .5) level = 'partial';
  if (conflicts) reasons.push(`Hinweise auf widersprüchliche oder doppelte Daten: ${conflicts}`);
  return { level, label:COVERAGE_LABELS[level], reasons, method:'heuristic-rules', isProbability:false };
}

// ---------------------------------------------------------------------------
// Input preparation: duplicates and invalid dates
// ---------------------------------------------------------------------------

const LOG_COLLECTIONS = {
  workoutSessions:'training', exerciseLogs:'training', sleepEntries:'sleep', huaweiHealthEntries:'sleep',
  nutritionEntries:'nutrition', drinkEntries:'hydration', studySessions:'learning', financeEntries:'finance',
};
/** Two identical sets or glasses on one day are normal, so these are never reported. */
const REPEATABLE = new Set(['workoutSessions','exerciseLogs','drinkEntries']);

/**
 * Returns a cleaned shallow copy; the original data object is never changed.
 * Exact duplicates (same id, or identical record without id) are counted once.
 */
export function prepareEvidenceData(data = {}, today) {
  const cleaned = { ...data };
  const quality = { duplicates:{}, possible:{}, invalid:{} };
  const count = (bucket, domain) => { quality[bucket][domain] = (quality[bucket][domain] || 0) + 1; };
  for (const [key, domain] of Object.entries(LOG_COLLECTIONS)) {
    const seen = new Set();
    const contents = new Set();
    cleaned[key] = list(data[key]).filter(row => {
      if (!isPlainObject(row)) return false;
      if (!isISODate(row.date) || row.date > today) { count('invalid', domain); return false; }
      const { id, createdAt, ...content } = row;
      const contentKey = JSON.stringify(content);
      const identity = id ? `id:${id}` : `row:${contentKey}`;
      if (seen.has(identity)) { count('duplicates', domain); return false; }
      seen.add(identity);
      if (id && !REPEATABLE.has(key)) {
        if (contents.has(contentKey)) count('possible', domain);
        contents.add(contentKey);
      }
      return true;
    });
  }
  return { data:cleaned, quality };
}

// ---------------------------------------------------------------------------
// Building the wire format
// ---------------------------------------------------------------------------

const OBSERVATION_METRICS = { 'sleep-shorter':'REC-20', 'energy-low':'REC-21', 'stress-high':'REC-22', 'soreness-high':'REC-23', 'training-run':'REC-24', 'sessions-tired':'REC-25' };
const RELATION_METRICS = { 'sleep-weights':'REC-30', 'sleep-energy':'REC-31', 'sleep-effort':'REC-32', 'training-soreness':'REC-33' };

/**
 * @param {string} message  the user question; it alone decides the scope
 * @param {object} source   { data, quality, analysis, previous } — `data` from
 *                          prepareEvidenceData, analyses from buildPersonalAnalysis,
 *                          optional `muscles` and `plan` from muscle-intelligence.js
 *                          and `health` from buildHealthModules (health-review.js)
 */
export function buildEvidencePack(message, source, { today }) {
  const { data = {}, quality = { duplicates:{}, possible:{}, invalid:{} }, analysis = {}, previous = {}, muscles = null, plan = null, health = null } = source || {};
  const route = classifyAIIntent(message);
  const start = shift(today, -(route.periodDays - 1));
  const selected = new Set(route.domains.map(domain => domain.id));
  const cards = [], coverage = [], notices = [];
  const within = row => row?.date >= start && row.date <= today;

  const add = (id, value, extra = {}) => {
    const definition = EVIDENCE_METRICS[id];
    if (value === null || value === undefined || !Number.isFinite(value)) return;
    if (!definition.requires.every(domain => selected.has(domain))) return;
    cards.push({ id, value, ...extra });
  };
  /** entries: [name, value, extra]; unknown enum names are skipped. */
  const addAll = (id, entries) => {
    const { dimension, limit } = EVIDENCE_METRICS[id];
    entries.map(([name, value, extra]) => [DIMENSIONS[dimension] ? String(name) : cleanName(name), value, extra])
      .filter(([name]) => name && (!DIMENSIONS[dimension] || DIMENSIONS[dimension].includes(name)))
      .slice(0, limit).forEach(([name, value, extra], index) => add(id, value, { index:index + 1, name, ...extra }));
  };
  const note = (code, domain, extra = {}) => notices.push({ code, domain, ...extra });
  const span = rows => {
    const dates = rows.map(row => row.date).filter(date => date >= start && date <= today).sort();
    return dates.length ? { first:dates[0], last:dates[dates.length - 1] } : {};
  };
  /** Records coverage for one domain and the generic quality notices. */
  const cover = (domain, { rows = [], records = rows.filter(within).length, detail = true, last } = {}) => {
    const dates = rows.map(row => row.date).filter(date => isISODate(date) && date <= today).sort();
    const lastDate = last ?? dates[dates.length - 1] ?? null;
    coverage.push({ domain, activeDays:new Set(rows.filter(within).map(row => row.date)).size, records, detail, last:lastDate });
    if (!records) note('no-entries', domain);
    if (lastDate && STALE_AFTER_DAYS[domain] && dayDistance(lastDate, today) > STALE_AFTER_DAYS[domain]) note('stale', domain, { date:lastDate });
    if (quality.invalid[domain]) note('invalid-dates', domain, { count:quality.invalid[domain] });
    if (quality.duplicates[domain]) note('duplicates-removed', domain, { count:quality.duplicates[domain] });
    if (quality.possible[domain]) note('possible-duplicates', domain, { count:quality.possible[domain] });
  };

  if (selected.has('training')) {
    const t = analysis.training || {}, before = previous.training || {};
    const sessions = list(data.workoutSessions), logs = list(data.exerciseLogs), rows = [...sessions, ...logs];
    const recentLogs = logs.filter(within);
    const documented = Boolean(t.sessions || t.exerciseEntries);
    if (t.sessions) add('TRN-01', t.sessions, { n:t.sessions, ...span(sessions) });
    if (documented) add('TRN-02', t.days, span(rows));
    if (t.exerciseEntries) {
      add('TRN-03', t.totalSets, { n:t.exerciseEntries, ...span(logs) });
      add('TRN-04', t.weeklyAverageSets);
      add('TRN-05', t.exerciseEntries);
      const groups = {};
      list(t.muscleGroups).forEach(group => {
        const name = DIMENSIONS.muscle.includes(group.name) ? group.name : 'Nicht zugeordnet';
        groups[name] = (groups[name] || 0) + group.sets;
      });
      addAll('TRN-10', Object.entries(groups).map(([name, sets]) => [name, round(sets)]));
      const loads = list(t.exerciseLoads);
      const loadSpan = exercise => span(recentLogs.filter(row => String(row.exercise) === exercise));
      addAll('TRN-11', loads.map(item => [item.exercise, item.latestWeight, { n:item.entries, last:loadSpan(item.exercise).last }]));
      addAll('TRN-12', loads.filter(item => item.comparableChange !== null).map(item => [item.exercise, item.comparableChange, { n:item.entries, ...loadSpan(item.exercise) }]));
      if (t.unassignedExercises) note('training-unassigned', 'training', { count:t.unassignedExercises });
    }
    if (documented) {
      if (before.sessions || before.exerciseEntries) {
        if (before.sessions) add('TRN-06', before.sessions);
        if (before.exerciseEntries) add('TRN-07', before.totalSets);
      } else note('previous-empty', 'training');
    }
    const last = rows.map(row => row.date).sort().pop();
    if (last) add('TRN-08', dayDistance(last, today), { last });
    if (t.plannedExercises) {
      add('TRN-20', t.plannedExercises);
      if (t.plannedSets) add('TRN-21', t.plannedSets);
      addAll('TRN-22', list(t.plannedMuscleGroups).map(group => [group.name, group.sets]));
      if (t.completedPlanCheckins) add('TRN-23', t.completedPlanCheckins);
    }
    if (plan?.totals) { add('TRN-24', plan.totals.due); add('TRN-25', plan.totals.documented, { n:plan.totals.due }); }
    if (muscles && selected.size <= MUSCLE_DETAIL_MAX_DOMAINS) {
      const rows = Object.values(muscles.muscles), name = item => muscleName(item.id);
      const ranked = key => rows.filter(item => item[key] !== null).sort((a, b) => b[key] - a[key]);
      addAll('TRN-30', ranked('directSets').map(item => [name(item), item.directSets, { n:item.directEntries }]));
      addAll('TRN-31', ranked('indirectSets').map(item => [name(item), item.indirectSets, { n:item.indirectEntries }]));
      addAll('TRN-32', ranked('daysSinceDirect').map(item => [name(item), item.daysSinceDirect, { last:item.lastDirect }]));
    }
    if (health && documented) {
      const { volume, intensity, rest, consistency, planFit } = health.training;
      if (volume.load.value !== null) add('TRN-40', volume.load.value, { n:volume.load.n });
      add('TRN-41', intensity.rir, { n:intensity.rirEntries });
      if (intensity.effort.n >= 3) add('TRN-42', intensity.effort.value, { n:intensity.effort.n });
      add('TRN-43', intensity.minutes, { n:intensity.minutesEntries });
      add('TRN-44', rest.seconds, { n:rest.entries });
      if (consistency.fullWeeks) add('TRN-45', consistency.weeksWithEntry, { n:consistency.fullWeeks });
      if (consistency.longestGap?.days) add('TRN-46', consistency.longestGap.days);
      if (selected.size <= MUSCLE_DETAIL_MAX_DOMAINS && planFit.weeksWithEntry >= 2) {
        const known = planFit.muscles.filter(item => item.documented !== null);
        addAll('TRN-47', known.map(item => [item.name, item.documented, { n:planFit.weeksWithEntry }]));
        addAll('TRN-48', known.map(item => [item.name, item.planned]));
      }
    }
    cover('training', { rows, detail:recentLogs.length > 0 });
    if (t.sessions && !t.exerciseEntries) note('training-no-sets', 'training');
    if (!documented && t.plannedExercises) note('training-plan-only', 'training');
  }

  if (selected.has('sleep')) {
    const s = analysis.sleep || {};
    const manual = list(data.sleepEntries).map(row => ({ date:row.date, hours:sleepDurationHours(row), quality:row.quality, direct:numeric(row.durationMinutes ?? row.sleepMinutes ?? row.sleepHours) !== null })).filter(row => row.hours > 0 && row.hours < 24);
    const device = list(data.huaweiHealthEntries).map(row => ({ date:row.date, hours:sleepDurationHours(row) })).filter(row => row.hours > 0 && row.hours < 24);
    const rows = [...manual, ...device];
    if (s.nights) {
      const estimated = manual.some(row => within(row) && !row.direct);
      add('SLP-01', s.nights, span(rows));
      add('SLP-02', round(s.averageHours, 2), { n:s.nights, basis:estimated ? 'estimated' : 'recorded', ...span(rows) });
      add('SLP-03', s.belowEightHours, { n:s.nights });
      add('SLP-04', s.withinEightToTenHours, { n:s.nights });
      if (previous.sleep?.nights) add('SLP-05', round(previous.sleep.averageHours, 2), { n:previous.sleep.nights }); else note('previous-empty', 'sleep');
      addAll('SLP-06', DIMENSIONS.quality.map(name => [name, manual.filter(row => within(row) && row.quality === name).length]).filter(([,count]) => count));
    }
    const energy = Object.entries(isPlainObject(data.daily) ? data.daily : {}).filter(([date]) => date >= start && date <= today)
      .map(([,entry]) => numeric(entry?.wellbeing?.energy)).filter(value => value !== null && value >= 1 && value <= 5);
    if (energy.length) add('SLP-07', round(sum(energy) / energy.length), { n:energy.length });
    if (health) {
      const { bed, wake, freeDays } = health.sleep.regularity;
      if (bed.typical) { add('SLP-08', bed.spread, { n:bed.n }); add('SLP-10', bed.minutes, { n:bed.n }); }
      if (wake.typical) { add('SLP-09', wake.spread, { n:wake.n }); add('SLP-11', wake.minutes, { n:wake.n }); }
      if (freeDays) add('SLP-12', freeDays.wakeLater, { n:freeDays.free });
    }
    cover('sleep', { rows, records:s.nights || 0 });
    const manualByDate = new Map();
    let multiple = 0, differing = 0;
    for (const row of manual.filter(within)) {
      const entry = manualByDate.get(row.date) || { hours:new Set() };
      entry.hours.add(round(row.hours, 2)); entry.latest = row.hours;
      manualByDate.set(row.date, entry);
    }
    for (const entry of manualByDate.values()) if (entry.hours.size > 1) multiple++;
    for (const row of device.filter(within)) if (manualByDate.has(row.date) && Math.abs(manualByDate.get(row.date).latest - row.hours) > 1) differing++;
    if (multiple) note('sleep-multiple', 'sleep', { count:multiple });
    if (differing) note('sleep-sources-differ', 'sleep', { count:differing });
  }

  if (selected.has('recovery')) {
    const r = health?.recovery;
    if (r) {
      const rows = r.checkins.map(row => ({ date:row.date }));
      if (r.records) add('REC-01', r.records, span(rows));
      const scale = (now, before, item) => { if (item.n < 3) return; add(now, item.value, { n:item.n }); if (item.previousN >= 3) add(before, item.previous, { n:item.previousN }); };
      scale('REC-02', 'REC-04', r.stress); scale('REC-03', 'REC-05', r.soreness); scale('REC-06', 'REC-07', r.energy);
      if (r.load.restDays) add('REC-08', r.load.restDays);
      if (r.records || r.load.trainingDays) add('REC-09', r.load.unclearDays);
      if (r.load.longest) add('REC-10', r.load.longest.days, { last:r.load.longest.to });
      addAll('REC-11', r.feelings.filter(item => item.sessions).map(item => [item.label, item.sessions]));
      r.observations.forEach(item => add(OBSERVATION_METRICS[item.code], item.value, { n:item.n }));
      r.relations.filter(item => item.visible).forEach(item => add(RELATION_METRICS[item.id], item.difference, { n:item.days }));
      const tooFew = r.relations.filter(item => item.reason).length, none = r.relations.filter(item => item.visible === false).length;
      if (tooFew && r.records) note('relations-too-few', 'recovery', { count:tooFew });
      if (none) note('relations-none', 'recovery', { count:none });
      const open = r.missing.find(item => item.code === 'sessions-without-feeling');
      if (open) note('sessions-without-feeling', 'recovery', { count:open.count });
      if (r.unclearSoreness) note('soreness-unclear', 'recovery', { count:r.unclearSoreness });
    }
    if ((r?.records ?? 0) < 3) note('recovery-unknown', 'recovery');
    cover('recovery', { rows:(r?.checkins ?? []).map(row => ({ date:row.date })), records:r?.records ?? 0, last:r?.lastDate ?? null });
  }

  if (selected.has('nutrition')) {
    const f = analysis.nutrition || {}, meals = list(data.nutritionEntries);
    if (f.entries) {
      add('NUT-01', f.entries, span(meals));
      add('NUT-02', f.loggedDays, span(meals));
      add('NUT-03', f.macroCompleteMeals, { n:f.entries });
      const totals = f.loggedMacroTotals || {};
      addAll('NUT-04', ['kcal','protein','carbs','fat'].map((key, index) => [DIMENSIONS.macro[index], totals[key]?.entries ? totals[key].total : null, { n:totals[key]?.entries || 0 }]).filter(([,value]) => value !== null));
      addAll('NUT-05', list(f.foodGroups).slice().sort((a,b) => b.meals - a.meals).map(group => [group.label, group.meals, { basis:f.heuristicTaggedMeals ? 'derived' : 'recorded' }]));
      if (f.macroCompleteMeals < f.entries) note('macros-incomplete', 'nutrition', { count:f.entries - f.macroCompleteMeals });
      if (f.unclassifiedMeals) note('groups-unknown', 'nutrition', { count:f.unclassifiedMeals });
    }
    if (health && f.entries) {
      const { nutrients, foods, sources, perDay } = health.nutrition;
      addAll('NUT-06', nutrients.filter(item => item.perMeal !== null).map(item => [item.label, item.perMeal, { n:item.meals }]));
      addAll('NUT-07', nutrients.filter(item => item.perDay !== null).map(item => [item.label, item.perDay, { n:item.days }]));
      if (foods.different) add('NUT-08', foods.different, { n:foods.meals });
      if (sources.none) add('NUT-09', sources.none, { n:f.entries });
      if (perDay.n >= 3) { add('NUT-10', perDay.value, { n:perDay.n }); if (perDay.previousN >= 3) add('NUT-11', perDay.previous, { n:perDay.previousN }); }
    }
    cover('nutrition', { rows:meals });
  }

  if (selected.has('hydration')) {
    const w = analysis.hydration || {};
    const rows = Object.entries(isPlainObject(data.waterByDate) ? data.waterByDate : {}).filter(([date, value]) => isISODate(date) && numeric(value) !== null && numeric(value) >= 0).map(([date]) => ({ date }));
    if (w.loggedDays) {
      add('HYD-01', w.loggedDays, span(rows));
      add('HYD-02', w.averageMlOnLoggedDays, { n:w.loggedDays });
      if (w.personalTargetMl > 0) { add('HYD-03', w.personalTargetMl); add('HYD-04', w.daysAtOrAbovePersonalTarget, { n:w.loggedDays }); }
    }
    if (health && w.loggedDays) {
      const { average, entries, parts, check } = health.hydration;
      if (average.previousN >= 3) add('HYD-05', average.previous, { n:average.previousN });
      if (entries.count) add('HYD-06', entries.count);
      addAll('HYD-07', parts.map(item => [item.label, item.ml]));
      if (check.length) add('HYD-08', check.length);
    }
    cover('hydration', { rows, records:w.loggedDays || 0 });
  }

  if (selected.has('habits')) {
    const rows = [];
    Object.entries(isPlainObject(data.habitChecks) ? data.habitChecks : {}).forEach(([date, ids]) => { if (isISODate(date)) new Set(list(ids)).forEach(() => rows.push({ date })); });
    Object.entries(isPlainObject(data.supplementChecks) ? data.supplementChecks : {}).forEach(([date, checks]) => { if (isISODate(date) && isPlainObject(checks)) Object.values(checks).filter(value => value === true).forEach(() => rows.push({ date })); });
    const recent = rows.filter(within);
    if (recent.length) { add('HAB-01', new Set(recent.map(row => row.date)).size, span(rows)); add('HAB-02', recent.length); }
    const creatine = list(analysis.habits?.supplementLog)[0]?.markedDays;
    if (creatine) add('HAB-03', creatine);
    if (health) {
      const skipped = sum(health.habits.routines.map(item => item.skipped));
      const kinds = ['routine','supplement'].map((kind, index) => { const own = health.habits.routines.filter(item => item.kind === kind), total = key => sum(own.map(item => item[key])); return { name:DIMENSIONS.routineKind[index], due:total('due'), done:total('dueDone') }; }).filter(item => item.due);
      addAll('HAB-04', kinds.map(item => [item.name, item.done, { n:item.due }]));
      addAll('HAB-05', kinds.filter(item => item.done < item.due).map(item => [item.name, item.due - item.done, { n:item.due }]));
      if (skipped) add('HAB-06', skipped);
    }
    cover('habits', { rows });
  }

  if (selected.has('learning')) {
    const studies = list(data.studySessions), recent = studies.filter(within);
    const minutes = rows => sum(rows.map(row => positive(row.duration)));
    if (recent.length) {
      add('LRN-01', recent.length, span(studies));
      add('LRN-02', minutes(recent), { n:recent.length });
      add('LRN-03', new Set(recent.map(row => row.date)).size);
      const subjects = new Map();
      let missing = 0;
      recent.forEach(row => { const name = cleanName(row.subjectName || row.subject); if (name) subjects.set(name, (subjects.get(name) || 0) + positive(row.duration)); else missing++; });
      addAll('LRN-04', [...subjects].sort((a,b) => b[1] - a[1]));
      if (missing) note('subject-missing', 'learning', { count:missing });
      const before = studies.filter(row => row.date < start && row.date >= shift(start, -route.periodDays));
      if (before.length) add('LRN-05', minutes(before), { n:before.length }); else note('previous-empty', 'learning');
    }
    const upcoming = list(data.assessments).filter(row => isISODate(row?.date) && row.date >= today).sort((a,b) => a.date.localeCompare(b.date));
    if (upcoming.length) {
      add('LRN-06', upcoming.length);
      addAll('LRN-07', [[upcoming[0].subjectName || upcoming[0].subject || 'Ohne Fach', dayDistance(today, upcoming[0].date)]]);
    }
    cover('learning', { rows:studies });
  }

  if (selected.has('tasks')) {
    const tasks = list(data.tasks), open = tasks.filter(row => !row?.done);
    if (tasks.length) {
      add('TSK-01', open.length);
      add('TSK-02', open.filter(row => isISODate(row?.date) && row.date < today).length);
      add('TSK-03', tasks.filter(row => row?.date === today).length);
      add('TSK-04', tasks.filter(row => row?.done && isISODate(row.date) && within(row)).length);
    }
    cover('tasks', { records:tasks.length });
  }

  if (selected.has('finance')) {
    const entries = list(data.financeEntries), recent = entries.filter(within);
    const amount = rows => round(sum(rows.map(row => positive(row.amount))), 2);
    if (recent.length) {
      const income = recent.filter(row => row.type === 'Einnahme'), expenses = recent.filter(row => row.type === 'Ausgabe');
      add('FIN-01', recent.length, span(entries));
      if (income.length) add('FIN-02', amount(income), { n:income.length });
      if (expenses.length) {
        add('FIN-03', amount(expenses), { n:expenses.length });
        addAll('FIN-04', DIMENSIONS.financeCategory.map(name => { const rows = expenses.filter(row => row.category === name); return [name, amount(rows), { n:rows.length }]; }).filter(([,,extra]) => extra.n).sort((a,b) => b[1] - a[1]));
      }
    }
    cover('finance', { rows:entries });
  }

  if (selected.has('tableTennis')) {
    const matches = list(data.tableTennis?.matches).filter(row => isISODate(row?.date) && row.date <= today);
    const ratings = list(data.tableTennis?.ratingHistory).filter(row => isISODate(row?.date) && row.date <= today && numeric(row.rating) > 0).sort((a,b) => a.date.localeCompare(b.date));
    const recent = matches.filter(within), recentRatings = ratings.filter(within);
    if (recent.length) {
      add('TTN-01', recent.length, span(matches));
      add('TTN-02', recent.filter(row => row.result === 'Sieg').length, { n:recent.length });
      add('TTN-03', recent.filter(row => row.result === 'Niederlage').length, { n:recent.length });
    }
    const latest = ratings[ratings.length - 1];
    if (latest) {
      add('TTN-04', numeric(latest.rating), { last:latest.date });
      const current = numeric(data.tableTennis?.currentRating);
      if (current > 0 && current !== numeric(latest.rating)) note('rating-mismatch', 'tableTennis');
    }
    if (recentRatings.length > 1) add('TTN-05', numeric(recentRatings[recentRatings.length - 1].rating) - numeric(recentRatings[0].rating), { n:recentRatings.length, ...span(recentRatings) });
    cover('tableTennis', { rows:[...matches, ...ratings] });
  }

  if (selected.has('goals')) {
    const goals = list(data.goals).filter(isPlainObject);
    if (goals.length) {
      const progress = goals.map(goal => Math.min(100, positive(goal.progress)));
      add('GOL-01', goals.length);
      add('GOL-02', round(sum(progress) / goals.length), { n:goals.length });
      add('GOL-03', progress.filter(value => value === 100).length);
    }
    cover('goals', { records:goals.length });
  }

  list(analysis.associations).slice(0, 3).forEach((item, index) => {
    if (item?.r !== null && item?.r !== undefined) add(`ASC-0${index + 1}`, round(item.r, 2), { n:item.n });
  });

  const notes = normalizePersonalMemory(data.settings?.personalMemory)
    .filter(item => list(NOTE_DOMAINS[item.category]).some(domain => selected.has(domain))).slice(0, MAX_NOTES)
    .map(item => ({ category:item.category, text:item.text, date:String(item.updatedAt || item.createdAt).slice(0,10) }))
    .map(item => isISODate(item.date) && item.date <= today ? item : { category:item.category, text:item.text });

  return rebuildEvidencePack({ version:EVIDENCE_VERSION, domains:[...selected], periodDays:route.periodDays, end:today, cards:cards.slice(0, MAX_CARDS), coverage, notices, notes }, message, { today, allowAmbiguous:true });
}

// ---------------------------------------------------------------------------
// Validation and reconstruction (browser and server)
// ---------------------------------------------------------------------------

const WIRE_KEYS = new Set(['version','domains','periodDays','end','cards','coverage','notices','notes']);
const CARD_KEYS = new Set(['id','index','name','value','n','first','last','basis']);
const COVERAGE_KEYS = new Set(['domain','activeDays','records','detail','last']);
const NOTICE_KEYS = new Set(['code','domain','count','date']);
const NOTE_KEYS = new Set(['category','text','date']);
const onlyKeys = (value, allowed) => isPlainObject(value) && Object.keys(value).every(key => allowed.has(key));
const isCount = (value, max = 100000) => Number.isInteger(value) && value >= 0 && value <= max;
const cardReference = card => card.index ? `${card.id}.${card.index}` : card.id;

/** Reduces a rebuilt pack to the fields that are transmitted. */
export function evidenceToWire(pack) {
  const compact = value => Object.fromEntries(Object.entries(value).filter(([,entry]) => entry !== undefined && entry !== null));
  return {
    version:pack.version, domains:pack.domains.map(domain => domain.id), periodDays:pack.period.days, end:pack.period.end,
    cards:pack.cards.map(card => compact({ id:card.metric, index:card.index, name:card.name, value:card.value, n:card.n, first:card.first, last:card.last, basis:card.basis })),
    coverage:pack.coverage.map(item => compact({ domain:item.domain, activeDays:item.activeDays, records:item.records, detail:item.detail, last:item.last })),
    notices:pack.notices.map(item => compact({ code:item.code, domain:item.domain, count:item.count, date:item.date })),
    notes:pack.notes.map(item => compact({ category:item.category, text:item.text, date:item.date })),
  };
}

/**
 * Rebuilds a trusted pack from the wire format or throws EvidenceError.
 * The scope is derived again from the question; the sender cannot widen it.
 * It checks form, scope and plausibility. It cannot check whether a number is
 * true, because the original records never leave the device.
 */
export function rebuildEvidencePack(wire, message, { today, allowAmbiguous = false, dateToleranceDays = 0 } = {}) {
  if (!onlyKeys(wire, WIRE_KEYS)) reject('unexpected_field');
  if (wire.version !== EVIDENCE_VERSION) reject('unsupported_version');
  const route = classifyAIIntent(message);
  if (route.needsClarification && !allowAmbiguous) reject('question_ambiguous');
  const expected = route.domains.map(domain => domain.id);
  if (!Array.isArray(wire.domains) || wire.domains.length !== expected.length || !expected.every(id => wire.domains.includes(id))) reject('domain_scope_mismatch');
  if (wire.periodDays !== route.periodDays) reject('period_mismatch');
  if (!isISODate(wire.end) || Math.abs(dayDistance(wire.end, today)) > dateToleranceDays) reject('period_invalid');
  const scope = new Set(expected), end = wire.end, start = shift(end, -(route.periodDays - 1));
  const optionalDate = (value, from = '0000-01-01') => { if (value === undefined || value === null) return null; if (!isISODate(value) || value > end || value < from) reject('invalid_date'); return value; };

  if (!Array.isArray(wire.cards) || wire.cards.length > MAX_CARDS) reject('invalid_cards');
  const references = new Set();
  const cards = wire.cards.map(card => {
    if (!onlyKeys(card, CARD_KEYS)) reject('unexpected_field');
    const definition = typeof card.id === 'string' && Object.hasOwn(EVIDENCE_METRICS, card.id) ? EVIDENCE_METRICS[card.id] : reject('unknown_evidence');
    if (!definition.requires.every(domain => scope.has(domain))) reject('evidence_out_of_scope');
    let name = null, index = null;
    if (definition.dimension) {
      const allowed = DIMENSIONS[definition.dimension];
      if (!isCount(card.index, definition.limit) || card.index < 1 || typeof card.name !== 'string') reject('invalid_evidence');
      if (allowed ? !allowed.includes(card.name) : !card.name || cleanName(card.name) !== card.name) reject('invalid_evidence');
      ({ name, index } = card);
    } else if (card.index !== undefined || card.name !== undefined) reject('invalid_evidence');
    if (typeof card.value !== 'number' || !Number.isFinite(card.value) || card.value < definition.min || card.value > definition.max) reject('invalid_evidence');
    if (card.n !== undefined && !isCount(card.n)) reject('invalid_evidence');
    const basis = card.basis ?? definition.basis[0];
    if (!definition.basis.includes(basis)) reject('invalid_evidence');
    const from = definition.snapshot ? undefined : start;
    const first = optionalDate(card.first, from), last = optionalDate(card.last, from);
    if (first && last && first > last) reject('invalid_date');
    const reference = cardReference(card);
    if (references.has(reference)) reject('duplicate_evidence');
    references.add(reference);
    const text = `${definition.label}${name ? ` · ${name}` : ''}: ${definition.min < 0 && card.value > 0 ? '+' : ''}${definition.unit === 'Uhr' ? clockText(card.value) : germanNumber(card.value)}${definition.unit ? ` ${definition.unit}` : ''}`;
    return { ref:reference, metric:definition.id, domain:definition.domain, label:definition.label, name, index, value:card.value, unit:definition.unit, n:card.n ?? null, first, last, basis, basisLabel:BASIS_LABELS[basis], text };
  });

  if (!Array.isArray(wire.notices) || wire.notices.length > MAX_NOTICES) reject('invalid_notices');
  const notices = wire.notices.map(item => {
    if (!onlyKeys(item, NOTICE_KEYS)) reject('unexpected_field');
    if (typeof item.code !== 'string' || !Object.hasOwn(NOTICES, item.code) || !scope.has(item.domain)) reject('invalid_notices');
    if (item.count !== undefined && !isCount(item.count)) reject('invalid_notices');
    const date = optionalDate(item.date), definition = NOTICES[item.code];
    if (item.code === 'stale' && !date) reject('invalid_notices');
    const text = definition.text ? definition.text(DOMAIN_LABELS[item.domain], { count:item.count ?? 0, date }) : null;
    return { code:item.code, domain:item.domain, kind:definition.kind, count:item.count ?? null, date, text };
  });

  if (!Array.isArray(wire.coverage) || wire.coverage.length !== expected.length) reject('invalid_coverage');
  const coverage = expected.map(domain => {
    const matches = wire.coverage.filter(item => item?.domain === domain);
    const item = matches.length === 1 ? matches[0] : reject('invalid_coverage');
    if (!onlyKeys(item, COVERAGE_KEYS)) reject('unexpected_field');
    if (!isCount(item.activeDays, route.periodDays) || !isCount(item.records) || typeof item.detail !== 'boolean') reject('invalid_coverage');
    const last = optionalDate(item.last);
    // The level is always recalculated; a transmitted rating would be ignored.
    const stale = Boolean(last && STALE_AFTER_DAYS[domain] && dayDistance(last, end) > STALE_AFTER_DAYS[domain]);
    const level = coverageLevel(domain, { ...item, stale }, route.periodDays);
    return { domain, label:DOMAIN_LABELS[domain], kind:COVERAGE_KIND[domain], activeDays:item.activeDays, records:item.records, detail:item.detail, last, stale, level, levelLabel:COVERAGE_LABELS[level] };
  });

  if (!Array.isArray(wire.notes) || wire.notes.length > MAX_NOTES) reject('invalid_notes');
  const notes = wire.notes.map(item => {
    if (!onlyKeys(item, NOTE_KEYS)) reject('unexpected_field');
    if (typeof item.category !== 'string' || !Object.hasOwn(NOTE_DOMAINS, item.category) || !NOTE_DOMAINS[item.category].some(domain => scope.has(domain))) reject('evidence_out_of_scope');
    const text = typeof item.text === 'string' ? item.text.replace(/[<>\u0000-\u001f]/g, ' ').trim() : '';
    if (!text || text.length > 240) reject('invalid_notes');
    const date = optionalDate(item.date);
    return { category:item.category, text, date, stale:!date || dayDistance(date, end) > NOTE_STALE_DAYS };
  });

  return {
    version:EVIDENCE_VERSION, intent:route.intent, needsClarification:route.needsClarification, domains:route.domains,
    period:{ start, end, days:route.periodDays, requestedDays:route.period.requestedDays, adjusted:route.period.adjusted },
    cards, coverage, notices, notes, confidence:assessConfidence(coverage, notices), limitations:describeLimits({ route, coverage, notices }),
  };
}

function describeLimits({ route, coverage, notices }) {
  const limits = [];
  if (route.period.adjusted) limits.push(`Angefragt waren etwa ${route.period.requestedDays} Tage. Ausgewertet wurde das nächste verfügbare Fenster von ${route.periodDays} Tagen.`);
  const empty = coverage.filter(item => item.level === 'none').map(item => item.label);
  if (empty.length) limits.push(`Ohne Einträge im Zeitraum: ${empty.join(', ')}. Das bedeutet nicht, dass nichts stattgefunden hat.`);
  limits.push(...notices.filter(item => item.text).map(item => item.text));
  limits.push(...coverage.filter(item => item.level !== 'none').map(item => DOMAIN_LIMITS[item.domain]));
  return [...new Set(limits)];
}

// ---------------------------------------------------------------------------
// Local answer: documented facts / interpretation / limits
// ---------------------------------------------------------------------------

const difference = (now, before, unit) => {
  const delta = round(now - before, 1);
  return delta === 0 ? 'gleich viel' : `${germanNumber(Math.abs(delta))} ${unit} ${delta > 0 ? 'mehr' : 'weniger'}`;
};

/** Muscles named in the question, in the wording of the muscle page. */
const MUSCLE_WORDS = [
  [/brust/, ['chest']], [/schulter/, ['shoulders']], [/bizeps/, ['biceps']], [/trizeps/, ['triceps']], [/unterarm/, ['forearms']], [/trapez|nacken/, ['traps']],
  [/oberer? ruecken/, ['upperBack']], [/mittlerer? ruecken/, ['midBack']], [/latissimus|\blat\b/, ['lats']], [/unterer? ruecken|rueckenstrecker/, ['lowerBack']],
  [/bauch/, ['abs','obliques']], [/gesaess/, ['glutes']], [/quadrizeps/, ['quads']], [/beinbeuge/, ['hamstrings']], [/adduktor/, ['adductors']], [/\bwade/, ['calves']],
  [/\bbeine?n?\b|oberschenkel/, ['quads','hamstrings','glutes','adductors','calves']],
];
function musclesIn(message) {
  const text = String(message ?? '').toLocaleLowerCase('de-DE').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const found = MUSCLE_WORDS.filter(([pattern]) => pattern.test(text)).flatMap(([, ids]) => ids);
  if (/ruecken/.test(text) && !found.some(id => ['upperBack','midBack','lats','lowerBack'].includes(id))) found.push('upperBack', 'midBack', 'lats', 'lowerBack', BACK_GENERAL);
  return [...new Set(found)].map(muscleName);
}

/** Deterministic three-part answer. Every fact refers to at least one card. */
export function composeLocalSections(pack, message = '') {
  const byRef = Object.fromEntries(pack.cards.map(card => [card.ref, card]));
  const value = ref => byRef[ref]?.value ?? null;
  const level = Object.fromEntries(pack.coverage.map(item => [item.domain, item.level]));
  const reliable = domain => level[domain] === 'good' || level[domain] === 'partial';
  const named = metricId => pack.cards.filter(card => card.metric === metricId);
  const perDomain = pack.domains.length > 3 ? 2 : 12;
  const shown = {};
  const facts = pack.cards.filter(card => {
    const { headline } = EVIDENCE_METRICS[card.metric];
    if (!headline || (card.index ?? 1) > headline) return false;
    shown[card.domain] = (shown[card.domain] || 0) + 1;
    return shown[card.domain] <= perDomain;
  }).map(card => ({ text:`${card.text}${card.basis === 'recorded' ? '' : ` (${card.basisLabel})`}`, evidence:[card.ref] }));

  const interpretation = [];
  const focus = level.training && pack.domains.length <= MUSCLE_DETAIL_MAX_DOMAINS ? musclesIn(message) : [];
  if (focus.length) {
    const asked = ['TRN-30','TRN-31','TRN-32'].flatMap(named).filter(card => focus.includes(card.name));
    facts.unshift(...asked.map(card => ({ text:`${card.text} (${card.basisLabel})`, evidence:[card.ref] })));
    const missing = focus.filter(name => name !== muscleName(BACK_GENERAL) && !asked.some(card => card.name === name && card.metric !== 'TRN-32'));
    if (missing.length) interpretation.push(`Im Zeitraum ohne zugeordneten Eintrag: ${missing.join(', ')}. Das heißt nicht, dass nichts trainiert wurde.`);
  }
  const compare = (domain, nowRef, beforeRef, unit, subject) => {
    if (value(nowRef) === null || value(beforeRef) === null) return;
    interpretation.push(reliable(domain)
      ? `${subject}: ${difference(value(nowRef), value(beforeRef), unit)} dokumentiert als im gleich langen Zeitraum davor. Das kann an der Aktivität oder an der Dokumentation liegen.`.replace('gleich viel dokumentiert als', 'gleich viel dokumentiert wie')
      : `${subject}: Für einen Vergleich mit dem Zeitraum davor liegen zu wenige Einträge vor.`);
  };
  if (pack.domains.length > 3) {
    const labels = levels => pack.coverage.filter(item => levels.includes(item.level)).map(item => item.label).join(', ');
    for (const [text, levels] of [['Gut dokumentiert', ['good']], ['Teilweise oder kaum dokumentiert', ['partial','insufficient']], ['Ohne Einträge', ['none']]]) if (labels(levels)) interpretation.push(`${text}: ${labels(levels)}.`);
  }
  compare('training', 'TRN-01', 'TRN-06', 'Einheiten', 'Training');
  const muscles = named('TRN-10').filter(card => card.name !== 'Nicht zugeordnet');
  if (muscles.length > 1) {
    const total = sum(muscles.map(card => card.value));
    interpretation.push(`Die meisten zugeordneten Sätze entfallen auf ${muscles[0].name} (${Math.round(muscles[0].value / total * 100)} % der zugeordneten Sätze).`);
  }
  if (muscles.length) {
    const open = named('TRN-22').map(card => card.name).filter(name => name !== 'Nicht zugeordnet' && !muscles.some(card => card.name === name));
    if (open.length) interpretation.push(`In der Planvorlage enthalten, aber ohne dokumentierte Sätze: ${open.join(', ')}. Das kann an fehlenden Einträgen liegen.`);
  }
  const direct = named('TRN-30').map(card => card.name), assisting = named('TRN-31').map(card => card.name).filter(name => !direct.includes(name));
  if (assisting.length) interpretation.push(`Nur als Hilfsmuskel dokumentiert: ${assisting.join(', ')}. Direkte und indirekte Sätze werden getrennt gezählt und nicht addiert.`);
  if (value('TRN-24') !== null) interpretation.push(`Planvergleich: Zu ${value('TRN-25')} von ${value('TRN-24')} fälligen Planübungen gibt es einen passenden Eintrag. Fehlende Einträge können auch an der Dokumentation liegen.`);
  if (value('SLP-02') !== null) {
    if (value('SLP-05') !== null && reliable('sleep')) interpretation.push(`Schlaf: Der erfasste Durchschnitt liegt bei ${germanNumber(value('SLP-02'))} Stunden, im Zeitraum davor bei ${germanNumber(value('SLP-05'))} Stunden.`);
    interpretation.push('Zur Einordnung: Für Jugendliche gelten regelmäßig 8 bis 10 Stunden Schlaf als Orientierung. Der persönliche Bedarf kann abweichen.');
  }
  const scales = [['Energie', 'REC-06', 'REC-07'], ['Stress', 'REC-02', 'REC-04'], ['Muskelkater', 'REC-03', 'REC-05']].filter(([, now, before]) => value(now) !== null && value(before) !== null);
  if (scales.length && reliable('recovery')) interpretation.push(`Check-ins, jetzt und im Zeitraum davor: ${scales.map(([name, now, before]) => `${name} ${germanNumber(value(now))} und ${germanNumber(value(before))}`).join(', ')} (Skala 1 bis 5).`);
  if (level.recovery) {
    const points = Object.entries(OBSERVATION_METRICS).filter(([, id]) => byRef[id]).map(([code, id]) => describeObservation({ code, value:byRef[id].value, n:byRef[id].n }));
    interpretation.push(...points.map(text => `Zur Erholung: ${text}`));
    if (points.length) interpretation.push('Diese Punkte wiederholen nur deine Einträge. Kommt mehreres zusammen oder fühlst du dich nicht gut, kann ein ruhigerer Tag helfen.');
    else interpretation.push(reliable('recovery') ? 'Zur Erholung: In deinen Einträgen fällt gerade nichts auf. Dein eigenes Gefühl zählt trotzdem mehr als diese Auswertung.' : 'Zur Erholung: Es fehlen Check-ins, deshalb ist keine Einschätzung möglich. Das heißt nicht, dass alles in Ordnung ist.');
    for (const id of Object.values(RELATION_METRICS)) if (byRef[id]) interpretation.push(`${byRef[id].text} (${byRef[id].n} Tage). Das ist ein Unterschied in deinen Einträgen, keine nachgewiesene Ursache.`);
  }
  if (value('SLP-08') !== null) interpretation.push(`Deine Einschlafzeit schwankt im Schnitt um ${germanNumber(value('SLP-08'))} Minuten um ${clockText(value('SLP-10'))} Uhr.`);
  if (value('NUT-10') !== null && value('NUT-11') !== null && reliable('nutrition')) interpretation.push(`Mahlzeiten pro Tag mit Eintrag: ${germanNumber(value('NUT-10'))}, im Zeitraum davor ${germanNumber(value('NUT-11'))}.`);
  if (value('HYD-02') !== null && value('HYD-05') !== null && reliable('hydration')) interpretation.push(`Trinken an Tagen mit Eintrag: ${germanNumber(value('HYD-02'))} ml, im Zeitraum davor ${germanNumber(value('HYD-05'))} ml. Mehr ist nicht automatisch besser.`);
  const routines = named('HAB-05');
  if (routines.length) interpretation.push(`Vorgesehene Check-ins ohne Eintrag: ${routines.map(card => `${card.name} (${card.value} von ${card.n})`).join(', ')}. Ohne Eintrag heißt nicht, dass etwas ausgefallen ist.`);
  if (named('NUT-05').length) interpretation.push(`In den Mahlzeiten kommen ${named('NUT-05').length} von 7 Lebensmittelgruppen vor. Nicht erkannte Gruppen können trotzdem gegessen worden sein.`);
  if (value('HYD-04') !== null) interpretation.push(`Der eingestellte Orientierungswert wurde an ${value('HYD-04')} von ${value('HYD-01')} erfassten Tagen erreicht.`);
  compare('learning', 'LRN-02', 'LRN-05', 'Minuten', 'Lernzeit');
  if (value('FIN-02') !== null && value('FIN-03') !== null) interpretation.push(`Erfasste Einnahmen minus erfasste Ausgaben: ${germanNumber(round(value('FIN-02') - value('FIN-03'), 2))} €.`);
  pack.cards.filter(card => card.metric.startsWith('ASC-')).forEach(card => {
    const strength = Math.abs(card.value) < .3 ? 'kein deutlicher' : Math.abs(card.value) < .6 ? 'ein mäßiger' : 'ein starker';
    interpretation.push(`${card.label.replace(' (r)', '')}: ${strength} statistischer Zusammenhang (r = ${germanNumber(card.value)} bei ${card.n} Tagen). Das belegt keine Ursache.`);
  });
  if (!interpretation.length) interpretation.push(facts.length
    ? 'Aus den vorhandenen Einträgen lässt sich noch keine Entwicklung ableiten.'
    : 'Ohne dokumentierte Einträge ist keine Einordnung möglich.');
  return { facts, interpretation, limits:[...pack.limitations, confidenceNote(pack)] };
}

export const confidenceNote = pack => `${pack.confidence.label}. Diese Einstufung folgt festen Regeln und ist keine Wahrscheinlichkeit.`;

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function describeCoverage(item, days) {
  if (item.level === 'none') return item.last ? `Letzter Eintrag: ${germanDate(item.last)}` : 'Noch nichts erfasst';
  const amount = item.kind === 'snapshot' ? `${item.records} Einträge, aktueller Stand`
    : item.kind === 'event' ? `${item.records} Einträge` : `${item.activeDays} von ${days} Tagen mit Eintrag`;
  return item.last ? `${amount} · zuletzt ${germanDate(item.last)}` : amount;
}

export function renderEvidencePanel(pack) {
  if (pack.needsClarification) {
    return `<section class="ai15-evidence" aria-label="Datengrundlage"><div class="ai15-head"><div><h4>Datengrundlage: kein Bereich ausgewählt</h4></div></div><p class="ai15-foot">Die Frage nennt keinen erkennbaren Lebensbereich. Deshalb wurden keine persönlichen Daten zusammengestellt. Nenne zum Beispiel Training, Schlaf oder Lernen.</p></section>`;
  }
  const { period, confidence, coverage, cards, notices, notes } = pack;
  const issues = notices.filter(item => item.text);
  const cardRow = card => {
    const dates = card.first && card.last ? (card.first === card.last ? germanDate(card.first) : `${germanDate(card.first)} bis ${germanDate(card.last)}`) : card.last ? germanDate(card.last) : '';
    return `<li><span class="ai15-ref">${escape(card.ref)}</span><div><b>${escape(card.text)}</b><small>${[card.basisLabel, card.n === null ? '' : `n = ${card.n}`, dates].filter(Boolean).map(escape).join(', ')}</small></div></li>`;
  };
  return `<section class="ai15-evidence" aria-label="Datengrundlage">
    <div class="ai15-head"><div><h4>${germanDate(period.start)} bis ${germanDate(period.end)}</h4><p>${period.days} Tage, ${cards.length} ${cards.length === 1 ? 'Beleg' : 'Belege'}, ${coverage.length} ${coverage.length === 1 ? 'Bereich' : 'Bereiche'}</p></div><span class="ai15-level is-${confidence.level}">${escape(confidence.label)}</span></div>
    <ul class="ai15-coverage">${coverage.map(item => `<li><b>${escape(item.label)}</b><span>${escape(describeCoverage(item, period.days))}</span><i class="is-${item.level}">${escape(item.levelLabel)}${item.stale ? ', veraltet' : ''}</i></li>`).join('')}</ul>
    ${issues.length ? `<div class="ai15-issues"><h5>Lücken und Widersprüche</h5><ul>${issues.map(item => `<li class="is-${item.kind}">${escape(item.text)}</li>`).join('')}</ul></div>` : ''}
    ${cards.length ? `<details class="ai15-cards"><summary>Alle ${cards.length} Belege anzeigen</summary><ul>${cards.map(cardRow).join('')}</ul></details>` : ''}
    ${notes.length ? `<p class="ai15-foot">${notes.length === 1 ? 'Eine passende Memory-Notiz würde' : `${notes.length} passende Memory-Notizen würden`} bei einer freigegebenen Cloud-Anfrage zusätzlich übertragen${notes.some(item => item.stale) ? '; mindestens eine ist älter als 180 Tage' : ''}. Notizen gelten nicht als Beleg.</p>` : ''}
    <p class="ai15-foot">Die Einstufung folgt festen Regeln und ist keine Wahrscheinlichkeit.</p>
  </section>`;
}
