/** Page "Statistiken": developments, comparisons and relations from stored entries. */
import { analyzePersonalData } from '../data/intelligence.js';
import { escapeHTML as esc } from '../core/utils.js';
import { date as longDate } from '../core/format.js';
import { chart } from './charts.js';
import { icon } from './icons.js';
const fmt = (value, digits = 0) => Number(value).toLocaleString('de-DE',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const dateFmt = value => new Date(`${value}T12:00:00`).toLocaleDateString('de-DE',{day:'2-digit',month:'short',year:'numeric'});
const LENSES = [
  ['overview','Übersicht','chart'],['recovery','Erholung','moon'],['performance','Leistung','dumbbell'],
  ['learning','Lernen','book'],['connections','Zusammenhänge','link'],['quality','Datenqualität','database'],
];

function metricValue(key, value) {
  if (value === null || value === undefined) return '—';
  if (key === 'sleepAvg' || key === 'energyAvg' || key === 'focusAvg') return fmt(value,1);
  if (key === 'qttrLatest') return fmt(value,0);
  if (key === 'studyTotal' || key === 'activeMinutesTotal') return value >= 60 ? `${fmt(value/60,1)} h` : `${fmt(value)} min`;
  if (key === 'stepsTotal') return fmt(value);
  return fmt(value,0);
}
function changeText(item) {
  if (!item.comparable) return 'Noch keine ausreichende Vergleichsbasis';
  if (item.unchanged) return 'Im Vergleichszeitraum nahezu unverändert';
  const amount = item.mode === 'average' ? fmt(Math.abs(item.delta),1) : fmt(Math.abs(item.delta),0);
  const prefix = item.delta > 0 ? '+' : '−';
  const pct = item.percent === null ? '' : ` · ${prefix}${fmt(Math.abs(item.percent),0)}%`;
  return `${prefix}${amount} ${item.unit}${pct} gegenüber dem vorherigen Zeitraum`;
}
function changeClass(item) {
  if (!item.comparable || item.unchanged) return 'neutral';
  return item.delta > 0 ? 'up' : 'down';
}
function formattedPeriodValue(item, value) {
  if (value === null || value === undefined) return '—';
  const formatted = metricValue(item.key, value);
  if (item.key === 'sleepAvg') return `${formatted} h`;
  if (item.key === 'energyAvg' || item.key === 'focusAvg') return `${formatted} /5`;
  if (item.key === 'studyTotal' || item.key === 'activeMinutesTotal') return formatted;
  return `${formatted} ${item.unit}`;
}
function comparisonCard(item) {
  const current = formattedPeriodValue(item,item.current);
  const previous = formattedPeriodValue(item,item.previous);
  const symbol = !item.comparable || item.unchanged ? 'steady' : item.delta > 0 ? 'rise' : 'fall';
  return `<article class="pi4-compare-card"><div class="pi4-compare-top"><span>${esc(item.label)}</span><i class="${changeClass(item)}">${icon(symbol)}</i></div><strong>${current}</strong><p>${esc(changeText(item))}</p><small>${item.currentSamples} Messtage, davor ${item.previousSamples}</small><div class="pi4-compare-baseline"><span>Vorheriger Zeitraum</span><b>${previous}</b></div></article>`;
}

/** Averages are lines, sums are columns. Steps without an entry stay empty. */
function series(title, subtitle, buckets, key, unit, type = 'column', digits = 0) {
  const known = buckets.filter(bucket => Number.isFinite(bucket[key])).length;
  const body = known ? chart({ items:buckets.map(bucket => ({ text:bucket.range.split('–').map(longDate).join(' bis '), tick:bucket.label, value:bucket[key] })), label:title, unit:` ${unit}`, digits, type, zero:type === 'column', column:'Zeitraum', empty:'In diesem Zeitraum steht überall null.' })
    : '<div class="mlx-empty"><b>Noch keine Messreihe</b><br>Die Grafik erscheint, sobald passende Einträge mit Datum gespeichert sind.</div>';
  return `<section class="pi4-chart-card"><div class="card-head"><div><h3 class="card-title">${esc(title)}</h3><p class="card-subtitle">${esc(subtitle)}</p></div>${known ? `<span class="pill">${known} von ${buckets.length}</span>` : ''}</div>${body}</section>`;
}

function correlationCard(item) {
  const adequate = item.r !== null;
  const strength = !adequate ? item.reason === 'no-variation' ? 'Keine Variation' : 'Datenbasis zu klein' : Math.abs(item.r)<.2?'Sehr schwach':Math.abs(item.r)<.4?'Schwach':Math.abs(item.r)<.6?'Moderat':Math.abs(item.r)<.8?'Deutlich':'Stark';
  const direction = !adequate ? '—' : item.r>0?'positiv':'negativ';
  const magnitude = adequate ? `${item.r>0?'+':''}${fmt(item.r,2)}` : '—';
  return `<article class="pi4-correlation"><div class="pi4-correlation-head"><div><h3>${esc(item.label)}</h3><p>${esc(item.description)}</p></div><strong class="${adequate?'measured':'unmeasured'}">${magnitude}</strong></div><div class="pi4-correlation-foot"><span class="pi4-strength">${strength}${adequate?` · ${direction}`:''}</span><span>${item.n} gemeinsame Tage</span></div>${!adequate?'<div class="pi4-mini-note">Für einen Korrelationswert sind mindestens sieben Tage mit beiden Messgrößen erforderlich.</div>':'<div class="pi4-mini-note">Pearson-Korrelation innerhalb dieses Zeitfensters. Eine gemeinsame Bewegung ist kein Beleg für Ursache und Wirkung.</div>'}</article>`;
}
function coverageRow(domain, period) {
  return `<div class="pi4-coverage-row"><div class="pi4-coverage-label"><b>${esc(domain.label)}</b><span>${domain.count}/${period} Tage</span></div><div class="pi4-track"><i style="width:${domain.percent}%"></i></div><strong>${domain.percent}%</strong></div>`;
}
function signalCard(signal) {
  if (signal.type === 'period-change') {
    const sign = signal.direction === 'higher' ? '+' : '−';
    const value = signal.percent === null ? `${fmt(Math.abs(signal.delta),1)} ${signal.unit}` : `${fmt(Math.abs(signal.percent),0)}%`;
    return `<article class="pi4-signal"><span class="pi4-signal-icon">${icon(signal.direction==='higher'?'rise':'fall')}</span><div><b>${esc(signal.title)}</b><p>Im aktuellen Zeitraum ${signal.direction==='higher'?'höher':'niedriger'} dokumentiert (${sign}${value}). Aktuelle Stichprobe: ${signal.currentSamples} Tage, vorher: ${signal.previousSamples} Tage.</p></div></article>`;
  }
  return `<article class="pi4-signal"><span class="pi4-signal-icon">${icon('link')}</span><div><b>${esc(signal.title)}</b><p>${signal.direction==='positive'?'Positive':'Negative'} Pearson-Korrelation von ${fmt(signal.r,2)} über ${signal.n} gemeinsame Tage. Als Beobachtung behandeln, nicht als Ursache.</p></div></article>`;
}
const trendIcon = trend => icon({ rising:'rise', falling:'fall' }[trend.direction] ?? 'steady');
function trendDirection(trend, unit) {
  if (trend.direction === 'insufficient') return `Noch zu wenige Messpunkte (${trend.samples}/5).`;
  if (trend.direction === 'no-variation') return 'Keine auswertbare Veränderung im Verlauf.';
  if (trend.direction === 'stable') return `Im betrachteten Zeitraum weitgehend stabil (${trend.samples} Messpunkte).`;
  return `Leichter ${trend.direction==='rising'?'Anstieg':'Rückgang'} im Verlauf; rechnerisch ${fmt(Math.abs(trend.slopePerWeek),1)} ${unit} pro Woche. Keine Prognose.`;
}

function overview(model) {
  const get = key => model.comparisons.find(item=>item.key===key);
  const kpis = [
    ['Schlaf im Mittel',get('sleepAvg'),'h','moon'],['Training',get('workoutsTotal'),'Einheiten','dumbbell'],
    ['Lernzeit',get('studyTotal'),'min','book'],['Energie im Check-in',get('energyAvg'),'/5','sun'],
  ];
  return `<div class="pi4-kpi-grid">${kpis.map(([label,item,unit,symbol])=>`<article class="pi4-kpi"><small>${icon(symbol)}${label}</small><strong>${item.current===null?'—':metricValue(item.key,item.current)+(item.key==='sleepAvg'?' h':item.key==='energyAvg'||item.key==='focusAvg'?' /5':'')}</strong><em>${item.currentSamples} Tage mit Messwert</em><p class="${changeClass(item)}">${esc(changeText(item))}</p></article>`).join('')}</div>
  <div class="pi4-section-heading"><div><h2>Was hat sich verändert?</h2><p>Gleich lange Zeiträume: aktuell gegenüber den unmittelbar vorherigen ${model.period} Tagen.</p></div></div>
  <div class="pi4-compare-grid">${model.comparisons.filter(item=>['sleepAvg','studyTotal','workoutsTotal','setsTotal','mealsTotal','energyAvg'].includes(item.key)).map(comparisonCard).join('')}</div>
  <div class="pi4-section-heading"><div><h2>Verläufe</h2><p>Bei 90 und 365 Tagen werden Wochenabschnitte zusammengefasst. Lücken bleiben sichtbar.</p></div></div>
  <div class="pi4-chart-grid">${series('Schlafdauer','Durchschnitt pro Tag bzw. Woche.',model.buckets,'sleep','h','line',1)}${series('Lernzeit','Dokumentierte Lernminuten pro Tag bzw. Woche.',model.buckets,'study','min','column',0)}${series('Krafttraining','Protokollierte Arbeitssätze pro Tag bzw. Woche.',model.buckets,'sets','Sätze','column',0)}${series('Energie','Dein eigener Check-in (Skala 1–5).',model.buckets,'energy','von 5','line',1)}</div>
  <div class="pi4-section-heading"><div><h2>Auffälligkeiten</h2><p>Nur Änderungen mit einer Mindestdatenbasis werden hervorgehoben.</p></div></div>
  <div class="pi4-signal-list">${model.signals.length?model.signals.slice(0,6).map(signalCard).join(''):'<div class="pi4-empty"><b>Noch keine belastbaren Veränderungen erkannt.</b><span>Das ist kein negatives Ergebnis. Entweder sind die Zeiträume ähnlich oder es fehlen vergleichbare Einträge.</span></div>'}</div>`;
}
function recovery(model) {
  const sleep = model.trends.sleep, energy = model.trends.energy;
  return `<div class="pi4-focus-intro"><h2>Schlaf und Erholung</h2><p>Schlafdauer stammt aus deinen manuellen Schlafprotokollen und/oder importierten Huawei-Daten. Energie, Stress und Muskelgefühl stammen ausschließlich aus deinen eigenen Check-ins.</p></div>
  <div class="pi4-chart-grid">${series('Schlafdauer','Erfasste Schlafstunden.',model.buckets,'sleep','h','line',1)}${series('Energie','Eigene Einschätzung, Skala 1–5.',model.buckets,'energy','von 5','line',1)}${series('Stress','Eigene Einschätzung, Skala 1–5.',model.buckets,'stress','von 5','line',1)}${series('Muskelkater','Eigene Einschätzung, 1 = keiner, 5 = stark.',model.buckets,'soreness','von 5','line',1)}</div>
  <div class="pi4-trend-grid"><article><small>Schlaf</small><b>${trendIcon(sleep)}</b><p>${trendDirection(sleep,'h')}</p></article><article><small>Energie</small><b>${trendIcon(energy)}</b><p>${trendDirection(energy,'Punkte')}</p></article></div>
  <div class="pi4-section-heading"><div><h2>Schlaf im Vergleich mit Check-ins</h2></div></div><div class="pi4-correlation-grid">${model.correlations.filter(item=>['sleep-energy','sleep-focus'].includes(item.id)).map(correlationCard).join('')}</div>`;
}
function performance(model) {
  const values = ['workoutsTotal','setsTotal','activeMinutesTotal','stepsTotal','qttrLatest','matchesTotal'];
  return `<div class="pi4-focus-intro"><h2>Training und Aktivität</h2><p>Die Auswertung unterscheidet Trainingseinheiten, gespeicherte Arbeitssätze und importierte Alltagsaktivität. Ein fehlender Eintrag wird nicht als trainingsfreier Tag interpretiert.</p></div>
  <div class="pi4-chart-grid">${series('Trainingseinheiten','Pro Tag bzw. Woche.',model.buckets,'workouts','Einheiten','column',0)}${series('Arbeitssätze','Nur Sätze aus gespeicherten Übungslogs.',model.buckets,'sets','Sätze','column',0)}${series('Aktivminuten','Importierte Huawei-Werte.',model.buckets,'activeMinutes','min','column',0)}${series('Schritte','Importierte Huawei-Werte.',model.buckets,'steps','Schritte','column',0)}${series('QTTR','Verlauf aus gespeicherten Rating-Einträgen.',model.buckets,'qttr','Punkte','line',0)}${series('Tischtennis-Matches','Erfasste Matches pro Tag bzw. Woche.',model.buckets,'matches','Matches','column',0)}</div>
  <div class="pi4-compare-grid">${model.comparisons.filter(item=>values.includes(item.key)).map(comparisonCard).join('')}</div>`;
}
function learning(model) {
  return `<div class="pi4-focus-intro"><h2>Lernzeit und Fokus</h2><p>Es werden gespeicherte Lernblöcke und deine eigenen Fokus-Check-ins ausgewertet. Unterrichtszeit wird nicht automatisch ergänzt.</p></div>
  <div class="pi4-chart-grid">${series('Lernzeit','Gespeicherte Minuten pro Tag bzw. Woche.',model.buckets,'study','min','column',0)}${series('Fokus','Eigene Check-in-Skala 1–5.',model.buckets,'focus','von 5','line',1)}</div>
  <div class="pi4-trend-grid"><article><small>Lernzeit</small><b>${trendIcon(model.trends.study)}</b><p>${trendDirection(model.trends.study,'Minuten')}</p></article><article><small>Fokus</small><b>${trendIcon(model.trends.focus)}</b><p>${trendDirection(model.trends.focus,'Punkte')}</p></article></div>
  <div class="pi4-section-heading"><div><h2>Gemeinsame Tage</h2></div></div><div class="pi4-correlation-grid">${model.correlations.filter(item=>['sleep-study','study-focus'].includes(item.id)).map(correlationCard).join('')}</div>`;
}
function connections(model) {
  return `<div class="pi4-focus-intro"><h2>Wo bewegen sich Messgrößen gemeinsam?</h2><p>Jeder Vergleich verwendet ausschließlich Tage, an denen beide Werte vorhanden sind. Mindestens sieben gemeinsame Tage sind erforderlich, bevor ein Korrelationskoeffizient angezeigt wird.</p></div><div class="pi4-correlation-grid">${model.correlations.map(correlationCard).join('')}</div><div class="pi4-method-note"><b>Interpretationsregel</b><p>Ein Korrelationswert beschreibt die Stärke eines linearen gemeinsamen Musters im gewählten Zeitraum. Er zeigt nicht, dass eine Größe die andere verursacht. Tageszuordnung, unvollständige Einträge, Ausreißer und kleine Stichproben können das Ergebnis beeinflussen.</p></div>`;
}
function quality(model) {
  const invalid = model.dataQuality.invalidDateCount;
  const metrics = model.comparisons.map(item=>`<div class="pi4-quality-metric"><div><b>${esc(item.label)}</b><span>${item.currentSamples} Messtage im Zeitraum</span></div><strong>${item.current===null?'—':metricValue(item.key,item.current)}</strong></div>`).join('');
  return `<div class="pi4-focus-intro"><h2>Wie belastbar ist die Analysebasis?</h2><p>Diese Seite zeigt Datenabdeckung und Stichprobengrößen offen an. Ein leerer Tag bedeutet nur, dass für den jeweiligen Bereich kein passender Datensatz gespeichert wurde.</p></div>
  <div class="pi4-quality-overview"><article><small>Abgedeckte Tage</small><strong>${model.observedDays}/${model.period}</strong><span>${model.dataQuality.coveragePercent}% mit mindestens einem auswertbaren Wert</span></article><article><small>Datensätze</small><strong>${model.totalEvents}</strong><span>gültig datierte Einträge in den berücksichtigten Bereichen</span></article><article><small>Ungültige Daten</small><strong>${invalid}</strong><span>Einträge ohne gültiges Datum</span></article></div>
  <div class="pi4-section-heading"><div><h2>Woher kommen die Daten?</h2></div></div><div class="pi4-coverage-list">${model.coverage.map(domain=>coverageRow(domain,model.period)).join('')}</div>
  <div class="pi4-section-heading"><div><h2>Messwerte im aktuellen Zeitraum</h2></div></div><div class="pi4-quality-metrics">${metrics}</div>
  <div class="pi4-method-note"><b>Methodik und Grenzen</b><ul>${model.dataQuality.notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul><p>Die Analyse läuft lokal im Browser. Es wird keine externe KI-API aufgerufen und es werden keine Daten übertragen.</p></div>`;
}

export function renderPersonalIntelligence(data, options = {}) {
  const model = analyzePersonalData(data, options);
  const lens = LENSES.some(([id])=>id===options.lens) ? options.lens : 'overview';
  const panels = { overview:overview(model), recovery:recovery(model), performance:performance(model), learning:learning(model), connections:connections(model), quality:quality(model) };
  return `<div class="pi4-page">
    <header class="page-heading"><div><h1>Statistiken</h1><p>Entwicklungen, Vergleiche und mögliche Zusammenhänge aus deinen gespeicherten Einträgen. Was fehlt, bleibt leer.</p></div></header>
    <div class="mlx-toolbar"><nav class="pi4-lenses mlx-switch" aria-label="Bereich der Statistik">${LENSES.map(([id,label,symbol])=>`<button type="button" data-intel-lens="${id}" class="${lens===id?'active':''}" aria-pressed="${lens===id}">${icon(symbol)}<span>${label}</span></button>`).join('')}</nav><div class="pi4-periods" role="group" aria-label="Zeitraum">${[7,28,90,365].map(value=>`<button class="${model.period===value?'active':''}" type="button" data-l8-period="${value}" aria-pressed="${model.period===value}">${value===365?'1 Jahr':`${value} Tage`}</button>`).join('')}</div></div>
    <p class="mlx-hint pi4-window">${dateFmt(model.start)} bis ${dateFmt(model.end)}, verglichen mit den ${model.period} Tagen davor · ${model.observedDays} dokumentierte Tage · ${model.totalEvents} Einträge</p>
    ${panels[lens]}
    <footer class="mlx-note"><p>Alle Berechnungen basieren auf deinen gespeicherten Einträgen. Fehlende Werte bleiben leer. Ergebnisse sind deskriptive Hinweise und keine Diagnose, Prognose oder Kausalitätsaussage.</p></footer>
  </div>`;
}
