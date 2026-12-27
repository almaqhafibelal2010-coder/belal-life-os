/**
 * App frame: navigation, page titles and page transitions.
 *
 * The page renderers live in legacy-app.js and know nothing about this file.
 * It watches #appContent and keeps the frame in step with the shown page.
 */
import { icon } from './icons.js';

/** Every page once: name, icon and a short description. Used by the sidebar, the title and "Mehr". */
export const PAGES = Object.freeze({
  today:['Heute', 'home', 'Dein Tag auf einen Blick'],
  ai:['INFINITY AI', 'spark', 'Fragen stellen und Analysen starten'],
  planner:['Kalender', 'calendar', 'Termine und Stundenplan'],
  health:['Health & Performance', 'pulse', 'Alle Gesundheitsbereiche zusammen'],
  training:['Trainingsplan', 'dumbbell', 'Übungen, Sätze und Pausen planen'],
  fitness:['Fitness', 'activity', 'Einheiten eintragen und Verlauf'],
  athlete:['Muskeln', 'body', '3D-Körper und Trainingsumfang'],
  nutrition:['Ernährung', 'meal', 'Mahlzeiten und Vielfalt'],
  sleep:['Schlaf', 'moon', 'Nächte eintragen und vergleichen'],
  body:['Gewicht', 'scale', 'Messwerte und Verlauf'],
  tennis:['Tischtennis', 'racket', 'QTTR, Matches und Turniere'],
  academics:['Schule', 'book', 'Fächer, Prüfungen und Lernzeit'],
  habits:['Routinen', 'repeat', 'Gewohnheiten und Check-ins'],
  vision:['Ziele', 'flag', 'Ziele und Studienideen'],
  journal:['Journal', 'notebook', 'Notizen und Gedanken'],
  finance:['Finanzen', 'wallet', 'Einnahmen und Ausgaben'],
  reminders:['Erinnerungen', 'bell', 'Termine mit Vorwarnzeit'],
  insights:['Statistiken', 'trend', 'Verläufe und Zusammenhänge'],
  review:['Wochenreview', 'review', 'Die Woche in Ruhe auswerten'],
  reports:['Berichte', 'file', 'Wochen, Monate und Jahre'],
  'digital-twin':['Digital Twin', 'layers', 'Alle Einträge auf einer Zeitachse'],
  'future-lab':['Future Lab', 'flask', 'Szenarien durchrechnen'],
  integrations:['Daten & Verbindungen', 'database', 'Backup, Import und Status'],
  appearance:['Darstellung', 'image', 'Hintergrund wählen'],
  settings:['Einstellungen', 'settings', 'Profil, Tageswerte und Dashboard'],
  more:['Alle Bereiche', 'more', 'Das ganze Life OS'],
});
export const PAGE_GROUPS = Object.freeze([
  ['Körper', ['health', 'training', 'fitness', 'athlete', 'nutrition', 'sleep', 'body', 'tennis']],
  ['Alltag', ['planner', 'academics', 'habits', 'vision', 'journal', 'finance', 'reminders']],
  ['Auswertung', ['ai', 'insights', 'review', 'reports', 'digital-twin', 'future-lab']],
  ['System', ['integrations', 'appearance', 'settings']],
]);
/** Pages that belong to an entry of the bottom bar. Everything else belongs to "Mehr". */
const MOBILE_PARENT = Object.freeze({ training:'health', fitness:'health', athlete:'health', nutrition:'health', sleep:'health', body:'health', habits:'health' });

const link = page => { const [name, symbol] = PAGES[page]; return `<button type="button" class="nav-item" data-page="${page}" title="${name}"><span class="nav-ico">${icon(symbol)}</span><span class="nav-name">${name}</span></button>`; };

/** Groups can be folded; the choice only lives until the next start. */
export function renderSidebar() {
  const groups = PAGE_GROUPS.filter(([name]) => name !== 'System').map(([name, pages]) => `<div class="nav-group"><button type="button" class="nav-group-title" aria-expanded="true" data-nav-group>${name}${icon('chevron')}</button><div class="nav-group-items">${pages.filter(page => !['ai', 'planner'].includes(page)).map(link).join('')}</div></div>`).join('');
  return `<div class="nav-group nav-group-main">${['today', 'ai', 'planner'].map(link).join('')}</div>${groups}`;
}
/** The page "Mehr": a calm directory instead of a wall of cards. */
export function renderWorkspace() {
  return `<div class="mlx-page"><header class="page-heading"><div><h1>Alle Bereiche</h1><p>Alles, was dein Life OS kann, nach Themen sortiert.</p></div></header>
    <div class="mlx-directory">${PAGE_GROUPS.map(([name, pages]) => `<section><h2>${name}</h2><div class="mlx-directory-list">${pages.map(page => { const [title, symbol, text] = PAGES[page]; return `<button type="button" data-page="${page}"><span class="mlx-symbol">${icon(symbol)}</span><span><b>${title}</b><small>${text}</small></span>${icon('chevron', 'mlx-go')}</button>`; }).join('')}</div></section>`).join('')}</div></div>`;
}

export function mountShell(root = document) {
  const content = root.getElementById('appContent'), side = root.getElementById('sideNav');
  if (!content) return;
  if (side) {
    side.innerHTML = renderSidebar();
    side.addEventListener('click', event => {
      const button = event.target.closest('[data-nav-group]');
      if (button) button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
    });
  }
  let shown = '';
  const sync = () => {
    const page = content.dataset.view;
    if (!page || !PAGES[page]) return;
    const parent = PAGES[page] && root.querySelector(`#mobileNav [data-page="${page}"]`) ? page : MOBILE_PARENT[page] ?? 'more';
    for (const item of root.querySelectorAll('.nav-item[data-page],.mobile-nav-item[data-page]')) {
      const active = item.classList.contains('mobile-nav-item') ? item.dataset.page === parent : item.dataset.page === page;
      item.classList.toggle('active', active);
      if (active) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
    }
    const title = root.getElementById('crumbTitle');
    if (title && title.textContent !== PAGES[page][0]) title.textContent = PAGES[page][0];
    if (page === shown) return;
    // Only a new page fades in. Saving something on the same page must not flicker.
    if (shown) { content.classList.remove('is-entering'); void content.offsetWidth; }
    content.classList.add('is-entering');
    shown = page;
    root.title = `${PAGES[page][0]} · Belal Life OS`;
    const active = side?.querySelector('.nav-item.active');
    active?.closest('.nav-group')?.querySelector('[data-nav-group]')?.setAttribute('aria-expanded', 'true');
    active?.scrollIntoView?.({ block:'nearest' });
  };
  new MutationObserver(sync).observe(content, { childList:true, attributes:true, attributeFilter:['data-view'] });
  content.addEventListener('animationend', event => { if (event.target === content) content.classList.remove('is-entering'); });
  sync();
}
