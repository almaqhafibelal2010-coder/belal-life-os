/**
 * Module bootstrap. Shared services are loaded first; the legacy UI layer is
 * then started as a classic script to preserve its existing redeclaration behavior.
 */
import * as core from './core/utils.js';
import * as store from './data/store.js';
import * as icons from './ui/icons.js';
import * as charts from './ui/charts.js';
import * as shell from './ui/shell.js';
import * as dashboard from './ui/dashboard.js';
import * as twin from './data/digital-twin.js';
import { analyzePersonalData } from './data/intelligence.js';
import { renderPersonalIntelligence } from './ui/intelligence-studio.js';
import { simulateScenario } from './data/future-lab.js';
import { renderFutureLab, renderFutureLabOutput } from './ui/future-lab.js';
import * as sync from './data/sync.js';
import { buildCommandCenter } from './data/command-center.js';
import * as aiCore from './data/ai-core.js';
import * as personalMemory from './data/personal-memory.js';
import * as reasoningEngine from './data/reasoning-engine.js';
import * as evidenceAI from './data/evidence-ai.js';
import * as exerciseCatalog from './data/exercise-catalog.js';
import * as muscleIntelligence from './data/muscle-intelligence.js';
import { createMuscleStudio } from './ui/muscle-studio.js';
import * as foodCatalog from './data/food-catalog.js';
import * as hydrationIntelligence from './data/hydration-intelligence.js';
import * as routineIntelligence from './data/routine-intelligence.js';
import * as recoveryIntelligence from './data/recovery-intelligence.js';
import { createHealthStudio, renderCheckin } from './ui/health-studio.js';
import { createStudio } from './ui/studio.js';

window.BelalLifeOSModules = { core, store, icons, charts, shell, dashboard, twin,
  intelligence: { analyzePersonalData, renderPersonalIntelligence },
  futureLab: { simulateScenario, renderFutureLab, renderFutureLabOutput },
  sync,
  commandCenter: { buildCommandCenter }, aiCore, personalMemory, reasoningEngine, evidenceAI,
  exerciseCatalog, muscleIntelligence, createMuscleStudio,
  foodCatalog, hydrationIntelligence, routineIntelligence, recoveryIntelligence, createHealthStudio, renderCheckin, createStudio
};

const legacyScript = document.createElement('script');
legacyScript.src = new URL('./legacy-app.js', import.meta.url).href;
legacyScript.async = false;
legacyScript.dataset.lifeOsLegacy = 'true';
legacyScript.onload = () => { shell.mountShell(); charts.mountCharts(); };
legacyScript.onerror = () => {
  const root = document.getElementById('appContent');
  if (root) root.textContent = 'Life OS konnte nicht geladen werden. Bitte Seite neu laden.';
  console.error('Belal Life OS: legacy feature bundle failed to load.');
};
document.body.appendChild(legacyScript);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js')
    .catch(error => console.warn('Service Worker registration failed:', error));
}
