/**
 * Project Infinity Phase 17 — one wording for the health page and INFINITY AI.
 *
 * Every sentence only repeats what the modules calculated. None of them states
 * a cause, a diagnosis or an instruction.
 */
import { count, number } from '../core/format.js';

const share = (item, text) => `${number(item.count)} von ${number(item.of)} ${text}`;
const MISSING = {
  'sessions-without-exercises':item => share(item, 'Einheiten haben keinen Übungseintrag am selben Tag.'),
  'without-sets':item => share(item, 'Übungseinträgen haben keine Satzzahl.'),
  'without-reps':item => share(item, 'Übungseinträgen haben keine eindeutigen Wiederholungen.'),
  'without-weight':item => share(item, 'Übungseinträgen haben kein Gewicht. Bei Übungen mit dem eigenen Körpergewicht ist das normal.'),
  'without-rir':item => share(item, 'Übungseinträgen haben keine Angabe zur Reserve (RIR).'),
  'without-rest':item => share(item, 'Übungseinträgen haben keine Satzpause.'),
  'without-effort':item => share(item, 'Einheiten haben keine Angabe zur Anstrengung.'),
  'without-duration':item => share(item, 'Einheiten haben keine Dauer.'),
  unassigned:item => share(item, 'Übungseinträgen sind keinem Muskel zugeordnet.'),
  'days-without-night':item => `Für ${share(item, 'Tagen ist keine Nacht eingetragen.')}`,
  'without-quality':item => share(item, 'Nächten haben keine Angabe zur Schlafqualität.'),
  'without-times':item => share(item, 'Nächten haben keine vollständigen Uhrzeiten.'),
  'days-without-meal':item => `An ${share(item, 'Tagen ist keine Mahlzeit eingetragen.')}`,
  'without-values':item => share(item, 'Mahlzeiten haben keine Nährwerte.'),
  'without-fiber':item => share(item, 'Mahlzeiten haben Nährwerte, aber keine Ballaststoffe.'),
  'without-group':item => share(item, 'Mahlzeiten lassen sich keiner Lebensmittelgruppe zuordnen.'),
  'without-time':item => share(item, 'Mahlzeiten haben keine Uhrzeit.'),
  'days-without-drink':item => `An ${share(item, 'Tagen ist kein Getränk eingetragen.')}`,
  'drinks-without-time':item => share(item, 'Getränken haben keine Uhrzeit.'),
  'routine-days-without-entry':item => `Bei deinen Routinen sind ${share(item, 'vorgesehenen Check-ins ohne Eintrag.')}`,
  'days-without-checkin':item => `An ${share(item, 'Tagen gibt es keinen Check-in zu Energie, Stress oder Muskelkater.')}`,
  'sessions-without-feeling':item => share(item, 'Einheiten haben keine bewusst gewählte Angabe zum Gefühl.'),
  'soreness-unclear':item => share(item, 'Check-ins nutzen noch die alte Skala „Muskelgefühl“. Sie werden nicht gedeutet.'),
  'rest-days-unclear':item => `An ${share(item, 'Tagen ist weder Training noch ein Erholungstag eingetragen.')}`,
};
export const describeMissing = item => MISSING[item.code]?.(item) ?? '';

const often = (item, text) => `In den letzten 7 Tagen hast du ${text} in ${number(item.value)} von ${number(item.n)} Check-ins eingetragen.`;
const OBSERVATIONS = {
  'sleep-shorter':item => `Deine eingetragenen Nächte waren im Schnitt ${number(item.value, 2)} Stunden kürzer als im Zeitraum davor.`,
  'energy-low':item => often(item, 'niedrige Energie (1 oder 2 von 5)'),
  'stress-high':item => often(item, 'hohen Stress (4 oder 5 von 5)'),
  'soreness-high':item => often(item, 'starken Muskelkater (4 oder 5 von 5)'),
  'training-run':item => `Du hast an ${number(item.value)} Tagen hintereinander Training eingetragen.`,
  'sessions-tired':item => `Bei ${number(item.value)} deiner letzten ${number(item.n)} Einheiten mit Angabe hast du „Müde“ gewählt.`,
};
export const describeObservation = item => OBSERVATIONS[item.code]?.(item) ?? '';

const nights = item => ({ a:`nach längeren Nächten (im Schnitt ${number(item.longer)} h, ${count(item.a.n, 'Tag', 'Tage')})`, b:`nach kürzeren (${number(item.shorter)} h, ${count(item.b.n, 'Tag', 'Tage')})` });
const RELATIONS = {
  'sleep-weights':{ label:'Schlaf und Trainingsgewicht', subject:'Deine Trainingsgewichte, verglichen mit deinem eigenen Durchschnitt,', plural:true, unit:'Prozentpunkte', groups:nights },
  'sleep-energy':{ label:'Schlaf und Energie', subject:'Deine Energie im Check-in', unit:'Punkte', groups:nights },
  'sleep-effort':{ label:'Schlaf und Anstrengung im Training', subject:'Die eingetragene Anstrengung', unit:'Punkte', groups:nights },
  'training-soreness':{ label:'Training und Muskelkater am Tag danach', subject:'Dein Muskelkater', unit:'Punkte', groups:item => ({ a:`am Tag nach einem Training (${count(item.a.n, 'Tag', 'Tage')})`, b:`an anderen Tagen (${count(item.b.n, 'Tag', 'Tage')})` }) },
};
export const relationLabel = item => RELATIONS[item.id].label;
export function describeRelation(item) {
  const { subject, plural, unit, groups } = RELATIONS[item.id];
  if (item.reason) return `Noch nicht auswertbar: ${item.a.n} und ${item.b.n} Tage in den beiden Gruppen, nötig sind je mindestens 5.`;
  const { a, b } = groups(item);
  if (!item.visible) return `${subject} ${plural ? 'unterschieden' : 'unterschied'} sich ${a} und ${b} nicht deutlich.`;
  return `${subject} ${plural ? 'lagen' : 'lag'} ${a} um ${number(Math.abs(item.difference))} ${unit} ${item.difference > 0 ? 'höher' : 'niedriger'} als ${b}.`;
}

export const REASON_TEXTS = Object.freeze({ 'no-entries':'keine Einträge', 'too-few-now':'zu wenige Einträge in diesem Zeitraum', 'previous-empty':'davor nicht genug dokumentiert', 'too-few-before':'davor zu wenige Einträge' });

/** Limits that always belong to the overall analysis. */
export const REVIEW_LIMITS = Object.freeze([
  'Ausgewertet wird nur, was eingetragen ist. Ein fehlender Eintrag heißt nicht, dass etwas nicht stattgefunden hat.',
  'Unterschiede und Zusammenhänge beschreiben deine Einträge. Sie beweisen keine Ursache, und auch Zufall ist möglich.',
  'Menschen unterscheiden sich. Verglichen wird deshalb nur mit deinen eigenen früheren Werten, nicht mit anderen.',
  'Das ist keine medizinische Bewertung. Bei anhaltender Erschöpfung, Schmerzen oder Sorgen sprich mit einer Ärztin, einem Arzt oder einer Person deines Vertrauens.',
]);
