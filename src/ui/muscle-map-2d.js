/**
 * Project Infinity Phase 16 — simplified 2D muscle map.
 * Used when 3D is unavailable, too slow or not wanted. Shows the same muscles
 * and colours as the 3D body. Most outlines are taken from the map of the fitness page.
 */
import { MUSCLES } from '../data/exercise-catalog.js';

const BODY = 'M98 38L122 38 122 46Q136 51 156 52Q175 56 184 77L199 153Q201 166 190 170L177 163 163 103 158 137Q155 157 150 178L145 226 153 276 166 365Q168 380 155 382L143 379 128 290 117 246 111 246 105 246 92 290 78 379 65 382Q52 380 54 365L67 276 75 226 70 178Q65 157 62 137L57 103 43 163 30 170Q19 166 21 153L36 77Q45 56 64 52Q84 51 98 46Z';
const EXTRAS = 'M94 23C94 11 101 4 110 4s16 7 16 19C126 35 118 44 110 44S94 35 94 23ZM63 379Q51 382 49 395L46 405Q51 412 72 411L79 384ZM157 379Q169 382 171 395L174 405Q169 412 148 411L141 384ZM42 228Q35 229 32 238L30 248Q34 253 46 250L51 235ZM178 228Q185 229 188 238L190 248Q186 253 174 250L169 235Z';

/** Only the left half is stored; the right half is mirrored at x = 110. */
const FRONT = [
  ['traps', ['M96 46L99 57 88 58Q80 54 73 53 88 51 96 46Z']],
  ['shoulders', ['M63 53Q77 48 89 57L91 79Q84 92 72 91 59 88 55 74Z']],
  ['chest', ['M87 82Q72 74 63 89 60 102 73 113 88 122 107 119L108 96Q103 87 87 82Z']],
  ['biceps', ['M58 93Q48 98 48 119L53 154Q59 165 66 153L70 118Q69 99 58 93Z']],
  ['forearms', ['M51 165Q45 171 43 194L48 232Q54 239 60 226L66 184Q61 169 51 165Z']],
  ['obliques', ['M72 119Q82 125 88 143L86 177Q79 181 74 168L68 142Z']],
  ['abs', ['M91 123Q100 119 108 124L108 148Q99 151 91 146Z','M91 151Q100 154 108 151L108 175Q99 177 91 173Z','M92 178Q100 181 108 178L108 200Q100 202 92 199Z']],
  ['adductors', ['M106 232Q109 231 109 236L107 276 102 292Q100 262 106 232Z']],
  ['quads', ['M82 220Q92 216 103 224 97 258 99 280 94 300 83 331L72 349Q67 326 70 294Z']],
  ['calves', ['M70 352Q78 342 88 355L85 387 73 402 63 395Z']],
];
const BACK = [
  ['traps', ['M91 48Q103 43 109 57L109 84Q92 82 74 74Z']],
  ['shoulders', ['M65 55Q74 49 78 57L72 74 88 82Q80 92 70 88 58 83 57 71Z']],
  ['upperBack', ['M75 78Q92 86 104 87L101 108Q90 103 80 107 73 94 75 78Z']],
  ['midBack', ['M106 88L109 88 109 164 105 154 100 112Q103 100 106 88Z']],
  ['triceps', ['M59 91Q51 95 50 114L53 149Q59 160 66 150L74 118Q72 98 59 91Z']],
  ['lats', ['M80 110Q92 105 99 114L104 156 103 170Q92 184 82 190L72 172 74 128Z']],
  ['lowerBack', ['M104 172L109 168 109 203Q99 199 88 201 90 190 104 172Z']],
  ['forearms', ['M52 166Q44 173 44 194L48 231Q54 240 60 226L66 184Q61 170 52 166Z']],
  ['glutes', ['M83 205Q96 198 108 206L108 244Q96 260 82 250 71 238 74 221Z']],
  ['hamstrings', ['M80 254Q92 249 105 257L102 304Q96 326 86 345L72 339 70 294Z']],
  ['calves', ['M71 350Q80 340 90 354L87 388 75 403 63 394Z']],
];

export const MAP_MUSCLES = Object.freeze([...new Set([...FRONT, ...BACK].map(([id]) => id))]);

const figure = (label, parts, { levels, selected, describe }) => `<figure class="ms16-map">
  <svg viewBox="12 0 196 416" role="group" aria-label="Schematische ${label} des Körpers">
    <path class="ms16-map-body" d="${BODY}"/><path class="ms16-map-body" d="${EXTRAS}"/>
    ${parts.map(([id, paths]) => `<g class="ms16-region is-${levels[id] ?? 'none'}${selected === id ? ' is-selected' : ''}" data-muscle-select="${id}" role="button" tabindex="0" aria-pressed="${selected === id}" aria-label="${describe(id)}"><title>${MUSCLES[id].name}</title>${paths.map(d => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 220 0)"/>`).join('')}</g>`).join('')}
  </svg><figcaption>${label}</figcaption></figure>`;

/** levels: muscle id -> 'none' | 'indirect' | 1..4, describe: plain text label (already escaped) */
export const renderMuscleMap = options => `<div class="ms16-maps">${figure('Vorderseite', FRONT, options)}${figure('Rückseite', BACK, options)}</div>`;
