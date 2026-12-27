/** Project Infinity Phase 14 — explainable intent routing and evidence planning (routing corrected in Phase 15). */

/**
 * Rules are matched per word, not per substring. The original substring
 * patterns selected domains for unrelated words ("vergESSEN" -> nutrition,
 * "einFACH" -> learning, "UmSATZ" -> training). Phase 15 uses this selection to
 * decide which data may leave the device, so a false positive is a privacy
 * problem and not only a cosmetic one.
 *
 * re   = strong match, always selects the domain
 * weak = ambiguous word, only used when no domain matched strongly
 *
 * Input is folded first: lower case, ä->ae, ö->oe, ü->ue, ß->ss.
 */
const DOMAIN_RULES = [
  { id:'training', label:'Training',
    re:/training|trainier|^muskel|^(?:arbeits)?s(?:atz|aetze|aetzen)$|^satzzahl|^uebung(?!sauf)|^wiederholung|^gewicht(?!heit)|^kraft|^gym$|^workout|^fitness|^athlet|^bankdrueck|^kniebeug|^kreuzheb|^klimmz|^latz(?:ug|ieh)|^beinpress|^bizeps|^trizeps|^brust|^schulter|^waden?$|^beinbeug|^quadrizeps|muskel|muskulatur|^bauch$|^ruecken$|^unterarm|^latissimus$|^trapez|^gesaess|^adduktor/ },
  { id:'sleep', label:'Schlaf',
    re:/schlaf|^muede|^bettzeit|^aufwach|^aufsteh/, weak:/^energie/ },
  // Recovery is judged from sleep, training and check-ins, so an explicit
  // question about it also selects these two. "Stress" alone does not.
  { id:'recovery', label:'Erholung', with:['training','sleep'], withOnly:/^(?!g?e?stress)/,
    re:/^erhol|^recovery|^regenerat|^regenerier|^ausgeruht|muskelkater|^ruhetag|^pausentag|^stress|^gestresst/ },
  { id:'nutrition', label:'Ernährung',
    re:/^ernaehr|^essen$|^essens|^gegessen$|^esse$|^isst$|mahlzeit|protein|^eiweiss|^kalorie|^kcal$|^makro|^lebensmittel|^naehr|^kohlenhydrat|^ballaststoff|^fruehstueck|^mittagessen|^abendessen|^obst$|^gemuese/ },
  { id:'hydration', label:'Trinken',
    re:/^trink|^getrunken$|^wasser|^hydrat|^fluessigkeit|getraenk|^durst/ },
  { id:'habits', label:'Gewohnheiten',
    re:/^kreatin|^creatin|^supplement|^nahrungsergaenz|gewohnheit|^checkin|^routine|^habit/ },
  { id:'learning', label:'Lernen',
    re:/^lern|^gelernt$|^schul(?!ter|d)|^klausur|^(?!ueber)[a-z]*pruefung(?:en|s[a-z]*)?$|^abi$|^abitur|^(?:schul|haupt|neben|leistungs)?fae?ch(?:er|ern|s)?$|^unterricht|^hausaufgabe/ },
  { id:'tasks', label:'Aufgaben',
    re:/aufgabe(?:n|nliste)?$|^task|^todo|^termin|^ueberfaellig|^priorita/, weak:/^offene?[nrs]?$|^planen$|^planung$|^tagesplan$|^wochenplan$/ },
  { id:'finance', label:'Finanzen',
    re:/^finanz|^geld|^taschengeld|^sparen$|^spare$|^gespart$|^sparziel|^sparquote|^ersparn|^ausgaben?$|^ausgegeben$|^einnahmen$|^budget|^kosten$|^umsa(?:tz|etze)$|^buchung/, weak:/^einnahme$/ },
  { id:'tableTennis', label:'Tischtennis',
    re:/^tischtennis|^ttc$|^q?ttr$|^schlaeger$|^match(?:es|bilanz|verlauf)?$|^spielstaerke|^turnier|^punktspiel/ },
  { id:'goals', label:'Ziele',
    re:/^ziele$|^zielen$|^lebensziel|^jahresziel|^zieluebersicht/, weak:/^ziel$|^fortschritt/ },
];
/** Questions about overall health refer to the body-related domains only. */
const HEALTH_DOMAINS = ['training','sleep','recovery','nutrition','hydration','habits'];

export const DOMAIN_IDS = Object.freeze(DOMAIN_RULES.map(rule => rule.id));
export const DOMAIN_LABELS = Object.freeze(Object.fromEntries(DOMAIN_RULES.map(rule => [rule.id, rule.label])));
export const SUPPORTED_PERIODS = Object.freeze([7, 28, 90, 365]);
export const DEFAULT_PERIOD_DAYS = 28;

const fold = value => String(value ?? '').toLocaleLowerCase('de-DE')
  .replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/check[\s-]?in/g,'checkin').replace(/\bto[\s-]do/g,'todo');

const NUMBER_WORDS = { ein:1, eine:1, einem:1, einen:1, einer:1, zwei:2, drei:3, vier:4, fuenf:5, sechs:6, sieben:7, acht:8, neun:9, zehn:10, elf:11, zwoelf:12, vierzehn:14, dreissig:30, neunzig:90 };
const UNIT_DAYS = { tag:1, woche:7, monat:30, quartal:91, jahr:365 };
const EXPLICIT_PERIOD = new RegExp(`(?<![a-z0-9.,])(\\d{1,4}|${Object.keys(NUMBER_WORDS).sort((a,b)=>b.length-a.length).join('|')})[\\s-]*(tag|woche|monat|quartal|jahr)[a-z]*\\b(?!\\s+alt\\b)`, 'g');
const NAMED_PERIODS = [
  [90, /\b(?:quartal|vierteljahr)/],
  [182, /\b(?:halbjahr|halbe[sn]? jahr)/],
  [365, /\bjahr(?:e|es|en)?\b|\bjahres(?:analyse|rueckblick|ueberblick|vergleich)|\bseit 20\d\d\b/],
  [28, /\bmonat(?:s|e|en)?\b|\bmonats(?:analyse|rueckblick|ueberblick|bericht|vergleich)/],
  [7, /\bwoche\b|\bwoechentlich|\bweekly\b|\bwochen(?:analyse|rueckblick|ueberblick|bericht)/],
  [1, /\b(?:heute|gestern)\b/],
];

/**
 * Detects the requested time window. Numbers only count together with a time
 * unit, so weights ("90 kg"), years ("2027") and ages ("16 Jahre alt") are not
 * mistaken for periods. The analysis supports fixed windows; any other request
 * is mapped to the next window that covers it and is reported as adjusted.
 */
export function detectPeriod(message = '') {
  const text = fold(String(message).slice(0,1200));
  let requested = [...text.matchAll(EXPLICIT_PERIOD)]
    .map(match => (Number(match[1]) || NUMBER_WORDS[match[1]] || 0) * UNIT_DAYS[match[2]]).filter(days => days > 0);
  if (!requested.length) {
    // "pro Woche" / "je Monat" describe a rate, and an age is not a period.
    const withoutRates = text.replace(/\b(?:pro|je)\s+(?:tag|woche|monat|jahr)\b/g,' ').replace(/\b\d{1,3}\s+jahre?\s+alt\b/g,' ');
    const named = NAMED_PERIODS.find(([,pattern]) => pattern.test(withoutRates));
    if (named) requested = [named[0]];
  }
  if (!requested.length) return { periodDays:DEFAULT_PERIOD_DAYS, requestedDays:null, source:'default', adjusted:false };
  const requestedDays = Math.max(...requested);
  // 10 % tolerance keeps "30 Tage" and "ein Monat" in the 28-day window.
  const periodDays = SUPPORTED_PERIODS.find(days => requestedDays <= days * 1.1) ?? 365;
  return { periodDays, requestedDays, source:'question', adjusted:Math.abs(periodDays - requestedDays) > periodDays * 0.1 };
}

export function classifyAIIntent(message = '') {
  const folded = fold(String(message).slice(0,1200));
  const tokens = folded.match(/[a-z0-9]+/g) || [];
  const matching = key => DOMAIN_RULES.filter(rule => rule[key] && tokens.some(token => rule[key].test(token)));
  let matched = matching('re');
  if (!matched.length) matched = matching('weak');
  const related = matched.filter(rule => rule.with && tokens.some(token => rule.re.test(token) && rule.withOnly.test(token))).flatMap(rule => rule.with);
  matched = DOMAIN_RULES.filter(rule => matched.includes(rule) || related.includes(rule.id));

  const allAreas = /\b(?:alle[nr]?|welche|meine|einzelnen?)\s+(?:lebens)?bereiche/.test(folded);
  const overviewWord = tokens.some(token => /^gesamt(?:analyse|ueberblick|bild|auswertung)?$|^ganzheitlich|ueberblick$|rueckblick$|^zusammenfass|^zusammenhaeng|^zusammenhang|^status$/.test(token));
  const analysisVerb = /analys|auswert|zusammenfass|pruef|bewert|\bwie (?:war|waren|lief|liefen|laeuft|laufen)\b|\b(?:gemacht|geschafft|passiert)\b/.test(folded);
  const broadObject = /\balles\b|vollstaendig|komplett|\b(?:meine?[nr]?|letzten?|diese[rn]?)\s+(?:[a-z]+\s+)?(?:woche|monat|jahr)\b/.test(folded);
  const health = tokens.some(token => /^gesundheit|^koerper(?!gewicht)|^performance$/.test(token));

  // A concrete topic wins over general overview wording: "Überblick über mein
  // Training" must not open every other life domain.
  const period = detectPeriod(message);
  const isOverview = allAreas || (!matched.length && !health && (overviewWord || (analysisVerb && (broadObject || period.source === 'question'))));
  const pick = ids => DOMAIN_RULES.filter(rule => ids.includes(rule.id)).map(({id,label}) => ({id,label}));
  const domains = isOverview ? pick(DOMAIN_IDS)
    : matched.length ? pick(matched.map(rule => rule.id))
    : health ? pick(HEALTH_DOMAINS) : [];
  const intent = isOverview ? 'holistic_review' : domains.length > 1 ? 'cross_domain_analysis' : domains.length === 1 ? 'domain_analysis' : 'general_question';
  return { intent, domains, periodDays:period.periodDays, period, needsClarification:domains.length===0 };
}

export function buildReasoningPlan(message, analysis, context = {}) {
  const route = classifyAIIntent(message);
  const a = analysis || {};
  const available = {
    training: Boolean(a.training?.sessions || a.training?.exerciseEntries || a.training?.plannedExercises),
    sleep: Boolean(a.sleep?.nights),
    recovery: Boolean(a.recovery?.checkins),
    nutrition: Boolean(a.nutrition?.entries),
    hydration: Boolean(a.hydration?.loggedDays),
    habits: Boolean(a.habits?.supplementLog?.length || a.habits?.count),
    learning: Boolean(context.learning?.sessions),
    tasks: Boolean(context.tasks?.open || context.tasks?.today),
    finance: Boolean(context.finance?.entries),
    tableTennis: Boolean(context.tableTennis?.matches || context.tableTennis?.ratingHistory),
    goals: Boolean(context.goals?.length),
  };
  const evidence = [];
  const add = (id,label,value,ok=true) => evidence.push({id,label,value:String(value),available:ok});
  if (route.domains.some(d=>d.id==='training')) add('training','Trainingsdaten',`${a.training?.sessions ?? 0} Einheiten · ${a.training?.totalSets ?? 0} dokumentierte Sätze`,available.training);
  if (route.domains.some(d=>d.id==='sleep')) add('sleep','Schlafdaten',`${a.sleep?.nights ?? 0} auswertbare Nächte`,available.sleep);
  if (route.domains.some(d=>d.id==='recovery')) add('recovery','Check-ins zur Erholung',`${a.recovery?.checkins ?? 0} Tage`,available.recovery);
  if (route.domains.some(d=>d.id==='nutrition')) add('nutrition','Mahlzeiten',`${a.nutrition?.entries ?? 0} Einträge`,available.nutrition);
  if (route.domains.some(d=>d.id==='hydration')) add('hydration','Trinkprotokoll',`${a.hydration?.loggedDays ?? 0} protokollierte Tage`,available.hydration);
  if (route.domains.some(d=>d.id==='habits')) add('habits','Gewohnheits-Check-ins',`${(a.habits?.supplementLog || []).reduce((n,x)=>n+(x.markedDays||0),0)} markierte Tage`,available.habits);
  if (route.domains.some(d=>d.id==='learning')) add('learning','Lernprotokoll',`${context.learning?.sessions ?? 0} Einheiten`,available.learning);
  if (route.domains.some(d=>d.id==='tasks')) add('tasks','Aufgaben',`${context.tasks?.open ?? 0} offene Aufgaben`,available.tasks);
  if (route.domains.some(d=>d.id==='finance')) add('finance','Finanzeinträge',`${context.finance?.entries ?? 0} Einträge`,available.finance);
  if (route.domains.some(d=>d.id==='tableTennis')) add('tableTennis','Tischtennisdaten',`${(context.tableTennis?.matches ?? 0)} Matches`,available.tableTennis);
  if (route.domains.some(d=>d.id==='goals')) add('goals','Ziele',`${context.goals?.length ?? 0} gespeichert`,available.goals);
  const selectedAvailable = route.domains.filter(d=>available[d.id]);
  const coverage = route.domains.length ? selectedAvailable.length / route.domains.length : 0;
  // Only records from selected domains count, and the weakest documented domain
  // limits the result: forty workouts say nothing about a single meal entry.
  const samples = {
    training: a.training?.sessions || a.training?.exerciseEntries || 0, sleep: a.sleep?.nights ?? 0, recovery: a.recovery?.checkins ?? 0,
    nutrition: a.nutrition?.entries ?? 0, hydration: a.hydration?.loggedDays ?? 0,
    habits: (a.habits?.supplementLog || []).reduce((n,x)=>n+(x.markedDays||0),0),
    learning: context.learning?.sessions ?? 0, tasks: context.tasks?.open ?? 0, finance: context.finance?.entries ?? 0,
    tableTennis: Math.max(context.tableTennis?.matches ?? 0, context.tableTennis?.ratingHistory ?? 0), goals: context.goals?.length ?? 0,
  };
  const weakest = selectedAvailable.length ? Math.min(...selectedAvailable.map(d=>samples[d.id])) : 0;
  const confidence = coverage >= .8 && weakest >= 10 ? 'hoch' : coverage >= .4 && weakest >= 3 ? 'mittel' : 'niedrig';
  const missing = route.domains.filter(d=>!available[d.id]).map(d=>d.label);
  const steps = route.domains.map(d=>({training:'Trainingsplan und tatsächliche Logs getrennt vergleichen',sleep:'Schlafdauer und Regelmäßigkeit prüfen',recovery:'Check-ins mit Schlaf und Training vergleichen, ohne Erholungswert',nutrition:'Mahlzeiten und vorhandene Makrowerte auf Vollständigkeit prüfen',hydration:'protokollierte Trinktage und Tageswerte auswerten',habits:'Check-ins nur als Dokumentation zählen',learning:'Lernzeiten und Fächerverteilung zusammenfassen',tasks:'offene und überfällige Aufgaben priorisieren',finance:'Einträge und Sparverlauf zusammenfassen',tableTennis:'Match- und QTTR-Verlauf betrachten',goals:'dokumentierten Zielfortschritt zusammenfassen'}[d.id]));
  return {
    version:'14.0', route, confidence, coveragePercent:Math.round(coverage*100), evidence,
    missingDomains:missing, steps,
    safeguards:['Aktuelle Messdaten haben Vorrang vor älteren Memory-Notizen.','Fehlende Einträge werden nicht als Nullwerte oder versäumte Aktivitäten interpretiert.','Korrelationen sind keine Kausalitätsnachweise.','Gesundheits- und Supplementdaten werden nicht als Diagnose oder Einnahmeanweisung ausgegeben.'],
    summary: route.needsClarification ? 'Thema nicht eindeutig erkannt; eine präzisere Frage verbessert die Auswahl der Daten.' : `${selectedAvailable.length} von ${route.domains.length} ${route.domains.length===1?'Bereich':'Bereichen'} mit Einträgen, ${{hoch:'hohe',mittel:'mittlere',niedrig:'niedrige'}[confidence]} Aussagebasis.`,
  };
}

export function renderReasoningPanel(plan) {
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return `<section class="mlx-card st-reasoning"><h2 class="card-title">So entsteht eine Auswertung</h2><div class="st-two"><div><h3>Schritte</h3><ul class="st-notes">${plan.steps.map(step=>`<li>${escape(step[0].toUpperCase()+step.slice(1))}</li>`).join('')}</ul></div><div><h3>Feste Regeln</h3><ul class="st-notes">${plan.safeguards.map(rule=>`<li>${escape(rule)}</li>`).join('')}</ul></div></div></section>`;
}
