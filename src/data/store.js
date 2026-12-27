/**
 * Local-first data defaults and persistence compatibility.
 * The existing v3 key and JSON data format are deliberately preserved.
 * Personal profile, school, schedule, goal and performance details are not
 * shipped as public defaults in the GitHub Pages source.
 */
export const STORE_KEY = 'belal-life-os-v3';
const LEGACY_STORE_KEY = 'belal-life-os-v1';

const defaultHabits = [
  { id: 'water', name: 'Wasser bewusst trinken', detail: 'Tagesziel über den Tracker verfolgen', glyph: '◌', tone: 'blue' },
  { id: 'reading', name: 'Lesen', detail: 'Auch kurze Einheiten zählen', glyph: '⌁', tone: 'lav' },
  { id: 'study', name: 'Lernblock', detail: 'Eine klare Lerneinheit statt Dauerlernen', glyph: '∿', tone: 'gold' },
  { id: 'review', name: 'Tagesabschluss', detail: 'Morgen kurz vorbereiten', glyph: '↗', tone: 'terra' },
];

export function makeDefaultData() {
  return {
    version: 1,
    profile: { name: '', school: '', grade: '', target: '', average: '' },
    settings: { waterTarget: 2000, readingTarget: 20, displayName: '' },
    tasks: [], daily: {}, waterByDate: {}, readingByDate: {}, habits: defaultHabits, habitChecks: {},
    recurring: [], overrides: {}, customEvents: [], eventChecks: {},
    goals: [], careerOptions: [], subjects: [], grades: [], assessments: [], studySessions: [],
    workoutSessions: [], exerciseLogs: [],
    tableTennis: { currentRating: 0, ratingHistory: [], matches: [], tournaments: [], goals: [] },
    journal: [], weeklyReviews: {},
  };
}

/**
 * Load the current data version, falling back to the original v1 key.
 * Unknown/older fields are preserved so later schema upgrades stay additive.
 */
export function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY) || localStorage.getItem(LEGACY_STORE_KEY);
    if (!raw) return makeDefaultData();

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Stored Life OS data is not an object.');
    }

    const base = makeDefaultData();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      profile: { ...base.profile, ...(parsed.profile || {}) },
      habits: Array.isArray(parsed.habits) ? parsed.habits : base.habits,
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : base.subjects,
      recurring: Array.isArray(parsed.recurring) ? parsed.recurring : base.recurring,
      goals: Array.isArray(parsed.goals) ? parsed.goals : base.goals,
      careerOptions: Array.isArray(parsed.careerOptions) ? parsed.careerOptions : base.careerOptions,
      tableTennis: { ...base.tableTennis, ...(parsed.tableTennis || {}) },
    };
  } catch (error) {
    console.error('Life OS data could not be loaded:', error);
    return makeDefaultData();
  }
}
