/**
 * Project Infinity Phase 16 — exercise catalogue.
 *
 * One place that answers "which muscles does this exercise train?". It replaces
 * four separate name rules (three in legacy-app.js, one in ai-core.js).
 *
 * The assignment is a simplified, general training classification. It is not a
 * measurement of how much a muscle worked. Every result says where it came from,
 * so the interface can always explain it.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */

// ---------------------------------------------------------------------------
// Muscles
// ---------------------------------------------------------------------------

/** `group` is the coarse label that older records and pages already use. */
const muscle = (id, name, group, latin, region, functions, anatomy) => [id, Object.freeze({ id, name, group, latin, region, functions, anatomy })];
export const MUSCLES = Object.freeze(Object.fromEntries([
  muscle('chest', 'Brust', 'Brust', 'Musculus pectoralis major', 'Vorderseite, Brustkorb', ['Oberarm nach vorn und zur Körpermitte führen', 'Oberarm nach innen drehen'], 'Zieht von Schlüsselbein, Brustbein und Rippen zum Oberarm.'),
  muscle('shoulders', 'Schultern', 'Schultern', 'Musculus deltoideus', 'Schulter, vorn, seitlich und hinten', ['Arm nach vorn, zur Seite und nach hinten heben', 'Schultergelenk stabilisieren'], 'Umschließt das Schultergelenk mit einem vorderen, seitlichen und hinteren Anteil.'),
  muscle('biceps', 'Bizeps', 'Bizeps', 'Musculus biceps brachii', 'Vorderseite, Oberarm', ['Ellenbogen beugen', 'Handfläche nach oben drehen'], 'Zweiköpfiger Muskel vom Schulterblatt zur Speiche.'),
  muscle('triceps', 'Trizeps', 'Trizeps', 'Musculus triceps brachii', 'Rückseite, Oberarm', ['Ellenbogen strecken', 'Oberarm nach hinten führen (langer Kopf)'], 'Dreiköpfiger Muskel an der Rückseite des Oberarms.'),
  muscle('forearms', 'Unterarme', 'Unterarme', 'Musculi antebrachii', 'Unterarm', ['Hand und Finger beugen und strecken', 'Greifen und halten'], 'Viele schmale Muskeln, die Hand und Finger bewegen.'),
  muscle('traps', 'Trapezmuskel', 'Trapezius', 'Musculus trapezius', 'Rückseite, Nacken bis Schulter', ['Schulterblätter heben und nach hinten ziehen', 'Kopf und Nacken stabilisieren'], 'Großer flacher Muskel. Hier ist vor allem der obere Anteil am Nacken gemeint.'),
  muscle('upperBack', 'Oberer Rücken', 'Rücken', 'Musculi rhomboidei, Infraspinatus, Teres major', 'Rückseite, um die Schulterblätter', ['Schulterblätter zur Wirbelsäule ziehen', 'Oberarm nach außen drehen'], 'Trainingsregion aus mehreren Muskeln rund um das Schulterblatt.'),
  muscle('midBack', 'Mittlerer Rücken', 'Rücken', 'Trapezius (mittlerer und unterer Anteil), Erector spinae', 'Rückseite, zwischen und unter den Schulterblättern', ['Schulterblätter nach hinten und unten ziehen', 'Brustwirbelsäule aufrichten'], 'Trainingsregion entlang der Brustwirbelsäule.'),
  muscle('lats', 'Latissimus', 'Rücken', 'Musculus latissimus dorsi', 'Rückseite, seitlicher Rumpf', ['Oberarm nach unten und hinten ziehen', 'Oberarm zum Körper führen'], 'Breiter Muskel von der unteren Wirbelsäule und dem Becken zum Oberarm.'),
  muscle('lowerBack', 'Unterer Rücken', 'Unterer Rücken', 'Musculus erector spinae (lumbal)', 'Rückseite, Lendenbereich', ['Rumpf aufrichten', 'Wirbelsäule stabilisieren'], 'Muskelstränge beidseits der Lendenwirbelsäule.'),
  muscle('abs', 'Bauch', 'Bauch', 'Musculus rectus abdominis', 'Vorderseite, Rumpf', ['Rumpf beugen', 'Becken aufrichten und Rumpf stabilisieren'], 'Verläuft vom Brustkorb zum Schambein.'),
  muscle('obliques', 'Schräge Bauchmuskeln', 'Bauch', 'Musculi obliqui abdominis', 'Seitlicher Rumpf', ['Rumpf drehen', 'Rumpf zur Seite neigen'], 'Äußere und innere schräge Schicht an der Seite des Rumpfes.'),
  muscle('glutes', 'Gesäß', 'Gesäß', 'Musculi glutei', 'Rückseite, Hüfte', ['Hüfte strecken', 'Bein abspreizen und Becken stabilisieren'], 'Besteht aus großem, mittlerem und kleinem Gesäßmuskel.'),
  muscle('quads', 'Quadrizeps', 'Quadrizeps', 'Musculus quadriceps femoris', 'Vorderseite, Oberschenkel', ['Knie strecken', 'Hüfte beugen (Rectus femoris)'], 'Vier Köpfe, die über die Kniescheibe am Schienbein ansetzen.'),
  muscle('hamstrings', 'Beinbeuger', 'Beinbeuger', 'Ischiocrurale Muskulatur', 'Rückseite, Oberschenkel', ['Knie beugen', 'Hüfte strecken'], 'Drei Muskeln vom Sitzbein zum Unterschenkel.'),
  muscle('adductors', 'Adduktoren', 'Adduktoren', 'Musculi adductores', 'Innenseite, Oberschenkel', ['Bein zur Körpermitte ziehen', 'Becken stabilisieren'], 'Muskelgruppe an der Innenseite des Oberschenkels.'),
  muscle('calves', 'Waden', 'Waden', 'Musculus triceps surae', 'Rückseite, Unterschenkel', ['Ferse anheben', 'Knie beugen (Gastrocnemius)'], 'Besteht aus Gastrocnemius und Soleus und setzt über die Achillessehne an.'),
]));
export const MUSCLE_IDS = Object.freeze(Object.keys(MUSCLES));

/**
 * Older records may only say "Rücken". They are kept apart instead of being
 * spread over back regions that nobody recorded.
 */
export const BACK_GENERAL = 'back';
export const muscleName = id => id === BACK_GENERAL ? 'Rücken (ohne genaue Angabe)' : MUSCLES[id]?.name ?? 'Nicht zugeordnet';

export const UNASSIGNED = 'Nicht zugeordnet';
/** Labels for the exercise form; also the only valid stored groups. */
export const MUSCLE_GROUPS = Object.freeze(['Brust','Schultern','Bizeps','Trizeps','Unterarme','Rücken','Trapezius','Unterer Rücken','Bauch','Gesäß','Quadrizeps','Beinbeuger','Adduktoren','Waden']);
const GROUP_MUSCLE = { 'Brust':'chest','Schultern':'shoulders','Bizeps':'biceps','Trizeps':'triceps','Unterarme':'forearms','Rücken':BACK_GENERAL,'Trapezius':'traps','Unterer Rücken':'lowerBack','Bauch':'abs','Gesäß':'glutes','Quadrizeps':'quads','Beinbeuger':'hamstrings','Adduktoren':'adductors','Waden':'calves' };
const groupOf = id => id === BACK_GENERAL ? 'Rücken' : MUSCLES[id]?.group ?? UNASSIGNED;

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

/**
 * Aliases are word stems without umlauts. All stems of one alias must occur in
 * the name; `=stem` and single letters must be a whole
 * word, two letters the start of a word. The alias with the most matching
 * letters wins, so "Reverse Butterfly" beats "Butterfly".
 */
const exercise = (id, name, aliases, primary, secondary = [], options = {}) => Object.freeze({ id, name, aliases, primary, secondary, generic:false, group:groupOf(primary[0]), ...options });
export const EXERCISES = Object.freeze([
  // Chest
  exercise('bench-press', 'Bankdrücken', ['bankdrueck','bench','flachbank','brustpress','chest press','brust drueck','floor press'], ['chest'], ['triceps','shoulders']),
  exercise('incline-press', 'Schrägbankdrücken', ['schraeg bankdrueck','schraeg drueck','incline press','incline bench','schraeg brustpress'], ['chest'], ['shoulders','triceps']),
  exercise('close-grip-press', 'Enges Bankdrücken', ['=eng bankdrueck','=enges bankdrueck','=enger bankdrueck','close grip bench','close grip press'], ['triceps'], ['chest','shoulders']),
  exercise('chest-fly', 'Butterfly / Fliegende', ['butterfly','fliegend','chest fly','pec deck','=flys','=flyes','=fly','cable cross','kabelzug ueberkreuz','kabel cross'], ['chest'], ['shoulders']),
  exercise('push-up', 'Liegestütze', ['liegestuetz','push up','pushup'], ['chest'], ['triceps','shoulders','abs']),
  exercise('dips', 'Dips', ['=dips','=dip','barrenstuetz'], ['triceps','chest'], ['shoulders']),
  exercise('pullover', 'Überzüge', ['ueberzueg','ueberzug','pullover'], ['lats'], ['chest','triceps']),
  // Shoulders
  exercise('shoulder-press', 'Schulterdrücken', ['schulterdrueck','schulter drueck','schulterpress','shoulder press','overhead press','military press','ueberkopf drueck','arnold press','nackendrueck'], ['shoulders'], ['triceps','traps']),
  exercise('lateral-raise', 'Seitheben', ['seitheb','seitenheb','lateral raise','side raise'], ['shoulders'], ['traps']),
  exercise('front-raise', 'Frontheben', ['frontheb','front raise'], ['shoulders'], ['chest']),
  exercise('rear-delt', 'Reverse Fly / Reverse Butterfly', ['reverse fly','reverse butterfly','butterfly revers','rear delt','vorgebeugt seitheb','hintere schulter'], ['shoulders'], ['upperBack','midBack']),
  exercise('face-pull', 'Face Pulls', ['face pull','facepull'], ['shoulders','upperBack'], ['traps','midBack']),
  exercise('upright-row', 'Aufrechtes Rudern', ['aufrecht ruder','upright row'], ['shoulders','traps'], ['biceps']),
  exercise('external-rotation', 'Außenrotation', ['aussenrotation','external rotation'], ['upperBack'], ['shoulders']),
  // Biceps, triceps, forearms
  exercise('curl', 'Bizepscurls', ['bizeps','biceps','=curl','=curls','sz curl','langhantelcurl','kurzhantelcurl','scottcurl','kabelcurl','konzentrationscurl','preacher','larry scott'], ['biceps'], ['forearms']),
  exercise('hammer-curl', 'Hammercurls', ['hammer curl'], ['biceps','forearms']),
  exercise('triceps-extension', 'Trizepsstrecken / Pushdowns', ['trizeps','triceps','pushdown','push down','overhead extension','french press','skull crush','stirndrueck','kickback'], ['triceps']),
  exercise('wrist-curl', 'Handgelenkcurls', ['handgelenk','wrist curl','unterarm','reverse curl','revers curl'], ['forearms']),
  exercise('farmers-walk', 'Farmers Walk', ['farmer walk','farmer carry','farmers walk'], ['forearms','traps'], ['abs','obliques']),
  exercise('dead-hang', 'Aushängen an der Stange', ['dead hang','aushaeng'], ['forearms'], ['lats']),
  // Back
  exercise('lat-pulldown', 'Latzug', ['latzug','latziehen','lat zieh','lat zug','lat pull','pulldown','pull down','latpull'], ['lats'], ['biceps','midBack','forearms']),
  exercise('pull-up', 'Klimmzüge', ['klimmzu','pull up','pullup','chin up','chinup'], ['lats'], ['biceps','midBack','upperBack','forearms']),
  exercise('row', 'Rudern', ['ruder','=row','=rows','cable row','t bar'], ['midBack','lats'], ['upperBack','biceps','shoulders','forearms']),
  exercise('straight-arm-pulldown', 'Latdrücken mit gestreckten Armen', ['straight arm pulldown','gestreckt arm latzug','latdrueck'], ['lats'], ['triceps']),
  exercise('shrug', 'Shrugs / Schulterheben', ['shrug','schulterheb','trapez','nackenheb'], ['traps'], ['forearms']),
  exercise('deadlift', 'Kreuzheben', ['kreuzheb','deadlift'], ['glutes','hamstrings','lowerBack'], ['quads','traps','forearms','midBack'], { group:'Rücken' }),
  exercise('romanian-deadlift', 'Rumänisches Kreuzheben', ['rumaen','rumaen kreuzheb','romanian','romanian deadlift','=rdl','gestreckt kreuzheb','stiff leg','stiff leg deadlift'], ['hamstrings'], ['glutes','lowerBack','forearms']),
  exercise('good-morning', 'Good Mornings', ['good morning'], ['hamstrings'], ['lowerBack','glutes']),
  exercise('back-extension', 'Rückenstrecker / Hyperextensions', ['rueckenstreck','hyperextension','back extension','rueckenheb'], ['lowerBack'], ['glutes','hamstrings']),
  // Core
  exercise('crunch', 'Crunches / Sit-ups', ['crunch','sit up','situp','bauchpress','bauchmaschine'], ['abs'], ['obliques']),
  exercise('leg-raise', 'Beinheben', ['beinheb','leg raise','knieheb','knee raise'], ['abs'], ['obliques']),
  exercise('plank', 'Plank / Unterarmstütz', ['=plank','=planks','unterarmstuetz'], ['abs'], ['obliques','lowerBack']),
  exercise('side-plank', 'Seitstütz', ['side plank','seitstuetz','seitlich plank'], ['obliques'], ['abs','shoulders']),
  exercise('rotation', 'Rumpfrotation / Russian Twist', ['russian twist','rumpfrotation','rumpfdreh','wood chop','holzhack','seitbeug','schraeg bauch','oblique'], ['obliques'], ['abs']),
  exercise('ab-wheel', 'Ab Wheel', ['ab wheel','bauchroller','ab roller'], ['abs'], ['obliques','lats']),
  // Legs
  exercise('squat', 'Kniebeugen', ['kniebeug','squat'], ['quads'], ['glutes','adductors','lowerBack','hamstrings']),
  exercise('leg-press', 'Beinpresse', ['beinpress','leg press'], ['quads'], ['glutes','hamstrings','adductors']),
  exercise('leg-extension', 'Beinstrecker', ['beinstreck','leg extension'], ['quads']),
  exercise('lunge', 'Ausfallschritte', ['ausfallschritt','=lunge','=lunges','step up','bulgarian split','bulgarisch','split squat'], ['quads','glutes'], ['hamstrings','adductors']),
  exercise('leg-curl', 'Beinbeuger', ['beinbeug','leg curl','hamstring','nordic'], ['hamstrings'], ['calves']),
  exercise('hip-thrust', 'Hip Thrusts', ['hip thrust','glute bridge','beckenheb','hueftheb','=glute','=glutes','gesaess'], ['glutes'], ['hamstrings']),
  exercise('hip-abduction', 'Abduktoren', ['abduktor','abduktion','abductor','abduction'], ['glutes']),
  exercise('hip-adduction', 'Adduktoren', ['adduktor','adduktion','adductor','adduction'], ['adductors']),
  exercise('calf-raise', 'Wadenheben', ['wadenheb','=waden','=wade','wadenpress','beinpress wade','calf'], ['calves']),
  // Names that only mention a body part. Primary muscle only, no guess beyond that.
  exercise('chest-general', 'Brustübung', ['brust','chest'], ['chest'], [], { generic:true }),
  exercise('shoulder-general', 'Schulterübung', ['schulter','shoulder'], ['shoulders'], [], { generic:true }),
  exercise('back-general', 'Rückenübung', ['ruecken'], [BACK_GENERAL], [], { generic:true }),
  exercise('abs-general', 'Bauchübung', ['bauch','=abs','=core'], ['abs'], [], { generic:true }),
  exercise('quads-general', 'Quadrizepsübung', ['quadrizeps','quadriceps','=quads'], ['quads'], [], { generic:true }),
]);

/** Lower case, German umlauts written out, other accents removed, words separated. */
export const normalizeExerciseName = value => String(value ?? '').normalize('NFC').toLocaleLowerCase('de-DE')
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);

const ALIASES = EXERCISES.flatMap(item => item.aliases.map(alias => {
  const stems = alias.split(' ').map(stem => stem.startsWith('=') ? { text:stem.slice(1), at:'word' } : { text:stem, at:stem.length === 1 ? 'word' : stem.length === 2 ? 'start' : 'any' });
  return { item, stems, weight:stems.reduce((total, stem) => total + stem.text.length, 0) };
}));

/** Best catalogue entry for a name, or null. */
export function matchExercise(name) {
  const text = normalizeExerciseName(name);
  if (!text) return null;
  const words = text.split(' ');
  const found = { word:stem => words.includes(stem), start:stem => words.some(word => word.startsWith(stem)), any:stem => text.includes(stem) };
  let best = null;
  for (const alias of ALIASES) {
    if (best && alias.weight <= best.weight) continue;
    if (alias.stems.every(stem => found[stem.at](stem.text))) best = alias;
  }
  return best?.item ?? null;
}

/**
 * The rule that stored `muscleGroup` until Phase 15, unchanged. It is only used
 * to tell an automatic old value from one the user picked. Do not extend it.
 */
export function phase15MuscleGroup(name) {
  const value = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/beinpress|beinstreck|kniebeug|squat|leg press|leg extension/.test(value)) return 'Quadrizeps';
  if (/beinbeug|leg curl|hamstring|rdl|romanian|good morning/.test(value)) return 'Beinbeuger';
  if (/wade|calf/.test(value)) return 'Waden';
  if (/glute|hip thrust|abduktion|gesaess/.test(value)) return 'Gesäß';
  if (/brust|chest|butterfly|bench|bankdr|liegestuetz|push.?up/.test(value)) return 'Brust';
  if (/trizeps|triceps|push.?down|overhead extension|french press/.test(value)) return 'Trizeps';
  if (/bizeps|biceps|curl/.test(value)) return 'Bizeps';
  if (/seitheben|schulter|shoulder press|frontheben|lateral raise|rear delt|reverse fly|face pull/.test(value)) return 'Schultern';
  if (/shrug|trapez/.test(value)) return 'Trapezius';
  if (/latzug|lat pull|pulldown|klimm|rudern|row|ruecken|pull.?down/.test(value)) return 'Rücken';
  if (/crunch|plank|bauch|abs|leg raise/.test(value)) return 'Bauch';
  return UNASSIGNED;
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

const knownMuscles = value => [...new Set((Array.isArray(value) ? value : []).filter(id => Object.hasOwn(MUSCLES, id) || id === BACK_GENERAL))];

/** Assignment the user saved for an exercise name; null if there is none. */
export function savedAssignment(overrides, name) {
  const key = normalizeExerciseName(name);
  if (!key || overrides === null || typeof overrides !== 'object' || !Object.hasOwn(overrides, key)) return null;
  const primary = knownMuscles(overrides[key]?.primary);
  if (!primary.length) return null;
  return { primary, secondary:knownMuscles(overrides[key].secondary).filter(id => !primary.includes(id)) };
}

/**
 * Muscles for one log or plan row. Order of precedence:
 *   user     assignment saved for this exercise name
 *   manual   group the user picked for this row, if it contradicts the catalogue
 *   catalog  match by name (generic = only a body part was named)
 *   stored   group on the record, name unknown
 *   none     unknown
 */
export function resolveExercise(row, overrides = {}) {
  const name = String(row?.exercise ?? '').trim();
  const saved = savedAssignment(overrides, name);
  if (saved) return { source:'user', entry:null, ...saved, group:groupOf(saved.primary[0]) };
  const match = matchExercise(name);
  const stored = Object.hasOwn(GROUP_MUSCLE, row?.muscleGroup ?? '') ? row.muscleGroup : null;
  const picked = stored && (row.muscleGroupSource === 'manual' || (row.muscleGroupSource !== 'auto' && stored !== phase15MuscleGroup(name)));
  const agrees = match && (match.group === stored || match.primary.some(id => groupOf(id) === stored));
  if (picked && !agrees) return { source:'manual', entry:null, primary:[GROUP_MUSCLE[stored]], secondary:[], group:stored };
  if (match) return { source:match.generic ? 'generic' : 'catalog', entry:match, primary:[...match.primary], secondary:[...match.secondary], group:match.group };
  if (stored) return { source:'stored', entry:null, primary:[GROUP_MUSCLE[stored]], secondary:[], group:stored };
  return { source:'none', entry:null, primary:[], secondary:[], group:UNASSIGNED };
}

/** Coarse group label, used by every page that shows one group per exercise. */
export const muscleGroupFor = (row, overrides) => resolveExercise(typeof row === 'string' ? { exercise:row } : row, overrides).group;

/** One sentence that explains an assignment in the interface. */
export function explainAssignment(result) {
  if (result.source === 'user') return 'Von dir zugeordnet.';
  if (result.source === 'manual') return `Muskelgruppe von dir im Eintrag gewählt: ${result.group}.`;
  if (result.source === 'catalog') return `Im Übungskatalog erkannt als „${result.entry.name}“.`;
  if (result.source === 'generic') return `Nur der Körperbereich ist erkennbar („${result.entry.name}“).`;
  if (result.source === 'stored') return `Übungsname unbekannt. Verwendet wird die gespeicherte Gruppe ${result.group}.`;
  return 'Übung nicht erkannt. Sie zählt für keinen Muskel, bis du sie zuordnest.';
}

/** Catalogue exercises for one muscle, split into main and supporting work. */
export function exercisesForMuscle(id) {
  const named = EXERCISES.filter(item => !item.generic);
  return { primary:named.filter(item => item.primary.includes(id)), secondary:named.filter(item => item.secondary.includes(id)) };
}
