/**
 * Foods and food groups (moved here in Phase 17 from the page code and ai-core.js).
 *
 * The table holds typical values per 100 g, or per 100 ml for milk. Every meal
 * calculated from it is an estimate; a product label is more accurate. Fibre:
 * USDA FoodData Central (SR Legacy), oats: common label value. Fibre only
 * occurs in plant foods, so animal foods and oil have none.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
const list = value => Array.isArray(value) ? value : [];

/** n = name, a = other names, k = kcal, p = protein, c = carbohydrates, f = fat, b = fibre */
export const FOODS = Object.freeze([
  {n:'Haferflocken',a:['hafer','oats'],k:372,p:13.5,c:58.7,f:7.0,b:10},
  {n:'Skyr natur',a:['skyr'],k:63,p:11,c:4,f:0.2,b:0},
  {n:'Magerquark',a:['quark mager','magerquark'],k:67,p:12.5,c:4,f:0.2,b:0},
  {n:'Rindfleisch, mager (roh)',a:['rind','rindfleisch','steak'],k:137,p:21,c:0,f:5.5,b:0},
  {n:'Hähnchenbrust (roh)',a:['hähnchen','huhn','hühnchen','chicken'],k:110,p:23,c:0,f:1.5,b:0},
  {n:'Putenbrust (roh)',a:['pute','putenbrust'],k:110,p:24,c:0,f:1,b:0},
  {n:'Lachs (roh)',a:['lachs','salmon'],k:208,p:20,c:0,f:13,b:0},
  {n:'Ei (ganz)',a:['ei','eier'],k:143,p:12.6,c:0.7,f:9.5,b:0},
  {n:'Milch 1,5 %',a:['milch','milch 1,5'],k:47,p:3.4,c:4.8,f:1.5,b:0},
  {n:'Naturjoghurt 3,5 %',a:['joghurt','naturjoghurt'],k:61,p:3.5,c:4.7,f:3.5,b:0},
  {n:'Banane',a:['banane'],k:89,p:1.1,c:22.8,f:0.3,b:2.6},
  {n:'Apfel',a:['apfel'],k:52,p:0.3,c:13.8,f:0.2,b:2.4},
  {n:'Reis, gekocht',a:['reis gekocht','gekochter reis'],k:130,p:2.7,c:28,f:0.3,b:0.4},
  {n:'Reis, trocken',a:['reis trocken','ungekochter reis'],k:360,p:7,c:80,f:0.7,b:1.3},
  {n:'Nudeln, gekocht',a:['nudeln gekocht','pasta gekocht'],k:158,p:5.8,c:30.9,f:0.9,b:1.8},
  {n:'Nudeln, trocken',a:['nudeln trocken','pasta trocken'],k:350,p:12.5,c:71,f:1.5,b:3.2},
  {n:'Kartoffeln, gekocht',a:['kartoffel','kartoffeln'],k:77,p:2,c:17,f:0.1,b:1.8},
  {n:'Vollkornbrot',a:['vollkornbrot','brot'],k:225,p:8.5,c:39,f:3.5,b:6},
  {n:'Toastbrot',a:['toast','toastbrot'],k:265,p:9,c:49,f:3.2,b:2.9},
  {n:'Mandeln',a:['mandel','mandeln'],k:579,p:21.2,c:21.6,f:49.9,b:12.5},
  {n:'Walnüsse',a:['walnuss','walnüsse'],k:654,p:15.2,c:13.7,f:65.2,b:6.7},
  {n:'Olivenöl',a:['olivenöl','öl'],k:884,p:0,c:0,f:100,b:0},
  {n:'Avocado',a:['avocado'],k:160,p:2,c:8.5,f:14.7,b:6.7},
  {n:'Brokkoli',a:['brokkoli'],k:34,p:2.8,c:6.6,f:0.4,b:2.6},
  {n:'Tomate',a:['tomate','tomaten'],k:18,p:0.9,c:3.9,f:0.2,b:1.2},
  {n:'Karotte',a:['karotte','möhren','möhre'],k:41,p:0.9,c:9.6,f:0.2,b:2.8},
  {n:'Linsen, gekocht',a:['linsen gekocht','linsen'],k:116,p:9,c:20,f:0.4,b:7.9},
  {n:'Kidneybohnen, gekocht',a:['kidneybohnen','bohnen'],k:127,p:8.7,c:22.8,f:0.5,b:6.4},
  {n:'Erdbeeren',a:['erdbeeren','erdbeer'],k:32,p:0.7,c:7.7,f:0.3,b:2},
  {n:'Honig',a:['honig'],k:304,p:0.3,c:82.4,f:0,b:0.2}
]);

export const FOOD_GROUP_LABELS = {
  fruit: 'Obst', vegetables: 'Gemüse', grains: 'Getreide / Vollkorn',
  dairy: 'Milchprodukte / Alternativen', protein: 'Eiweißquellen',
  legumes: 'Hülsenfrüchte', nuts: 'Nüsse / Samen'
};
const FOOD_PATTERNS = {
  fruit: /apfel|banane|beere|erdbeer|himbeer|blaubeer|orange|mandarine|birne|traube|kiwi|mango|obst|pfirsich|melone/,
  vegetables: /gemuese|gemuse|salat|brokkoli|tomat|gurke|paprika|karotte|moehre|mohre|spinat|zucchini|aubergine|blumenkohl|zwi[e]?bel|kohl/,
  grains: /hafer|oat|reis|nudel|pasta|brot|toast|vollkorn|couscous|bulgur|kartoffel|getreide|muesli|musli|cornflakes/,
  dairy: /skyr|quark|joghurt|milch|kaese|kase|kefir|buttermilch|sojadrink|haferdrink/,
  protein: /(?:^|[^a-z])ei(?:$|[^a-z])|eier|huhn|haehnchen|hahnchen|pute|rind|fisch|lachs|thunfisch|tofu|tempeh|seitan|fleisch/,
  legumes: /linse|linsen|bohne|bohnen|kichererbse|erbsen|hummus/,
  nuts: /nuss|mandel|walnuss|haselnuss|cashew|erdnuss|chia|leinsamen|samen|kerne/,
};

/** Groups ticked by the user win over words found in the text. */
export function detectFoodGroups(entry) {
  const explicit = list(entry?.foodGroups || entry?.groups).filter(key => Object.hasOwn(FOOD_GROUP_LABELS, key));
  if (explicit.length) return { groups: [...new Set(explicit)], source: 'explicit' };
  const text = `${entry?.foods || ''} ${entry?.portion || ''}`.toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const found = Object.entries(FOOD_PATTERNS).filter(([,pattern]) => pattern.test(text)).map(([key]) => key);
  return { groups: found, source: found.length ? 'text-heuristic' : 'unknown' };
}

export const foodKey = value => String(value || '').toLocaleLowerCase('de-DE').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const amount = (value, max) => { const parsed = value === null || value === undefined || String(value).trim() === '' ? null : Number(String(value).replace(',', '.')); return parsed !== null && Number.isFinite(parsed) && parsed >= 0 && parsed <= max ? parsed : null; };

/**
 * Checks a food entered from a product label. Missing values stay null, they
 * are never filled with zero. Returns { food } or { error }.
 */
export function readCustomFood(input = {}) {
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name.length < 2) return { error:'Bitte einen Namen mit mindestens zwei Zeichen eintragen.' };
  const food = { name, kcal:amount(input.kcal, 900), protein:amount(input.protein, 100), carbs:amount(input.carbs, 100), fat:amount(input.fat, 100), fiber:amount(input.fiber, 100) };
  for (const key of ['kcal', 'protein', 'carbs', 'fat', 'fiber']) if (String(input[key] ?? '').trim() !== '' && food[key] === null) return { error:'Bitte Werte pro 100 g eintragen: höchstens 900 kcal und je 100 g.' };
  if (['kcal', 'protein', 'carbs', 'fat', 'fiber'].every(key => food[key] === null)) return { error:'Bitte mindestens einen Nährwert von der Packung eintragen.' };
  if ((food.protein ?? 0) + (food.carbs ?? 0) + (food.fat ?? 0) + (food.fiber ?? 0) > 105) return { error:'Eiweiß, Kohlenhydrate, Fett und Ballaststoffe ergeben zusammen mehr als 100 g. Bitte prüfen.' };
  return { food };
}

/** Own foods in the same short form as the table. */
export const customFoods = data => list(data?.customFoods).filter(row => row && typeof row.name === 'string' && row.name.trim())
  .map(row => ({ id:row.id, n:row.name, a:[], k:row.kcal ?? null, p:row.protein ?? null, c:row.carbs ?? null, f:row.fat ?? null, b:row.fiber ?? null, own:true }));

/** Own foods first, then exact names, then parts of a name. */
export function findFood(value, data) {
  const query = foodKey(value), foods = [...customFoods(data), ...FOODS];
  if (!query) return null;
  return foods.find(food => foodKey(food.n) === query || food.a.some(name => foodKey(name) === query))
    || foods.find(food => foodKey(food.n).includes(query) || food.a.some(name => foodKey(name).includes(query))) || null;
}

const VALUES = [['kcal', 'kcal'], ['protein', 'p'], ['carbs', 'c'], ['fat', 'f'], ['fiber', 'b']];
/**
 * Sums a meal. If one item lacks a value, the sum of that value is unknown
 * (null) instead of too low.
 */
export function mealTotals(items) {
  return Object.fromEntries(VALUES.map(([name, key]) => {
    const known = items.length > 0 && items.every(item => Number.isFinite(item[key]) && item[key] !== null);
    return [name, known ? Number((items.reduce((sum, item) => sum + item[key] * item.grams / 100, 0) + 1e-9).toFixed(name === 'kcal' ? 0 : 1)) : null];
  }));
}
/** Where the values of a meal come from. */
export const mealSource = items => !items.length ? 'none' : items.every(item => item.source === 'label') ? 'label' : items.some(item => item.source === 'label') ? 'mixed' : 'table';
