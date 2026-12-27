/** Project Infinity — Future Lab scenario workspace. */
import { simulateScenario, compareScenarios } from '../data/future-lab.js';
import { escapeHTML as esc } from '../core/utils.js';
import { chart } from './charts.js';
import { icon } from './icons.js';
const MODELS = [
  ['study','Lern-Szenario','book','Lernstunden und Umsetzungsquote'],
  ['time','Zeitbudget','clock','Verfügbare Zeit sinnvoll aufteilen'],
  ['savings','Spar-Szenario','wallet','Einfacher Sparverlauf ohne Renditeannahmen'],
  ['training','Trainingsumfang','dumbbell','Trainingsvolumen rechnerisch variieren'],
];
function field(label,key,value,unit,min,max,step=1) {
  return `<label class="fl-field"><span>${label}</span><div class="fl-input-wrap"><input type="number" data-future-field="${key}" value="${esc(value)}" min="${min}" max="${max}" step="${step}"><small>${unit}</small></div></label>`;
}
const SERIES = { study:'Lernen', training:'Training', other:'Sonstiges', hours:'Lernstunden', balance:'Kontostand', sets:'Arbeitssätze' };
const UNITS = { study:' h', time:' h', savings:' €', training:' Sätze' };
function course(result) {
  const points = result.points || [], keys = result.model === 'time' ? ['study','training','other'] : [result.model === 'study' ? 'hours' : result.model === 'savings' ? 'balance' : 'sets'];
  if (!points.length) return '';
  return chart({ items:points.map(point => ({ text:`Woche ${point.week}`, tick:`W${point.week}`, values:keys.map(key => Number.isFinite(point[key]) ? point[key] : null) })), label:keys.length > 1 ? 'Szenarioverlauf' : SERIES[keys[0]], unit:UNITS[result.model], type:'line', series:keys.map(key => SERIES[key]), column:'Woche', empty:'Mit diesen Annahmen bleibt der Verlauf bei null.' });
}
function fieldsFor(model, values) {
  if(model==='study') return field('Geplante Lernzeit pro Woche','studyHours',values.studyHours,'Stunden',0,40,.5)+field('Umsetzungsquote','adherence',values.adherence,'% ',0,100,5);
  if(model==='time') return field('Verfügbare Zeit pro Woche','availableHours',values.availableHours,'Stunden',0,112,.5)+field('Lernen','timeStudy',values.timeStudy,'Stunden',0,112,.5)+field('Training','timeTraining',values.timeTraining,'Stunden',0,112,.5)+field('Sonstiges','timeOther',values.timeOther,'Stunden',0,112,.5);
  if(model==='savings') return field('Startbetrag','startBalance',values.startBalance,'€',0,10000000,10)+field('Monatlicher Sparbetrag','monthlySaving',values.monthlySaving,'€',0,100000,5);
  return field('Einheiten pro Woche','sessions',values.sessions,'Einheiten',0,14,1)+field('Arbeitssätze pro Einheit','sets',values.sets,'Sätze',0,30,1)+field('Wöchentliche Veränderung','progression',values.progression,'% ', -10,10,.5);
}
export function renderFutureLabOutput(result) {
  return `<section class="fl-panel fl-results"><div class="fl-panel-head"><h2>Ergebnis</h2></div>
        <div class="fl-result-number">${esc(result.headline)}</div>${result.model==='time' && result.totals?.overbooked?'<div class="fl-warning"><b>Planung überlastet das Zeitbudget.</b> Die eingeplanten Stunden überschreiten die verfügbare Zeit.</div>':''}<p class="fl-result-copy">${esc(result.description)}</p>
        <div class="fl-baseline"><small>Ausgangspunkt aus deinen Daten</small><p>${esc(result.baseline)}</p></div>
        ${course(result)}
        <div class="fl-assumptions"><h3>Annahmen</h3><ul>${result.assumptions.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>
      </section>`;
}
export function renderFutureLab(data={}, state={}) {
  const model=state.model||'study', weeks=Number(state.weeks||12), values=state.values||{};
  const result=simulateScenario(data,{...values,model,weeks,today:state.today});
  const saved=Array.isArray(data.settings?.futureLabScenarios)?data.settings.futureLabScenarios:[];
  const cards=MODELS.map(([id,label,ico,sub])=>`<button class="fl-model ${model===id?'active':''}" data-future-model="${id}" aria-pressed="${model===id}"><span class="fl-model-icon">${icon(ico)}</span><b>${label}</b><small>${sub}</small></button>`).join('');
  const savedRows=saved.length?saved.slice().reverse().map(item=>`<article class="fl-saved"><div><b>${esc(item.name)}</b><small>${esc(item.result?.title||item.model)} · ${esc(item.createdAt||'')}</small><strong>${esc(item.result?.headline||'—')}</strong><small>${esc(item.result?.assumptions?.slice(0,2).join(' · ')||'')}</small></div><button data-future-delete="${esc(item.id)}" class="module-delete" aria-label="Szenario löschen">${icon('trash')}</button></article>`).join(''):'<p class="fl-empty">Noch keine gespeicherten Szenarien. Speichere ein Szenario, um es später vergleichen zu können.</p>';
  const compare=compareScenarios(saved);
  return `<div class="fl-page">
    <header class="page-heading"><div><h1>Future Lab</h1><p>Verändere Annahmen und vergleiche, was rechnerisch daraus folgt.</p></div></header>
    <section class="mlx-note fl-disclaimer"><b>Simulation, keine Vorhersage.</b> Ergebnisse zeigen nur, was aus den eingegebenen Annahmen rechnerisch folgt. Unbekannte Einflüsse, Zufälle und reale Veränderungen sind nicht eingerechnet.</section>
    <div class="fl-model-grid">${cards}</div>
    <div class="fl-workspace">
      <section class="fl-panel fl-controls"><div class="fl-panel-head"><h2>${esc(result.title)}</h2></div>
        <div class="fl-horizon"><span>Zeithorizont</span><div>${[4,12,26,52].map(w=>`<button class="${weeks===w?'active':''}" data-future-weeks="${w}" aria-pressed="${weeks===w}">${w} Wochen</button>`).join('')}</div></div>
        <div class="fl-fields">${fieldsFor(model,values)}</div>
        <div class="fl-controls-note">Änderungen werden lokal im Browser berechnet. Es werden keine Daten an einen externen Dienst gesendet.</div>
        <div class="fl-save-row"><input type="text" data-future-name placeholder="Name für dieses Szenario" aria-label="Name für dieses Szenario" maxlength="48"><button data-future-save>${icon('plus')} Speichern</button></div>
      </section>
${renderFutureLabOutput(result)}
    </div>
    <section class="fl-panel fl-library"><div class="fl-panel-head"><h2>Gespeicherte Szenarien</h2><span class="pill">${saved.length} gespeichert</span></div>
      <div class="fl-saved-list">${savedRows}</div>
      ${compare.length?`<div class="fl-compare"><h3>Vergleich der letzten Szenarien</h3><p class="fl-compare-note">Die Ergebnisse stehen nebeneinander. Inhaltlich direkt vergleichbar sind nur Szenarien desselben Modells und Zeithorizonts.</p><div class="fl-compare-grid">${compare.map(x=>`<article><small>${esc(x.model)}</small><b>${esc(x.name)}</b><strong>${esc(x.headline)}</strong></article>`).join('')}</div></div>`:''}
    </section>
  </div>`;
}
