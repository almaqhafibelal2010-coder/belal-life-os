import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFile(resolve(root, path), 'utf8');
const html = await read('index.html');
const manifest = JSON.parse(await read('manifest.webmanifest'));
const sw = await read('sw.js');
const main = await read('src/main.js');

// Manifest and installability metadata.
assert.equal(manifest.name, 'Belal Life OS — Project Infinity');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.equal(manifest.display, 'standalone');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
for (const icon of manifest.icons) {
  assert.match(icon.src, /^\.\//);
  await access(resolve(root, icon.src), constants.R_OK);
}

// All local stylesheets, scripts, manifest and icons referenced by the HTML exist.
const localRefs = [...html.matchAll(/(?:src|href)=["'](\.[^"']+)["']/g)].map(match => match[1]);
for (const ref of localRefs) {
  const clean = ref.split(/[?#]/, 1)[0];
  await access(resolve(root, clean), constants.R_OK);
}
assert.ok(html.includes('name="viewport"'));
assert.ok(html.includes('rel="manifest"'));
assert.ok(html.includes('type="module"'));

// Every precache entry must resolve to a file; prevent offline install from failing
// because of a stale/misspelled path.
const cacheBlock = sw.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
assert.ok(cacheBlock, 'Service worker CORE_ASSETS list must exist.');
const cached = [...cacheBlock[1].matchAll(/["'](\.[^"']+)["']/g)].map(match => match[1]);
assert.ok(cached.includes('./index.html'));
assert.ok(cached.includes('./src/data/sync.js'));
assert.ok(cached.includes('./src/ui/future-lab.js'));
assert.ok(cached.includes('./src/data/command-center.js'));
// Phase 18: one design system in six files, loaded in this order and available offline.
const STYLES = ['tokens', 'modules', 'components', 'shell', 'dashboard', 'studio'], styles = {};
for (const name of STYLES) styles[name] = await read(`assets/css/${name}.css`);
assert.deepEqual([...html.matchAll(/assets\/css\/([\w-]+)\.css/g)].map(match => match[1]), STYLES, 'The style files build on each other, so their order matters.');
for (const name of STYLES) assert.ok(cached.includes(`./assets/css/${name}.css`), `${name}.css must be cached offline.`);
assert.ok(cached.includes('./src/data/ai-core.js'), 'Phase 10 AI core must be cached offline.');
assert.match(styles.tokens, /MIDNIGHT LUXURY/);
assert.match(styles.tokens, /prefers-reduced-motion/);
assert.match(styles.tokens, /:focus-visible \{ outline: 2px/, 'The keyboard focus must be visible everywhere.');
for (const [name, color] of Object.entries({ bg:'#090D14', navy:'#101927', surface:'#171F2B', raised:'#1D2938', gold:'#C6A66B', 'text-2':'#B5BECA', text:'#F1F0EC' })) assert.ok(styles.tokens.includes(`--${name}: ${color};`), `The colour ${name} belongs to the design.`);
for (const name of ['modules', 'components', 'shell', 'dashboard', 'studio']) {
  assert.match(styles[name], /@media \(max-width: ?\d+px\)/, `${name}.css needs a layout for phones.`);
  assert.ok(!/#[0-9a-f]{6}\b/i.test(styles[name]), `${name}.css must use the colours from tokens.css.`);
}
const defined = new Set([...Object.values(styles).join('').matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1])), inline = ['--axis', '--share', '--lifeos-bg', '--evt', '--lane', '--lanes'];
for (const name of STYLES) for (const [, used] of styles[name].matchAll(/var\((--[\w-]+)/g)) assert.ok(defined.has(used) || inline.includes(used) || styles[name].includes(`var(${used},`), `${name}.css uses ${used}, which does not exist.`);
for (const asset of cached) await access(resolve(root, asset), constants.R_OK);
assert.match(sw, /belal-life-os-infinity-v\d+/);
assert.match(sw, /request\.method !== 'GET'/);

// Bootstrap and privacy boundary checks.
assert.ok(main.includes("navigator.serviceWorker.register('./sw.js')"));
assert.ok(main.includes("location.protocol !== 'file:'"));
const migration = await read('supabase/migrations/0001_lifeos_private_data.sql');
assert.match(migration, /ENABLE ROW LEVEL SECURITY/i);
assert.match(migration, /auth\.uid\(\)/i);
assert.match(migration, /service_role/i);
assert.ok(!(await read('src/data/sync.js')).includes('fetch('), 'Sync foundation must not silently transmit data.');

// Ensure documentation does not falsely describe provider connections as active.
const report = await read('PHASE-6-REPORT.md');
assert.match(report, /No cloud sync request is sent/i);
assert.match(report, /No Supabase project has been created or connected/i);

assert.ok(main.includes("from './data/command-center.js'"));
assert.ok(main.includes("from './data/ai-core.js'"));
console.log(`Project Infinity Phase 9 quality audit passed (${localRefs.length} HTML references, ${cached.length} offline assets).`);


const aiCore = await read('src/data/ai-core.js');
assert.ok(aiCore.includes("endpoint === '/api/ai'"), 'AI gateway must be same-origin only.');
assert.ok(aiCore.includes("consent !== true"), 'Cloud AI must require explicit consent.');
assert.ok(!aiCore.includes('sk-'), 'No model API key may be embedded in frontend source.');
assert.ok(aiCore.includes("proposal.type !== 'create_task'"), 'AI actions must be allowlisted.');
assert.ok(aiCore.includes('proposal.requiresConfirmation !== true'), 'AI mutations must require confirmation.');
console.log('Project Infinity Phase 11 security audit passed.');


// Phase 12 — OpenAI gateway must keep credentials server-side and fail closed.
const apiRoute = await read('api/ai.js');
const apiClient = await read('src/data/ai-core.js');
const envExample = await read('.env.example');
assert.ok(apiRoute.includes('https://api.openai.com/v1/responses'));
assert.ok(apiRoute.includes("env.LIFEOS_GATEWAY_ENABLED !== 'true'"));
assert.ok(apiRoute.includes('LIFEOS_ALLOWED_USER_ID'));
assert.ok(apiRoute.includes('SUPABASE_URL'));
assert.ok(apiRoute.includes('MAX_CONTEXT_CHARS'));
assert.ok(apiRoute.includes('store: false'));
assert.ok(!apiClient.includes('OPENAI_API_KEY'));
assert.ok(!envExample.includes('sk-'));
assert.ok(apiClient.includes('Authorization'));
assert.ok(apiClient.includes('getAccessToken'));
console.log('Project Infinity Phase 12 security audit passed.');


// Phase 15 — evidence layer: complete delivery, scoped context, no raw records.
const evidenceModule = await read('src/data/evidence-ai.js');
const evidenceGuard = await read('api/_evidence-guard.js');
const legacyApp = await read('src/legacy-app.js');
for (const asset of ['./src/data/evidence-ai.js','./src/data/reasoning-engine.js','./src/data/personal-memory.js']) assert.ok(cached.includes(asset), `${asset} must be cached offline.`);
assert.match(sw, /pathname\.startsWith\('\/api\/'\)/, 'API responses must not enter the offline cache.');
assert.ok(main.includes("from './data/evidence-ai.js'"));
for (const forbidden of ['fetch(','localStorage','document.','data.journal','data.profile','.opponent','row.notes','row.foods','row.title']) assert.ok(!evidenceModule.includes(forbidden), `Evidence module must not use ${forbidden}`);
assert.ok(!legacyApp.includes('requestCloudAI(message, context'), 'The unscoped Phase 12 context must not be transmitted.');
const studioUi = await read('src/ui/studio.js');
assert.match(studioUi, /box\.checked = false/, 'Consent must be cleared after every request.');
assert.ok(apiRoute.includes('readEvidenceContext(context, message)') && apiRoute.includes('validateAnswer(raw, pack)'));
assert.ok(evidenceGuard.includes('rebuildEvidencePack('));
for (const source of [apiRoute, evidenceGuard]) assert.ok(!/console\.(?:log|error|warn|info)/.test(source), 'Gateway must not log private content.');
// Every module in src is reachable offline, so later phases cannot forget one.
const { readdir } = await import('node:fs/promises');
for (const folder of ['src','src/core','src/data','src/ui','assets/css']) {
  for (const file of await readdir(resolve(root, folder))) if (/\.(?:js|css)$/.test(file)) assert.ok(cached.includes(`./${folder}/${file}`), `${folder}/${file} is missing in the offline cache.`);
}
console.log('Project Infinity Phase 15 evidence audit passed.');

// Phase 16 — one exercise catalogue, 3D on demand only, everything offline.
assert.match(sw, /belal-life-os-infinity-v18-2/);
assert.ok(cached.includes('./assets/models/body.bin'), 'The body model must be cached offline.');
for (const [name, source] of [['main.js', main], ['muscle-studio.js', await read('src/ui/muscle-studio.js')]]) assert.ok(!/^import .*body-3d/m.test(source), `${name} must not load the 3D viewer at start.`);
for (const file of ['src/legacy-app.js','src/data/ai-core.js','src/data/evidence-ai.js']) assert.ok(!/\/[^\/\n]*(?:bankdr|liegest|klimmz)[^\/\n]*\/i?\.test\(/i.test(await read(file)), `${file} must use the exercise catalogue instead of own name rules.`);
for (const file of ['src/data/exercise-catalog.js','src/data/muscle-intelligence.js']) { const source = await read(file); for (const forbidden of ['fetch(','localStorage','document.','row.notes']) assert.ok(!source.includes(forbidden), `${file} must not use ${forbidden}`); }
assert.match(html, /PROJECT INFINITY · 18\.0/);
assert.ok(!/app-footer/.test(legacyApp), 'The version in the footer is only set in index.html.');
console.log('Project Infinity Phase 16 muscle audit passed.');

// Phase 17 — pure health modules, one food table, honest presets, no private names in the evidence.
const healthFiles = ['health-core','health-texts','health-review','training-intelligence','sleep-intelligence','food-catalog','nutrition-intelligence','hydration-intelligence','routine-intelligence','recovery-intelligence'];
for (const name of healthFiles) { const source = await read(`src/data/${name}.js`); for (const forbidden of ['fetch(','localStorage','document.','window.','Math.random',"from './ai-core.js'"]) assert.ok(!source.includes(forbidden), `${name}.js must not use ${forbidden}`); }
assert.ok(!/const foodDB|function findFood|function nutritionTotals/.test(legacyApp), 'Foods belong in food-catalog.js only.');
assert.ok(!/recovery\|\|'normal'/.test(legacyApp), 'A feeling that was not chosen must not be stored or shown as normal.');
assert.ok(!/wellbeing=\{energy:Number/.test(legacyApp), 'Check-ins must not be stored with presets.');
assert.match(legacyApp, /max="\$\{Math\.max\(4000/, 'The orientation value for drinks must stay limited.');
const healthUi = await read('src/ui/health-studio.js'), healthTexts = await read('src/data/health-texts.js');
for (const source of [healthUi, healthTexts, await read('src/data/routine-intelligence.js')]) assert.ok(!/\d+\s*(?:mg|µg|IE)\b/.test(source), 'No dosage may appear in the app texts.');
assert.ok(!/HAB-0\d'[^\n]*dimension:'name'/.test(evidenceModule), 'Names of routines are private.');
assert.match(styles.modules + styles.components, /min-height: ?4\dpx/, 'Controls need a comfortable size.');
console.log('Project Infinity Phase 17 health audit passed.');

// Phase 18 — the studio calculates without page, storage or network access and never writes on its own.
for (const name of ['studio', 'studio-series', 'studio-history']) { const source = await read(`src/data/${name}.js`); for (const forbidden of ['fetch(', 'localStorage', 'document.', 'window.', 'Math.random', 'data.journal', 'data.profile', 'row.notes', 'row.foods']) assert.ok(!source.includes(forbidden), `${name}.js must not use ${forbidden}`); }
for (const forbidden of ['fetch(', 'localStorage', 'sk-']) assert.ok(!studioUi.includes(forbidden), `studio.js must not use ${forbidden}`);
assert.match(legacyApp, /applyConfirmedAIAction\(data,\{type:'create_task',title,date:todayISO\(\),requiresConfirmation:true\}\)/, 'New tasks go through the confirmed action only.');
assert.ok(!/\d+\s*(?:mg|µg|IE)\b/.test(studioUi + await read('src/data/studio.js')), 'No dosage may appear in the app texts.');
assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(Object.values(styles).join('') + html), 'Styles and fonts must not be loaded from other servers.');
console.log('Project Infinity Phase 18 studio and design audit passed.');

// App icon: every referenced file exists, PNG files have the declared size, and the page uses PNG for the logo.
{
  const { readFileSync } = await import('node:fs');
  const file = path => readFileSync(new URL(`../${path.replace('./', '')}`, import.meta.url));
  const size = path => { const data = file(path); assert.equal(data.toString('latin1', 1, 4), 'PNG', path); return `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`; };
  const page = file('index.html').toString(), worker = file('sw.js').toString(), icons = JSON.parse(file('manifest.webmanifest')).icons;
  for (const icon of icons) { assert.equal(size(icon.src), icon.sizes, icon.src); assert.ok(worker.includes(`'${icon.src}'`), `${icon.src} offline`); }
  assert.ok(icons.some(icon => icon.purpose === 'maskable'));
  const used = [...page.matchAll(/(?:src|href)="(\.\/assets\/icon\/[^"]+)"/g)].map(match => match[1]);
  assert.ok(used.length >= 5);
  for (const path of used) { assert.ok(file(path).length > 500, path); assert.ok(worker.includes(`'${path}'`), `${path} offline`); }
  assert.equal([...page.matchAll(/class="brand-mark" src="[^"]+\.png"/g)].length, 2);
}
