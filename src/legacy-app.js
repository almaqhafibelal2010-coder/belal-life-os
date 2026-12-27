'use strict';

// The legacy feature layer stays a classic script during the first migration
// because the original file intentionally re-declares renderer functions.
const { DAY_MS, todayISO, toISO, fromISO, addDays, mondayOf, fmtDate, shortDate,
  escapeHTML, uid, clamp } = window.BelalLifeOSModules.core;
const { STORE_KEY, makeDefaultData, loadData } = window.BelalLifeOSModules.store;
const { ICONS, icon, glyphIcon } = window.BelalLifeOSModules.icons;
const { chart, ranking } = window.BelalLifeOSModules.charts;

let data=loadData();if(!data.tableTennis)data.tableTennis=makeDefaultData().tableTennis;let activePage='today';let plannerDate=todayISO();let plannerView='day';let selectedMuscle='latissimus';let anatomyView='back';let muscleFocus='Rücken & Trizeps';let muscleHighlights=['latissimus','trapezius','tricepsLong','tricepsLateral','tricepsMedial'];let workoutFormMode='';
function saveData(message=''){try{localStorage.setItem(STORE_KEY,JSON.stringify(data));document.querySelector('.local-badge')?.classList.add('saved-pulse');setTimeout(()=>document.querySelector('.local-badge')?.classList.remove('saved-pulse'),500);if(message)toast(message);}catch(err){console.error(err);toast('Speichern fehlgeschlagen – bitte Daten exportieren.','error');}}
function toast(message,type=''){const region=document.getElementById('toastRegion');const node=document.createElement('div');node.className=`toast ${type}`;node.textContent=message;region.append(node);setTimeout(()=>node.remove(),2800);}
function todayRecord(date=todayISO()){if(!data.daily[date])data.daily[date]={focus:''};return data.daily[date];}
function waterAmount(date=todayISO()){return Number(data.waterByDate[date]||0);}
function readingAmount(date=todayISO()){return Number(data.readingByDate[date]||0);}
function taskItems(date=todayISO()){return data.tasks.filter(t=>t.date===date);}
function habitDone(date,id){return (data.habitChecks[date]||[]).includes(id);}
function habitStreak(id){let n=0,d=todayISO();if(!habitDone(d,id))d=toISO(addDays(d,-1));for(let i=0;i<365;i++){if(habitDone(d,id))n++;else break;d=toISO(addDays(d,-1));}return n;}
function dayEvents(date){
  const d=fromISO(date);const dow=d.getDay();const events=[];
  data.recurring.filter(e=>e.day===dow).forEach(base=>{const key=`${date}|${base.id}`;const override=data.overrides[key];if(override?.deleted)return;events.push({...base,...(override||{}),date,occurrenceKey:key,recurringId:base.id,isCustom:false});});
  data.customEvents.filter(e=>e.date===date).forEach(e=>events.push({...e,isCustom:true}));
  return events.sort((a,b)=>{if(a.start&&b.start)return a.start.localeCompare(b.start);if(a.start)return -1;if(b.start)return 1;return 0;});
}
function eventTime(e){return e.start&&e.end?`${e.start}–${e.end}`:e.start?e.start:(e.place||'Zeit nicht festgelegt');}
function dateWeekEvents(date){return dayEvents(date);}
function weekDates(date){const start=mondayOf(date);return Array.from({length:7},(_,i)=>toISO(addDays(start,i)));}
function isEventDone(e){return !!data.eventChecks[e.occurrenceKey||e.id];}
function setEventDone(e,done){const key=e.occurrenceKey||e.id;if(done)data.eventChecks[key]=true;else delete data.eventChecks[key];saveData();renderPage();}
function dailyProgress(date=todayISO()){
  const tasks=taskItems(date);const checked=tasks.filter(t=>t.done).length;return {total:tasks.length,checked,pct:tasks.length?Math.round(checked/tasks.length*100):0};
}
function pageHeading(topic,title,description,actions=''){return `<div class="page-heading"><div><h1>${title}</h1>${description?`<p>${description}</p>`:''}</div>${actions?`<div class="heading-actions">${actions}</div>`:''}</div>`;}
function navIconMarkup(){document.querySelectorAll('[data-icon]').forEach(el=>{const name=el.dataset.icon;el.innerHTML=icon(name);});}
function setPage(page){activePage=page;renderPage();window.scrollTo(0,0);}
function renderPage(){
  const root=document.getElementById('appContent');
  const renderers={today:renderToday,planner:renderPlanner,habits:renderHabits,fitness:renderFitness,academics:renderAcademics,vision:renderVision,journal:renderJournal,review:renderReview,settings:renderSettings,more:renderMore};
  root.innerHTML=(renderers[activePage]||renderToday)();navIconMarkup();
  if(activePage==='fitness')updateAnatomySelection();
}
// The start page lives in src/ui/dashboard.js.
function renderToday(){const today=todayISO(),events=dayEvents(today).map(e=>({...e,key:e.occurrenceKey||e.id,done:isEventDone(e)}));return window.BelalLifeOSModules.dashboard.renderDashboard(data,{today,name:data.settings?.displayName||data.profile?.name||'Belal',focus:todayRecord(today).focus||'',events,areas:l8DashboardAreas()});}
let l8DashboardAreas=()=>'';
function renderPlanner(){
  const dates=weekDates(plannerDate),monthStart=fromISO(plannerDate),monthLabel=monthStart.toLocaleDateString('de-DE',{month:'long',year:'numeric'}),weekLabel=`${shortDate(dates[0])} – ${shortDate(dates[6])}`;
  const label=plannerView==='month'?monthLabel:plannerView==='day'?fmtDate(plannerDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'}):weekLabel;
  const actions=`<button class="btn" data-action="planner-today">Heute</button><button class="btn primary" data-action="add-event">${icon('plus')} Termin</button>`;
  let body='';
  if(plannerView==='week'){
    const head=dates.map((dt,i)=>`<span>${['Mo','Di','Mi','Do','Fr','Sa','So'][i]}</span>`).join('');
    const cells=dates.map(dt=>{const ev=dayEvents(dt);return `<div class="week-day-cell ${dt===todayISO()?'is-today':''}" data-day="${['So','Mo','Di','Mi','Do','Fr','Sa'][fromISO(dt).getDay()]}">${ev.map(e=>`<button class="event-chip ${e.kind==='flex'?'flex-event':''} ${e.category==='Arbeit'?'work-event':''}" data-action="edit-event" data-key="${escapeHTML(e.occurrenceKey||e.id)}" data-custom="${e.isCustom?'1':'0'}" style="--event-color:${e.color==='terra'?'var(--evt-work)':e.color==='lav'?'var(--evt-teach)':e.color==='petrol'?'var(--evt-sport)':'var(--evt-rest)'}">${escapeHTML(e.title)}<small>${escapeHTML(eventTime(e))}</small></button>`).join('')}</div>`;}).join('');
    body=`<div class="week-strip">${dates.map((dt,i)=>`<button class="day-chip ${dt===todayISO()?'today':''}" data-action="select-date" data-date="${dt}"><small>${['Mo','Di','Mi','Do','Fr','Sa','So'][i]}</small><strong>${fromISO(dt).getDate()}</strong><span class="day-dot"></span></button>`).join('')}</div><div class="week-layout"><section class="card week-board"><div class="week-column-head">${head}</div><div class="week-events">${cells}</div></section><aside class="week-aside"><section class="card side-info-card"><h3>Diese Woche</h3><div class="upcoming-mini">${weekSummaryEvents(dates)}</div></section><section class="card side-info-card"><h3>Dein Wochenrhythmus</h3><div class="micro">Deine wiederkehrenden Verpflichtungen bleiben an ihrem Wochentag. Gym-Einheiten ohne festgelegte Zeit erscheinen als flexible Termine. Einzelne Tage kannst du separat anpassen.</div></section></aside></div>`;
  } else if(plannerView==='day'){
    const ev=dayEvents(plannerDate);body=`<section class="card"><div class="card-head"><div class="card-title">Tagesübersicht</div><span class="pill neutral">${ev.length} Termine</span></div>${ev.length?`<div class="day-agenda">${ev.map(e=>`<div class="agenda-item"><div class="agenda-time">${escapeHTML(eventTime(e))}</div><div><div class="agenda-title">${escapeHTML(e.title)}</div><div class="agenda-meta">${escapeHTML(e.category)}${e.place?` · ${escapeHTML(e.place)}`:''}</div></div><div class="agenda-actions"><button class="btn small" data-action="toggle-event" data-key="${escapeHTML(e.occurrenceKey||e.id)}">${isEventDone(e)?'Erledigt':'Abhaken'}</button><button class="btn small" data-action="edit-event" data-key="${escapeHTML(e.occurrenceKey||e.id)}" data-custom="${e.isCustom?'1':'0'}">Bearbeiten</button></div></div>`).join('')}</div>`:`<div class="empty-state"><strong>Keine Termine eingetragen.</strong>Du kannst einen persönlichen Termin hinzufügen.</div>`}</section>`;
  } else {
    const first=new Date(monthStart.getFullYear(),monthStart.getMonth(),1,12),offset=(first.getDay()+6)%7,start=addDays(toISO(first),-offset),cells=Array.from({length:42},(_,i)=>{const dt=toISO(addDays(start,i)),d=fromISO(dt),inMonth=d.getMonth()===monthStart.getMonth(),events=dayEvents(dt);return `<button class="month-cell ${inMonth?'':'outside'} ${dt===todayISO()?'today':''}" data-action="select-date" data-date="${dt}"><strong>${d.getDate()}</strong>${events.slice(0,2).map(e=>`<div class="month-event">${escapeHTML(e.title)}</div>`).join('')}${events.length>2?`<div class="month-event">+${events.length-2} weitere</div>`:''}</button>`;}).join('');
    body=`<section class="card"><div class="month-grid">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<div class="month-head">${x}</div>`).join('')}${cells}</div></section>`;
  }
  return `${pageHeading('ZEIT MIT ABSICHT','Kalender','Dein tatsächlicher Wochenrhythmus – mit Raum für Anpassungen.',actions)}<div class="planner-toolbar"><div class="date-controls"><button class="icon-step" data-action="planner-prev" aria-label="Zurück">${icon('back')}</button><strong>${escapeHTML(label)}</strong><button class="icon-step" data-action="planner-next" aria-label="Weiter">${icon('chevron')}</button></div><div class="view-switch">${[['day','Tag'],['week','Woche'],['month','Monat']].map(([key,title])=>`<button class="${plannerView===key?'active':''}" data-action="planner-view" data-view="${key}">${title}</button>`).join('')}</div></div>${body}`;
}
function weekSummaryEvents(dates){const all=dates.flatMap(dt=>dayEvents(dt).map(e=>({...e,date:dt})));return all.length?all.slice(0,8).map(e=>`<div class="mini-event"><span class="mini-event-mark" style="background:${e.color==='terra'?'var(--evt-work)':e.color==='lav'?'var(--evt-teach)':e.color==='petrol'?'var(--evt-sport)':'var(--evt-rest)'}"></span><div><strong>${escapeHTML(e.title)}</strong><small>${['So','Mo','Di','Mi','Do','Fr','Sa'][fromISO(e.date).getDay()]} · ${escapeHTML(eventTime(e))}</small></div></div>`).join(''):`<div class="empty-state">Noch keine Termine.</div>`;}
function renderHabits(){
  const date=todayISO(),done=data.habits.filter(h=>habitDone(date,h.id)).length,total=data.habits.length,week=weekDates(date),weekChecks=week.reduce((sum,dt)=>sum+(data.habitChecks[dt]||[]).length,0),average=week.length?nfmt(weekChecks/week.length,1):'0';
  return `${pageHeading('KLEINE SCHRITTE','Routinen','Gewohnheiten als Orientierung – nicht als tägliche Pflichtliste.',`<button class="btn primary" data-action="add-habit">${icon('plus')} Routine hinzufügen</button>`)}
  <div class="habit-overview"><section class="card habit-feature"><div class="eyebrow">${escapeHTML(fmtDate(date,{weekday:'long',day:'numeric',month:'long'}))}</div><div class="habit-score"><strong>${done}<em> / ${total}</em></strong><span>Routinen bewusst abgehakt</span></div><div class="water-progress"><span style="width:${total?done/total*100:0}%"></span></div><div class="habit-week">${week.map((dt,i)=>`<div class="habit-week-day"><span>${['M','D','M','D','F','S','S'][i]}</span><i class="${(data.habitChecks[dt]||[]).length?'has-check':''}"></i></div>`).join('')}</div></section>
  <section class="card habit-stats"><div><div class="eyebrow">Diese Woche</div><div class="card-title">Konstanz statt Perfektion.</div></div><div><div class="stat-line"><span>Check-ins diese Woche</span><strong>${weekChecks}</strong></div><div class="stat-line"><span>Ø Check-ins pro Tag</span><strong>${average}</strong></div><div class="stat-line"><span>Aktive Routinen</span><strong>${total}</strong></div></div></section></div>
  <div class="card-head"><div><div class="card-title">Deine Routinen</div><div class="card-subtitle">Tippe den Kreis an, wenn du eine Routine heute erledigt hast.</div></div></div><div class="habit-list">${data.habits.map(h=>`<section class="card habit-card"><div class="habit-glyph">${glyphIcon(h.glyph)}</div><div class="habit-copy"><strong>${escapeHTML(h.name)}</strong><small>${escapeHTML(h.detail||'Eigene Routine')} · ${habitStreak(h.id)} Tage Serie</small></div><button class="habit-toggle ${habitDone(date,h.id)?'checked':''}" data-action="toggle-habit" data-id="${escapeHTML(h.id)}" aria-label="${escapeHTML(h.name)} abhaken" aria-pressed="${habitDone(date,h.id)}">${habitDone(date,h.id)?icon('check'):''}</button><button class="task-delete" data-action="edit-habit" data-id="${escapeHTML(h.id)}" aria-label="Routine bearbeiten" title="Bearbeiten">${icon('edit')}</button></section>`).join('')||`<div class="empty-state">Noch keine Routinen angelegt.</div>`}</div>`;
}

const muscleInfo={
  pectoralis:{name:'Großer Brustmuskel',latin:'Musculus pectoralis major',region:'Vorderseite · Brust',description:'Der große Brustmuskel führt den Oberarm nach vorn und zur Körpermitte. Er arbeitet unter anderem bei horizontalen Druckbewegungen.',heads:['Schlüsselbeinanteil','Sternum-Rippen-Anteil'],actions:'Drückbewegungen · horizontale Adduktion',related:'Brustpresse · Liegestütze · Butterfly'},
  deltoid:{name:'Deltamuskel',latin:'Musculus deltoideus',region:'Schulter',description:'Der Deltamuskel umschließt das Schultergelenk. Seine vorderen, seitlichen und hinteren Anteile unterstützen unterschiedliche Bewegungen des Oberarms.',heads:['Vorderer Anteil','Seitlicher Anteil','Hinterer Anteil'],actions:'Armhebung · Schulterflexion · horizontale Abduktion',related:'Schulterdrücken · Seitheben · Reverse Fly'},
  biceps:{name:'Bizeps',latin:'Musculus biceps brachii',region:'Vorderseite · Oberarm',description:'Der Bizeps liegt an der Vorderseite des Oberarms. Er beugt den Ellenbogen und unterstützt die Supination des Unterarms.',heads:['Langer Kopf','Kurzer Kopf'],actions:'Ellenbogenflexion · Supination',related:'Curls · Schrägbank-Curls'},
  tricepsLong:{name:'Trizeps · langer Kopf',latin:'Caput longum',region:'Rückseite · Oberarm',description:'Der lange Kopf entspringt am Schulterblatt und verläuft über die Rückseite des Oberarms. Er unterstützt Ellenbogenstreckung und Schulterextension.',heads:['Langer Kopf'],actions:'Ellenbogenextension · Schulterextension',related:'Überkopf-Trizepsstrecken · Drückbewegungen'},
  tricepsLateral:{name:'Trizeps · lateraler Kopf',latin:'Caput laterale',region:'Rückseite · Oberarm außen',description:'Der laterale Kopf bildet einen gut sichtbaren äußeren Anteil des Trizeps und trägt zur Streckung des Ellenbogens bei.',heads:['Lateraler Kopf'],actions:'Ellenbogenextension',related:'Pushdowns · enge Druckbewegungen'},
  tricepsMedial:{name:'Trizeps · medialer Kopf',latin:'Caput mediale',region:'Rückseite · Oberarm innen',description:'Der mediale Kopf liegt tiefer und ist an der Ellenbogenstreckung über verschiedene Gelenkwinkel beteiligt.',heads:['Medialer Kopf'],actions:'Ellenbogenextension',related:'Pushdowns · kontrollierte Streckbewegungen'},
  latissimus:{name:'Breiter Rückenmuskel',latin:'Musculus latissimus dorsi',region:'Rückseite · seitlicher Rumpf',description:'Der Latissimus ist ein großer, flächiger Rückenmuskel. Er zieht den Oberarm nach hinten und zum Körper und unterstützt Zugbewegungen.',heads:['Rechter Anteil','Linker Anteil'],actions:'Schulterextension · Adduktion',related:'Latzug · Rudern · Klimmzüge'},
  trapezius:{name:'Trapezmuskel',latin:'Musculus trapezius',region:'Rückseite · Nacken und oberer Rücken',description:'Der Trapezmuskel verbindet Nacken, Schultergürtel und oberen Rücken. Seine Anteile bewegen und stabilisieren die Schulterblätter.',heads:['Oberer Anteil','Mittlerer Anteil','Unterer Anteil'],actions:'Elevation · Retraktion · Aufwärtsrotation der Scapula',related:'Face Pulls · Shrugs · Rudervarianten'},
  quadriceps:{name:'Quadrizeps',latin:'Musculus quadriceps femoris',region:'Vorderseite · Oberschenkel',description:'Der Quadrizeps besteht aus vier Köpfen und streckt das Knie. Der Rectus femoris unterstützt zusätzlich die Hüftflexion.',heads:['Rectus femoris','Vastus lateralis','Vastus medialis','Vastus intermedius'],actions:'Kniestreckung',related:'Beinpresse · Kniebeuge · Beinstrecker'},
  hamstrings:{name:'Ischiocrurale Muskulatur',latin:'Hamstrings',region:'Rückseite · Oberschenkel',description:'Die Hamstrings verlaufen an der Rückseite des Oberschenkels. Sie beugen das Knie und unterstützen die Hüftextension.',heads:['Biceps femoris','Semitendinosus','Semimembranosus'],actions:'Knieflexion · Hüftextension',related:'Beinbeuger · Romanian Deadlift'},
  glutes:{name:'Gesäßmuskulatur',latin:'Musculi glutei',region:'Hüfte · Rückseite',description:'Die Gesäßmuskulatur stabilisiert das Becken und unterstützt die Streckung sowie Abduktion der Hüfte.',heads:['Gluteus maximus','Gluteus medius','Gluteus minimus'],actions:'Hüftextension · Abduktion · Stabilisierung',related:'Hip Thrust · Ausfallschritte'},
  abs:{name:'Gerader Bauchmuskel',latin:'Musculus rectus abdominis',region:'Vorderseite · Rumpf',description:'Der gerade Bauchmuskel beugt den Rumpf und unterstützt die Stabilisierung des Rumpfes.',heads:['Oberer Anteil','Unterer Anteil'],actions:'Rumpfflexion · Rumpfstabilisierung',related:'Crunch-Varianten · kontrollierte Rumpfübungen'},
  calves:{name:'Wadenmuskulatur',latin:'Triceps surae',region:'Unterschenkel',description:'Die Wadenmuskulatur besteht vor allem aus Gastrocnemius und Soleus. Sie unterstützt die Plantarflexion im Sprunggelenk.',heads:['Gastrocnemius','Soleus'],actions:'Plantarflexion',related:'Wadenheben stehend · Wadenheben sitzend'},
};
function path(d,cls='muscle',id=''){return `<path d="${d}" class="${cls}" ${id?`data-muscle="${id}"`:''}/>`;}
function anteriorSvg(){return `<svg class="muscle-svg" viewBox="0 0 220 430" role="img" aria-label="Schematische anatomische Muskelkarte, Vorderseite">
<defs><linearGradient id="skinA" x1="0" x2="1"><stop stop-color="#b5a69a" stop-opacity=".22"/><stop offset=".5" stop-color="#e0cab1" stop-opacity=".22"/><stop offset="1" stop-color="#80777d" stop-opacity=".18"/></linearGradient></defs>
<g class="body-base" fill="url(#skinA)"><path d="M91 15Q110 4 129 15L135 42Q143 49 156 52Q175 56 184 77L199 153Q201 166 190 170L177 163 163 103 158 137Q155 157 150 178L145 226 153 276 166 365Q168 380 155 382L143 379 128 290 117 246 111 246 105 246 92 290 78 379 65 382Q52 380 54 365L67 276 75 226 70 178Q65 157 62 137L57 103 43 163 30 170Q19 166 21 153L36 77Q45 56 64 52Q77 49 85 42Z"/></g>
<path class="body-base" d="M92 25C92 12 100 4 110 4s18 8 18 21-8 20-18 20-18-8-18-20ZM99 36Q110 43 121 36L122 55Q110 63 98 55Z"/><path class="body-base" d="M63 379Q51 382 49 395L46 405Q51 412 72 411L79 384ZM157 379Q169 382 171 395L174 405Q169 412 148 411L141 384Z"/><path class="body-base" d="M42 228Q35 229 32 238L30 248Q34 253 46 250L51 235ZM178 228Q185 229 188 238L190 248Q186 253 174 250L169 235Z"/>
<path class="body-line" d="M91 15Q110 26 129 15M85 42Q110 57 135 42M110 57V84M72 83Q110 96 148 83M76 146Q110 157 144 146M75 178Q110 191 145 178M91 225Q110 235 129 225M110 247V283M74 277Q110 288 146 277M79 380l-4 18m70-18 4 18"/>
<g class="anatomy-line"><path d="M70 89Q83 98 104 113M75 84Q90 88 104 103M150 89Q137 98 116 113M145 84Q130 88 116 103M60 100Q65 118 63 137M160 100Q155 118 157 137M59 108Q62 126 67 139M161 108Q158 126 153 139M99 126V199M121 126V199M92 149H108M112 149H128M92 176H108M112 176H128M79 237Q84 260 82 291M141 237Q136 260 138 291M86 248Q96 263 100 280M134 248Q124 263 120 280M77 359Q80 372 77 388M143 359Q140 372 143 388"/></g>
<!-- deltoids -->${path('M63 53Q77 48 89 57L91 79Q84 92 72 91Q59 88 55 74Z','muscle','deltoid')}${path('M157 53Q143 48 131 57L129 79Q136 92 148 91Q161 88 165 74Z','muscle','deltoid')}
<!-- pectorals -->${path('M87 82Q72 74 63 89Q60 102 73 113Q88 122 107 119L108 96Q103 87 87 82Z','muscle','pectoralis')}${path('M133 82Q148 74 157 89Q160 102 147 113Q132 122 113 119L112 96Q117 87 133 82Z','muscle','pectoralis')}
<!-- biceps -->${path('M58 93Q48 98 48 119L53 154Q59 165 66 153L70 118Q69 99 58 93Z','muscle','biceps')}${path('M162 93Q172 98 172 119L167 154Q161 165 154 153L150 118Q151 99 162 93Z','muscle','biceps')}
<!-- forearm flexors -->${path('M51 165Q45 171 43 194L48 232Q54 239 60 226L66 184Q61 169 51 165Z','muscle')}${path('M169 165Q175 171 177 194L172 232Q166 239 160 226L154 184Q159 169 169 165Z','muscle')}
<!-- abs segments -->${path('M91 123Q100 119 108 124L108 148Q99 151 91 146Z','muscle','abs')}${path('M112 124Q120 119 129 123L129 146Q121 151 112 148Z','muscle','abs')}${path('M91 151Q100 154 108 151L108 175Q99 177 91 173Z','muscle','abs')}${path('M112 151Q120 154 129 151L129 173Q121 177 112 175Z','muscle','abs')}${path('M92 178Q100 181 108 178L108 200Q100 202 92 199Z','muscle','abs')}${path('M112 178Q120 181 128 178L128 199Q120 202 112 200Z','muscle','abs')}
<!-- obliques -->${path('M72 119Q82 125 88 143L86 177Q79 181 74 168L68 142Z','muscle')}${path('M148 119Q138 125 132 143L134 177Q141 181 146 168L152 142Z','muscle')}
<!-- quadriceps -->${path('M82 220Q92 216 105 224L101 276Q94 297 83 331L72 349Q67 326 70 294Z','muscle','quadriceps')}${path('M138 220Q128 216 115 224L119 276Q126 297 137 331L148 349Q153 326 150 294Z','muscle','quadriceps')}${path('M105 224Q110 222 115 224L114 280Q110 291 106 280Z','muscle','quadriceps')}
<!-- calves -->${path('M70 352Q78 342 88 355L85 387 73 402 63 395Z','muscle','calves')}${path('M150 352Q142 342 132 355L135 387 147 402 157 395Z','muscle','calves')}
</svg>`;}
function posteriorSvg(){return `<svg class="muscle-svg" viewBox="0 0 220 430" role="img" aria-label="Schematische anatomische Muskelkarte, Rückseite">
<g class="body-base"><path d="M91 15Q110 4 129 15L135 42Q143 49 156 52Q175 56 184 77L199 153Q201 166 190 170L177 163 163 103 158 137Q155 157 150 178L145 226 153 276 166 365Q168 380 155 382L143 379 128 290 117 246 111 246 105 246 92 290 78 379 65 382Q52 380 54 365L67 276 75 226 70 178Q65 157 62 137L57 103 43 163 30 170Q19 166 21 153L36 77Q45 56 64 52Q77 49 85 42Z"/></g>
<path class="body-base" d="M92 25C92 12 100 4 110 4s18 8 18 21-8 20-18 20-18-8-18-20ZM99 36Q110 43 121 36L122 55Q110 63 98 55Z"/><path class="body-base" d="M63 379Q51 382 49 395L46 405Q51 412 72 411L79 384ZM157 379Q169 382 171 395L174 405Q169 412 148 411L141 384Z"/><path class="body-base" d="M42 228Q35 229 32 238L30 248Q34 253 46 250L51 235ZM178 228Q185 229 188 238L190 248Q186 253 174 250L169 235Z"/>
<path class="body-line" d="M91 15Q110 26 129 15M85 42Q110 57 135 42M110 57V84M72 83Q110 96 148 83M76 146Q110 157 144 146M75 178Q110 191 145 178M91 225Q110 235 129 225M110 247V283M74 277Q110 288 146 277"/>
<g class="anatomy-line"><path d="M91 52Q102 64 110 78Q118 64 129 52M78 79Q91 91 103 104M142 79Q129 91 117 104M82 108Q92 133 94 163M138 108Q128 133 126 163M86 126Q99 142 104 168M134 126Q121 142 116 168M65 98Q69 117 64 143M155 98Q151 117 156 143M79 212Q92 225 106 233M141 212Q128 225 114 233M85 260Q96 283 91 318M135 260Q124 283 129 318M80 287Q84 310 78 334M140 287Q136 310 142 334M75 354Q81 371 77 389M145 354Q139 371 143 389"/></g>
<!-- trapezius upper / mid -->${path('M91 48Q103 43 110 57Q117 43 129 48L146 77Q134 95 110 103Q86 95 74 77Z','muscle','trapezius')}
<!-- rear delts -->${path('M65 55Q76 48 88 58L91 79Q82 92 70 88Q58 83 57 71Z','muscle','deltoid')}${path('M155 55Q144 48 132 58L129 79Q138 92 150 88Q162 83 163 71Z','muscle','deltoid')}
<!-- triceps, three heads separately -->${path('M59 91Q51 95 50 114L55 147Q60 157 66 148L70 115Q69 98 59 91Z','muscle','tricepsLong')}${path('M68 92Q77 100 76 119L70 151Q65 157 62 146L63 112Z','muscle','tricepsLateral')}${path('M51 117Q59 119 64 131L62 154Q56 162 52 149L48 132Z','muscle','tricepsMedial')}
${path('M161 91Q169 95 170 114L165 147Q160 157 154 148L150 115Q151 98 161 91Z','muscle','tricepsLong')}${path('M152 92Q143 100 144 119L150 151Q155 157 158 146L157 112Z','muscle','tricepsLateral')}${path('M169 117Q161 119 156 131L158 154Q164 162 168 149L172 132Z','muscle','tricepsMedial')}
<!-- latissimus -->${path('M83 104Q96 100 108 112L106 172Q99 189 85 201L72 178 76 130Z','muscle','latissimus')}${path('M137 104Q124 100 112 112L114 172Q121 189 135 201L148 178 144 130Z','muscle','latissimus')}
<!-- lower trapezius / spinal erectors detail -->${path('M100 107Q110 115 120 107L115 151 110 167 105 151Z','muscle','trapezius')}
<!-- forearm extensors -->${path('M52 166Q44 173 44 194L48 231Q54 240 60 226L66 184Q61 170 52 166Z','muscle')}${path('M168 166Q176 173 176 194L172 231Q166 240 160 226L154 184Q159 170 168 166Z','muscle')}
<!-- glutes -->${path('M83 203Q96 195 108 205L108 244Q96 260 82 250Q71 238 74 221Z','muscle','glutes')}${path('M137 203Q124 195 112 205L112 244Q124 260 138 250Q149 238 146 221Z','muscle','glutes')}
<!-- hamstrings -->${path('M80 254Q92 249 105 257L102 304Q96 326 86 345L72 339 70 294Z','muscle','hamstrings')}${path('M140 254Q128 249 115 257L118 304Q124 326 134 345L148 339 150 294Z','muscle','hamstrings')}
<!-- calves -->${path('M71 350Q80 340 90 354L87 388 75 403 63 394Z','muscle','calves')}${path('M149 350Q140 340 130 354L133 388 145 403 157 394Z','muscle','calves')}
</svg>`;}
function musclesForRoutine(){const map={'Rücken & Trizeps':['latissimus','trapezius','tricepsLong','tricepsLateral','tricepsMedial'],'Brust & Bizeps':['pectoralis','deltoid','biceps'],'Beine & Bauch':['quadriceps','hamstrings','glutes','calves','abs'],'Push':['pectoralis','deltoid','tricepsLong','tricepsLateral','tricepsMedial'],'Pull':['latissimus','trapezius','biceps']};return map[muscleFocus]||[];}
function muscleButtonId(id){selectedMuscle=id;muscleHighlights=[id];muscleFocus='Einzelmuskel';renderPage();}
function updateAnatomySelection(){
  const nodes=document.querySelectorAll('.muscle');nodes.forEach(n=>n.classList.toggle('active',muscleHighlights.includes(n.dataset.muscle)));
  const info=muscleInfo[selectedMuscle];const title=document.getElementById('muscleName');if(title&&info){title.textContent=info.name;document.getElementById('muscleLatin').textContent=info.latin;document.getElementById('muscleRegion').textContent=info.region;document.getElementById('muscleDescription').textContent=info.description;document.getElementById('muscleActions').textContent=info.actions;document.getElementById('muscleRelated').textContent=info.related;document.getElementById('muscleHeads').innerHTML=info.heads.map((h,i)=>`<div class="head-row"><span class="head-swatch"></span><strong>${escapeHTML(h)}</strong><small>Anatomischer Anteil</small></div>`).join('');}
  document.querySelectorAll('[data-muscle-button]').forEach(b=>b.classList.toggle('active',b.dataset.muscleButton===selectedMuscle));const focus=document.getElementById('muscleFocus');if(focus&&['Rücken & Trizeps','Brust & Bizeps','Beine & Bauch','Push','Pull'].includes(muscleFocus))focus.value=muscleFocus;document.querySelectorAll('.body-figure').forEach((el,i)=>el.style.opacity=(anatomyView==='front'?i===0:i===1)?'1':'.42');
}
function renderFitness(){
  const dates=weekDates(todayISO()),loggedByDate=new Set(data.workoutSessions.map(w=>w.date));const training=dates.map((dt,i)=>{const day=fromISO(dt).getDay(),labels={1:'Tisch­tennis',2:'Brust &\nBizeps',3:'Beine &\nBauch',4:'Rücken &\nTrizeps',5:'Beine &\nBauch',6:'Push',0:'Pull'};return {dt,day,label:labels[day],logged:loggedByDate.has(dt)};});
  const sessionsThisWeek=data.workoutSessions.filter(w=>weekDates(todayISO()).includes(w.date));const exerciseCount=data.exerciseLogs.length;
  const workoutActions=`<button class="btn primary" data-action="log-workout">${icon('plus')} Einheit protokollieren</button>`;
  const sessionList=data.workoutSessions.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
  const logs=sessionList.length?sessionList.map(s=>`<div class="log-item"><div class="log-mark">${icon(s.type==='Tischtennis'?'racket':'dumbbell')}</div><div><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(fmtDate(s.date,{day:'numeric',month:'short',year:'numeric'}))} · ${escapeHTML(s.type)} ${s.recovery?` · Erholung: ${escapeHTML(s.recovery)}`:''}${s.notes?` · ${escapeHTML(s.notes.slice(0,65))}`:''}</small></div></div>`).join(''):`<div class="empty-state"><strong>Noch kein Training protokolliert.</strong>Deine Einheiten erscheinen hier, sobald du sie einträgst.</div>`;
  const latestLogs=data.exerciseLogs.slice().sort((a,b)=>b.date.localeCompare(a.date));
  const progress=renderExerciseChart();
  return `${pageHeading('BEWEGUNG & LEISTUNG','Fitness','Training dokumentieren, Fortschritt erkennen und Erholung mitdenken.',workoutActions)}
  <div class="fitness-top"><section class="card fitness-week"><div class="card-head"><div><div class="card-title">Dein Wochen-Split</div><div class="card-subtitle">Geplante Einheiten · unabhängig vom tatsächlichen Log</div></div><span class="pill neutral">${sessionsThisWeek.length} protokolliert</span></div><div class="training-days">${training.map(t=>`<div class="training-day ${t.logged?'logged':''}"><strong>${['Mo','Di','Mi','Do','Fr','Sa','So'][t.day===0?6:t.day-1]}</strong><small>${t.label.replace('\n',' <br>')}</small><i class="training-dot"></i></div>`).join('')}</div></section><section class="card training-insight"><div><div class="eyebrow">Protokoll</div><div class="big-number">${data.workoutSessions.length}</div><p>Einheiten insgesamt dokumentiert. Ein leerer Verlauf bedeutet nur, dass du noch nichts eingetragen hast.</p></div><div class="micro">${exerciseCount} Übungsdatensätze · ${sessionsThisWeek.length} diese Woche</div></section></div>
  <div class="fitness-body-grid"><section class="card anatomy-card"><div class="card-head"><div><div class="card-title">Muskelatlas</div><div class="card-subtitle">Anatomische Referenzdarstellung · drei Körperansichten</div></div><div class="anatomy-controls"><select class="select-field" id="muscleFocus"><option ${muscleFocus==='Rücken & Trizeps'?'selected':''}>Rücken & Trizeps</option><option ${muscleFocus==='Brust & Bizeps'?'selected':''}>Brust & Bizeps</option><option ${muscleFocus==='Beine & Bauch'?'selected':''}>Beine & Bauch</option><option ${muscleFocus==='Push'?'selected':''}>Push</option><option ${muscleFocus==='Pull'?'selected':''}>Pull</option></select><button class="seg-button ${anatomyView==='front'?'active':''}" data-action="anatomy-view" data-view="front">Vorne</button><button class="seg-button ${anatomyView==='back'?'active':''}" data-action="anatomy-view" data-view="back">Hinten</button></div></div><div class="anatomy-stage anatomy-reference-stage"><div class="anatomy-reference-wrap"><img class="anatomy-reference-img" src="assets/img/anatomie.webp" width="1200" height="1092" alt="Anatomische Muskelübersicht mit Vorderansicht, Rückansicht und Seitenansicht des menschlichen Körpers"/><svg class="anatomy-hotspot-layer" viewBox="0 0 1000 910" preserveAspectRatio="none" role="group" aria-label="Interaktive Muskelbereiche. Tippe auf einen Muskel, um ihn hervorzuheben und Informationen zu öffnen.">
<!-- FRONT VIEW: shoulder, chest, biceps, core and legs -->
<g aria-label="Vorderansicht">
 <path class="muscle anatomy-hotspot" data-muscle="pectoralis" aria-label="Brustmuskel links" d="M140 188 Q168 176 197 196 L199 248 Q172 264 144 252 Q128 238 126 214Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="pectoralis" aria-label="Brustmuskel rechts" d="M262 188 Q234 176 205 196 L203 248 Q230 264 258 252 Q274 238 276 214Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="deltoid" aria-label="Deltamuskel links" d="M96 205 Q102 180 130 174 Q142 178 134 200 Q126 218 122 240 Q104 246 94 232Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="deltoid" aria-label="Deltamuskel rechts" d="M315 205 Q309 180 281 174 Q269 178 277 200 Q285 218 289 240 Q307 246 317 232Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="biceps" aria-label="Bizeps links" d="M97 246 Q112 242 124 236 Q132 254 130 276 Q124 302 108 306 Q92 300 90 282 Q92 262 97 246Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="biceps" aria-label="Bizeps rechts" d="M314 246 Q299 242 287 236 Q279 254 281 276 Q287 302 303 306 Q319 300 321 282 Q319 262 314 246Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="abs" aria-label="Bauchmuskulatur" d="M170 268 Q201 258 232 268 L240 380 Q230 440 201 472 Q172 440 162 380Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="quadriceps" aria-label="Quadrizeps links" d="M140 440 Q166 452 182 490 Q190 540 187 590 Q182 622 174 622 Q160 600 148 616 Q134 590 124 540 Q116 490 140 440Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="quadriceps" aria-label="Quadrizeps rechts" d="M262 440 Q236 452 220 490 Q212 540 215 590 Q220 622 228 622 Q242 600 254 616 Q268 590 278 540 Q286 490 262 440Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="calves" aria-label="Wade links" d="M144 676 Q162 692 186 676 Q196 712 192 760 L186 800 L164 800 Q150 760 141 714 Q140 692 144 676Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="calves" aria-label="Wade rechts" d="M258 676 Q240 692 216 676 Q206 712 210 760 L216 800 L238 800 Q252 760 261 714 Q262 692 258 676Z"/>
</g>
<!-- BACK VIEW -->
<g aria-label="Rückansicht">
 <path class="muscle anatomy-hotspot" data-muscle="trapezius" aria-label="Trapezmuskel" d="M556 150 Q562 146 568 150 Q590 176 618 184 Q606 200 596 214 Q580 262 562 306 Q544 262 528 214 Q516 200 506 184 Q534 176 556 150Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="deltoid" aria-label="Hinterer Deltamuskel links" d="M452 205 Q462 184 486 180 Q500 184 494 200 Q484 214 484 226 Q466 238 450 238 Q446 222 452 205Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="deltoid" aria-label="Hinterer Deltamuskel rechts" d="M671 205 Q661 184 637 180 Q623 184 629 200 Q639 214 639 226 Q657 238 673 238 Q677 222 671 205Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsLong" aria-label="Trizeps langer Kopf links" d="M473 238 Q482 228 491 226 Q493 254 491 284 Q485 302 477 304 Q473 282 473 262Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsLong" aria-label="Trizeps langer Kopf rechts" d="M650 238 Q641 228 632 226 Q630 254 632 284 Q638 302 646 304 Q650 282 650 262Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsLateral" aria-label="Trizeps lateraler Kopf links" d="M451 243 Q462 240 470 239 Q470 268 465 298 Q452 298 449 276 Q448 256 451 243Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsLateral" aria-label="Trizeps lateraler Kopf rechts" d="M672 243 Q661 240 653 239 Q653 268 658 298 Q671 298 674 276 Q675 256 672 243Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsMedial" aria-label="Trizeps medialer Kopf links" d="M465 302 Q474 310 487 302 Q488 322 477 332 Q464 324 463 312Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsMedial" aria-label="Trizeps medialer Kopf rechts" d="M658 302 Q649 310 636 302 Q635 322 646 332 Q659 324 660 312Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="latissimus" aria-label="Latissimus links" d="M496 262 Q520 262 530 250 Q544 280 557 312 L550 332 Q528 346 524 386 L504 382 Q494 340 494 300Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="latissimus" aria-label="Latissimus rechts" d="M627 262 Q603 262 593 250 Q579 280 566 312 L573 332 Q595 346 599 386 L619 382 Q629 340 629 300Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="glutes" aria-label="Gesäß links" d="M502 398 Q532 396 552 414 Q566 430 565 462 Q560 490 530 492 Q504 488 500 460 Q496 428 502 398Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="glutes" aria-label="Gesäß rechts" d="M632 398 Q602 396 582 414 Q568 430 569 462 Q574 490 604 492 Q630 488 634 460 Q638 428 632 398Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="hamstrings" aria-label="Oberschenkelrückseite links" d="M504 497 Q530 502 562 492 Q564 540 556 590 Q554 630 548 648 Q540 624 524 628 Q510 634 506 620 Q498 560 504 497Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="hamstrings" aria-label="Oberschenkelrückseite rechts" d="M628 497 Q602 502 570 492 Q568 540 576 590 Q578 630 584 648 Q592 624 608 628 Q622 634 626 620 Q634 560 628 497Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="calves" aria-label="Wade hinten links" d="M508 642 Q522 636 540 646 Q556 680 557 720 Q556 752 544 748 Q532 730 522 742 Q510 748 505 730 Q501 690 508 642Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="calves" aria-label="Wade hinten rechts" d="M624 642 Q610 636 592 646 Q576 680 575 720 Q576 752 588 748 Q600 730 610 742 Q622 748 627 730 Q631 690 624 642Z"/>
</g>
<!-- SIDE VIEW: the body looks to the right -->
<g aria-label="Seitenansicht">
 <path class="muscle anatomy-hotspot" data-muscle="deltoid" aria-label="Seitlicher Deltamuskel" d="M824 186 Q846 174 872 182 Q884 204 876 228 Q864 246 850 250 Q828 240 820 218 Q816 200 824 186Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="biceps" aria-label="Bizeps Seitenansicht" d="M860 252 Q872 242 879 234 Q884 262 878 300 Q872 326 864 320 Q854 286 860 252Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="tricepsLong" aria-label="Trizeps Seitenansicht" d="M822 246 Q834 252 842 254 Q846 290 839 330 Q828 342 822 326 Q817 284 822 246Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="quadriceps" aria-label="Quadrizeps Seitenansicht" d="M919 440 Q926 500 918 560 Q908 600 890 626 Q874 632 868 600 Q862 556 884 548 Q904 540 906 500 Q912 480 919 440Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="hamstrings" aria-label="Hamstrings Seitenansicht" d="M823 496 Q840 492 852 512 Q862 560 860 628 Q848 618 838 628 L823 638 Q818 560 823 496Z"/>
 <path class="muscle anatomy-hotspot" data-muscle="calves" aria-label="Wade Seitenansicht" d="M818 652 Q832 630 846 644 Q856 680 844 720 Q834 744 816 738 Q797 724 798 700 Q804 674 818 652Z"/>
</g>
</svg><div class="anatomy-caption">Interaktiv: Tippe direkt auf einen orange markierten Muskelbereich – oder wähle eine Muskelgruppe rechts. Die Hervorhebung folgt deiner Auswahl.</div></div></div></section>
  <aside class="card muscle-panel"><div class="muscle-panel-top"><div><div class="eyebrow">Ausgewählter Muskel</div><h3 id="muscleName">Breiter Rückenmuskel</h3><div class="micro" id="muscleLatin">Musculus latissimus dorsi</div></div><span class="pill petrol" id="muscleRegion">Rückseite · seitlicher Rumpf</span></div><p id="muscleDescription"></p><div><div class="micro">Funktionen</div><p id="muscleActions"></p></div><div><div class="micro">Relevante Übungen</div><p id="muscleRelated"></p></div><div><div class="micro">Anatomische Anteile</div><div class="head-list" id="muscleHeads"></div></div><div><div class="micro">Muskelgruppe wählen</div><div class="muscle-list">${Object.entries(muscleInfo).map(([id,m])=>`<button class="muscle-chip ${id===selectedMuscle?'active':''}" data-muscle-button="${id}">${escapeHTML(m.name.replace('Muskel','').replace('Großer ','').replace('Breiter ','').replace('Gerader ',''))}</button>`).join('')}</div></div></aside></div>
  <div class="fitness-bottom"><section class="card log-card"><div class="card-head"><div><div class="card-title">Trainingsverlauf</div><div class="card-subtitle">Deine letzten protokollierten Einheiten</div></div><span class="pill neutral">${data.workoutSessions.length} gesamt</span></div><div class="log-list">${logs}</div></section><section class="card pr-card"><div class="card-head"><div><div class="card-title">Übungsfortschritt</div><div class="card-subtitle">Gewichtsentwicklung aus deinen Einträgen</div></div></div>${progress}<div class="item-list">${latestLogs.length?latestLogs.slice(0,4).map(l=>`<div class="list-row"><span class="list-dot"></span><div><strong>${escapeHTML(l.exercise)}</strong><small>${l.sets} Sätze · ${l.reps} Wdh. · ${l.weight||0} kg</small></div><span class="row-meta">${shortDate(l.date)}</span></div>`).join(''):`<div class="empty-state">Noch keine Übungsdaten. Beim Protokollieren kannst du eine Übung mit Sätzen, Wiederholungen und Gewicht ergänzen.</div>`}</div></section></div>${renderTennisSection()}${renderExerciseLibrary()}`;
}

const exerciseLibrary=[
  {group:'Brust',items:['Schräge Brustpresse','Brustpresse','Butterfly']},
  {group:'Rücken',items:['Latzug','Enges Rudern','Weites Rudern','Reverse Fly']},
  {group:'Schulter',items:['Seitheben','Schulterdrücken']},
  {group:'Arme',items:['Bizepscurls hinter dem Körper','Preacher Curls','Hammer Curls','Trizeps Pushdown','Überkopf-Trizepsstrecken']},
  {group:'Beine & Core',items:['Beinpresse','Beinstrecker','Beinbeuger','Wadenheben','Abduktion','Bauch-Crunch']},
];
function renderExerciseLibrary(){return `<section class="card exercise-library"><div class="card-head"><div><div class="card-title">Übungsbibliothek</div><div class="card-subtitle">Eine Übung antippen, um direkt einen Trainingsdatensatz anzulegen.</div></div><span class="pill neutral">${exerciseLibrary.reduce((n,g)=>n+g.items.length,0)} Übungen</span></div><div class="exercise-groups">${exerciseLibrary.map(g=>`<div class="exercise-group"><div class="micro">${g.group}</div><div class="exercise-items">${g.items.map(ex=>`<button class="exercise-pill" data-action="log-exercise" data-exercise="${escapeHTML(ex)}">${escapeHTML(ex)} <span>+</span></button>`).join('')}</div></div>`).join('')}</div></section>`;}

function renderExerciseChart(){const valid=data.exerciseLogs.filter(l=>Number(l.weight)>0);const counts={};valid.forEach(l=>counts[l.exercise]=(counts[l.exercise]||0)+1);const chosen=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0];const logs=valid.filter(l=>l.exercise===chosen).slice().sort((a,b)=>a.date.localeCompare(b.date));if(logs.length<2)return `<div class="empty-state"><strong>Dein Verlauf beginnt mit deinem ersten Eintrag.</strong>Mindestens zwei Gewichtseinträge werden für eine Kurve benötigt.</div>`;const values=logs.slice(-8);return chart({type:'line',zero:false,items:values.map(v=>({text:fmtDate(v.date,{day:'numeric',month:'short',year:'numeric'}),tick:shortDate(v.date),value:Number(v.weight),note:v.reps?`${escapeHTML(v.reps)} Wdh.`:''})),label:'Gewicht',unit:' kg',column:'Datum',table:false})+`<div class="micro">${escapeHTML(values[0].exercise)} · letzte ${values.length} Einträge</div>`;}
function renderAcademics(){
  const avg=data.profile.average||'—',studyMinutes=data.studySessions.reduce((s,x)=>s+Number(x.duration||0),0),upcoming=data.assessments.filter(a=>a.date>=todayISO()).sort((a,b)=>a.date.localeCompare(b.date));
  const subjectCards=data.subjects.map(s=>{const grades=data.grades.filter(g=>g.subjectId===s.id);const avgGrade=grades.length?(grades.reduce((sum,g)=>sum+Number(g.grade),0)/grades.length).toFixed(1).replace('.',','):'—';return `<button class="card subject-card" data-action="edit-subject" data-id="${escapeHTML(s.id)}"><div class="subject-tag">${escapeHTML(s.track)}</div><h3>${escapeHTML(s.name)}</h3><p>${escapeHTML(s.detail||'Eigene Notizen hinzufügen')}</p><div class="subject-status">${grades.length?`${grades.length===1?'1 Note':`${grades.length} Noten`} · Schnitt ${avgGrade}`:'Noch keine Einzelnoten'}</div></button>`;}).join('');
  return `${pageHeading('LERNEN MIT SYSTEM','Schule','Plane deine Vorbereitung, ohne Daten zu erfinden.',`<button class="btn" data-action="add-study">${icon('clock')} Lernzeit</button><button class="btn primary" data-action="add-assessment">${icon('plus')} Prüfung / Abgabe</button>`)}
  <section class="card academic-hero"><div><div class="eyebrow">Schulbereich</div><h2>Dein akademischer Weg.</h2><p>Geplante Kurs- und Prüfungsrichtungen bleiben veränderbar. Erfasse echte Termine und Ergebnisse, sobald sie feststehen.</p></div><div class="academic-average"><strong>${escapeHTML(avg)}</strong><small>Gesamtschnitt</small></div></section>
  <div class="card-head"><div><div class="card-title">Fächerübersicht</div><div class="card-subtitle">LK- und Prüfungsabsichten · antippen zum Bearbeiten</div></div><button class="btn small" data-action="add-subject">${icon('plus')} Fach</button></div><div class="subjects-grid">${subjectCards}</div>
  <div class="academic-bottom"><section class="card academic-panel"><div class="card-head"><div><div class="card-title">Prüfungen & Abgaben</div><div class="card-subtitle">Nur von dir eingetragene Termine</div></div><button class="btn small" data-action="add-assessment" aria-label="Prüfung oder Abgabe hinzufügen">${icon('plus')}</button></div><div class="item-list">${upcoming.length?upcoming.map(a=>`<div class="list-row"><span class="list-dot"></span><div><strong>${escapeHTML(a.title)}</strong><small>${escapeHTML(a.subjectName||'Ohne Fach')} · ${escapeHTML(a.type)}</small></div><span class="row-meta">${shortDate(a.date)}</span><button class="task-delete" data-action="edit-assessment" data-id="${escapeHTML(a.id)}" title="Bearbeiten">${icon('edit')}</button></div>`).join(''):`<div class="empty-state"><strong>Keine Prüfungstermine eingetragen.</strong>Trage eine Klausur oder Abgabe ein, sobald das Datum bekannt ist.</div>`}</div></section>
  <section class="card academic-panel"><div class="card-head"><div><div class="card-title">Lernaktivität</div><div class="card-subtitle">Dokumentierte Lernzeit · ${Math.floor(studyMinutes/60)} h ${studyMinutes%60} min gesamt</div></div><button class="btn small" data-action="add-grade">${icon('plus')} Note</button></div><div class="item-list">${data.studySessions.length?data.studySessions.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(s=>`<div class="list-row"><span class="list-dot"></span><div><strong>${escapeHTML(s.subjectName||'Lernen')}</strong><small>${escapeHTML(s.duration)} min${s.notes?` · ${escapeHTML(s.notes.slice(0,55))}`:''}</small></div><span class="row-meta">${shortDate(s.date)}</span></div>`).join(''):`<div class="empty-state"><strong>Noch keine Lernzeiten erfasst.</strong>Starte mit einem echten Lernblock und ordne ihn einem Fach zu.</div>`}</div></section></div>`;
}
function renderVision(){
  const actions=`<button class="btn" data-action="add-career">${icon('plus')} Idee</button><button class="btn primary" data-action="add-goal">${icon('plus')} Ziel hinzufügen</button>`;
  return `${pageHeading('RICHTUNG STATT DRUCK','Ziele','Langfristige Ideen sichtbar machen – ohne sie vorschnell als endgültige Entscheidungen zu behandeln.',actions)}
  <section class="vision-banner"><h2>Ein Kompass, kein starrer Vertrag</h2><p>Halte fest, was du erreichen möchtest, was du noch prüfen willst und welcher nächste Schritt sinnvoll ist.</p></section>
  <div class="vision-grid"><section class="card goal-list-card"><div class="card-head"><div><div class="card-title">Ziele & Meilensteine</div><div class="card-subtitle">Fortschritt nur dann ändern, wenn du ihn selbst aktualisierst.</div></div><span class="pill neutral">${data.goals.length} Ziele</span></div>${data.goals.map((g,i)=>`<div class="goal-item"><div class="goal-index">${i+1}</div><div class="goal-info"><strong>${escapeHTML(g.title)}</strong><small>${[g.area,g.detail].filter(Boolean).map(escapeHTML).join(' · ')}</small><div class="goal-progress"><span style="width:${clamp(Number(g.progress)||0,0,100)}%"></span></div></div><span class="goal-percent">${clamp(Number(g.progress)||0,0,100)}%</span><button class="task-delete" data-action="edit-goal" data-id="${escapeHTML(g.id)}" title="Bearbeiten">${icon('edit')}</button></div>`).join('')||`<div class="empty-state">Noch keine Ziele angelegt.</div>`}<div class="vision-path"><div class="eyebrow">Grobe Orientierung</div><div class="path-line"><div class="path-step"><strong>Jetzt</strong><small>EF · Orientierung</small></div><div class="path-step"><strong>2027</strong><small>Abitur anstreben</small></div><div class="path-step"><strong>Danach</strong><small>Studienweg prüfen</small></div></div></div></section>
  <section class="card career-card"><div class="card-head"><div><div class="card-title">Beruf & Studienideen</div><div class="card-subtitle">Offene Fragen dürfen offen bleiben.</div></div></div><div class="career-list">${data.careerOptions.map(c=>`<div class="career-option"><div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><strong>${escapeHTML(c.title)}</strong><button class="task-delete" data-action="edit-career" data-id="${escapeHTML(c.id)}" title="Bearbeiten">${icon('edit')}</button></div><small>${escapeHTML(c.detail||'')}</small><span class="pill neutral">${escapeHTML(c.status||'Offen')}</span></div>`).join('')}</div></section></div>`;
}
function renderJournal(){
  const entries=data.journal.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
  return `${pageHeading('GEDANKEN FESTHALTEN','Journal','Ein ruhiger Ort für Reflexion, Ideen und persönliche Notizen.',`<button class="btn primary" data-action="new-journal">${icon('plus')} Eintrag</button>`)}
  <div class="journal-layout"><section class="card journal-editor"><div class="card-head"><div><div class="card-title">Freier Eintrag</div><div class="card-subtitle">Schreibe einen Gedanken auf, bevor er verloren geht.</div></div><span class="pill neutral">Privat · lokal</span></div><form id="journalForm"><input class="field" name="title" placeholder="Titel oder Thema …" maxlength="100" required/><textarea class="textarea-field" name="content" placeholder="Was beschäftigt dich gerade? Was hast du gelernt? Welche Idee möchtest du festhalten?" required></textarea><div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn primary" type="submit">Eintrag speichern ${icon('arrow')}</button></div></form></section>
  <section class="card journal-entries"><div class="card-head"><div><div class="card-title">Deine Einträge</div><div class="card-subtitle">${entries.length} gespeichert</div></div></div>${entries.length?entries.map(e=>`<article class="journal-entry"><small>${escapeHTML(fmtDate(e.date,{day:'numeric',month:'long',year:'numeric'}))}</small><div style="display:flex;align-items:start;gap:8px"><strong style="flex:1">${escapeHTML(e.title)}</strong><button class="task-delete" data-action="delete-journal" data-id="${escapeHTML(e.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div><p>${escapeHTML(e.content)}</p></article>`).join(''):`<div class="empty-state"><strong>Hier ist noch Platz für deinen ersten Eintrag.</strong>Notizen werden nur auf diesem Gerät gespeichert.</div>`}</section></div>`;
}
function renderReview(){
  const week=weekDates(todayISO()),key=week[0],events=week.flatMap(d=>dayEvents(d)),doneEvents=events.filter(isEventDone).length,tasks=data.tasks.filter(t=>week.includes(t.date)),doneTasks=tasks.filter(t=>t.done).length,study=data.studySessions.filter(s=>week.includes(s.date)).reduce((sum,s)=>sum+Number(s.duration||0),0),workouts=data.workoutSessions.filter(s=>week.includes(s.date)).length,review=data.weeklyReviews[key]||{};
  const metric=(n,l)=>`<div class="review-metric"><strong>${n}</strong><small>${l}</small></div>`;
  const fields=[['accomplished','Was hast du erreicht?'],['good','Was lief gut?'],['improve','Was braucht Anpassung?'],['next','Was sind die Prioritäten der nächsten Woche?']];
  return `${pageHeading('REFLEXION OHNE DRUCK','Wochenreview','Ein datenbasierter Rückblick – ergänzt durch deine eigene Einschätzung.',`<button class="btn" data-action="review-export">${icon('download')} Review exportieren</button>`)}
  <section class="card review-hero"><div><div class="eyebrow">Woche ${escapeHTML(shortDate(week[0]))} – ${escapeHTML(shortDate(week[6]))}</div><h2>Was hat diese Woche wirklich bewegt?</h2><div class="micro">Automatisch aus deinen tatsächlichen Einträgen berechnet.</div></div><div class="review-metrics">${metric(`${doneTasks}/${tasks.length}`,'Aufgaben')}${metric(`${doneEvents}/${events.length}`,'Termine abgehakt')}${metric(`${Math.floor(study/60)}h ${study%60}m`,'Lernzeit')}${metric(workouts,'Trainingseinheiten')}</div></section>
  <div class="review-grid">${fields.map(([id,label])=>`<section class="card review-question"><label for="review-${id}">${label}</label><textarea class="textarea-field" id="review-${id}" data-review-field="${id}" placeholder="Deine Beobachtung …">${escapeHTML(review[id]||'')}</textarea></section>`).join('')}</div><div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn primary" data-action="save-review">Wochenreview speichern ${icon('check')}</button></div>`;
}
function renderSettings(){
  return `${pageHeading('PERSÖNLICH & LOKAL','Einstellungen','Deine Daten bleiben standardmäßig in diesem Browser auf diesem Gerät.','')}
  <div class="settings-grid"><section class="card settings-card"><div class="card-head"><div><div class="card-title">Tagesziele</div><div class="card-subtitle">Editierbare Orientierungswerte</div></div></div><div class="setting-row"><div><label for="setting-water">Orientierungswert Trinken</label><small>Milliliter pro Tag, höchstens 4000. Kein medizinischer Bedarf.</small></div><input class="field" type="number" min="250" max="${Math.max(4000,Number(data.settings.waterTarget)||0)}" step="250" id="setting-water" value="${data.settings.waterTarget}"/></div><div class="setting-row"><div><label for="setting-reading">Leseziel</label><small>Minuten pro Tag</small></div><input class="field" type="number" min="1" max="300" step="5" id="setting-reading" value="${data.settings.readingTarget}"/></div><div class="setting-row"><div><label for="setting-name">Anzeigename</label><small>Für die Begrüßung</small></div><input class="field" id="setting-name" maxlength="30" value="${escapeHTML(data.settings.displayName||'Belal')}" style="width:130px"/></div><button class="btn primary" data-action="save-settings">Änderungen speichern ${icon('check')}</button></section>
  <section class="card settings-card"><div class="card-head"><div><div class="card-title">Datensicherung</div><div class="card-subtitle">Ein vollständiges JSON-Backup</div></div></div><p class="micro">Exportiere deine Aufgaben, Routinen, Kalenderänderungen, Trainingsdaten, Lernzeiten, Ziele und Notizen regelmäßig. Import ersetzt den aktuellen Datenbestand.</p><div class="backup-actions"><button class="btn primary" data-action="export-data">${icon('download')} Backup exportieren</button><button class="btn" data-action="import-data">Backup importieren</button><input id="importFile" class="file-input" type="file" accept="application/json,.json"/></div><div class="privacy-note">Lokale Speicherung ist keine Synchronisierung: Andere Geräte sehen deine Daten nicht automatisch. Bewahre exportierte Backups an einem sicheren Ort auf. Es gibt keinen Server und keinen Account-Login.</div></section>
  <section class="card settings-card"><div class="card-head"><div><div class="card-title">Dein Profil</div><div class="card-subtitle">Persönliche Ausgangsdaten</div></div></div><div class="setting-row"><div><label>Schule</label><small>${escapeHTML(data.profile.school)}</small></div></div><div class="setting-row"><div><label>Jahrgang</label><small>${escapeHTML(data.profile.grade)}</small></div></div><div class="setting-row"><div><label>Ziel</label><small>${escapeHTML(data.profile.target)}</small></div></div><div class="setting-row"><div><label>Aktueller Schnitt</label><small>${escapeHTML(data.profile.average)}</small></div><button class="btn small" data-action="edit-profile">Bearbeiten</button></div></section>
  <section class="card settings-card"><div class="card-head"><div><div class="card-title">Installation & Technik</div><div class="card-subtitle">Progressive Web App</div></div><span class="pill petrol">PWA-Paket verfügbar</span></div><p class="micro">Diese Anwendung kann über einen HTTPS-Webhost als PWA installiert werden. Sie bietet App-ähnliche Darstellung, Offline-Cache und lokale Datenspeicherung. Ein Android-Startbildschirm-Widget ist davon getrennt und benötigt native Android-Entwicklung (z. B. Kotlin/Glance) oder eine Widget-App mit eigener Datenanbindung.</p><button class="btn" data-action="pwa-install" id="installButton">Installationsoptionen anzeigen</button><div class="privacy-note">Für die Installation nutze das separate PWA-Paket mit Manifest und Service Worker. Bei lokalem file://-Öffnen ist die Installationsfunktion nicht aktiv; nutze einen HTTPS-Host oder localhost.</div></section></div>`;
}
function renderMore(){return window.BelalLifeOSModules.shell.renderWorkspace();}

function openModal(title,body,submitLabel='Speichern',formId='modalForm'){
  const root=document.getElementById('modalRoot');root.innerHTML=`<div class="modal-backdrop" data-action="backdrop-close"><div class="modal" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}"><div class="modal-head"><h2>${escapeHTML(title)}</h2><button class="modal-close" type="button" data-action="close-modal" aria-label="Schließen">${icon('close')}</button></div><form id="${formId}">${body}<div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Abbrechen</button><button type="submit" class="btn primary">${escapeHTML(submitLabel)} ${icon('check')}</button></div></form></div></div>`;
  const first=root.querySelector('input:not([type=hidden]),textarea,select');if(first)setTimeout(()=>first.focus(),30);
}
function closeModal(){document.getElementById('modalRoot').innerHTML='';}
function field(label,name,value='',type='text',extra='',full=false){return `<div class="form-field ${full?'full':''}"><label for="f-${name}">${escapeHTML(label)}</label><input id="f-${name}" name="${name}" type="${type||'text'}" value="${escapeHTML(value)}" ${extra}/></div>`;}
function selectField(label,name,options,value='',full=false){return `<div class="form-field ${full?'full':''}"><label for="f-${name}">${escapeHTML(label)}</label><select id="f-${name}" name="${name}">${options.map(([v,t])=>`<option value="${escapeHTML(v)}" ${v===value?'selected':''}>${escapeHTML(t)}</option>`).join('')}</select></div>`;}
function textAreaField(label,name,value='',placeholder='',full=true){return `<div class="form-field ${full?'full':''}"><label for="f-${name}">${escapeHTML(label)}</label><textarea id="f-${name}" name="${name}" placeholder="${escapeHTML(placeholder)}">${escapeHTML(value)}</textarea></div>`;}
function openTaskModal(){openModal('Aufgabe hinzufügen',`<div class="form-grid">${field('Aufgabe','title','','text','required maxlength="120"',true)}${field('Datum','date',todayISO(),'date','required')}${selectField('Bereich','area',[['personal','Persönlich'],['school','Schule'],['work','Arbeit'],['fitness','Fitness'],['other','Sonstiges']],'personal')}</div>`);}
function openEventModal(event=null){const e=event||{};const options=[['Allgemein','Allgemein'],['Gym','Gym'],['Tischtennis','Tischtennis'],['Arbeit','Arbeit'],['Unterricht','Unterricht'],['Schule','Schule'],['Privat','Privat']];const body=`<input type="hidden" name="id" value="${escapeHTML(e.id||'')}"/><input type="hidden" name="occurrenceKey" value="${escapeHTML(e.occurrenceKey||'')}"/><input type="hidden" name="recurringId" value="${escapeHTML(e.recurringId||'')}"/><input type="hidden" name="isCustom" value="${e.isCustom?'1':'0'}"/><div class="form-grid">${field('Titel','title',e.title||'','','required maxlength="100"',true)}${field('Datum','date',e.date||plannerDate,'date','required')}${selectField('Kategorie','category',options.map(([v,t])=>[v,t]),e.category||'Allgemein')}${field('Startzeit (optional)','start',e.start||'','time')}${field('Endzeit (optional)','end',e.end||'','time')}${field('Ort / Hinweis','place',e.place||'','text','maxlength="90"',true)}</div><p class="micro">Lässt du die Uhrzeit leer, bleibt der Termin flexibel und wird nicht mit einer erfundenen Zeit versehen.</p>`;openModal(event?'Termin bearbeiten':'Neuen Termin anlegen',body,'Speichern');}
function openHabitModal(habit=null){const h=habit||{};const body=`<input type="hidden" name="id" value="${escapeHTML(h.id||'')}"/><div class="form-grid">${field('Name','name',h.name||'','','required maxlength="70"',true)}${field('Symbol / Zeichen','glyph',h.glyph||'◌','text','maxlength="3"')}${selectField('Art','kind',[['','Automatisch erkennen'],['routine','Routine'],['supplement','Supplement-Check-in']],h.kind||'')}${field('Erinnerung (optional)','remindAt',h.remindAt||'','time')}${textAreaField('Beschreibung','detail',h.detail||'','Wofür steht diese Routine?')}<fieldset class="form-field full hp17-days"><legend>An welchen Tagen? Ohne Auswahl gilt jeder Tag.</legend>${['Mo','Di','Mi','Do','Fr','Sa','So'].map((name,i)=>`<label><input type="checkbox" name="day${i}" value="1" ${(h.days||[]).includes(i)?'checked':''}> ${name}</label>`).join('')}</fieldset></div><p class="micro">Ein Check-in ist nur dein eigenes Protokoll. Life OS empfiehlt keine Supplemente und keine Dosierung. Erinnerungen erscheinen nur, solange die App geöffnet ist.</p>`;openModal(habit?'Routine bearbeiten':'Routine hinzufügen',body);}
function openGoalModal(goal=null){const g=goal||{};const body=`<input type="hidden" name="id" value="${escapeHTML(g.id||'')}"/><div class="form-grid">${field('Ziel','title',g.title||'','','required maxlength="100"',true)}${field('Bereich','area',g.area||'Persönlich','text','maxlength="40"')}${field('Fortschritt in %','progress',g.progress??0,'number','min="0" max="100" step="5"')}${textAreaField('Beschreibung','detail',g.detail||'','Was bedeutet dieses Ziel?')}</div>`;openModal(goal?'Ziel bearbeiten':'Neues Ziel',body);}
function openCareerModal(career=null){const c=career||{};const body=`<input type="hidden" name="id" value="${escapeHTML(c.id||'')}"/><div class="form-grid">${field('Idee / Studienweg','title',c.title||'','','required maxlength="90"',true)}${selectField('Status','status',[['In Erkundung','In Erkundung'],['Interesse','Interesse'],['Zu prüfen','Zu prüfen'],['Zurückgestellt','Zurückgestellt'],['Entschieden','Entschieden']],c.status||'In Erkundung')}${textAreaField('Notiz','detail',c.detail||'','Was möchtest du dazu herausfinden?')}</div>`;openModal(career?'Idee bearbeiten':'Studienidee ergänzen',body);}
function openWorkoutModal(prefill=''){const body=`<div class="form-grid">${field('Datum','date',todayISO(),'date','required')}${selectField('Trainingstyp','type',[['Gym · Brust & Bizeps','Gym · Brust & Bizeps'],['Gym · Beine & Bauch','Gym · Beine & Bauch'],['Gym · Rücken & Trizeps','Gym · Rücken & Trizeps'],['Gym · Push','Gym · Push'],['Gym · Pull','Gym · Pull'],['Tischtennis','Tischtennis'],['Sonstiges','Sonstiges']],'Gym · Rücken & Trizeps')}${field('Einheit / Titel','title','', 'text','maxlength="80"',true)}${textAreaField('Notiz / Belastung','notes','','Wie war die Einheit? Müdigkeit, Technik, Erholung …')}</div><div class="micro" style="margin:7px 0 10px">OPTIONAL · EINE ÜBUNG DOKUMENTIEREN</div><div class="form-grid">${field('Übung','exercise',prefill,'text','maxlength="70"')}${field('Sätze','sets','','number','min="1" max="20"')}${field('Wiederholungen','reps','','text','maxlength="20"')}${field('Gewicht (kg)','weight','','number','min="0" step="0.5"')}</div><div class="micro" style="margin:7px 0 10px">OPTIONAL · WIE WAR DIE EINHEIT?</div><div class="form-grid">${selectField('Gefühl','recovery',[['','Nicht angegeben'],['gut','Gut erholt'],['normal','Normal'],['müde','Müde'],['pause','Regeneration / Pause']],'')}${selectField('Anstrengung','effort',[['','Nicht angegeben'],...Array.from({length:10},(_,i)=>[String(i+1),`${i+1}${i===0?' · sehr leicht':i===9?' · maximal':''}`])],'')}${field('Dauer (Minuten)','duration','','number','min="1" max="600"')}</div>`;openModal('Training protokollieren',body);}
function openStudyModal(){const options=data.subjects.map(s=>[s.id,s.name]);const body=`<div class="form-grid">${field('Datum','date',todayISO(),'date','required')}${selectField('Fach','subjectId',options,data.subjects[0]?.id||'')}${field('Dauer in Minuten','duration','45','number','min="1" max="600" required')}${textAreaField('Inhalt / Notiz','notes','','Was hast du bearbeitet?')}</div>`;openModal('Lernzeit erfassen',body);}
function openAssessmentModal(a=null){const opts=data.subjects.map(s=>[s.id,s.name]);const body=`<input type="hidden" name="id" value="${escapeHTML(a?.id||'')}"/><div class="form-grid">${field('Titel','title',a?.title||'','','required maxlength="90"',true)}${selectField('Typ','type',[['Klausur','Klausur'],['Test','Test'],['Hausaufgabe','Hausaufgabe'],['Abgabe','Abgabe'],['Präsentation','Präsentation'],['Sonstiges','Sonstiges']],a?.type||'Klausur')}${selectField('Fach','subjectId',[['','Ohne Zuordnung'],...opts],a?.subjectId||'')}${field('Datum','date',a?.date||todayISO(),'date','required')}${textAreaField('Notiz','notes',a?.notes||'','Inhalte, Material oder Vorbereitung')}</div>`;openModal(a?'Termin bearbeiten':'Prüfung / Abgabe eintragen',body);}
function openGradeModal(){const body=`<div class="form-grid">${selectField('Fach','subjectId',data.subjects.map(s=>[s.id,s.name]),data.subjects[0]?.id)}${field('Note','grade','','number','min="0.5" max="6" step="0.1" required')}${field('Datum','date',todayISO(),'date','required')}${selectField('Art','type',[['Klausur','Klausur'],['Mündlich','Mündlich'],['Sonstige Leistung','Sonstige Leistung']],'Klausur')}</div><p class="micro">Trage nur echte, zurückgemeldete Noten ein. Die Gesamtnote bleibt ein eigener Ausgangswert.</p>`;openModal('Note erfassen',body);}
function openSubjectModal(subject=null){const s=subject||{};const body=`<input type="hidden" name="id" value="${escapeHTML(s.id||'')}"/><div class="form-grid">${field('Fachname','name',s.name||'','','required maxlength="60"',true)}${selectField('Planungsstatus','track',[['LK geplant','LK geplant'],['schriftlich geplant','schriftlich geplant'],['mögliche Option','mögliche Option'],['noch offen','noch offen'],['festgelegt','festgelegt']],s.track||'noch offen')}${textAreaField('Notizen','notes',s.notes||'','Themen, Ziele, offene Fragen')}</div>`;openModal(subject?'Fach bearbeiten':'Fach hinzufügen',body);}
function openProfileModal(){const body=`<div class="form-grid">${field('Schule','school',data.profile.school,'text','required',true)}${field('Jahrgang','grade',data.profile.grade)}${field('Ziel','target',data.profile.target)}${field('Aktueller Schnitt','average',data.profile.average)}</div><p class="micro">Diese Angaben werden nicht als einzelne Zeugnisnoten interpretiert.</p>`;openModal('Profil bearbeiten',body);}

function openQTTRModal(){const body=`<div class="form-grid">${field('QTTR-Wert','rating',(data.tableTennis.currentRating || ''),'number','min="0" max="3000" required')}${field('Datum','date',todayISO(),'date','required')}</div><p class="micro">Ergänze neue Werte, sobald sie offiziell vorliegen.</p>`;openModal('QTTR aktualisieren',body);bindModalType('qttr');}
function openMatchModal(){const body=`<div class="form-grid">${field('Datum','date',todayISO(),'date','required')}${field('Gegner','opponent','','text','maxlength="70" required')}${selectField('Ergebnis','result',[['Sieg','Sieg'],['Niederlage','Niederlage'],['Offen','Offen']],'Offen')}${field('Spielstand','score','','text','maxlength="30"')}${textAreaField('Performance-Notiz','notes','','Was lief technisch gut? Was möchtest du im nächsten Match verändern?')}</div>`;openModal('Tischtennis-Match erfassen',body);bindModalType('match');}
function openTournamentModal(){const body=`<div class="form-grid">${field('Turnier','name','','text','required maxlength="80"',true)}${field('Datum','date',todayISO(),'date')}${field('Ort','location','','text','maxlength="80"')}${selectField('Status','status',[['Geplant','Geplant'],['Angemeldet','Angemeldet'],['Gespielt','Gespielt'],['Abgesagt','Abgesagt']],'Geplant')}</div>`;openModal('Turnier eintragen',body);bindModalType('tournament');}
function openTTGoalModal(){const body=`<div class="form-grid">${field('Entwicklungsziel','title','','text','required maxlength="90"',true)}${textAreaField('Konkreter Fokus','detail','','z. B. Technik, Beinarbeit, Aufschlag oder Match-Routine')}</div>`;openModal('Tischtennis-Ziel',body);bindModalType('ttgoal');}
function renderTennisSection(){const tt=data.tableTennis;const matchList=tt.matches.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);const tourn=tt.tournaments.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(0,4);const history=tt.ratingHistory.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);return `<section class="card tt-card"><div class="card-head"><div><div class="card-title">Tischtennis</div><div class="card-subtitle">Training, Matches und Technikentwicklung</div></div><div style="display:flex;align-items:center;gap:8px"><span class="pill petrol">QTTR</span><strong class="tt-rating">${tt.currentRating ? `≈ ${tt.currentRating}` : '—'}</strong><button class="btn small" data-action="edit-qttr">Aktualisieren</button></div></div><div class="tt-grid"><div><div class="micro">QTTR-Verlauf</div>${history.map(h=>`<div class="list-row"><span class="list-dot"></span><div><strong>${h.rating} Punkte</strong><small>${shortDate(h.date)} · ${escapeHTML(h.source||'Erfasst')}</small></div></div>`).join('')}</div><div><div class="micro">Matches</div>${matchList.length?matchList.map(m=>`<div class="list-row"><span class="list-dot" data-state="${m.result==='Sieg'?'ok':m.result==='Niederlage'?'bad':'none'}"></span><div><strong>${escapeHTML(m.opponent)} · ${escapeHTML(m.result)}</strong><small>${shortDate(m.date)}${m.score?` · ${escapeHTML(m.score)}`:''}</small></div></div>`).join(''):`<div class="empty-state">Noch keine Matches erfasst.</div>`}<button class="btn small" data-action="tt-add-match">${icon('plus')} Match</button></div><div><div class="micro">Turniere</div>${tourn.length?tourn.map(t=>`<div class="list-row"><span class="list-dot"></span><div><strong>${escapeHTML(t.name)}</strong><small>${t.date?shortDate(t.date):'Datum offen'} · ${escapeHTML(t.location||'Ort offen')} · ${escapeHTML(t.status)}</small></div></div>`).join(''):`<div class="empty-state">Noch keine Turniere eingetragen.</div>`}<button class="btn small" data-action="tt-add-tournament">${icon('plus')} Turnier</button></div><div><div class="micro">Entwicklungsziele</div>${tt.goals.length?tt.goals.map(g=>`<div class="list-row"><span class="list-dot"></span><div><strong>${escapeHTML(g.title)}</strong><small>${escapeHTML(g.detail||'')}</small></div></div>`).join(''):`<div class="empty-state">Noch kein technischer Fokus notiert.</div>`}<button class="btn small" data-action="tt-add-goal">${icon('plus')} Ziel</button></div></div></section>`;}

let modalType='';
function bindModalType(type){modalType=type;const f=document.querySelector('#modalForm');if(f)f.dataset.type=type;}
// Rebind type on modal builders.
const _openTaskModal=openTaskModal;openTaskModal=function(){_openTaskModal();bindModalType('task');};
const _openEventModal=openEventModal;openEventModal=function(e=null){_openEventModal(e);bindModalType('event');};
const _openHabitModal=openHabitModal;openHabitModal=function(h=null){_openHabitModal(h);bindModalType('habit');};
const _openGoalModal=openGoalModal;openGoalModal=function(g=null){_openGoalModal(g);bindModalType('goal');};
const _openCareerModal=openCareerModal;openCareerModal=function(c=null){_openCareerModal(c);bindModalType('career');};
const _openWorkoutModal=openWorkoutModal;openWorkoutModal=function(prefill=''){_openWorkoutModal(prefill);bindModalType('workout');};
const _openStudyModal=openStudyModal;openStudyModal=function(){_openStudyModal();bindModalType('study');};
const _openAssessmentModal=openAssessmentModal;openAssessmentModal=function(a=null){_openAssessmentModal(a);bindModalType('assessment');};
const _openGradeModal=openGradeModal;openGradeModal=function(){_openGradeModal();bindModalType('grade');};
const _openSubjectModal=openSubjectModal;openSubjectModal=function(s=null){_openSubjectModal(s);bindModalType('subject');};
const _openProfileModal=openProfileModal;openProfileModal=function(){_openProfileModal();bindModalType('profile');};

function findEvent(key,custom){
  if(custom){return data.customEvents.find(e=>e.id===key)||null;}
  const [date,id]=key.split('|');const e=dayEvents(date).find(x=>x.recurringId===id);return e||null;
}
function addDeleteControl(type,id){const form=document.querySelector('#modalForm');if(!form)return;const actions=form.querySelector('.modal-actions');const button=document.createElement('button');button.type='button';button.className='btn danger';button.textContent='Löschen';button.dataset.action=`delete-${type}`;button.dataset.id=id;button.style.marginRight='auto';actions.prepend(button);}
function exportJSON(){const blob=new Blob([JSON.stringify({...data,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});downloadBlob(blob,`belal-life-os-backup-${todayISO()}.json`);toast('Backup wurde exportiert.');}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function exportReview(){const week=weekDates(todayISO()),r=data.weeklyReviews[week[0]]||{},events=week.flatMap(d=>dayEvents(d));const txt=`BELAL LIFE OS · WOCHENREVIEW\n${week[0]} bis ${week[6]}\n\nKennzahlen\nAufgaben: ${data.tasks.filter(t=>week.includes(t.date)&&t.done).length}/${data.tasks.filter(t=>week.includes(t.date)).length}\nAbgehakte Termine: ${events.filter(isEventDone).length}/${events.length}\nLernzeit: ${data.studySessions.filter(s=>week.includes(s.date)).reduce((n,s)=>n+Number(s.duration||0),0)} Minuten\nTrainingseinheiten: ${data.workoutSessions.filter(s=>week.includes(s.date)).length}\n\nErreicht\n${r.accomplished||'—'}\n\nWas lief gut\n${r.good||'—'}\n\nAnpassung\n${r.improve||'—'}\n\nNächste Woche\n${r.next||'—'}\n`;downloadBlob(new Blob([txt],{type:'text/plain;charset=utf-8'}),`wochenreview-${week[0]}.txt`);toast('Wochenreview exportiert.');}
function safeImport(raw){const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.tasks)||!Array.isArray(parsed.recurring)||!parsed.settings)throw new Error('Das Backup hat nicht das erwartete Format.');const base=makeDefaultData();data={...base,...parsed,settings:{...base.settings,...parsed.settings},profile:{...base.profile,...parsed.profile},habits:Array.isArray(parsed.habits)?parsed.habits:base.habits,subjects:Array.isArray(parsed.subjects)?parsed.subjects:base.subjects};saveData('Backup importiert.');renderPage();}

// Delegated navigation and actions.
document.addEventListener('click',ev=>{
  const pageEl=ev.target.closest('[data-page]');if(pageEl){ev.preventDefault();setPage(pageEl.dataset.page);return;}
  const muscleEl=ev.target.closest('[data-muscle], [data-muscle-button]');if(muscleEl){const mid=muscleEl.dataset.muscle||muscleEl.dataset.muscleButton;if(mid){selectedMuscle=mid;muscleFocus='Einzelmuskel';muscleHighlights=[mid];updateAnatomySelection();}return;}
  const actionEl=ev.target.closest('[data-action]');if(!actionEl)return;const action=actionEl.dataset.action,id=actionEl.dataset.id;
  if(action==='close-modal'){closeModal();return;}if(action==='backdrop-close'&&ev.target===actionEl){closeModal();return;}
  if(action==='go-planner'){setPage('planner');return;}
  if(action==='go-review'){setPage('review');return;}
  if(action==='finish-day'){const d=todayISO();if(data.dailySummaries.some(x=>x.date===d)){toast('Für heute existiert bereits ein Tagesabschluss.');return;}const tasks=taskItems(d),study=data.studySessions.filter(x=>x.date===d).reduce((n,x)=>n+(+x.duration||0),0),workouts=data.workoutSessions.filter(x=>x.date===d).length,meals=data.nutritionEntries.filter(x=>x.date===d).length,sleep=data.sleepEntries.find(x=>x.date===d)||null;data.dailySummaries.push({date:d,tasksDone:tasks.filter(x=>x.done).length,tasksTotal:tasks.length,studyMinutes:study,workouts,meals,sleepHours:sleep?durationHours(sleep.bedtime,sleep.wake):null,water:waterAmount(d),reading:readingAmount(d),createdAt:new Date().toISOString()});saveData('Tagesanalyse gespeichert.');renderPage();return;}
  if(action==='go-fitness'){setPage('fitness');return;}
  if(action==='go-academics'){setPage('academics');return;}
  if(action==='focus-daily'){document.getElementById('dailyFocus')?.focus();return;}
  if(action==='toggle-task'){const t=data.tasks.find(x=>x.id===id);if(t){t.done=!t.done;saveData();renderPage();}return;}
  if(action==='delete-task'){data.tasks=data.tasks.filter(x=>x.id!==id);saveData('Aufgabe gelöscht.');renderPage();return;}
  if(action==='water-add'){const d=todayISO();data.waterByDate[d]=waterAmount(d)+Number(actionEl.dataset.amount);saveData();renderPage();return;}
  if(action==='reading-add'){const d=todayISO();data.readingByDate[d]=readingAmount(d)+Number(actionEl.dataset.amount);saveData();renderPage();return;}
  if(action==='planner-prev'||action==='planner-next'){const step=action==='planner-prev'?-1:1;if(plannerView==='day')plannerDate=toISO(addDays(plannerDate,step));else if(plannerView==='week')plannerDate=toISO(addDays(plannerDate,step*7));else{const d=fromISO(plannerDate);d.setMonth(d.getMonth()+step);plannerDate=toISO(d);}renderPage();return;}
  if(action==='planner-today'){plannerDate=todayISO();renderPage();return;}
  if(action==='planner-view'){plannerView=actionEl.dataset.view;renderPage();return;}
  if(action==='select-date'){plannerDate=actionEl.dataset.date;plannerView='day';renderPage();return;}
  if(action==='add-event'){openEventModal();return;}
  if(action==='edit-event'){const isCustom=actionEl.dataset.custom==='1';const e=findEvent(actionEl.dataset.key,isCustom);if(e){openEventModal(e);addDeleteControl('event',e.id);}return;}
  if(action==='toggle-event'){const key=actionEl.dataset.key;data.eventChecks[key]=!data.eventChecks[key];saveData();renderPage();return;}
  if(action==='add-habit'){openHabitModal();return;}
  if(action==='edit-habit'){const h=data.habits.find(x=>x.id===id);if(h){openHabitModal(h);addDeleteControl('habit',id);}return;}
  if(action==='toggle-habit'){const d=todayISO();window.BelalLifeOSModules.routineIntelligence.setRoutineState(data,id,d,habitDone(d,id)?'none':'done',d);saveData();renderPage();return;}
  if(action==='log-workout'){openWorkoutModal();return;}if(action==='log-exercise'){openWorkoutModal(actionEl.dataset.exercise||'');return;}
  if(action==='tt-add-match'){openMatchModal();return;}if(action==='tt-add-tournament'){openTournamentModal();return;}if(action==='tt-add-goal'){openTTGoalModal();return;}if(action==='edit-qttr'){openQTTRModal();return;}
  if(action==='anatomy-view'){anatomyView=actionEl.dataset.view;document.querySelectorAll('[data-action="anatomy-view"]').forEach(b=>b.classList.toggle('active',b.dataset.view===anatomyView));document.querySelectorAll('.body-figure').forEach((el,i)=>el.style.opacity=(anatomyView==='front'?i===0:i===1)?'1':'.42');return;}
  if(action==='add-study'){openStudyModal();return;}
  if(action==='add-assessment'){openAssessmentModal();return;}
  if(action==='edit-assessment'){const a=data.assessments.find(x=>x.id===id);if(a){openAssessmentModal(a);addDeleteControl('assessment',id);}return;}
  if(action==='add-grade'){openGradeModal();return;}
  if(action==='add-subject'){openSubjectModal();return;}
  if(action==='edit-subject'){const s=data.subjects.find(x=>x.id===id);if(s)openSubjectModal(s);return;}
  if(action==='add-goal'){openGoalModal();return;}
  if(action==='edit-goal'){const g=data.goals.find(x=>x.id===id);if(g){openGoalModal(g);addDeleteControl('goal',id);}return;}
  if(action==='add-career'){openCareerModal();return;}
  if(action==='edit-career'){const c=data.careerOptions.find(x=>x.id===id);if(c){openCareerModal(c);addDeleteControl('career',id);}return;}
  if(action==='new-journal'){document.querySelector('#journalForm input[name=title]')?.focus();return;}
  if(action==='delete-journal'){data.journal=data.journal.filter(x=>x.id!==id);saveData('Eintrag gelöscht.');renderPage();return;}
  if(action==='save-review'){const week=weekDates(todayISO()),key=week[0];data.weeklyReviews[key]={};document.querySelectorAll('[data-review-field]').forEach(el=>data.weeklyReviews[key][el.dataset.reviewField]=el.value.trim());saveData('Wochenreview gespeichert.');return;}
  if(action==='review-export'){exportReview();return;}
  if(action==='save-settings'){const water=Number(document.getElementById('setting-water')?.value),reading=Number(document.getElementById('setting-reading')?.value),name=document.getElementById('setting-name')?.value.trim();if(!water||water<250||water>Math.max(4000,Number(data.settings.waterTarget)||0)||!reading||reading<1||reading>300){toast('Bitte gültige Tagesziele eintragen.','error');return;}data.settings.waterTarget=water;data.settings.readingTarget=reading;data.settings.displayName=name||'';saveData('Einstellungen gespeichert.');renderPage();return;}
  if(action==='export-data'){exportJSON();return;}
  if(action==='import-data'){document.getElementById('importFile')?.click();return;}
  if(action==='edit-profile'){openProfileModal();return;}
  if(action==='pwa-install'){if(deferredInstallPrompt)deferredInstallPrompt.prompt();else toast('Öffne das Browser-Menü und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.');return;}
  if(action==='quick-add'){openTaskModal();return;}
  if(action.startsWith('delete-')){const type=action.slice(7);if(!confirm('Diesen Eintrag wirklich löschen?'))return;switch(type){case'habit':data.habits=data.habits.filter(x=>x.id!==id);Object.keys(data.habitChecks).forEach(d=>data.habitChecks[d]=(data.habitChecks[d]||[]).filter(x=>x!==id));Object.values(data.routineLog||{}).forEach(day=>{if(day)delete day[id];});break;case'goal':data.goals=data.goals.filter(x=>x.id!==id);break;case'career':data.careerOptions=data.careerOptions.filter(x=>x.id!==id);break;case'assessment':data.assessments=data.assessments.filter(x=>x.id!==id);break;case'event':{const key=document.querySelector('[name=occurrenceKey]')?.value,custom=document.querySelector('[name=isCustom]')?.value==='1';if(custom)data.customEvents=data.customEvents.filter(x=>x.id!==id);else if(key)data.overrides[key]={deleted:true};break;}}closeModal();saveData('Eintrag gelöscht.');renderPage();return;}
});

document.addEventListener('submit',ev=>{
  const form=ev.target;if(!(form instanceof HTMLFormElement))return;ev.preventDefault();const fd=new FormData(form);
  if(form.getAttribute('id')==='quickTaskForm'){const title=String(fd.get('title')||'').trim();if(!title)return;data.tasks.push({id:uid(),title,date:todayISO(),area:'personal',done:false});saveData('Aufgabe hinzugefügt.');renderPage();return;}
  if(form.getAttribute('id')==='journalForm'){const title=String(fd.get('title')||'').trim(),content=String(fd.get('content')||'').trim();if(!title||!content)return;data.journal.push({id:uid(),title,content,date:todayISO(),createdAt:Date.now()});saveData('Journal-Eintrag gespeichert.');renderPage();return;}
  if(form.getAttribute('id')!=='modalForm')return;
  const v=Object.fromEntries(fd.entries());
  switch(form.dataset.type||modalType){
    case'task':data.tasks.push({id:uid(),title:v.title.trim(),date:v.date||todayISO(),area:v.area||'personal',done:false});break;
    case'event':{
      const e={title:v.title.trim(),date:v.date,category:v.category||'Allgemein',start:v.start||'',end:v.end||'',place:v.place||'',kind:(v.start||v.end)?'fixed':'flex',color:v.category==='Arbeit'?'terra':v.category==='Unterricht'?'lav':v.category==='Gym'||v.category==='Tischtennis'?'petrol':'gold'};
      if(v.recurringId&&v.occurrenceKey&&v.date!==v.occurrenceKey.split('|')[0]){data.overrides[v.occurrenceKey]={deleted:true};data.customEvents.push({...e,id:uid()});break;}
      if(v.isCustom==='1'&&v.id){const idx=data.customEvents.findIndex(x=>x.id===v.id);if(idx>=0)data.customEvents[idx]={...data.customEvents[idx],...e};}
      else if(v.recurringId&&v.occurrenceKey){data.overrides[v.occurrenceKey]={...e,deleted:false};}
      else data.customEvents.push({...e,id:uid()});
      break;}
    case'habit':{const old=data.habits.find(x=>x.id===v.id),h={...(old||{createdAt:todayISO()}),id:v.id||uid(),name:v.name.trim(),glyph:v.glyph||'◌',detail:v.detail||'',kind:v.kind||'',remindAt:v.remindAt||'',days:[0,1,2,3,4,5,6].filter(i=>v[`day${i}`])};const i=data.habits.findIndex(x=>x.id===h.id);if(i>=0)data.habits[i]=h;else data.habits.push(h);break;}
    case'goal':{const g={id:v.id||uid(),title:v.title.trim(),area:v.area||'Persönlich',progress:clamp(Number(v.progress)||0,0,100),detail:v.detail||''};const i=data.goals.findIndex(x=>x.id===g.id);if(i>=0)data.goals[i]=g;else data.goals.push(g);break;}
    case'career':{const c={id:v.id||uid(),title:v.title.trim(),status:v.status||'In Erkundung',detail:v.detail||''};const i=data.careerOptions.findIndex(x=>x.id===c.id);if(i>=0)data.careerOptions[i]=c;else data.careerOptions.push(c);break;}
    case'workout':{
      const type=v.type||'Sonstiges',title=v.title.trim()||type;const session={id:uid(),date:v.date||todayISO(),type,title,notes:v.notes||'',recovery:v.recovery||'',...(v.recovery?{recoveryStated:true}:{}),...(Number(v.effort)>0?{effort:Number(v.effort)}:{}),...(Number(v.duration)>0?{duration:Number(v.duration)}:{})};data.workoutSessions.push(session);
      if(v.exercise?.trim()){data.exerciseLogs.push({id:uid(),sessionId:session.id,date:session.date,type,exercise:v.exercise.trim(),sets:Number(v.sets)||0,reps:v.reps||'',weight:Number(v.weight)||0});}break;}
    case'study':{const subject=data.subjects.find(s=>s.id===v.subjectId);data.studySessions.push({id:uid(),date:v.date||todayISO(),subjectId:v.subjectId,subjectName:subject?.name||'',duration:Number(v.duration)||0,notes:v.notes||''});break;}
    case'assessment':{const subject=data.subjects.find(s=>s.id===v.subjectId);const a={id:v.id||uid(),title:v.title.trim(),type:v.type||'Klausur',subjectId:v.subjectId||'',subjectName:subject?.name||'',date:v.date,notes:v.notes||''};const i=data.assessments.findIndex(x=>x.id===a.id);if(i>=0)data.assessments[i]=a;else data.assessments.push(a);break;}
    case'grade':{const subject=data.subjects.find(s=>s.id===v.subjectId);data.grades.push({id:uid(),subjectId:v.subjectId,subjectName:subject?.name||'',grade:Number(v.grade),date:v.date,type:v.type});break;}
    case'subject':{const s={id:v.id||uid(),name:v.name.trim(),track:v.track||'noch offen',detail:data.subjects.find(x=>x.id===v.id)?.detail||'',notes:v.notes||'',tone:'gold'};const i=data.subjects.findIndex(x=>x.id===s.id);if(i>=0)data.subjects[i]=s;else data.subjects.push(s);break;}
    case'profile':data.profile={...data.profile,school:v.school,grade:v.grade,target:v.target,average:v.average};break;
    case'qttr':{const rating=Number(v.rating);data.tableTennis.currentRating=rating;data.tableTennis.ratingHistory.push({date:v.date||todayISO(),rating,source:'Manuell erfasst'});break;}
    case'match':data.tableTennis.matches.push({id:uid(),date:v.date||todayISO(),opponent:v.opponent.trim(),result:v.result,score:v.score||'',notes:v.notes||''});break;
    case'tournament':data.tableTennis.tournaments.push({id:uid(),name:v.name.trim(),date:v.date||'',location:v.location||'',status:v.status||'Geplant'});break;
    case'ttgoal':data.tableTennis.goals.push({id:uid(),title:v.title.trim(),detail:v.detail||''});break;
  }
  closeModal();saveData('Änderungen gespeichert.');renderPage();
});

document.addEventListener('input',ev=>{
  if(ev.target.id==='dailyFocus'){todayRecord().focus=ev.target.value;saveData();}
  if(ev.target.id==='muscleFocus'){muscleFocus=ev.target.value;muscleHighlights=musclesForRoutine();updateAnatomySelection();}
});
document.addEventListener('change',ev=>{
  if(ev.target.id==='importFile'){
    const file=ev.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{safeImport(String(reader.result));}catch(err){toast(err.message||'Import fehlgeschlagen.','error');}};reader.readAsText(file);ev.target.value='';
  }
});
let deferredInstallPrompt=null;
window.addEventListener('beforeinstallprompt',ev=>{ev.preventDefault();deferredInstallPrompt=ev;const b=document.getElementById('installButton');if(b){b.disabled=false;b.textContent='App installieren';}});
window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;toast('Belal Life OS wurde installiert.');});

document.getElementById('quickAdd')?.addEventListener('click',()=>openTaskModal());

// Additional Athlete Pro / Life OS areas. Entries are stored locally and are never fabricated.
data.nutritionEntries = Array.isArray(data.nutritionEntries)?data.nutritionEntries:[];
data.sleepEntries = Array.isArray(data.sleepEntries)?data.sleepEntries:[];
data.financeEntries = Array.isArray(data.financeEntries)?data.financeEntries:[];
data.dailySummaries = Array.isArray(data.dailySummaries)?data.dailySummaries:[];
data.savingsGoals = Array.isArray(data.savingsGoals)?data.savingsGoals:[];
function moduleEntryDate(v){return v?fmtDate(v,{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'Datum offen';}
function durationHours(bed,wake){if(!bed||!wake)return null;const [bh,bm]=bed.split(':').map(Number),[wh,wm]=wake.split(':').map(Number);let mins=wh*60+wm-(bh*60+bm);if(mins<0)mins+=1440;return mins/60;}
function sleepMinutes(x){const h=durationHours(x.bedtime,x.wake);return h===null?null:Math.round(h*60);}
function renderSleepAnalytics(){
 const recent=data.sleepEntries.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).slice(-7);
 const valid=recent.map(x=>({x,m:sleepMinutes(x)})).filter(o=>o.m!==null);
 const avg=valid.length?valid.reduce((n,o)=>n+o.m,0)/valid.length:null;
 const phase=recent.reduce((a,x)=>({deep:a.deep+(+x.deep||0),rem:a.rem+(+x.rem||0),light:a.light+(+x.light||0),awake:a.awake+(+x.awake||0)}),{deep:0,rem:0,light:0,awake:0});
 const total=phase.deep+phase.rem+phase.light+phase.awake;
 const phaseBar=total?`<div class="sleep-timeline"><span class="sleep-stage deep" style="width:${phase.deep/total*100}%"></span><span class="sleep-stage rem" style="width:${phase.rem/total*100}%"></span><span class="sleep-stage light" style="width:${phase.light/total*100}%"></span><span class="sleep-stage awake" style="width:${phase.awake/total*100}%"></span></div><div class="sleep-legend"><span><i class="deep"></i>Tiefschlaf</span><span><i class="rem"></i>REM</span><span><i class="light"></i>Leicht</span><span><i class="awake"></i>Wach</span></div>`:`<div class="analysis-warning">Für die Phasenverteilung fehlen noch vollständige Schlafphasendaten. Die Dauer-Auswertung funktioniert unabhängig davon.</div>`;
 return `<section class="card analysis-card"><div class="analysis-kicker">Letzte 7 erfasste Nächte</div><div class="analysis-big">${avg===null?'—':(avg/60).toFixed(1).replace('.',',')+' h'}</div><div class="analysis-note">Durchschnittliche Schlafdauer · ${valid.length} von ${recent.length} Nächten mit gültiger Zeitangabe</div>${chart({items:recent.map(x=>{const m=sleepMinutes(x);return {text:moduleEntryDate(x.date),tick:(x.date||'').slice(8)+'.'+(x.date||'').slice(5,7)+'.',value:m===null?null:m/60};}),label:'Schlafdauer',unit:' h',column:'Nacht',table:false,empty:'Noch keine Nacht mit Zeiten.'})}${phaseBar}</section>`;
}
function renderSleep(){
 const items=data.sleepEntries.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,12);
 const durations=data.sleepEntries.map(x=>durationHours(x.bedtime,x.wake)).filter(x=>x!==null);const avg=durations.length?nfmt(durations.reduce((a,b)=>a+b,0)/durations.length,1):null;
 return `${pageHeading('ATHLETE OS · RECOVERY','Schlaf & Erholung','Schlafprotokoll mit Zeiten, Schlafphasen und subjektiver Erholung. Alle Werte stammen aus deinen Einträgen.','')}
 <div class="module-stats"><div class="module-stat"><small>Protokollierte Nächte</small><strong>${data.sleepEntries.length}</strong></div><div class="module-stat"><small>Ø Schlafdauer</small><strong>${avg?avg+' h':'—'}</strong></div><div class="module-stat"><small>Letzte Erfassung</small><strong class="is-text">${items.length?moduleEntryDate(items[0].date):'—'}</strong></div></div>
 <section class="card module-form"><div class="card-head"><div><div class="card-title">Schlaf erfassen</div><div class="card-subtitle">Trage die Nacht ein, die am angegebenen Datum geendet hat.</div></div><span class="pill lav">Recovery</span></div>
 <div class="sleep-form-intro">${icon('moon')}<span>Stelle deine Nacht Schritt für Schritt ein. Die Schlafdauer wird automatisch aus Schlafenszeit und Aufwachzeit berechnet.</span></div><form id="sleepForm" class="module-form-grid"><div><label>Datum des Aufwachens</label><input aria-label="Datum des Aufwachens" type="date" name="date" value="${todayISO()}" required></div><div><label>Erholung</label><select aria-label="Erholung" name="quality"><option value="">Nicht angegeben</option><option>Erholt</option><option>Okay</option><option>Müde</option></select></div><div><label>Schlafenszeit</label><input aria-label="Schlafenszeit" type="time" name="bedtime" required></div><div><label>Aufwachzeit</label><input aria-label="Aufwachzeit" type="time" name="wake" required></div><div><label>Einschlafdauer (Minuten)</label><div class="number-wheel"><button type="button" data-step="down" data-target="latency" aria-label="latency verringern">${icon('minus')}</button><input type="number" name="latency" min="0" max="300" placeholder="z. B. 15" inputmode="numeric"><button type="button" data-step="up" data-target="latency" aria-label="latency erhöhen">${icon('plus')}</button></div></div><div><label>Wachphasen (Anzahl)</label><div class="number-wheel"><button type="button" data-step="down" data-target="awakenings" aria-label="awakenings verringern">${icon('minus')}</button><input type="number" name="awakenings" min="0" max="30" placeholder="z. B. 1" inputmode="numeric"><button type="button" data-step="up" data-target="awakenings" aria-label="awakenings erhöhen">${icon('plus')}</button></div></div><div><label>Tiefschlaf (optional, min)</label><div class="number-wheel"><button type="button" data-step="down" data-target="deep" aria-label="deep verringern">${icon('minus')}</button><input type="number" name="deep" min="0" max="1000" placeholder="—" inputmode="numeric"><button type="button" data-step="up" data-target="deep" aria-label="deep erhöhen">${icon('plus')}</button></div></div><div><label>REM-Schlaf (optional, min)</label><div class="number-wheel"><button type="button" data-step="down" data-target="rem" aria-label="rem verringern">${icon('minus')}</button><input type="number" name="rem" min="0" max="1000" placeholder="—" inputmode="numeric"><button type="button" data-step="up" data-target="rem" aria-label="rem erhöhen">${icon('plus')}</button></div></div><div><label>Leichtschlaf (optional, min)</label><div class="number-wheel"><button type="button" data-step="down" data-target="light" aria-label="light verringern">${icon('minus')}</button><input type="number" name="light" min="0" max="1000" placeholder="—" inputmode="numeric"><button type="button" data-step="up" data-target="light" aria-label="light erhöhen">${icon('plus')}</button></div></div><div><label>Wachphasen (optional, min)</label><div class="number-wheel"><button type="button" data-step="down" data-target="awake" aria-label="awake verringern">${icon('minus')}</button><input type="number" name="awake" min="0" max="1000" placeholder="—" inputmode="numeric"><button type="button" data-step="up" data-target="awake" aria-label="awake erhöhen">${icon('plus')}</button></div></div><div class="full"><label>Notiz (optional)</label><textarea aria-label="Notiz (optional)" name="notes" placeholder="Wie fühlst du dich heute? Was könnte deine Erholung beeinflusst haben?"></textarea></div><div class="full"><button class="btn primary" type="submit">Schlaf speichern</button></div></form></section>
 <div class="analysis-grid">${renderSleepAnalytics()}<section class="card analysis-card"><div class="analysis-kicker">Schlafphasen · letzte 7 Nächte</div><div class="analysis-big">${data.sleepEntries.length?data.sleepEntries.filter(x=>(+x.deep||0)+(+x.rem||0)+(+x.light||0)>0).length:'0'}</div><div class="analysis-note">Nächte mit mindestens einer eingetragenen Schlafphase. Phasen werden nicht geschätzt.</div><div class="analysis-warning">Die Balken zeigen nur die von dir eingegebenen Werte. Ohne Wearable-Daten bleiben Schlafphasen optional.</div></section></div>
 <div class="module-subtitle">Schlafverlauf</div>${items.length?`<div class="module-list">${items.map(x=>{const h=durationHours(x.bedtime,x.wake);return `<div class="module-row"><div><strong>${moduleEntryDate(x.date)}${x.quality?` · ${escapeHTML(x.quality)}`:''}</strong><small>${escapeHTML(x.bedtime)} – ${escapeHTML(x.wake)} · ${h===null?'Dauer offen':h.toFixed(1)+' h'}${x.latency?` · Einschlafen ${x.latency} min`:''}${x.awakenings?` · ${x.awakenings} Wachphasen`:''}${x.notes?' · '+escapeHTML(x.notes):''}${x.deep||x.rem||x.light?` · Phasen: Tief ${x.deep||0} / REM ${x.rem||0} / Leicht ${x.light||0} min`:''}</small></div><button class="module-delete" data-action="remove-sleep" data-id="${escapeHTML(x.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div>`}).join('')}</div>`:`<div class="module-empty">Noch keine Schlafdaten vorhanden. Es werden keine Schlafwerte geschätzt oder ergänzt.</div>`}`;
}
function renderFinance(){
 const items=data.financeEntries.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,15);const month=todayISO().slice(0,7);const current=data.financeEntries.filter(x=>(x.date||'').startsWith(month));const income=current.filter(x=>x.type==='Einnahme').reduce((n,x)=>n+Number(x.amount||0),0);const expense=current.filter(x=>x.type==='Ausgabe').reduce((n,x)=>n+Number(x.amount||0),0);
 return `${pageHeading('LIFE OS · FINANZEN','Finanzen','Einnahmen, Ausgaben und Sparziele transparent erfassen.','')}
 <div class="module-stats"><div class="module-stat"><small>Einnahmen · Monat</small><strong>${income.toFixed(2).replace('.',',')} €</strong></div><div class="module-stat"><small>Ausgaben · Monat</small><strong>${expense.toFixed(2).replace('.',',')} €</strong></div><div class="module-stat"><small>Saldo · Monat</small><strong>${(income-expense).toFixed(2).replace('.',',')} €</strong></div></div>
 <section class="card module-form"><div class="card-head"><div><div class="card-title">Buchung hinzufügen</div><div class="card-subtitle">Nur deine tatsächlich erfassten Einnahmen und Ausgaben.</div></div><span class="pill">Finance</span></div><form id="financeForm" class="module-form-grid"><div><label>Datum</label><input aria-label="Datum" type="date" name="date" value="${todayISO()}" required></div><div><label>Art</label><select aria-label="Art" name="type"><option>Einnahme</option><option>Ausgabe</option></select></div><div class="full"><label>Bezeichnung</label><input aria-label="Bezeichnung" name="title" placeholder="z. B. Aufwandsentschädigung, Fahrtkosten …" required></div><div><label>Betrag (€)</label><input aria-label="Betrag (€)" type="number" name="amount" min="0.01" max="100000" step="0.01" required></div><div><label>Kategorie</label><select aria-label="Kategorie" name="category"><option>Alltag</option><option>Schule</option><option>Mobilität</option><option>Sport</option><option>Arbeit</option><option>Sparen</option><option>Sonstiges</option></select></div><div class="full"><button class="btn primary" type="submit">Buchung speichern</button></div></form></section>
 <div class="module-subtitle">Letzte Buchungen</div>${items.length?`<div class="module-list">${items.map(x=>`<div class="module-row"><div><strong>${escapeHTML(x.title)} · ${escapeHTML(x.type)}</strong><small>${moduleEntryDate(x.date)} · ${escapeHTML(x.category||'Alltag')}</small></div><span class="row-value" data-state="${x.type==='Einnahme'?'ok':'none'}">${x.type==='Einnahme'?'+':'−'}${Number(x.amount).toFixed(2).replace('.',',')} €</span><button class="module-delete" data-action="remove-finance" data-id="${escapeHTML(x.id)}" aria-label="Buchung löschen">${icon('trash')}</button></div>`).join('')}</div>`:`<div class="module-empty">Noch keine Buchungen vorhanden. Der Monatsüberblick beginnt mit deinem ersten Eintrag.</div>`}`;
}
const oldRenderPage = renderPage;
renderPage = function(){
 if(activePage==='nutrition'||activePage==='sleep'||activePage==='finance'){
  const map={nutrition:renderNutrition,sleep:renderSleep,finance:renderFinance};
  document.getElementById('appContent').innerHTML=map[activePage]();navIconMarkup();
 }else oldRenderPage();
};
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-step][data-target]');if(!b)return;const form=b.closest('form');const input=form?.querySelector(`[name="${b.dataset.target}"]`);if(!input)return;const min=Number(input.min||0),max=Number(input.max||1000),step=Number(input.step||1);let value=input.value===''?0:Number(input.value);value=Math.max(min,Math.min(max,value+(b.dataset.step==='up'?step:-step)));input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));});
document.addEventListener('submit',ev=>{
 const f=ev.target;if(!(f instanceof HTMLFormElement))return;const fd=new FormData(f);
 if(f.id==='nutritionForm'){data.nutritionEntries.push({id:uid(),date:String(fd.get('date')),meal:String(fd.get('meal')),foods:String(fd.get('foods')).trim(),portion:String(fd.get('portion')||'').trim(),foodGroups:fd.getAll('foodGroups').map(String),notes:String(fd.get('notes')||'').trim()});saveData('Mahlzeit gespeichert.');renderPage();}
 if(f.id==='sleepForm'){data.sleepEntries.push({id:uid(),date:String(fd.get('date')),bedtime:String(fd.get('bedtime')),wake:String(fd.get('wake')),quality:String(fd.get('quality')),...Object.fromEntries(['latency','awakenings','deep','rem','light','awake'].map(key=>[key,String(fd.get(key)??'').trim()===''?null:Number(fd.get(key))])),notes:String(fd.get('notes')||'').trim()});saveData('Schlafprotokoll gespeichert.');renderPage();}
 if(f.id==='financeForm'){const amt=Number(fd.get('amount'));if(!(amt>0)){toast('Bitte einen gültigen Betrag eintragen.','error');return;}data.financeEntries.push({id:uid(),date:String(fd.get('date')),type:String(fd.get('type')),title:String(fd.get('title')).trim(),amount:amt,category:String(fd.get('category'))});saveData('Buchung gespeichert.');renderPage();}
});
document.addEventListener('click',ev=>{
 const add=ev.target.closest('[data-action="add-food-to-meal"]');
 if(add){const input=document.getElementById('foodSearch'),grams=document.getElementById('foodGrams'),food=foodCatalog.findFood(input?.value,data),amount=num(grams?.value);if(!food){toast('Lebensmittel nicht gefunden. Bitte einen Vorschlag aus der Liste wählen.','error');return;}if(!(amount>0)){toast('Bitte eine gültige Gramm- oder Milliliterzahl eingeben.','error');return;}nutritionDraft.push({name:food.n,grams:amount,kcal:food.k,p:food.p,c:food.c,f:food.f,b:food.b,source:food.own?'label':'table'});document.getElementById('foodDraftArea').innerHTML=nutritionDraftMarkup();input.value='';grams.value='100';return;}
 const rem=ev.target.closest('[data-food-remove]');if(rem){nutritionDraft.splice(Number(rem.dataset.foodRemove),1);document.getElementById('foodDraftArea').innerHTML=nutritionDraftMarkup();return;}
});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-action^="remove-"]');if(!b)return;const id=b.dataset.id;if(b.dataset.action==='remove-nutrition'){data.nutritionEntries=data.nutritionEntries.filter(x=>x.id!==id);saveData('Mahlzeit gelöscht.');renderPage();}if(b.dataset.action==='remove-sleep'){data.sleepEntries=data.sleepEntries.filter(x=>x.id!==id);saveData('Schlafeintrag gelöscht.');renderPage();}if(b.dataset.action==='remove-finance'){data.financeEntries=data.financeEntries.filter(x=>x.id!==id);saveData('Buchung gelöscht.');renderPage();}});

// Initial boot.


  
// ===== Belal Life OS · expanded analytics and planning layer =====
// All values remain local to this browser. No synthetic measurements are created.
data.bodyWeightEntries = Array.isArray(data.bodyWeightEntries) ? data.bodyWeightEntries : [];
data.reminders = Array.isArray(data.reminders) ? data.reminders : [];
data.trainingPlans = Array.isArray(data.trainingPlans) ? data.trainingPlans : [];
data.trainingPlanChecks = data.trainingPlanChecks || {};
data.supplementChecks = data.supplementChecks || {};
data.periodReports = data.periodReports || {weekly:{},monthly:{},yearly:{}};
data.periodReports.weekly = data.periodReports.weekly || {};
data.periodReports.monthly = data.periodReports.monthly || {};
data.periodReports.yearly = data.periodReports.yearly || {};
data.settings = data.settings || {};
if (!('backgroundImage' in data.settings)) data.settings.backgroundImage = '';

const nutritionRefs = {
 protein:'https://www.dge.de/wissenschaft/referenzwerte/protein/',
 recommendations:'https://www.dge.de/gesunde-ernaehrung/gut-essen-und-trinken/dge-empfehlungen/',
 vitaminD:'https://www.dge.de/wissenschaft/referenzwerte/vitamin-d/',
 fibre:'https://www.dge.de/wissenschaft/referenzwerte/ballaststoffe/',
 sleep:'https://gesund.bund.de/schlafstoerungen',
 creatine:'https://www.healthychildren.org/English/healthy-living/sports/Pages/Performance-Enhancing-Substances.aspx'
};
function nfmt(v,d=0){return Number(v||0).toLocaleString('de-DE',{maximumFractionDigits:d,minimumFractionDigits:d});}
function num(v){const x=Number(v);return Number.isFinite(x)?x:0;}
function datesBetween(start,end){const out=[];let d=fromISO(start),last=fromISO(end);for(let i=0;i<1500&&d<=last;i++){out.push(toISO(d));d=addDays(toISO(d),1);}return out;}
function allKnownDates(){const groups=[data.dailySummaries,data.nutritionEntries,data.sleepEntries,data.workoutSessions,data.studySessions,data.bodyWeightEntries,data.tasks];const found=groups.flat().map(x=>x.date).filter(Boolean).sort();return found;}
function sumInRange(arr,start,end,key){return arr.filter(x=>x.date>=start&&x.date<=end).reduce((s,x)=>s+num(x[key]),0);}
function reportStats(start,end){
 const days=datesBetween(start,end),meals=data.nutritionEntries.filter(x=>x.date>=start&&x.date<=end),sleep=data.sleepEntries.filter(x=>x.date>=start&&x.date<=end);
 const durations=sleep.map(x=>durationHours(x.bedtime,x.wake)).filter(x=>x!==null);
 return {start,end,days:days.length,loggedMeals:meals.length,kcal:meals.reduce((s,x)=>s+num(x.kcal),0),protein:meals.reduce((s,x)=>s+num(x.protein),0),carbs:meals.reduce((s,x)=>s+num(x.carbs),0),fat:meals.reduce((s,x)=>s+num(x.fat),0),workouts:data.workoutSessions.filter(x=>x.date>=start&&x.date<=end).length,studyMinutes:sumInRange(data.studySessions,start,end,'duration'),sleepAverage:durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:null,water:days.reduce((s,d)=>s+waterAmount(d),0),reading:days.reduce((s,d)=>s+readingAmount(d),0),weightFirst:data.bodyWeightEntries.filter(x=>x.date>=start&&x.date<=end).sort((a,b)=>a.date.localeCompare(b.date))[0]?.weight??null,weightLast:data.bodyWeightEntries.filter(x=>x.date>=start&&x.date<=end).sort((a,b)=>a.date.localeCompare(b.date)).slice(-1)[0]?.weight??null};
}
function computePeriodArchives(){
 const known=allKnownDates(); if(!known.length)return;
 const first=fromISO(known[0]),today=fromISO(todayISO());
 const startYear=first.getFullYear(),endYear=today.getFullYear();
 for(let y=startYear;y<=endYear;y++){
  const ys=`${y}-01-01`,ye=y===endYear?todayISO():`${y}-12-31`;
  data.periodReports.yearly[y]=reportStats(ys,ye);
  for(let m=0;m<12;m++){
   const ms=new Date(y,m,1,12),me=new Date(y,m+1,0,12);if(ms>today)continue;
   const key=`${y}-${String(m+1).padStart(2,'0')}`;data.periodReports.monthly[key]=reportStats(toISO(ms),toISO(me>today?today:me));
  }
 }
 let cursor=mondayOf(known[0]);
 for(let i=0;i<800;i++){
  const ws=toISO(cursor),weDate=addDays(ws,6);if(fromISO(ws)>today)break;
  const we=toISO(weDate>today?today:weDate);data.periodReports.weekly[ws]=reportStats(ws,we);cursor=addDays(ws,7);
 }
}
const _saveDataWithReports=saveData;
saveData=function(message=''){
 try{computePeriodArchives();}catch(e){console.warn('Period archive update:',e);}
 _saveDataWithReports(message);
};
computePeriodArchives();

const WEEK_DAYS=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
function weekColumns(values,label,unit){return chart({items:values.map((value,i)=>({text:WEEK_DAYS[i],tick:WEEK_DAYS[i].slice(0,2),value})),label,unit,digits:0,column:'Tag',table:false,empty:'Diese Woche noch keine Werte.'});}
// Food table, own foods and meal totals: src/data/food-catalog.js
const foodCatalog=window.BelalLifeOSModules.foodCatalog;
const mealValue=(item,key,digits=1)=>item[key]===null||item[key]===undefined?'—':nfmt(item[key]*item.grams/100,digits);
let nutritionDraft=[];
function nutritionDraftMarkup(){const t=foodCatalog.mealTotals(nutritionDraft),show=(v,d=1)=>v===null?'—':nfmt(v,d);return `<div class="food-draft-list">${nutritionDraft.length?nutritionDraft.map((x,i)=>`<div class="food-draft-row"><span><b>${escapeHTML(x.name)}</b><small>${nfmt(x.grams)} g · ${mealValue(x,'kcal',0)} kcal · P ${mealValue(x,'p')} g · KH ${mealValue(x,'c')} g · F ${mealValue(x,'f')} g · Ballaststoffe ${mealValue(x,'b')} g${x.source==='label'?' · Packungswerte':''}</small></span><button type="button" class="module-delete" data-food-remove="${i}" aria-label="${escapeHTML(x.name)} entfernen">${icon('close')}</button></div>`).join(''):'<p class="food-empty">Noch keine Lebensmittel hinzugefügt.</p>'}${nutritionDraft.length?`<div class="food-draft-total"><b>Gesamte Mahlzeit</b><strong>${show(t.kcal,0)} kcal</strong><span>Protein ${show(t.protein)} g · Kohlenhydrate ${show(t.carbs)} g · Fett ${show(t.fat)} g · Ballaststoffe ${show(t.fiber)} g</span>${nutritionDraft.length&&Object.values(t).includes(null)?'<span>„—“: Mindestens ein Lebensmittel hat hierfür keinen Wert. Die Summe bleibt deshalb offen.</span>':''}</div>`:''}</div>`;}
function renderNutrition(){
 const today=todayISO(),week=weekDates(today),todayMeals=data.nutritionEntries.filter(x=>x.date===today).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
 const macroTotal=k=>{const a=todayMeals.filter(x=>x[k]!==null&&x[k]!==undefined);return a.length?a.reduce((s,x)=>s+num(x[k]),0):null;};const sums={kcal:macroTotal('kcal'),protein:macroTotal('protein'),carbs:macroTotal('carbs'),fat:macroTotal('fat')};
 const weekData=week.map(d=>{const m=data.nutritionEntries.filter(x=>x.date===d);const total=k=>{const a=m.filter(x=>x[k]!==null&&x[k]!==undefined);return a.length?a.reduce((s,x)=>s+num(x[k]),0):null;};return {k:total('kcal'),p:total('protein'),c:total('carbs'),f:total('fat')};});
 const recent=data.nutritionEntries.slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,20);
 const foods=todayMeals.map(x=>x.foods.toLowerCase()).join(' ');
 const groups=[['Gemüse','gemüse|salat|tomat|gurke|brokkoli|karotte|paprika'],['Obst','obst|apfel|banane|beere|orange|birne'],['Vollkorn/Getreide','vollkorn|hafer|reis|nudel|brot|müsli'],['Eiweißquellen','skyr|quark|joghurt|milch|ei|hähnchen|fisch|tofu|linsen|bohnen|kichererbse'],['Nüsse/Samen','nuss|mandel|walnuss|samen|chia|leinsamen']];
 const diversity=groups.filter(([n,re])=>new RegExp(re).test(foods)).map(x=>x[0]);
 return `${pageHeading('ATHLETE OS · ERNÄHRUNG','Ernährung & Versorgung','Lebensmittel und eingetragene Makronährstoffe dokumentieren – ohne Kalorienziele, Defizitwertung oder automatische Mangel-Diagnosen.','')}
 <div class="extra-stat-grid"><div class="extra-stat"><small>Heute · Energie erfasst</small><strong>${sums.kcal===null?'—':nfmt(sums.kcal,0)} <em>${sums.kcal===null?'':'kcal'}</em></strong><span>Schätzung aus erkannten Portionen</span></div><div class="extra-stat"><small>Heute · Protein erfasst</small><strong>${sums.protein===null?'—':nfmt(sums.protein,1)} <em>${sums.protein===null?'':'g'}</em></strong><span>Nur aus deinen eingetragenen Portionen</span></div><div class="extra-stat"><small>Heute · Kohlenhydrate</small><strong>${sums.carbs===null?'—':nfmt(sums.carbs,1)} <em>${sums.carbs===null?'':'g'}</em></strong><span>Keine Schätzung fehlender Werte</span></div><div class="extra-stat"><small>Heute · Fett</small><strong>${sums.fat===null?'—':nfmt(sums.fat,1)} <em>${sums.fat===null?'':'g'}</em></strong><span>Qualität zählt ebenfalls</span></div><div class="extra-stat"><small>Mahlzeiten erfasst</small><strong>${todayMeals.length}</strong><span>Heute · ${data.nutritionEntries.length} insgesamt</span></div></div>
 <div class="extra-two-col"><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Mahlzeit erfassen</h3><p>Lebensmittel auswählen und Grammzahl eingeben. Energie und Makros werden automatisch geschätzt.</p></div></div><form id="nutritionEntryForm" class="extra-form"><div class="extra-form-two"><label>Datum<input name="date" type="date" value="${today}" required></label><label>Mahlzeit<select name="meal"><option>Frühstück</option><option>Mittagessen</option><option>Abendessen</option><option>Snack</option><option>Vor dem Training</option><option>Nach dem Training</option></select></label></div><label>Uhrzeit (optional)<input name="time" type="time"></label><div class="food-add-line"><label>Lebensmittel suchen<input id="foodSearch" list="foodOptions" placeholder="z. B. Haferflocken, Skyr, Hähnchen …" autocomplete="off"><datalist id="foodOptions">${[...foodCatalog.customFoods(data),...foodCatalog.FOODS].map(f=>`<option value="${escapeHTML(f.n)}"></option>`).join('')}</datalist></label><label>Menge (g/ml)<input id="foodGrams" type="number" min="1" max="3000" step="1" value="100" inputmode="decimal"></label><button type="button" class="btn" data-action="add-food-to-meal">${icon('plus')} Hinzufügen</button></div><div id="foodDraftArea">${nutritionDraftMarkup()}</div><label>Oder nur beschreiben<input name="description" maxlength="200" placeholder="z. B. Nudelauflauf in der Mensa"><small class="ai11-form-hint">Für Mahlzeiten ohne genaue Mengen. Nährwerte bleiben dann offen und werden nicht erfunden.</small></label><div class="ai11-nutrition-tags"><label>Lebensmittelgruppen (optional)</label><div class="ai11-food-tags"><label><input type="checkbox" name="foodGroups" value="fruit"> Obst</label><label><input type="checkbox" name="foodGroups" value="vegetables"> Gemüse</label><label><input type="checkbox" name="foodGroups" value="grains"> Getreide / Vollkorn</label><label><input type="checkbox" name="foodGroups" value="dairy"> Milchprodukte / Alternativen</label><label><input type="checkbox" name="foodGroups" value="protein"> Eiweißquellen</label><label><input type="checkbox" name="foodGroups" value="legumes"> Hülsenfrüchte</label><label><input type="checkbox" name="foodGroups" value="nuts"> Nüsse / Samen</label></div><small class="ai11-form-hint">Nur zur Protokollierung. Keine Bewertung von Kalorien oder Körpergewicht.</small></div><label>Notiz<textarea name="notes" rows="2" placeholder="Marke, Zubereitung oder Besonderheiten …"></textarea></label><button class="btn primary" type="submit">${icon('plus')} Mahlzeit speichern</button><p class="extra-fineprint">Die integrierte Lebensmittelliste nutzt typische Durchschnittswerte je 100 g/ml. Produktetikett und konkrete Zubereitung sind genauer.</p></form><details class="hp17-own-food"><summary>Eigenes Lebensmittel von der Packung</summary><form id="customFoodForm" class="extra-form"><label>Name<input name="name" maxlength="60" required placeholder="z. B. Müsliriegel, Marke"></label><div class="extra-form-three">${[['kcal','Energie (kcal)'],['protein','Eiweiß (g)'],['carbs','Kohlenhydrate (g)'],['fat','Fett (g)'],['fiber','Ballaststoffe (g)']].map(([key,label])=>`<label>${label}<input name="${key}" inputmode="decimal" maxlength="6" placeholder="offen"></label>`).join('')}</div><p class="extra-fineprint">Werte pro 100 g oder 100 ml, so wie sie auf der Packung stehen. Was fehlt, lässt du leer.</p><button class="btn" type="submit">Lebensmittel speichern</button></form>${foodCatalog.customFoods(data).length?`<div class="extra-entry-list">${foodCatalog.customFoods(data).map(f=>`<div class="extra-entry"><div><strong>${escapeHTML(f.n)}</strong><small>pro 100 g: ${[['k','kcal',0],['p','g Eiweiß',1],['c','g Kohlenhydrate',1],['f','g Fett',1],['b','g Ballaststoffe',1]].filter(([key])=>f[key]!==null).map(([key,unit,d])=>`${nfmt(f[key],d)} ${unit}`).join(' · ')}</small></div><button class="module-delete" data-action="remove-food" data-id="${escapeHTML(f.id)}" aria-label="${escapeHTML(f.n)} löschen">${icon('trash')}</button></div>`).join('')}</div>`:''}</details></section>
 <section class="card extra-panel"><div class="extra-panel-title"><div><h3>Ernährungsqualität</h3><p>Lebensmittelgruppen, die in deinen heutigen Beschreibungen erkannt wurden.</p></div></div><div class="extra-chips">${groups.map(([name])=>`<span class="extra-chip ${diversity.includes(name)?'found':''}">${diversity.includes(name)?icon('check'):''}${name}</span>`).join('')}</div><p class="extra-fineprint">Das ist eine einfache Stichwort-Erkennung, keine Laboranalyse und kein Urteil über deinen Bedarf. Lebensmittel können falsch oder gar nicht erkannt werden, wenn du sie anders benennst.</p><div class="extra-note"><strong>Wissenschaftliche Einordnung</strong><br>Die DGE empfiehlt eine abwechslungsreiche Auswahl, darunter Obst und Gemüse, Vollkorn, Hülsenfrüchte, Nüsse und pflanzliche Öle. Wichtig: Diese DGE-Ernährungsempfehlungen gelten ausdrücklich für gesunde Erwachsene von 18 bis 65 Jahren; hier dienen sie nur als allgemeine Lebensmittel-Orientierung und nicht als direkte Jugendvorgabe. Einzelne Tage sind keine zuverlässige Diagnose der Versorgung.</div></section></div>
 <section class="card extra-panel"><div class="extra-panel-title"><div><h3>Makronährstoff-Verlauf · diese Woche</h3><p>Nur erfasste Angaben; Tage ohne Einträge bleiben leer und werden nicht als vollständiges Ernährungstagebuch interpretiert.</p></div></div><div class="extra-four-charts"><div><b>Energie</b>${weekColumns(weekData.map(x=>x.k),'Energie',' kcal')}</div><div><b>Protein</b>${weekColumns(weekData.map(x=>x.p),'Protein',' g')}</div><div><b>Kohlenhydrate</b>${weekColumns(weekData.map(x=>x.c),'Kohlenhydrate',' g')}</div><div><b>Fett</b>${weekColumns(weekData.map(x=>x.f),'Fett',' g')}</div></div></section>
 <section class="card extra-panel"><div class="extra-panel-title"><div><h3>Referenzwissen statt automatischer Diagnose</h3><p>Orientierungswerte aus Fachquellen – keine individuelle Verordnung.</p></div></div><div class="extra-reference-grid"><div><strong>Protein · DGE</strong><p>Für 15 bis unter 19 Jahre nennt die DGE 0,9 g/kg/Tag für männliche und 0,8 g/kg/Tag für weibliche Jugendliche; die tabellierten Tagesmengen von 62 bzw. 48 g beruhen auf Referenzkörpergewichten. Das ist keine personalisierte Trainingsvorgabe.</p><a href="${nutritionRefs.protein}" target="_blank" rel="noreferrer">DGE-Referenzwerte ${icon('out')}</a></div><div><strong>Vitamin D · DGE</strong><p>20 µg/Tag gelten als Schätzwert bei fehlender körpereigener Bildung durch Sonnenlicht. Daraus folgt nicht automatisch, dass ein Supplement erforderlich oder eine bestimmte Dosis passend ist.</p><a href="${nutritionRefs.vitaminD}" target="_blank" rel="noreferrer">DGE-Referenzwerte ${icon('out')}</a></div><div><strong>Ballaststoffe</strong><p>Für Jugendliche lässt sich laut DGE derzeit kein fester Tagesrichtwert ableiten. Vollkorn, Gemüse, Obst und Hülsenfrüchte sind sinnvolle Quellen.</p><a href="${nutritionRefs.fibre}" target="_blank" rel="noreferrer">DGE-Informationen ${icon('out')}</a></div><div><strong>Ernährungsweise</strong><p>Ein Ernährungstagebuch kann Muster zeigen, aber keine Blutwerte, klinischen Befunde, Wachstum oder individuelle medizinische Beratung ersetzen.</p><a href="${nutritionRefs.recommendations}" target="_blank" rel="noreferrer">DGE-Empfehlungen ${icon('out')}</a></div></div><div class="extra-caution">Die App berechnet bewusst keine Kalorienbilanz und bewertet weder ein Defizit noch ein „Zuviel“. Sie kennzeichnet auch keine einzelne Tagesmenge als medizinisch ausreichend oder mangelhaft. Solche Urteile brauchen Alter, Entwicklung, Aktivität, Gesundheitszustand und bei Bedarf fachliche Beurteilung.</div></section>
 <div class="extra-subtitle">Ernährungstagebuch</div>${recent.length?`<div class="extra-entry-list">${recent.map(x=>`<div class="extra-entry"><div><strong>${escapeHTML(x.meal)} · ${escapeHTML(x.foods)}</strong><small>${moduleEntryDate(x.date)}${x.time?` · ${escapeHTML(x.time)} Uhr`:''}${x.kcal!==null&&x.kcal!==undefined?` · ${nfmt(x.kcal)} kcal`:''}${x.protein!==null&&x.protein!==undefined?` · P ${nfmt(x.protein,1)} g`:''}${x.carbs!==null&&x.carbs!==undefined?` · KH ${nfmt(x.carbs,1)} g`:''}${x.fat!==null&&x.fat!==undefined?` · F ${nfmt(x.fat,1)} g`:''}${x.fiber!==null&&x.fiber!==undefined?` · Ballaststoffe ${nfmt(x.fiber,1)} g`:''}${({label:' · Packungswerte',mixed:' · teils geschätzt',table:' · geschätzt',none:' · Nährwerte offen'})[x.valueSource]||''}${x.foodGroups&&x.foodGroups.length?' · Gruppen: '+escapeHTML(x.foodGroups.map(g=>({fruit:'Obst',vegetables:'Gemüse',grains:'Getreide / Vollkorn',dairy:'Milchprodukte / Alternativen',protein:'Eiweißquellen',legumes:'Hülsenfrüchte',nuts:'Nüsse / Samen'}[g]||g)).join(', ')):''}${x.notes?' · '+escapeHTML(x.notes):''}</small></div><button class="module-delete" data-action="remove-nutrition" data-id="${escapeHTML(x.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div>`).join('')}</div>`:`<div class="module-empty">Noch keine Mahlzeiten erfasst.</div>`}`;
}
function weightChart(){
 const entries=data.bodyWeightEntries.slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-20);
 if(entries.length<2)return `<div class="extra-chart-empty">${entries.length?'Ein weiterer Eintrag wird benötigt, damit ein Verlauf sichtbar wird.':'Noch keine Messpunkte. Füge bei Bedarf einen Eintrag hinzu.'}</div>`;
 return chart({type:'line',zero:false,items:entries.map(x=>({text:moduleEntryDate(x.date),tick:x.date.slice(8)+'.'+x.date.slice(5,7)+'.',value:num(x.weight)})),label:'Gewicht',unit:' kg',column:'Datum'});
}
function renderBody(){
 const entries=data.bodyWeightEntries.slice().sort((a,b)=>b.date.localeCompare(a.date)),last=entries[0],first=entries.at(-1),delta=last&&first&&entries.length>1?num(last.weight)-num(first.weight):null;
 return `${pageHeading('LIFE OS · VERLAUF','Gewicht','Ein neutraler Messverlauf ohne Zielgewicht, Bewertung oder automatische Körperbeurteilung. Du entscheidest selbst, ob und wann du etwas einträgst.','')}
 <div class="extra-two-col"><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Messwert hinzufügen</h3><p>Eintrag pro Datum; wöchentlich oder seltener reicht für einen übersichtlichen Verlauf.</p></div></div><form id="weightEntryForm" class="extra-form"><label>Datum<input type="date" name="date" value="${todayISO()}" required></label><label>Gewicht (kg)<input type="number" name="weight" min="20" max="250" step="0.1" inputmode="decimal" placeholder="z. B. 63,0" required></label><label>Notiz (optional)<input name="note" maxlength="120" placeholder="z. B. Messung morgens"></label><button class="btn primary" type="submit">${icon('plus')} Eintrag speichern</button></form></section><section class="card extra-panel weight-summary"><div class="extra-panel-title"><div><h3>Messpunkte</h3><p>Reine Dokumentation – kein Sollwert.</p></div></div><div class="extra-stat-grid compact"><div class="extra-stat"><small>Letzter Eintrag</small><strong>${last?nfmt(last.weight,1)+' kg':'—'}</strong><span>${last?moduleEntryDate(last.date):'Noch offen'}</span></div><div class="extra-stat"><small>Erfasste Werte</small><strong>${entries.length}</strong><span>${entries.length===1?'Messpunkt':'Messpunkte'}</span></div></div><p class="extra-fineprint">${delta===null?'Bei mehreren Einträgen zeigt das Diagramm die zeitliche Entwicklung.':`Änderung zwischen erstem und letztem erfassten Punkt: ${delta>0?'+':''}${nfmt(delta,1)} kg. Das ist nur eine Differenz, keine Bewertung.`}</p></section></div>
 <section class="card extra-panel"><div class="extra-panel-title"><div><h3>Gewichtsverlauf</h3><p>Bis zu 20 letzte Messpunkte · Datum und Wert stammen ausschließlich aus deinen Eingaben.</p></div></div>${weightChart()}<div class="extra-caution">Das Körpergewicht schwankt kurzfristig unter anderem durch Flüssigkeit, Verdauung und normale Entwicklung. Die Kurve sagt allein nichts über Gesundheit, Muskelaufbau oder Leistungsfähigkeit aus. Kein tägliches Wiegen erforderlich.</div></section>
 <div class="extra-subtitle">Messhistorie</div>${entries.length?`<div class="extra-entry-list">${entries.slice(0,30).map(x=>`<div class="extra-entry"><div><strong>${moduleEntryDate(x.date)} · ${nfmt(x.weight,1)} kg</strong><small>${escapeHTML(x.note||'Manueller Eintrag')}</small></div><button class="module-delete" data-action="remove-weight" data-id="${escapeHTML(x.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div>`).join('')}</div>`:`<div class="module-empty">Noch keine Messwerte vorhanden.</div>`}`;
}
function timeToMinutes(t){if(!t||!/^\d{2}:\d{2}$/.test(t))return null;const [h,m]=t.split(':').map(Number);return h*60+m;}
function eventBlock(e,date){
 const s=timeToMinutes(e.start),en=timeToMinutes(e.end);if(s===null||en===null||en<=s)return '';
 const top=Math.max(0,(s-480)),height=Math.max(36,en-s-4);const color=e.color==='terra'?'var(--evt-work)':e.color==='lav'?'var(--evt-teach)':e.color==='petrol'?'var(--evt-sport)':'var(--evt-rest)';
 return `<button class="hour-event" data-action="edit-event" data-key="${escapeHTML(e.occurrenceKey||e.id)}" data-custom="${e.isCustom?'1':'0'}" style="top:${top}px;height:${height}px;--evt:${color}" title="${escapeHTML(e.title)} · ${escapeHTML(eventTime(e))}"><strong>${escapeHTML(e.title)}</strong><small>${escapeHTML(e.start)}–${escapeHTML(e.end)}</small></button>`;
}
function renderTimeColumn(date){
 const events=dayEvents(date),timed=events.filter(e=>timeToMinutes(e.start)!==null&&timeToMinutes(e.end)!==null),flex=events.filter(e=>!timed.includes(e));
 return `<div class="hour-column"><div class="hour-column-label">${escapeHTML(fmtDate(date,{weekday:'short',day:'numeric',month:'short'}))}</div><div class="hour-track">${Array.from({length:12},(_,i)=>`<div class="hour-row"><span>${String(i+8).padStart(2,'0')}:00</span><button data-action="add-event-at" data-date="${date}" data-time="${String(i+8).padStart(2,'0')}:00" aria-label="Termin um ${i+8} Uhr hinzufügen">${icon('plus')}</button></div>`).join('')}${timed.map(e=>eventBlock(e,date)).join('')}</div>${flex.length?`<div class="hour-flex">${flex.map(e=>`<button class="hour-flex-item" data-action="edit-event" data-key="${escapeHTML(e.occurrenceKey||e.id)}" data-custom="${e.isCustom?'1':'0'}">${escapeHTML(e.title)} · flexibel</button>`).join('')}</div>`:''}</div>`;
}
const _renderPlannerOriginal=renderPlanner;
renderPlanner=function(){
 if(plannerView==='month')return _renderPlannerOriginal();
 const dates=plannerView==='day'?[plannerDate]:weekDates(plannerDate),label=plannerView==='day'?fmtDate(plannerDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'}):`${shortDate(dates[0])} – ${shortDate(dates[6])}`;
 const actions=`<button class="btn" data-action="planner-today">Heute</button><button class="btn primary" data-action="add-event">${icon('plus')} Termin</button>`;
 return `${pageHeading('ZEIT MIT ABSICHT','Kalender','Zeitplan von 08:00 bis 20:00 Uhr. Termine lassen sich direkt im Raster ergänzen und bearbeiten.',actions)}<div class="planner-toolbar"><div class="date-controls"><button class="icon-step" data-action="planner-prev" aria-label="Zurück">${icon('back')}</button><strong>${escapeHTML(label)}</strong><button class="icon-step" data-action="planner-next" aria-label="Weiter">${icon('chevron')}</button></div><div class="view-switch">${[['day','Tag'],['week','Woche'],['month','Monat']].map(([key,title])=>`<button class="${plannerView===key?'active':''}" data-action="planner-view" data-view="${key}">${title}</button>`).join('')}</div></div><div class="hour-calendar ${plannerView==='week'?'week-calendar':''}">${dates.map(d=>renderTimeColumn(d)).join('')}</div><p class="extra-fineprint">Tippe auf ein Plus im Zeitraster, um einen Termin genau an dieser Uhrzeit anzulegen. Bereits bestehende Termine können direkt bearbeitet werden.</p>`;
};

function renderTraining(){
 const grouped={};data.trainingPlans.forEach(x=>{const key=x.planName||'Mein Trainingsplan';(grouped[key]||(grouped[key]=[])).push(x);});
 const days=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
 return `${pageHeading('ATHLETE OS · PLANUNG','Trainingsplan','Übungen, Sätze, Wiederholungen, Last, Pausen und Dauer sauber planen. Abgeschlossene Einheiten bleiben gespeichert.','')}
 <div class="extra-two-col"><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Übung zum Plan hinzufügen</h3><p>Jede Übung wird einzeln gespeichert und kann später angepasst oder abgehakt werden.</p></div></div><form id="trainingPlanForm" class="extra-form"><label>Plan / Trainingstag<input name="planName" placeholder="z. B. Rücken & Trizeps" required maxlength="70"></label><div class="extra-form-two"><label>Wochentag<select name="day">${days.map((d,i)=>`<option value="${i}">${d}</option>`).join('')}</select></label><label>Übung<input name="exercise" placeholder="z. B. Latzug" required maxlength="70"></label></div><div class="extra-form-three"><label>Sätze<input name="sets" type="number" min="1" max="20" required value="3"></label><label>Wiederholungen<input name="reps" placeholder="z. B. 8–12" maxlength="24" required></label><label>Gewicht (kg)<input name="weight" type="number" min="0" max="500" step="0.5" placeholder="optional"></label></div><div class="extra-form-two"><label>Pause (Sek.)<input name="rest" type="number" min="0" max="900" value="120"></label><label>Dauer (Min.)<input name="duration" type="number" min="0" max="240" placeholder="optional"></label></div><label>Technik / Hinweis<input name="notes" maxlength="180" placeholder="z. B. kontrollierte Exzentrik …"></label><button class="btn primary" type="submit">${icon('plus')} Übung zum Plan</button></form></section><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Training protokollieren</h3><p>Der vorhandene Athlete-Pro-Trainingslogger bleibt erreichbar.</p></div></div><button class="btn primary" data-action="log-workout">Trainingseinheit erfassen</button><div class="extra-note">Für die tatsächliche Durchführung kannst du im Trainingslogger Einheit, Übung, Sätze, Wiederholungen und Gewicht protokollieren. Der Plan hier ist deine Vorlage.</div><div class="extra-stat"><small>Geplante Übungen</small><strong>${data.trainingPlans.length}</strong><span>in ${Object.keys(grouped).length} Planbereichen</span></div></section></div>
 <div class="extra-subtitle">Deine Trainingspläne</div>${Object.keys(grouped).length?Object.entries(grouped).map(([name,items])=>`<section class="card extra-panel plan-group"><h3>${escapeHTML(name)}</h3>${days.map((day,i)=>{const rows=items.filter(x=>x.day===i);return rows.length?`<div class="plan-day"><b>${day}</b>${rows.map(x=>`<div class="plan-exercise"><div><strong>${escapeHTML(x.exercise)}</strong><small>${x.sets} Sätze × ${escapeHTML(x.reps)} Wdh.${x.weight?` · ${nfmt(x.weight,1)} kg`:''} · Pause ${x.rest}s${x.duration?` · ${x.duration} min`:''}${x.notes?' · '+escapeHTML(x.notes):''}</small></div><button class="mini-check ${((data.trainingPlanChecks[todayISO()]||[]).includes(x.id))?'done':''}" data-action="toggle-plan-exercise" data-id="${escapeHTML(x.id)}" aria-label="${escapeHTML(x.exercise)} abhaken">${((data.trainingPlanChecks[todayISO()]||[]).includes(x.id))?icon('check'):''}</button><button class="module-delete" data-action="remove-plan-exercise" data-id="${escapeHTML(x.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div>`).join('')}</div>`:''}).join('')}</section>`).join(''):`<div class="module-empty">Noch keine Übungen eingeplant. Du kannst dein Trainingssystem hier selbst zusammenstellen.</div>`}`;
}
function renderReminders(){
 const items=data.reminders.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 return `${pageHeading('LIFE OS · ERINNERUNGEN','Erinnerungen','Erinnerungen für Prüfungen, Termine und persönliche Aufgaben. Browser-Hinweise funktionieren, solange diese Website geöffnet ist.','')}
 <div class="extra-two-col"><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Erinnerung anlegen</h3><p>Datum und Uhrzeit festlegen. Diese Erinnerung bleibt gespeichert.</p></div></div><form id="reminderForm" class="extra-form"><label>Titel<input name="title" required maxlength="90" placeholder="z. B. Termin, Abgabe, Training"></label><div class="extra-form-two"><label>Datum<input type="date" name="date" value="${todayISO()}" required></label><label>Uhrzeit<input type="time" name="time" required></label></div><label>Notiz (optional)<input name="note" maxlength="150" placeholder="Was ist wichtig?"></label><label>Vorwarnzeit<select name="lead"><option value="0">Zum Termin</option><option value="5">5 Minuten vorher</option><option value="15" selected>15 Minuten vorher</option><option value="30">30 Minuten vorher</option><option value="60">1 Stunde vorher</option><option value="1440">1 Tag vorher</option></select></label><button class="btn primary" type="submit">${icon('plus')} Erinnerung speichern</button></form><button class="btn" data-action="enable-notifications">Browser-Benachrichtigungen aktivieren</button><p class="extra-fineprint">Hinweise außerhalb der geöffneten Website können in dieser lokalen HTML-Version nicht zuverlässig zugestellt werden. Für zuverlässige Hintergrund-Erinnerungen wäre später ein HTTPS-Hosting mit Push-/Kalenderdienst nötig.</p></section><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Erinnerungen in Kürze</h3><p>${items.length} gespeichert</p></div></div>${items.length?`<div class="extra-entry-list">${items.map(x=>`<div class="extra-entry"><div><strong>${escapeHTML(x.title)}</strong><small>${moduleEntryDate(x.date)} · ${escapeHTML(x.time)}${x.note?' · '+escapeHTML(x.note):''}${x.lastNotified?' · Benachrichtigung ausgelöst':''}</small></div><button class="module-delete" data-action="remove-reminder" data-id="${escapeHTML(x.id)}" aria-label="Eintrag löschen">${icon('trash')}</button></div>`).join('')}</div>`:`<div class="module-empty">Noch keine Erinnerungen eingetragen.</div>`}</section></div>`;
}
const BERGSEE='assets/img/bergsee.jpg';
function renderAppearance(){
 return `${pageHeading('LIFE OS · PERSONALISIERUNG','Darstellung','Wähle, was hinter deinen Karten liegt. Die Auswahl wird nur in diesem Browser gespeichert.','')}<section class="card extra-panel"><div class="extra-panel-title"><div><h3>Hintergrund</h3><p>Midnight ist die ruhigste Ansicht. Ein Foto wird abgedunkelt, damit Text lesbar bleibt.</p></div></div><div class="mlx-backdrops"><button type="button" class="mlx-backdrop" data-action="remove-background" aria-pressed="${!data.settings.backgroundImage}"><i class="is-midnight"></i><b>Midnight</b><small>Dunkler Verlauf</small></button><button type="button" class="mlx-backdrop" data-action="use-bergsee" aria-pressed="${data.settings.backgroundImage===BERGSEE}"><i style="background-image:url('${BERGSEE}')"></i><b>Bergsee</b><small>Mitgeliefertes Foto</small></button>${data.settings.backgroundImage&&data.settings.backgroundImage!==BERGSEE?`<div class="mlx-backdrop is-own" aria-current="true"><img src="${data.settings.backgroundImage}" alt="Dein aktueller Hintergrund"><b>Eigenes Bild</b><small>Von diesem Gerät</small></div>`:''}</div><div class="mlx-actions"><label class="btn image-upload">${icon('plus')} Eigenes Bild auswählen<input type="file" id="backgroundUpload" accept="image/*" class="sr-only"></label></div><div class="extra-caution">Dein Bild wird zum Speichern verkleinert. Es bleibt auf diesem Gerät und in diesem Browser und wird nicht hochgeladen.</div></section>`;
}
function renderReports(){
 const w=Object.entries(data.periodReports.weekly).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12),m=Object.entries(data.periodReports.monthly).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12),y=Object.entries(data.periodReports.yearly).sort((a,b)=>b[0].localeCompare(a[0]));
 const many=(n,one,more)=>n?`${n} ${n===1?one:more}`:'';const reportRow=([key,r],label)=>{const parts=[many(r.loggedMeals,'Mahlzeit','Mahlzeiten'),many(r.workouts,'Trainingseinheit','Trainingseinheiten'),many(r.studyMinutes,'Lernminute','Lernminuten'),r.sleepAverage!==null?`Schlaf im Schnitt ${nfmt(r.sleepAverage,1)} h`:''].filter(Boolean),values=[r.loggedMeals&&r.kcal?`<b>${nfmt(r.kcal,0)} kcal erfasst</b>`:'',r.loggedMeals&&r.protein?`<span>Protein ${nfmt(r.protein,0)} g</span>`:'',r.weightFirst!==null&&r.weightLast!==null?`<span>Gewicht ${nfmt(r.weightFirst,1)} → ${nfmt(r.weightLast,1)} kg</span>`:''].join('');return `<div class="report-row${parts.length||values?'':' is-empty'}"><div><strong>${escapeHTML(label(key))}</strong><small>${parts.join(' · ')||'Keine Einträge'}</small></div>${values?`<div class="report-values">${values}</div>`:''}</div>`;};const spanLabel=k=>`${fmtDate(k,{day:'numeric',month:'long'})} bis ${fmtDate(toISO(addDays(k,6)),{day:'numeric',month:'long',year:'numeric'})}`;
 return `${pageHeading('LIFE OS · LANGZEITVERLAUF','Berichte','Die Berichte werden aus deinen gespeicherten Einträgen neu berechnet. Neue Tage beginnen mit leeren Tageswerten; die Historie bleibt erhalten.','')}<div class="extra-note"><strong>So funktioniert der automatische Tageswechsel:</strong> Wasser, Lesen, Check-ins und Aufgaben sind dem jeweiligen Datum zugeordnet. Morgen erscheinen neue Tageswerte; vergangene Einträge bleiben in den Archiven. Die Software löscht keine Historie automatisch.</div><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Wochenberichte</h3><p>Letzte 12 Zeiträume, chronologisch absteigend.</p></div></div>${w.length?w.map(x=>reportRow(x,spanLabel)).join(''):'<div class="module-empty">Noch keine Wochenhistorie.</div>'}</section><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Monatsberichte</h3><p>Zusammenfassung aus allen gespeicherten Tages- und Aktivitätsdaten.</p></div></div>${m.length?m.map(x=>reportRow(x,k=>fmtDate(`${k}-01`,{month:'long',year:'numeric'}))).join(''):'<div class="module-empty">Noch keine Monatsdaten.</div>'}</section><section class="card extra-panel"><div class="extra-panel-title"><div><h3>Jahresberichte</h3><p>Langfristige Übersicht – keine Bewertung oder Rangliste.</p></div></div>${y.length?y.map(x=>reportRow(x,k=>k)).join(''):'<div class="module-empty">Noch keine Jahresdaten.</div>'}</section>`;
}
const _renderPageWithModules=renderPage;
renderPage=function(){
 const extra={body:renderBody,training:renderTraining,reminders:renderReminders,appearance:renderAppearance,reports:renderReports};
 if(extra[activePage]){document.getElementById('appContent').innerHTML=extra[activePage]();navIconMarkup();return;}
 _renderPageWithModules();
};
// Reminder form and new entry forms use separate IDs to avoid colliding with legacy handlers.
document.addEventListener('submit',ev=>{
 const f=ev.target;if(!(f instanceof HTMLFormElement))return;const fd=new FormData(f);
 if(f.id==='nutritionEntryForm'){
  const description=String(fd.get('description')||'').trim();
  if(!nutritionDraft.length&&!description){toast('Bitte ein Lebensmittel hinzufügen oder die Mahlzeit beschreiben.','error');return;}
  const items=[...nutritionDraft.map(x=>({...x})),...(description&&nutritionDraft.length?[{name:description,grams:null,kcal:null,p:null,c:null,f:null,b:null,source:'none'}]:[])],t=foodCatalog.mealTotals(items),known=Object.values(t).some(v=>v!==null);
  const entry={id:uid(),date:String(fd.get('date')),time:String(fd.get('time')||''),meal:String(fd.get('meal')),foods:items.length?items.map(x=>x.grams?`${x.name} (${x.grams} g)`:x.name).join(', '):description,foodItems:items,...t,valueSource:known?foodCatalog.mealSource(items):'none',foodGroups:fd.getAll('foodGroups').map(String),notes:String(fd.get('notes')||'').trim(),createdAt:new Date().toISOString()};
  data.nutritionEntries.push(entry);nutritionDraft=[];saveData(known?'Mahlzeit gespeichert.':'Mahlzeit gespeichert. Die Nährwerte bleiben offen.');renderPage();
 }
 if(f.id==='customFoodForm'){
  const {food,error}=foodCatalog.readCustomFood(Object.fromEntries(fd));if(error){toast(error,'error');return;}
  const others=(Array.isArray(data.customFoods)?data.customFoods:[]).filter(x=>foodCatalog.foodKey(x?.name)!==foodCatalog.foodKey(food.name));
  data.customFoods=[...others,{id:uid(),...food,createdAt:todayISO()}];saveData('Lebensmittel gespeichert. Du findest es jetzt in der Suche.');renderPage();
 }
 if(f.id==='weightEntryForm'){
  const date=String(fd.get('date')),weight=num(fd.get('weight'));if(!(weight>0)){toast('Bitte einen gültigen Messwert eintragen.','error');return;}
  const existing=data.bodyWeightEntries.find(x=>x.date===date);if(existing){existing.weight=weight;existing.note=String(fd.get('note')||'').trim();}else data.bodyWeightEntries.push({id:uid(),date,weight,note:String(fd.get('note')||'').trim()});
  saveData('Messwert gespeichert.');renderPage();
 }
 if(f.id==='trainingPlanForm'){
  data.trainingPlans.push({id:uid(),createdAt:todayISO(),planName:String(fd.get('planName')).trim(),day:num(fd.get('day')),exercise:String(fd.get('exercise')).trim(),sets:num(fd.get('sets')),reps:String(fd.get('reps')).trim(),weight:fd.get('weight')===''?null:num(fd.get('weight')),rest:num(fd.get('rest')),duration:fd.get('duration')===''?null:num(fd.get('duration')),notes:String(fd.get('notes')||'').trim()});
  saveData('Übung zum Trainingsplan hinzugefügt.');renderPage();
 }
 if(f.id==='reminderForm'){
  data.reminders.push({id:uid(),title:String(fd.get('title')).trim(),date:String(fd.get('date')),time:String(fd.get('time')),note:String(fd.get('note')||'').trim(),lead:num(fd.get('lead')),lastNotified:false});
  saveData('Erinnerung gespeichert.');renderPage();checkLifeOSReminders();
 }
});

document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;
 if(a==='add-event-at'){
  plannerDate=b.dataset.date||todayISO();openEventModal();const f=document.querySelector('#modalForm');if(f){const date=f.querySelector('[name=date]'),start=f.querySelector('[name=start]'),end=f.querySelector('[name=end]');if(date)date.value=plannerDate;if(start)start.value=b.dataset.time||'08:00';if(end){const t=timeToMinutes(b.dataset.time||'08:00')+60;end.value=`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;}}return;
 }
 if(a==='toggle-plan-exercise'){
  const d=todayISO(),arr=new Set(data.trainingPlanChecks[d]||[]);arr.has(id)?arr.delete(id):arr.add(id);data.trainingPlanChecks[d]=[...arr];saveData();renderPage();return;
 }
 if(a==='remove-plan-exercise'){
  data.trainingPlans=data.trainingPlans.filter(x=>x.id!==id);Object.keys(data.trainingPlanChecks).forEach(d=>data.trainingPlanChecks[d]=(data.trainingPlanChecks[d]||[]).filter(x=>x!==id));saveData('Übung entfernt.');renderPage();return;
 }
 if(a==='remove-food'){data.customFoods=(data.customFoods||[]).filter(x=>x.id!==id);saveData('Lebensmittel entfernt. Gespeicherte Mahlzeiten bleiben unverändert.');renderPage();return;}
 if(a==='remove-weight'){data.bodyWeightEntries=data.bodyWeightEntries.filter(x=>x.id!==id);saveData('Messpunkt entfernt.');renderPage();return;}
 if(a==='remove-reminder'){data.reminders=data.reminders.filter(x=>x.id!==id);saveData('Erinnerung gelöscht.');renderPage();return;}
 if(a==='enable-notifications'){
  if(!('Notification' in window)){toast('Dieser Browser unterstützt keine Benachrichtigungen.','error');return;}
  Notification.requestPermission().then(p=>toast(p==='granted'?'Browser-Hinweise aktiviert.':'Keine Berechtigung erteilt.',p==='granted'?'':'error'));return;
 }
 if(a==='use-bergsee'){data.settings.backgroundImage=BERGSEE;applyLifeOSBackground();saveData('Hintergrund angewendet.');renderPage();return;}
 if(a==='remove-background'){data.settings.backgroundImage='';applyLifeOSBackground();saveData('Hintergrund entfernt.');renderPage();return;}
});

document.addEventListener('change',ev=>{
 const input=ev.target;
 if(input.matches('[data-supplement]')){const d=todayISO();data.supplementChecks[d]=data.supplementChecks[d]||{};data.supplementChecks[d][input.dataset.supplement]=input.checked;saveData('Check-in gespeichert.');}
 if(input.id==='backgroundUpload'){
  const file=input.files&&input.files[0];if(!file)return;if(!file.type.startsWith('image/')){toast('Bitte eine Bilddatei auswählen.','error');return;}
  const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{try{const max=1500,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);data.settings.backgroundImage=canvas.toDataURL('image/jpeg',.78);applyLifeOSBackground();saveData('Hintergrundbild gespeichert.');renderPage();}catch(e){toast('Das Bild konnte nicht verarbeitet werden.','error');}finally{URL.revokeObjectURL(url);}};img.onerror=()=>{URL.revokeObjectURL(url);toast('Bild konnte nicht geladen werden.','error');};img.src=url;
 }
});
function applyLifeOSBackground(){
 const url=data.settings.backgroundImage;
 if(url){document.body.classList.add('has-lifeos-bg');document.body.style.setProperty('--lifeos-bg',`url("${url}")`);}else{document.body.classList.remove('has-lifeos-bg');document.body.style.removeProperty('--lifeos-bg');}
}
function checkLifeOSReminders(){
 const now=new Date(),ms=now.getTime();
 window.BelalLifeOSModules.routineIntelligence.dueReminders(data,{today:todayISO(),minutes:now.getHours()*60+now.getMinutes()}).forEach(r=>{
  data.settings.reminderSeen={...(data.settings.reminderSeen||{}),[r.key]:todayISO()};
  if('Notification'in window&&Notification.permission==='granted'){try{new Notification(r.title,{body:r.body,tag:r.key});}catch(e){toast(`${r.title}. ${r.body}`);}}else toast(`${r.title}. ${r.body}`);
  _saveDataWithReports();
 });
 data.reminders.forEach(r=>{
  if(r.lastNotified)return;const t=new Date(`${r.date}T${r.time}:00`).getTime()-num(r.lead)*60000;
  if(ms>=t&&ms<=t+10*60000){r.lastNotified=true;const msg=`${r.title}${r.note?' · '+r.note:''}`;
   if('Notification'in window&&Notification.permission==='granted'){try{new Notification('Belal Life OS',{body:msg,tag:r.id});}catch(e){toast(`Erinnerung: ${msg}`);}}
   else toast(`Erinnerung: ${msg}`);
   _saveDataWithReports();
  }
 });
}
setInterval(checkLifeOSReminders,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkLifeOSReminders();});
applyLifeOSBackground();


// BELAL LIFE OS 5.0 · PERSONAL INTELLIGENCE
function intelSleepHours(entry){
  const v=durationHours(entry.bedtime,entry.wake);
  return v===null?null:v;
}
/** Muscle groups come from src/data/exercise-catalog.js, the only place with name rules. */
function intelMuscleGroup(row){return window.BelalLifeOSModules.exerciseCatalog.muscleGroupFor(row,data.settings?.exerciseMuscles);}
// Set by the statistics page below.
let renderInsights=()=>'';
const _renderPageBeforeIntel=renderPage;
renderPage=function(){
 if(activePage==='insights'){
  document.getElementById('appContent').innerHTML=renderInsights();
  navIconMarkup();
  return;
 }
 _renderPageBeforeIntel();
};
// Muscle heatmap: logged work sets are mapped to the anatomical SVG.
function paintMuscleWorkload(){
 const muscleOf={pectoralis:['chest'],deltoid:['shoulders'],biceps:['biceps'],tricepsLong:['triceps'],tricepsLateral:['triceps'],tricepsMedial:['triceps'],latissimus:['lats'],trapezius:['traps','upperBack','midBack'],quadriceps:['quads'],hamstrings:['hamstrings'],glutes:['glutes'],abs:['abs'],calves:['calves']};
 const {muscles}=window.BelalLifeOSModules.muscleIntelligence.buildMuscleIntelligence(data,{today:todayISO(),periodDays:28});
 const totals=Object.fromEntries(Object.entries(muscleOf).map(([id,ids])=>[id,Math.max(0,...ids.map(key=>muscles[key].directSets||0))]).filter(([,sets])=>sets>0));
 const vals=Object.values(totals),max=Math.max(0,...vals),mid=vals.length?vals.reduce((sum,n)=>sum+n,0)/vals.length:0;
 document.querySelectorAll('.muscle[data-muscle]').forEach(node=>{
  node.classList.remove('workload-low','workload-mid','workload-high');
  const id=node.dataset.muscle;
  const n=totals[id]||0;
  if(n>0)node.classList.add(n>=Math.max(mid,max*.7)?'workload-high':n>=Math.max(1,mid*.4)?'workload-mid':'workload-low');
  node.setAttribute('data-workload-sets',String(n));
  node.setAttribute('aria-label',`${muscleInfo[id]?.name||id}: ${n?`${n} direkte Sätze`:'kein direkter Eintrag'} in 28 Tagen`);
 });
 const card=document.querySelector('.anatomy-card');
 if(card&&!card.querySelector('.muscle-load-legend')){
  const legend=document.createElement('div');legend.className='muscle-load-legend';
  legend.innerHTML='<span><i class="workload-low"></i>Wenige direkte Sätze</span><span><i class="workload-mid"></i>Mittlere Zahl</span><span><i class="workload-high"></i>Viele direkte Sätze</span><span><i></i>Kein direkter Eintrag</span>';
  const stage=card.querySelector('.anatomy-stage');if(stage)stage.insertAdjacentElement('afterend',legend);
 }
}
const _updateAnatomyWithHeat=updateAnatomySelection;
updateAnatomySelection=function(){_updateAnatomyWithHeat();paintMuscleWorkload();};
const _renderPageWithHeat=renderPage;
renderPage=function(){
 _renderPageWithHeat();
 if(activePage==='fitness')paintMuscleWorkload();
};


/* BELAL LIFE OS 8.0 — connected local intelligence layer.
   Extends the user's existing application and keeps its stored records intact. */
(() => {
  'use strict';

  // Normalize optional stores introduced by earlier Life OS versions.
  data.nutritionEntries = Array.isArray(data.nutritionEntries) ? data.nutritionEntries : [];
  data.sleepEntries = Array.isArray(data.sleepEntries) ? data.sleepEntries : [];
  data.workoutSessions = Array.isArray(data.workoutSessions) ? data.workoutSessions : [];
  data.exerciseLogs = Array.isArray(data.exerciseLogs) ? data.exerciseLogs : [];
  data.studySessions = Array.isArray(data.studySessions) ? data.studySessions : [];
  data.huaweiHealthEntries = Array.isArray(data.huaweiHealthEntries) ? data.huaweiHealthEntries : [];
  data.daily = data.daily || {};
  data.tableTennis = data.tableTennis || makeDefaultData().tableTennis;
  let life8Period = 28;
  let twinPeriod = 90;
  const twinModel = window.BelalLifeOSModules.twin;

  const l8fmt = (v, d = 0) => Number(v || 0).toLocaleString('de-DE', {minimumFractionDigits:d, maximumFractionDigits:d});
  const l8valid = v => typeof v === 'number' && Number.isFinite(v);
  /** Check-in answer from 1 to 5; an empty answer is no value. */
  const l8scale = v => { const n=Number(v); return n>=1&&n<=5?n:null; };
  const l8date = d => fromISO(d).toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit', year:'numeric'});
  const l8dateShort = d => fromISO(d).toLocaleDateString('de-DE', {day:'2-digit', month:'2-digit'});
  const l8range = period => ({start:toISO(addDays(todayISO(), -(period - 1))), end:todayISO(), days:period});
  const l8inRange = (x, start, end) => !!x && !!x.date && x.date >= start && x.date <= end;
  const l8sum = (arr, key) => arr.reduce((n, x) => n + Math.max(0, Number(x[key]) || 0), 0);
  const l8avg = arr => arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : null;
  const l8sleepDuration = row => {
    if (!row) return null;
    if (Number.isFinite(Number(row.durationMinutes)) && Number(row.durationMinutes) > 0) return Number(row.durationMinutes) / 60;
    if (Number.isFinite(Number(row.sleepMinutes)) && Number(row.sleepMinutes) > 0) return Number(row.sleepMinutes) / 60;
    if (Number.isFinite(Number(row.sleepHours)) && Number(row.sleepHours) > 0) return Number(row.sleepHours);
    if (row.bedtime && row.wake) return durationHours(row.bedtime, row.wake);
    return null;
  };
  const l8sleepMap = () => {
    const map = new Map();
    // Manual Life OS records take precedence over a Huawei CSV record for the same date.
    data.huaweiHealthEntries.forEach(x => { const h=l8sleepDuration(x); if (h!==null && x.date) map.set(x.date, h); });
    data.sleepEntries.forEach(x => { const h=l8sleepDuration(x); if (h!==null && x.date) map.set(x.date, h); });
    return map;
  };
  const l8groupOf = row => window.BelalLifeOSModules.exerciseCatalog.muscleGroupFor(row, data.settings?.exerciseMuscles);
  const l8pearson = pairs => {
    const p = pairs.filter(x => Number.isFinite(x[0]) && Number.isFinite(x[1]));
    if (p.length < 5) return {n:p.length, r:null};
    const mx=l8avg(p.map(x=>x[0])), my=l8avg(p.map(x=>x[1]));
    const num=p.reduce((s,x)=>s+(x[0]-mx)*(x[1]-my),0);
    const dx=Math.sqrt(p.reduce((s,x)=>s+(x[0]-mx)**2,0));
    const dy=Math.sqrt(p.reduce((s,x)=>s+(x[1]-my)**2,0));
    return {n:p.length,r:dx && dy ? num/(dx*dy) : null};
  };
  const l8correlationLabel = item => {
    if (item.n < 5) return `Noch nicht genug gemeinsame Messtage (${item.n}/5).`;
    if (item.r === null) return 'Zu wenig Variation in den erfassten Werten.';
    const strength = Math.abs(item.r) < .2 ? 'sehr schwach' : Math.abs(item.r) < .4 ? 'schwach' : Math.abs(item.r) < .6 ? 'moderat' : Math.abs(item.r) < .8 ? 'deutlich' : 'stark';
    return `${strength} ${item.r >= 0 ? 'positiver' : 'negativer'} linearer Zusammenhang (r = ${l8fmt(item.r,2)}). Das ist eine Beobachtung, kein Kausalnachweis.`;
  };
  const l8periodButtons = () => [7,28,90,365].map(n => `<button type="button" class="l8-period-btn ${life8Period===n?'active':''}" data-l8-period="${n}" aria-pressed="${life8Period===n}">${n===365?'1 Jahr':`${n} Tage`}</button>`).join('');
  const l8metric = (label, value, note, symbol) => `<article class="l8-metric"><div class="l8-metric-top"><span>${label}</span><i>${icon(symbol)}</i></div><strong>${value}</strong><small>${note}</small></article>`;
  const l8panelHead = (title, sub, right='') => `<div class="l8-panel-head"><div><h3>${title}</h3><p>${sub}</p></div>${right}</div>`;
  const l8AreaCatalog = [
    {page:'health',icon:'pulse',title:'Health & Performance',desc:'Training, Schlaf, Ernährung, Trinken, Routinen und Erholung zusammen',meta:()=>`${life8Period} Tage Auswertung`},
    {page:'athlete',icon:'body',title:'Athlete Intelligence',desc:'3D-Muskelkörper, Trainingsvolumen und Plan-Vergleich',meta:()=>`${data.exerciseLogs.length} Übungseinträge`},
    {page:'academics',icon:'book',title:'Abitur & Lernen',desc:'Fächer, Prüfungen und Lernzeiten',meta:()=>`${data.studySessions.length} Lernblöcke`},
    {page:'tennis',icon:'racket',title:'Tischtennis',desc:'QTTR, Matches und Technikziele',meta:()=>`QTTR ${escapeHTML(data.tableTennis.currentRating||'—')}`},
    {page:'insights',icon:'trend',title:'Personal Intelligence',desc:'Zeitverläufe und Zusammenhänge',meta:()=>`${life8Period} Tage Analyse`},
    {page:'nutrition',icon:'meal',title:'Ernährung',desc:'Mahlzeiten und Regelmäßigkeit',meta:()=>`${data.nutritionEntries.length} Einträge`},
    {page:'sleep',icon:'moon',title:'Schlaf & Erholung',desc:'Schlafprotokoll und Trends',meta:()=>`${data.sleepEntries.length} Nächte`},
    {page:'planner',icon:'calendar',title:'Planer',desc:'Termine, Aufgaben und Prüfungen',meta:()=>`${data.tasks.length} Aufgaben`},
    {page:'habits',icon:'repeat',title:'Routinen',desc:'Gewohnheiten und Check-ins',meta:()=>`${data.habits.length} Routinen`},
    {page:'finance',icon:'wallet',title:'Finanzen',desc:'Einnahmen und Ausgaben',meta:()=>`${data.financeEntries.length} Buchungen`},
    {page:'integrations',icon:'database',title:'Daten & Verbindungen',desc:'Huawei-CSV, Backups und Plattformstatus',meta:()=>`Lokale Datenbank`}
  ].map(area=>({...area,title:window.BelalLifeOSModules.shell.PAGES[area.page][0]}));
  function l8DashboardAreaMarkup() {
    const defaults=['health','athlete','academics','tennis','insights','nutrition','sleep'];
    let order=Array.isArray(data.settings.dashboardOrder)?data.settings.dashboardOrder.slice():defaults;
    l8AreaCatalog.forEach(x=>{if(!order.includes(x.page))order.push(x.page);});
    const hidden=Array.isArray(data.settings.dashboardHidden)?data.settings.dashboardHidden:[];
    return order.map(id=>l8AreaCatalog.find(x=>x.page===id)).filter(x=>x&&!hidden.includes(x.page)).map(x=>`<button class="l8-area-card" data-page="${x.page}"><span class="l8-area-icon">${icon(x.icon)}</span><b>${x.title}</b><small>${x.desc}</small><span class="l8-area-foot">${x.meta()}</span></button>`).join('');
  }
  l8DashboardAreas = l8DashboardAreaMarkup;
  function l8DashboardSettingsMarkup() {
    const order=Array.isArray(data.settings.dashboardOrder)?data.settings.dashboardOrder.slice():['athlete','academics','tennis','insights','nutrition','sleep','planner','integrations'];
    l8AreaCatalog.forEach(x=>{if(!order.includes(x.page))order.push(x.page);});
    const hidden=Array.isArray(data.settings.dashboardHidden)?data.settings.dashboardHidden:[];
    return `<section class="l8-panel l8-panel-pad l8-dashboard-settings"><div class="l8-panel-head"><div><h3>Dashboard personalisieren</h3><p>Lege Reihenfolge und Sichtbarkeit deiner Bereichskarten fest. Die Auswahl wird lokal gespeichert.</p></div></div><div class="l8-dashboard-setting-list">${order.map((id,i)=>{const x=l8AreaCatalog.find(a=>a.page===id);if(!x)return '';const off=hidden.includes(id);return `<div class="l8-dashboard-setting-row"><span class="l8-area-icon">${icon(x.icon)}</span><div><b>${x.title}</b><small>${off?'Ausgeblendet':'Auf dem Dashboard sichtbar'}</small></div><button class="l8-btn" data-action="dashboard-up" data-module="${id}" aria-label="${x.title} nach oben" ${i===0?'disabled':''}>${icon('up')}</button><button class="l8-btn" data-action="dashboard-down" data-module="${id}" aria-label="${x.title} nach unten" ${i===order.length-1?'disabled':''}>${icon('down')}</button><button class="l8-btn ${off?'primary':''}" data-action="dashboard-toggle" data-module="${id}">${off?'Einblenden':'Ausblenden'}</button></div>`;}).join('')}</div></section>`;
  }

  function l8DailySeries(period) {
    const {start,end}=l8range(period), dates=Array.from({length:period},(_,i)=>toISO(addDays(start,i)));
    const sleep=l8sleepMap();
    const daily=dates.map(date=>{
      const ex=data.exerciseLogs.filter(x=>x.date===date);
      const st=data.studySessions.filter(x=>x.date===date);
      const meals=data.nutritionEntries.filter(x=>x.date===date);
      const wo=data.workoutSessions.filter(x=>x.date===date);
      const check=data.daily?.[date]?.wellbeing || null;
      const h=data.huaweiHealthEntries.filter(x=>x.date===date);
      const huaweiValues=key=>h.map(x=>Number(x[key])).filter(v=>Number.isFinite(v)&&v>0);
      const activeValues=huaweiValues('activeMinutes'),stepValues=huaweiValues('steps'),pulseValues=huaweiValues('restingHeartRate');
      return {date,sleep:sleep.has(date)?sleep.get(date):null,sets:ex.length?l8sum(ex,'sets'):null,study:st.length?l8sum(st,'duration'):null,meals:meals.length?meals.length:null,workouts:wo.length?wo.length:null,energy:l8scale(check?.energy),focus:l8scale(check?.focus),soreness:check?.scale===2?l8scale(check.soreness):null,activeMinutes:activeValues.length?activeValues.reduce((a,b)=>a+b,0):null,steps:stepValues.length?stepValues.reduce((a,b)=>a+b,0):null,restingHeartRate:pulseValues.length?l8avg(pulseValues):null,hasSleep:sleep.has(date),hasSets:ex.length>0,hasStudy:st.length>0,hasMeals:meals.length>0,hasWorkout:wo.length>0,hasHuawei:h.length>0};
    });
    return {start,end,dates,daily};
  }
  function l8Bucket(daily, period) {
    const size = period >= 90 ? 7 : 1, buckets=[];
    for (let i=0;i<daily.length;i+=size) {
      const group=daily.slice(i,i+size), first=group[0], last=group[group.length-1];
      const avg=key=>l8avg(group.map(x=>x[key]).filter(l8valid));
      const sum=key=>{const a=group.map(x=>x[key]).filter(l8valid);return a.length?a.reduce((s,v)=>s+v,0):null;};
      buckets.push({label:size===1?(period===7?fromISO(first.date).toLocaleDateString('de-DE',{weekday:'short'}):l8dateShort(first.date)):l8dateShort(first.date),rangeLabel:group.length>1?`${l8dateShort(first.date)}–${l8dateShort(last.date)}`:l8dateShort(first.date),sleep:avg('sleep'),sets:sum('sets'),study:sum('study'),meals:sum('meals'),workouts:sum('workouts'),energy:avg('energy'),activeMinutes:sum('activeMinutes'),steps:sum('steps'),restingHeartRate:avg('restingHeartRate'),soreness:avg('soreness')});
    }
    return buckets;
  }
  let p18studio = null;
  // Phase 16: body model, muscle details and plan comparison (src/ui/muscle-studio.js).
  const l8muscleStudio = window.BelalLifeOSModules.createMuscleStudio({
    getData:()=>data, today:todayISO, period:()=>life8Period, save:message=>saveData(message), rerender:()=>renderPage(),
    askAI:question=>p18studio.ask(question,{start:false}),
  });
  // Phase 17: all health modules on one page (src/ui/health-studio.js).
  const l8healthStudio = window.BelalLifeOSModules.createHealthStudio({
    getData:()=>data, today:todayISO, now:()=>{const d=new Date();return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;},
    period:()=>life8Period, periodButtons:()=>l8periodButtons(), save:message=>saveData(message), rerender:()=>renderPage(), newId:()=>uid(), confirm:text=>confirm(text), toast:text=>toast(text,'error'),
    askAI:question=>p18studio.ask(question,{start:false}),
  });
  const l8healthLinks={nutrition:['nutrition','Auswertung der Ernährung'],sleep:['sleep','Auswertung des Schlafs'],habits:['habits','Check-ins und Verlauf'],athlete:['training','Auswertung des Trainings'],training:['training','Plan und Protokoll vergleichen']};
  function l8renderAthlete() {
    const {start,end}=l8range(life8Period),logs=data.exerciseLogs.filter(x=>l8inRange(x,start,end));
    const sessions=data.workoutSessions.filter(x=>l8inRange(x,start,end));
    const trainedMuscles=Object.values(window.BelalLifeOSModules.muscleIntelligence.buildMuscleIntelligence(data,{today:todayISO(),periodDays:life8Period}).muscles).filter(x=>x.directEntries).length;
    const exercises=[...new Set(logs.map(x=>x.exercise).filter(Boolean))];
    const progressRows=exercises.map(name=>{const vals=logs.filter(x=>x.exercise===name&&Number(x.weight)>0).sort((a,b)=>a.date.localeCompare(b.date));return {name,first:vals[0],last:vals.at(-1),n:vals.length};}).filter(x=>x.n>0).slice(0,6);
    const trainingPlanLink=`<button class="l8-btn" data-page="training">Trainingsplan öffnen ${icon('arrow')}</button>`;
    return `<div class="l8-page"><div class="l8-page-head"><div><h1>Muskeln und Training</h1><p>Muskelgruppen, protokollierte Sätze und Übungsentwicklung – basierend auf deinen tatsächlichen Trainingseinträgen.</p></div><div class="l8-period-group">${l8periodButtons()}</div></div>
      <div class="l8-metric-grid">${l8metric('Einheiten',sessions.length,`${life8Period} Tage`,'dumbbell')}${l8metric('Übungseinträge',logs.length,'dokumentierte Übungen','list')}${l8metric('Arbeitssätze',logs.length?l8sum(logs,'sets'):'—','Summe der gespeicherten Sätze','layers')}${l8metric('Muskelgruppen',trainedMuscles||'—','direkt trainiert laut Einträgen','body')}</div>
      ${l8muscleStudio.render()}
      <section class="l8-panel l8-panel-pad">${l8panelHead('Übungsprogression','Vergleicht nur gespeicherte Gewichte derselben Übung.')}${progressRows.length?progressRows.map(x=>`<div class="l8-progress-row"><div><b>${escapeHTML(x.name)}</b><small>${x.n} Gewichtseinträge · ${l8date(x.first.date)} bis ${l8date(x.last.date)}</small></div><strong>${l8fmt(x.last.weight,1)} kg</strong><small>${x.first.weight===x.last.weight?'gleich wie erster Eintrag':`${x.first.weight>0?l8fmt(x.first.weight,1):'—'} → ${l8fmt(x.last.weight,1)} kg`}</small></div>`).join(''):'<div class="l8-empty"><b>Noch keine vergleichbaren Gewichte</b><span>Gewichtseinträge derselben Übung werden im Zeitverlauf verglichen.</span></div>'}</section>
      <section class="l8-panel l8-panel-pad l8-log-form-panel">${l8panelHead('Trainingseintrag erfassen','Ein Trainingstag wird pro Datum und Typ zusammengefasst. Übungen werden einzeln angehängt.')}<form id="life8ExerciseForm" class="l8-form-grid"><label>Datum<input type="date" name="date" value="${todayISO()}" required></label><label>Trainingstyp<select name="type"><option>Gym · Brust & Bizeps</option><option>Gym · Rücken & Trizeps</option><option>Gym · Beine & Bauch</option><option>Gym · Push</option><option>Gym · Pull</option><option>Tischtennis</option><option>Sonstiges</option></select></label><label>Übung<input name="exercise" list="l8ExerciseNames" placeholder="z. B. Schrägbankdrücken" maxlength="70" required><datalist id="l8ExerciseNames">${window.BelalLifeOSModules.exerciseCatalog.EXERCISES.filter(x=>!x.generic).map(x=>`<option value="${escapeHTML(x.name)}"></option>`).join('')}</datalist></label><label>Muskelgruppe<select name="muscleGroup"><option value="Auto">Automatisch anhand des Übungsnamens</option>${window.BelalLifeOSModules.exerciseCatalog.MUSCLE_GROUPS.map(x=>`<option>${x}</option>`).join('')}</select></label><label>Sätze<input type="number" name="sets" min="1" max="20" value="2" required></label><label>Wiederholungen<input name="reps" placeholder="z. B. 8–12" maxlength="24"></label><label>Gewicht in kg<input type="number" name="weight" min="0" max="500" step="0.5" placeholder="optional"></label><label>RIR (optional)<input type="number" name="rir" min="0" max="10" placeholder="Wiederholungen im Tank"></label><label>Pause in Sekunden<input type="number" name="rest" min="0" max="900" step="5" placeholder="optional"></label><label class="l8-form-wide">Notiz<input name="notes" maxlength="180" placeholder="Technik, Bewegungsqualität oder Besonderheiten"></label><div class="l8-form-wide"><button class="l8-btn primary" type="submit">${icon('plus')} Übung speichern</button> ${trainingPlanLink}</div></form></section>
    </div>`;
  }

  function l8renderTennis() {
    const tt=data.tableTennis, matches=Array.isArray(tt.matches)?tt.matches:[], wins=matches.filter(x=>x.result==='Sieg').length, losses=matches.filter(x=>x.result==='Niederlage').length;
    const history=(Array.isArray(tt.ratingHistory)?tt.ratingHistory:[]).slice().sort((a,b)=>a.date.localeCompare(b.date));
    const current=Number(tt.currentRating)||null, delta=history.length>1?Number(history.at(-1).rating)-Number(history[0].rating):null;
    const rated=history.filter(x=>Number.isFinite(Number(x.rating)));
    const progress=rated.length?chart({type:'line',zero:false,items:rated.map(x=>({text:l8date(x.date),tick:l8dateShort(x.date),value:Number(x.rating)})),label:'QTTR',digits:0,column:'Datum',table:false}):'<div class="l8-empty"><b>Noch kein QTTR-Verlauf</b><span>Aktualisiere deinen Wert mit Datum, damit die Entwicklung sichtbar wird.</span></div>';
    return `<div class="l8-page"><div class="l8-page-head"><div><h1>Tischtennis</h1><p>QTTR-Verlauf, Matchbilanz, Turniere und deine dokumentierten Trainingsziele.</p></div><button class="l8-btn primary" data-action="tt-add-match">${icon('plus')} Match erfassen</button></div>
      <div class="l8-metric-grid">${l8metric('Aktueller QTTR',current??'—','letzter gespeicherter Stand','racket')}${l8metric('Veränderung',delta===null?'—':`${delta>0?'+':''}${delta}`,'seit erstem gespeicherten Wert','trend')}${l8metric('Matches',matches.length,`${wins} Siege · ${losses} Niederlagen`,'list')}${l8metric('Siegquote',matches.length?`${l8fmt(wins/matches.length*100)}%`:'—','nur Matches mit Ergebnis','target')}</div>
      <div class="l8-two-col"><section class="l8-panel l8-panel-pad">${l8panelHead('QTTR-Entwicklung','Gespeicherte Werte in chronologischer Reihenfolge',`<button class="l8-link" data-action="edit-qttr">Wert aktualisieren ${icon('arrow')}</button>`)}${progress}<div class="l8-log-list">${history.slice().reverse().slice(0,8).map(x=>`<div class="l8-log-row"><div><b>${x.rating} QTTR</b><small>${l8date(x.date)} · ${escapeHTML(x.source||'Erfasst')}</small></div></div>`).join('')||'<span class="l8-muted">Noch keine Werte.</span>'}</div></section>
      <section class="l8-panel l8-panel-pad">${l8panelHead('Match-Historie','Ergebnisse, Gegner und Notizen')}${matches.length?matches.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10).map(x=>`<div class="l8-match-row"><span class="l8-match-result ${x.result==='Sieg'?'win':x.result==='Niederlage'?'loss':''}">${x.result==='Sieg'?'S':x.result==='Niederlage'?'N':'?'}</span><div><b>${escapeHTML(x.opponent)}</b><small>${l8date(x.date)}${x.score?` · ${escapeHTML(x.score)}`:''}${x.notes?` · ${escapeHTML(x.notes)}`:''}</small></div></div>`).join(''):'<div class="l8-empty"><b>Noch keine Matches dokumentiert</b><span>Ergebnisse kannst du mit Gegner und Satzstand erfassen.</span></div>'}<button class="l8-btn" data-action="tt-add-match">${icon('plus')} Match hinzufügen</button></section></div>
      <div class="l8-two-col"><section class="l8-panel l8-panel-pad">${l8panelHead('Turniere','Geplante und vergangene Wettbewerbe')}<div class="l8-log-list">${(tt.tournaments||[]).slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(x=>`<div class="l8-log-row"><div><b>${escapeHTML(x.name)}</b><small>${x.date?l8date(x.date):'Datum offen'} · ${escapeHTML(x.location||'Ort offen')} · ${escapeHTML(x.status||'')}</small></div></div>`).join('')||'<span class="l8-muted">Noch keine Turniere eingetragen.</span>'}</div><button class="l8-btn" data-action="tt-add-tournament">${icon('plus')} Turnier</button></section><section class="l8-panel l8-panel-pad">${l8panelHead('Technische Entwicklungsziele','Eigene Trainingsschwerpunkte und Notizen')}<div class="l8-log-list">${(tt.goals||[]).map(x=>`<div class="l8-log-row"><div><b>${escapeHTML(x.title)}</b><small>${escapeHTML(x.detail||'')}</small></div></div>`).join('')||'<span class="l8-muted">Noch keine Ziele erfasst.</span>'}</div><button class="l8-btn" data-action="tt-add-goal">${icon('plus')} Ziel hinzufügen</button></section></div>
    </div>`;
  }

  // School module gets a data-driven study radar while preserving existing subjects and assessments.
  const life8OldAcademics = renderAcademics;
  renderAcademics = function() {
    const old=life8OldAcademics();
    const week=weekDates(todayISO()), thisWeek=data.studySessions.filter(x=>week.includes(x.date)), mins=l8sum(thisWeek,'duration');
    const bySubject={};thisWeek.forEach(x=>{const n=x.subjectName||data.subjects.find(s=>s.id===x.subjectId)?.name||'Ohne Fach';bySubject[n]=(bySubject[n]||0)+Number(x.duration||0);});
    const rows=Object.entries(bySubject).sort((a,b)=>b[1]-a[1]);
    const panel=`<section class="l8-panel l8-panel-pad l8-school-radar"><div class="l8-panel-head"><div><h3>Abitur- und Lernradar</h3><p>Deine erfassten Lernblöcke in der laufenden Woche. Kein Sollwert wird unterstellt.</p></div></div><div class="l8-school-metrics"><div><b>${thisWeek.length}</b><span>Lernblöcke</span></div><div><b>${mins?`${Math.floor(mins/60)} h ${mins%60} min`:'—'}</b><span>Lernzeit</span></div><div><b>${data.assessments.filter(x=>x.date>=todayISO()).length}</b><span>Anstehende Prüfungen</span></div></div>${rows.length?`${ranking(rows.map(([name,value])=>({name,value})),{unit:' min'})}`:'<div class="l8-empty"><b>Noch keine Lernblöcke diese Woche</b><span>Erfasste Lernzeit wird nach Fach und Zeitraum aufgeschlüsselt.</span></div>'}<div class="l8-inline-stats"><span><b>${data.grades.filter(g=>week.includes(g.date)).length}</b> Noten diese Woche</span><span><b>${(()=>{const gs=data.grades.filter(g=>week.includes(g.date)&&Number.isFinite(Number(g.grade)));return gs.length?l8fmt(gs.reduce((n,g)=>n+Number(g.grade),0)/gs.length,1):'—';})()}</b> Ø der erfassten Noten</span></div><div class="l8-school-actions"><button class="l8-btn primary" data-action="add-study">${icon('plus')} Lernzeit erfassen</button><button class="l8-btn" data-action="add-assessment">${icon('plus')} Prüfung / Abgabe</button></div></section>`;
    return old.replace('<section class="card academic-hero">',panel+'<section class="card academic-hero">');
  };

  // More useful summaries inside existing modules, without replacing their data-entry forms.
  const life8OldNutrition = renderNutrition;
  renderNutrition = function() {
    const html=life8OldNutrition(), start=toISO(addDays(todayISO(),-6)), meals=data.nutritionEntries.filter(x=>x.date>=start&&x.date<=todayISO());
    const byDay=Array.from({length:7},(_,i)=>{const d=toISO(addDays(start,i));return {date:d,count:meals.filter(x=>x.date===d).length};});
    const days=byDay.filter(x=>x.count>0).length, total=meals.length;
    const types=[...new Set(meals.map(x=>x.meal).filter(Boolean))].length;
    const panel=`<section class="l8-panel l8-panel-pad l8-module-insight"><div class="l8-panel-head"><div><h3>Essensrhythmus · letzte 7 Tage</h3><p>Häufigkeit und Vielfalt deiner Einträge, ohne Kalorien- oder Körperziele.</p></div><span class="l8-chip">${days}/7 Tage</span></div>${chart({items:byDay.map(x=>({text:fmtDate(x.date,{weekday:'long',day:'numeric',month:'long'}),tick:fromISO(x.date).toLocaleDateString('de-DE',{weekday:'short'}),value:x.count||null})),label:'Einträge pro Tag',unit:'',digits:0,column:'Tag',table:false})}<div class="l8-inline-stats"><span><b>${total}</b> Einträge</span><span><b>${types}</b> Mahlzeitenarten</span><span><b>${days}</b> dokumentierte Tage</span></div></section>`;
    const withStats=/<div class="(?:module-stats|extra-stat-grid)">[\s\S]*?<\/div><\/div>/;return withStats.test(html)?html.replace(withStats,stats=>stats+panel):panel+html;
  };
  const life8OldSleep = renderSleep;
  renderSleep = function() {
    const html=life8OldSleep(), sleepMap=l8sleepMap(), values=Array.from(sleepMap.entries()).filter(([d])=>d>=toISO(addDays(todayISO(),-13))&&d<=todayISO()).sort((a,b)=>a[0].localeCompare(b[0]));
    const avg=l8avg(values.map(x=>x[1]));
    const panel=`<section class="l8-panel l8-panel-pad l8-module-insight"><div class="l8-panel-head"><div><h3>Schlafverlauf · 14 Tage</h3><p>Manuelle Protokolle haben Vorrang; importierte Huawei-Schlafstunden ergänzen fehlende Tage.</p></div><span class="l8-chip">${values.length}/14 Nächte</span></div>${chart({items:Array.from({length:14},(_,i)=>{const d=toISO(addDays(todayISO(),-13+i));return {text:fmtDate(d,{weekday:'long',day:'numeric',month:'long'}),tick:l8dateShort(d),value:sleepMap.get(d)??null};}),label:'Schlafdauer',unit:' h',column:'Nacht',table:false})}<div class="l8-inline-stats"><span><b>${avg===null?'—':l8fmt(avg,1)+' h'}</b> Ø Schlafdauer</span><span><b>${values.length}</b> gültige Nächte</span></div></section>`;
    const withStats=/<div class="(?:module-stats|extra-stat-grid)">[\s\S]*?<\/div><\/div>/;return withStats.test(html)?html.replace(withStats,stats=>stats+panel):panel+html;
  };
  const life8OldFinance = renderFinance;
  renderFinance = function() {
    const html=life8OldFinance(), month=todayISO().slice(0,7), items=data.financeEntries.filter(x=>(x.date||'').startsWith(month)&&x.type==='Ausgabe');
    const totals={};items.forEach(x=>{const k=x.category||'Sonstiges';totals[k]=(totals[k]||0)+Number(x.amount||0);});
    const rows=Object.entries(totals).sort((a,b)=>b[1]-a[1]);
    const panel=`<section class="l8-panel l8-panel-pad l8-module-insight"><div class="l8-panel-head"><div><h3>Ausgaben nach Kategorie</h3><p>Nur erfasste Buchungen des aktuellen Monats. Keine Anlageempfehlungen.</p></div></div>${rows.length?`${ranking(rows.map(([name,value])=>({name,value})),{unit:' €',digits:2})}`:'<div class="l8-empty"><b>Noch keine Ausgaben erfasst</b><span>Die Kategorieübersicht erscheint nach deinen ersten Buchungen.</span></div>'}</section>`;
    const withStats=/<div class="(?:module-stats|extra-stat-grid)">[\s\S]*?<\/div><\/div>/;return withStats.test(html)?html.replace(withStats,stats=>stats+panel):panel+html;
  };
  const life8OldPlanner = renderPlanner;
  renderPlanner = function() {
    const html=life8OldPlanner(), dates=weekDates(plannerDate), dayRows=dates.map(d=>({date:d,events:dayEvents(d).length,study:l8sum(data.studySessions.filter(x=>x.date===d),'duration'),workouts:data.workoutSessions.filter(x=>x.date===d).length}));
    const busy=dayRows.slice().sort((a,b)=>(b.events+b.workouts+a.study/60)-(a.events+a.workouts+b.study/60))[0];
    const panel=`<section class="l8-panel l8-planner-rhythm"><div class="l8-planner-days">${dayRows.map(x=>`<button data-action="select-date" data-date="${x.date}" class="l8-planner-day ${x.date===plannerDate?'active':''}"><b>${fromISO(x.date).toLocaleDateString('de-DE',{weekday:'short'})}</b><strong>${fromISO(x.date).getDate()}</strong><small aria-hidden="true"><span>${x.events}<i> ${x.events===1?'Termin':'Termine'}</i></span><span>${x.study?`${x.study}<i> min Lernen</i>`:'–'}</span></small><span class="sr-only">${x.events===1?'1 Termin':`${x.events} Termine`}, ${x.study?`${x.study} Minuten Lernzeit`:'keine Lernzeit eingetragen'}</span></button>`).join('')}</div><p>Oben die Zahl der Termine, darunter die Lernminuten. Grundlage sind deine gespeicherten Einträge. Die App plant keine Termine automatisch in freie Zeitfenster.</p></section>`;
    return html.replace('<div class="planner-toolbar">',panel+'<div class="planner-toolbar">');
  };
  const life8OldSettings = renderSettings;
  renderSettings = function() {
    const html=life8OldSettings();
    return html.replace('<div class="settings-grid">',l8DashboardSettingsMarkup()+'<div class="settings-grid">');
  };

  // Integration hub: truthful status, usable local backup merge, and a documented Huawei CSV bridge.
  function l8renderIntegrations() {
    const syncCore = window.BelalLifeOSModules?.sync;
    const stats = syncCore?.summarizeLocalData(data) || {totalRecords:0,approximateBytes:0,counts:{}};
    const size = stats.approximateBytes < 1024*1024 ? `${l8fmt(stats.approximateBytes/1024,1)} KB` : `${l8fmt(stats.approximateBytes/1024/1024,2)} MB`;
    const readiness = syncCore?.inspectSyncConfiguration({}) || {status:'local-only',message:'Kein Cloud-Backend konfiguriert.'};
    return `<div class="l8-page"><div class="l8-page-head"><div><h1>Daten und Verbindungen</h1><p>Lokale Daten, Importe, Sicherungen und die vorbereitete Cloud-Architektur – mit klar ausgewiesenem Verbindungsstatus.</p></div><span class="l8-status-pill">${readiness.status==='local-only'?'Nur lokal':'Backend erkannt'}</span></div>
      <section class="l8-panel l8-panel-pad l8-sync-overview"><div class="l8-panel-head"><div><h3>Data Core</h3><p>Aktueller Datenbestand in diesem Browser.</p></div><span class="l8-status-pill good">Lokal aktiv</span></div><div class="l8-sync-metrics"><div><small>Erfasste Datensätze</small><strong>${stats.totalRecords}</strong></div><div><small>Geschätzter Speicherbedarf</small><strong>${size}</strong></div><div><small>Cloud-Status</small><strong>Inaktiv</strong></div></div><p class="l8-muted">Die Größenangabe ist eine Näherung des serialisierten Datenobjekts. Browser-Metadaten und weitere App-Speicherbereiche sind nicht enthalten.</p></section>
      <div class="l8-integration-grid"><article class="l8-panel l8-integration-card"><div class="l8-integration-icon">${icon('home')}</div><div><h3>Lokale Datenbank</h3><p>Aktiv – Einträge werden im Browser dieses Geräts gespeichert.</p><span class="l8-status-pill good">Aktiv</span></div></article><article class="l8-panel l8-integration-card"><div class="l8-integration-icon">${icon('activity')}</div><div><h3>Huawei Health</h3><p>Keine Live-Verbindung. CSV-Import mit vorbereiteten Spalten ist verfügbar.</p><span class="l8-status-pill warn">Manueller Import</span></div></article><article class="l8-panel l8-integration-card"><div class="l8-integration-icon">${icon('user')}</div><div><h3>Google-Anmeldung</h3><p>Nicht eingerichtet. OAuth muss in einem geeigneten Authentifizierungsdienst konfiguriert und geprüft werden.</p><span class="l8-status-pill">Nicht verbunden</span></div></article><article class="l8-panel l8-integration-card"><div class="l8-integration-icon">${icon('cloud')}</div><div><h3>Cloud-Synchronisierung</h3><p>Sync-Vertrag und Datenbankschema vorbereitet; es werden noch keine Daten übertragen.</p><span class="l8-status-pill warn">Bereit zur Einrichtung</span></div></article><article class="l8-panel l8-integration-card"><div class="l8-integration-icon">${icon('phone')}</div><div><h3>Android-App / Widget</h3><p>Die Website kann als PWA installiert werden. Ein natives Android-Widget benötigt eine separate Android-App.</p><span class="l8-status-pill">PWA</span><button class="l8-btn" data-action="pwa-install">App installieren</button></div></article></div>
      <div class="l8-two-col"><section class="l8-panel l8-panel-pad">${l8panelHead('Huawei-Health-CSV importieren','Bereite den Export als CSV mit den unten aufgeführten Spalten vor. Der Import ergänzt Werte, ersetzt keine bestehenden Schlafprotokolle.')}
      <div class="l8-csv-columns"><code>date</code><code>sleepHours</code><code>steps</code><code>activeMinutes</code><code>restingHeartRate</code></div><p class="l8-muted">Datum im Format JJJJ-MM-TT. Alle Spalten außer date sind optional. Die App liest keine Huawei-Kontoanmeldedaten aus und ruft keine Huawei-API auf.</p><div class="l8-upload-row"><input id="life8HuaweiCsv" type="file" accept=".csv,text/csv"><button class="l8-btn" data-action="download-huawei-template">CSV-Vorlage</button></div><div class="l8-import-note">Nach dem Import werden Schlafstunden und Aktivitätswerte als Huawei-Datensätze markiert und in der Intelligence-Auswertung berücksichtigt.</div></section>
      <section class="l8-panel l8-panel-pad">${l8panelHead('Datensicherung und Datenübernahme','Erstelle regelmäßig Backups. Du kannst einen älteren Life-OS-Export zusammenführen, statt deine Daten zu überschreiben.')}<div class="l8-backup-actions"><button class="l8-btn primary" data-action="export-data">${icon('download')} Vollständiges Backup exportieren</button><label class="l8-file-label">Backup-Datei auswählen<input id="life8MergeFile" type="file" accept="application/json,.json"></label><small>Beim Zusammenführen bleiben bestehende Einträge erhalten. Doppelte IDs werden nicht erneut importiert.</small></div><div class="l8-privacy-box">${readiness.message} Der Browser-Sync bleibt deaktiviert, bis Authentifizierung, Row Level Security und Konfliktbehandlung eingerichtet und getestet sind. Niemals einen Service-Role-Key im Frontend speichern.</div></section></div>
      <section class="l8-panel l8-panel-pad l8-cloud-architecture"><div class="l8-panel-head"><div><h3>Cloud-Architektur · Supabase</h3><p>Vorbereitete Datenbankstruktur mit nutzergebundenen Zugriffsregeln.</p></div><span class="l8-status-pill warn">Noch nicht verbunden</span></div><div class="l8-cloud-steps"><div><b>01 · Auth</b><small>Google OAuth im Anbieter-Dashboard einrichten und Redirect-URLs festlegen.</small></div><div><b>02 · Database</b><small>SQL-Migration <code>supabase/migrations/0001_lifeos_private_data.sql</code> anwenden.</small></div><div><b>03 · Security</b><small>RLS prüfen: Jeder Account darf ausschließlich seine eigene user_id lesen und ändern.</small></div><div><b>04 · Sync</b><small>Erst danach Client-Adapter, Revisionen, Backup und Konfliktprüfung aktivieren.</small></div></div><p class="l8-muted">Die technische Anleitung liegt in <code>docs/PHASE-6-CLOUD-SETUP.md</code>. Die SQL-Datei ist eine Vorlage, keine bereits ausgeführte Datenbankmigration.</p></section>
    </div>`;
  }

  function l8renderDigitalTwin() {
    const model = twinModel.buildDigitalTwin(data, {today:todayISO(), period:twinPeriod});
    const fmtDate = value => value ? fromISO(value).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}) : 'Noch keine Daten';
    const icons = {recovery:'moon',performance:'dumbbell',learning:'book',nutrition:'meal',finance:'wallet','table-tennis':'racket',reflection:'notebook','daily-life':'home'};
    const domains = model.domains.map(domain => `<button class="twin-domain" data-page="${domain.page}"><div class="twin-domain-top"><span class="twin-domain-icon">${icon(icons[domain.id]||'layers')}</span><strong class="twin-domain-count">${domain.count}</strong></div><h3>${domain.label}</h3><p>${domain.description}</p><div class="twin-domain-foot"><span>${domain.activeDays} aktive Tage</span><span>${domain.lastDate?fmtDate(domain.lastDate):'Keine Einträge'}</span></div><div class="twin-bar"><i style="width:${Math.min(100,domain.activeDays/(model.period||365)*100)}%"></i></div></button>`).join('');
    const areaNames = Object.fromEntries(model.domains.map(domain => [domain.id,domain.label]));
    const timeline = model.timeline.slice(0,18).map(record => `<div class="twin-event"><time>${fmtDate(record.date)}</time><i class="twin-event-dot"></i><div><strong>${escapeHTML(record.title)}</strong><small>${escapeHTML(areaNames[record.domain]||record.domain)}${record.source&&record.source!=='Life OS'?` · ${escapeHTML(record.source)}`:''}${record.value===null?'':record.unit==='erledigt'?` · ${record.value?'erledigt':'offen'}`:` · ${l8fmt(record.value,record.value%1?1:0)} ${escapeHTML(record.unit)}`}</small></div></div>`).join('');
    const links = model.links.map(link => `<div class="twin-link"><strong>${link.label}</strong><small>${link.reason}</small></div>`).join('');
    return `<div class="twin-page">
      <section class="twin-hero"><h1>Digital Twin</h1><p>Ein gemeinsames, zeitlich geordnetes Abbild deiner dokumentierten Lebensbereiche. Die Ansicht verbindet vorhandene Einträge, ohne fehlende Werte zu erfinden oder deine Originaldaten umzuschreiben.</p><div class="twin-hero-meta"><span class="twin-chip">Nur auf diesem Gerät</span><span class="twin-chip">Liest nur, ändert nichts</span></div></section>
      <div class="twin-toolbar"><div><div class="twin-periods"><button class="twin-period ${twinPeriod===30?'active':''}" data-twin-period="30">30 Tage</button><button class="twin-period ${twinPeriod===90?'active':''}" data-twin-period="90">90 Tage</button><button class="twin-period ${twinPeriod===365?'active':''}" data-twin-period="365">12 Monate</button><button class="twin-period ${twinPeriod===0?'active':''}" data-twin-period="0">Gesamt</button></div></div><span class="twin-chip">${fmtDate(model.start)} – ${fmtDate(model.end)}</span></div>
      <div class="twin-metrics"><div class="twin-metric"><small>Verknüpfte Datensätze</small><strong>${model.totalRecords}</strong><em>Im ausgewählten Zeitraum</em></div><div class="twin-metric"><small>Abgebildete Bereiche</small><strong>${model.domains.filter(x=>x.count).length} von ${model.domains.length}</strong><em>Mit mindestens einem Eintrag</em></div><div class="twin-metric"><small>Tage mit Daten</small><strong>${model.observedDays}</strong><em>Mindestens ein Datensatz</em></div><div class="twin-metric"><small>Datenmodell</small><strong>V1</strong><em>Einheitliche Event-Struktur</em></div></div>
      <div class="twin-section-title"><div><h2>Deine Lebensbereiche</h2><p>Jede Kachel zeigt ausschließlich gespeicherte Datensätze.</p></div></div><div class="twin-domain-grid">${domains}</div>
      <div class="twin-bottom-grid"><section class="twin-panel"><h3>Gemeinsame Zeitachse</h3><p class="twin-panel-sub">Die neuesten Einträge aus allen Bereichen – chronologisch zusammengeführt.</p>${timeline?`<div class="twin-timeline">${timeline}</div>`:'<div class="twin-empty">Noch keine passenden Einträge im ausgewählten Zeitraum. Erfasse Daten in einem Lebensbereich; sie erscheinen hier automatisch.</div>'}</section><section class="twin-panel"><h3>Verknüpfungen</h3><p class="twin-panel-sub">Diese Beziehungen sind Analysepfade, keine bereits bewiesenen Zusammenhänge.</p><div class="twin-link-list">${links}</div><div class="twin-quality"><span>${icon('info')}</span><span><b>Datenqualität:</b> Alle angezeigten Werte stammen aus gespeicherten Einträgen. Fehlende Messwerte bleiben leer. Zeitliche Korrelationen belegen keine Ursache-Wirkungs-Beziehung.</span></div></section></div>
    </div>`;
  }

  // Phase 4: replace the legacy intelligence screen with the modular explainable engine.
  let life8IntelLens = 'overview';
  const life8Intelligence = window.BelalLifeOSModules?.intelligence;
  if (life8Intelligence?.renderPersonalIntelligence) {
    renderInsights = function() {
      return life8Intelligence.renderPersonalIntelligence(data, {
        today: todayISO(), period: life8Period, lens: life8IntelLens,
      });
    };
  }

  // Replace dashboard analytics and add the new Digital Twin destination.
  const life8OldRenderPage = renderPage;
  const futureLabModule = window.BelalLifeOSModules?.futureLab;
  const futureLabState = { model:'study', weeks:12, today:todayISO(), values:{ studyHours:5, adherence:80, availableHours:15, timeStudy:5, timeTraining:4, timeOther:3, startBalance:0, monthlySaving:50, sessions:4, sets:8, progression:0 } };
  renderPage = function() {
    const root=document.getElementById('appContent');
    if (activePage==='future-lab' && futureLabModule?.renderFutureLab) root.innerHTML=futureLabModule.renderFutureLab(data,futureLabState);
    else if (activePage==='digital-twin') root.innerHTML=l8renderDigitalTwin();
    else if (activePage==='athlete') root.innerHTML=l8renderAthlete();
    else if (activePage==='health') root.innerHTML=l8healthStudio.render();
    else if (activePage==='tennis') root.innerHTML=l8renderTennis();
    else if (activePage==='integrations') root.innerHTML=l8renderIntegrations();
    else { life8OldRenderPage(); if(activePage==='insights') { root.innerHTML=renderInsights(); } }
    navIconMarkup();
    if(l8healthLinks[activePage]) { const jump=`<button type="button" class="l8-btn hp17-jump" data-health-tab="${l8healthLinks[activePage][0]}">${l8healthLinks[activePage][1]} ${icon('arrow')}</button>`, heading=root.querySelector('.page-heading, .l8-page-head'), actions=heading?.querySelector('.heading-actions, .l8-inline-actions'); if(actions) actions.insertAdjacentHTML('afterbegin',jump); else if(heading) heading.insertAdjacentHTML('beforeend',`<div class="heading-actions">${jump}</div>`); else root.insertAdjacentHTML('afterbegin',jump); }
    l8muscleStudio.mount(activePage==='athlete' ? root : null);
    l8healthStudio.mount(activePage==='health' ? root : null);
  };
  // Event handlers for the new controls.
  document.addEventListener('click', ev => {
    const healthTab=ev.target.closest('[data-health-tab]')?.dataset.healthTab;
    if(healthTab){l8healthStudio.open(healthTab);if(activePage==='health'){renderPage();document.querySelector(`.hp17-tabs [data-health-tab="${healthTab}"]`)?.focus({preventScroll:true});document.querySelector('[data-health-studio]')?.scrollIntoView({block:'start'});}else setPage('health');return;}
    const futureModel=ev.target.closest('[data-future-model]');
    if(futureModel){futureLabState.model=futureModel.dataset.futureModel;renderPage();return;}
    const futureWeeks=ev.target.closest('[data-future-weeks]');
    if(futureWeeks){futureLabState.weeks=Number(futureWeeks.dataset.futureWeeks);renderPage();return;}
    const futureSave=ev.target.closest('[data-future-save]');
    if(futureSave){
      const nameInput=document.querySelector('[data-future-name]');
      const name=(nameInput?.value||'').trim()||`Szenario ${new Date().toLocaleDateString('de-DE')}`;
      const result=futureLabModule?.simulateScenario(data,{...futureLabState.values,model:futureLabState.model,weeks:futureLabState.weeks,today:todayISO()});
      if(!result){toast('Future Lab konnte nicht geladen werden.','error');return;}
      data.settings=data.settings||{};
      data.settings.futureLabScenarios=Array.isArray(data.settings.futureLabScenarios)?data.settings.futureLabScenarios:[];
      data.settings.futureLabScenarios.push({id:uid(),name,model:futureLabState.model,weeks:futureLabState.weeks,values:{...futureLabState.values},result,createdAt:todayISO()});
      data.settings.futureLabScenarios=data.settings.futureLabScenarios.slice(-12);
      saveData('Szenario gespeichert.');renderPage();return;
    }
    const futureDelete=ev.target.closest('[data-future-delete]');
    if(futureDelete){
      const id=futureDelete.dataset.futureDelete;
      data.settings.futureLabScenarios=(data.settings.futureLabScenarios||[]).filter(item=>item.id!==id);
      saveData('Szenario gelöscht.');renderPage();return;
    }
    const lensBtn=ev.target.closest('[data-intel-lens]');
    if(lensBtn){life8IntelLens=lensBtn.dataset.intelLens||'overview';renderPage();return;}
    const twinBtn=ev.target.closest('[data-twin-period]');
    if(twinBtn){twinPeriod=Number(twinBtn.dataset.twinPeriod);renderPage();return;}
    const periodBtn=ev.target.closest('[data-l8-period]');
    if(periodBtn){life8Period=Number(periodBtn.dataset.l8Period);renderPage();return;}
    const action=ev.target.closest('[data-action]')?.dataset.action;
    if(action==='atlas-delete-exercise'){
      const id=ev.target.closest('[data-action]')?.dataset.id;
      if(confirm('Diesen Übungseintrag löschen?')){data.exerciseLogs=data.exerciseLogs.filter(x=>x.id!==id);saveData('Übungseintrag gelöscht.');renderPage();}return;
    }
    if(['dashboard-up','dashboard-down','dashboard-toggle'].includes(action)){
      const module=ev.target.closest('[data-action]')?.dataset.module;
      if(!module)return;
      const defaults=['athlete','academics','tennis','insights','nutrition','sleep','planner','integrations'];
      const order=Array.isArray(data.settings.dashboardOrder)?data.settings.dashboardOrder.slice():defaults.slice();
      const hidden=Array.isArray(data.settings.dashboardHidden)?data.settings.dashboardHidden.slice():[];
      if(action==='dashboard-toggle'){const i=hidden.indexOf(module);if(i>=0)hidden.splice(i,1);else hidden.push(module);data.settings.dashboardHidden=hidden;}
      else {const i=order.indexOf(module),j=i+(action==='dashboard-up'?-1:1);if(i>=0&&j>=0&&j<order.length){[order[i],order[j]]=[order[j],order[i]];}data.settings.dashboardOrder=order;}
      saveData('Dashboard-Einstellungen gespeichert.');renderPage();return;
    }
    if(action==='download-huawei-template'){
      const csv='date,sleepHours,steps,activeMinutes,restingHeartRate\n';
      const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='huawei-health-import-vorlage.csv';a.click();URL.revokeObjectURL(url);return;
    }
  });
  document.addEventListener('input', ev=>{
    const field=ev.target.closest('[data-future-field]');
    if(!field)return;
    const key=field.dataset.futureField;
    const value=Number(field.value);
    if(!Number.isFinite(value))return;
    futureLabState.values[key]=value;
    if(activePage==='future-lab' && futureLabModule?.renderFutureLabOutput){
      const result=futureLabModule.simulateScenario(data,{...futureLabState.values,model:futureLabState.model,weeks:futureLabState.weeks,today:todayISO()});
      const output=document.querySelector('.fl-results');
      if(output) output.outerHTML=futureLabModule.renderFutureLabOutput(result);
    }
  });
  document.addEventListener('submit', ev => {
    const form=ev.target;
    if(form?.id==='life8Checkin'){
      ev.preventDefault();const fd=new FormData(form),date=todayISO();data.daily[date]=data.daily[date]||{focus:''};
      const values=Object.fromEntries(['energy','focus','stress','soreness'].map(key=>[key,l8scale(fd.get(key))]).filter(([,value])=>value!==null)), rest=fd.get('restDay')==='1';
      if(!Object.keys(values).length&&!rest&&!data.daily[date].restDay&&!data.daily[date].wellbeing){toast('Bitte mindestens eine Angabe wählen.','error');return;}
      if(Object.keys(values).length)data.daily[date].wellbeing={...values,scale:window.BelalLifeOSModules.recoveryIntelligence.CHECKIN_SCALE,updatedAt:new Date().toISOString()};else delete data.daily[date].wellbeing;
      if(rest)data.daily[date].restDay=true;else delete data.daily[date].restDay;
      saveData('Tages-Check-in gespeichert.');renderPage();return;
    }
    if(form?.id==='life8ExerciseForm'){
      ev.preventDefault();const fd=new FormData(form),date=String(fd.get('date')),type=String(fd.get('type')),exercise=String(fd.get('exercise')||'').trim();
      const muscleGroup=String(fd.get('muscleGroup')||'Auto'),inferred=l8groupOf({exercise});
      let session=data.workoutSessions.find(x=>x.date===date&&x.type===type);
      if(!session){session={id:uid(),date,type,title:type,notes:'',recovery:''};data.workoutSessions.push(session);}
      data.exerciseLogs.push({id:uid(),sessionId:session.id,date,type,exercise,sets:Number(fd.get('sets'))||0,reps:String(fd.get('reps')||''),weight:Number(fd.get('weight'))||0,rir:fd.get('rir')===''?null:Number(fd.get('rir')),...(Number(fd.get('rest'))>0?{rest:Number(fd.get('rest'))}:{}),muscleGroup:muscleGroup==='Auto'?inferred:muscleGroup,muscleGroupSource:muscleGroup==='Auto'?'auto':'manual',notes:String(fd.get('notes')||'').trim()});
      saveData('Übung und Arbeitssätze gespeichert.');renderPage();return;
    }
  });
  document.addEventListener('change', ev => {
    const input=ev.target;
    if(input?.id==='life8HuaweiCsv' && input.files?.[0]) { l8ImportHuaweiCSV(input.files[0]); input.value=''; }
    if(input?.id==='life8MergeFile' && input.files?.[0]) { l8ImportMergedBackup(input.files[0]); input.value=''; }
  });

  function l8parseCSV(text) {
    const first=text.split(/\r?\n/,1)[0]||'';const delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'&&text[i+1]==='"'&&quoted){cell+='"';i++;}else if(ch==='"'){quoted=!quoted;}else if(ch===delimiter&&!quoted){row.push(cell.trim());cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);row=[];cell='';}else cell+=ch;}
    row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);
    if(rows.length<2)throw new Error('Die CSV-Datei enthält keine Datenzeilen.');
    const headers=rows.shift().map(x=>x.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/[^a-z0-9]/g,''));
    return rows.map(cols=>Object.fromEntries(headers.map((h,i)=>[h,cols[i]??''])));
  }
  function l8parseDate(value) {
    const v=String(value||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
    const m=v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);if(m)return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
    return '';
  }
  function l8ImportHuaweiCSV(file) {
    const reader=new FileReader();reader.onload=()=>{try{
      const rows=l8parseCSV(String(reader.result||''));let imported=0,skipped=0;
      rows.forEach(row=>{
        const date=l8parseDate(row.date||row.datum);if(!date){skipped++;return;}
        const value=(...keys)=>{for(const k of keys){const v=row[k];if(v!==undefined&&v!=='')return v;}return '';};
        const sleepRaw=value('sleephours','sleephour','sleepdurationhours','schlafstunden','schlafdauerstunden');
        const sleepMinRaw=value('sleepminutes','sleepdurationminutes','schlafminuten','schlafdauerminuten');
        let sleepHours=null;if(sleepRaw!=='')sleepHours=Number(String(sleepRaw).replace(',','.'));else if(sleepMinRaw!=='')sleepHours=Number(String(sleepMinRaw).replace(',','.'))/60;
        const steps=value('steps','stepcount','schritte'),active=value('activeminutes','active','aktivminuten'),pulse=value('restingheartrate','restinghr','ruhepuls');
        if(!['',null].includes(sleepHours)&&(!Number.isFinite(sleepHours)||sleepHours<=0||sleepHours>24))sleepHours=null;
        const entry={date,source:'Huawei Health CSV'};
        if(sleepHours!==null)entry.sleepHours=sleepHours;
        if(steps!=='')entry.steps=Math.max(0,Number(String(steps).replace(',','.'))||0);
        if(active!=='')entry.activeMinutes=Math.max(0,Number(String(active).replace(',','.'))||0);
        if(pulse!=='')entry.restingHeartRate=Math.max(0,Number(String(pulse).replace(',','.'))||0);
        if(Object.keys(entry).length===2){skipped++;return;}
        const ix=data.huaweiHealthEntries.findIndex(x=>x.date===date);
        if(ix>=0)data.huaweiHealthEntries[ix]={...data.huaweiHealthEntries[ix],...entry};else data.huaweiHealthEntries.push(entry);
        imported++;
      });
      saveData(`${imported} Huawei-Datensätze importiert; ${skipped} Zeilen übersprungen.`);renderPage();
    }catch(err){toast(err.message||'CSV-Import fehlgeschlagen.','error');}};reader.onerror=()=>toast('CSV-Datei konnte nicht gelesen werden.','error');reader.readAsText(file);
  }
  function l8mergeRecords(current, incoming) {
    const result=Array.isArray(current)?current.slice():[];
    const signatures=new Set(result.map(x=>x&&x.id?`id:${x.id}`:JSON.stringify(x)));
    incoming.forEach(x=>{const sig=x&&x.id?`id:${x.id}`:JSON.stringify(x);if(!signatures.has(sig)){result.push(x);signatures.add(sig);}});
    return result;
  }
  function l8mergeDeep(current, incoming) {
    if(Array.isArray(current)&&Array.isArray(incoming)) return l8mergeRecords(current,incoming);
    const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
    if(plain(current)&&plain(incoming)) {
      const out={...current};
      Object.keys(incoming).forEach(k=>{out[k]=k in current?l8mergeDeep(current[k],incoming[k]):incoming[k];});
      return out;
    }
    return current===undefined?incoming:current;
  }
  function l8ImportMergedBackup(file) {
    const reader=new FileReader();reader.onload=()=>{try{
      const parsed=JSON.parse(String(reader.result||''));
      if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.tasks)||!Array.isArray(parsed.recurring)||!parsed.settings)throw new Error('Das Backup hat nicht das erwartete Life-OS-Format.');
      const current=data, merged=l8mergeDeep(current,parsed);
      data=merged;window.BelalLifeOSModules.hydrationIntelligence.alignDrinkTotals(data);saveData('Backup zusammengeführt.');renderPage();
    }catch(err){toast(err.message||'Backup konnte nicht zusammengeführt werden.','error');}};reader.onerror=()=>toast('Backup-Datei konnte nicht gelesen werden.','error');reader.readAsText(file);
  }

  // Local global-search palette: searches only records already stored in this app.
  const topbarRight=document.querySelector('.topbar-right');
  if(topbarRight && !document.getElementById('life8SearchButton')) {
    const searchButton=document.createElement('button');searchButton.id='life8SearchButton';searchButton.className='l8-search-trigger';searchButton.type='button';searchButton.setAttribute('aria-label','Suchen');searchButton.innerHTML=`${icon('search')} <span>Suchen</span><kbd>Strg K</kbd>`;topbarRight.insertBefore(searchButton,topbarRight.firstChild);
  }
  if(!document.getElementById('life8SearchOverlay')) {
    const layer=document.createElement('div');layer.id='life8SearchOverlay';layer.className='l8-search-overlay';layer.hidden=true;
    layer.innerHTML=`<div class="l8-search-backdrop" data-action="search-close"></div><section class="l8-search-modal" role="dialog" aria-modal="true" aria-label="Life OS durchsuchen"><div class="l8-search-input-row">${icon('search')}<input id="life8SearchInput" type="search" placeholder="Aufgaben, Prüfungen, Mahlzeiten, Training …" autocomplete="off"><kbd>ESC</kbd></div><div id="life8SearchResults" class="l8-search-results"><p>Beginne mit einem Suchbegriff.</p></div></section>`;
    document.body.appendChild(layer);
  }
  function l8SearchItems(query) {
    const q=query.toLowerCase().trim();if(q.length<2)return [];
    const entries=[];
    const add=(arr,page,kind,labelFn,subFn)=>arr.forEach(x=>{const label=labelFn(x)||'';const sub=subFn?subFn(x):'';if(`${label} ${sub}`.toLowerCase().includes(q))entries.push({page,kind,label,sub,date:x.date||''});});
    add(data.tasks,'today','Aufgabe',x=>x.title,x=>`${x.date||''} · ${x.done?'erledigt':'offen'}`);
    add(data.assessments,'academics','Prüfung',x=>x.title,x=>`${x.subjectName||'Ohne Fach'} · ${x.date||''}`);
    add(data.journal,'journal','Journal',x=>x.title,x=>x.date||'');
    add(data.nutritionEntries,'nutrition','Mahlzeit',x=>x.foods,x=>`${x.meal||''} · ${x.date||''}`);
    add(data.exerciseLogs,'athlete','Übung',x=>x.exercise,x=>`${x.type||''} · ${x.date||''}`);
    add(data.goals,'vision','Ziel',x=>x.title,x=>x.area||'');
    add(data.financeEntries,'finance','Buchung',x=>x.title,x=>`${x.category||''} · ${x.date||''}`);
    return entries.slice(0,12);
  }
  function l8UpdateSearch() {
    const input=document.getElementById('life8SearchInput'),results=document.getElementById('life8SearchResults');if(!input||!results)return;
    const q=input.value,found=l8SearchItems(q);
    if(q.trim().length<2){results.innerHTML='<p>Mindestens zwei Zeichen eingeben. Gesucht werden lokale Life-OS-Einträge.</p>';return;}
    results.innerHTML=found.length?found.map((x,i)=>`<button class="l8-search-result" data-action="search-result" data-dest-page="${x.page}" data-index="${i}"><span>${escapeHTML(x.kind)}</span><div><b>${escapeHTML(x.label)}</b><small>${escapeHTML(x.sub)}</small></div>${icon('arrow')}</button>`).join(''):'<p>Keine passenden Einträge gefunden.</p>';
  }
  function l8OpenSearch(){const layer=document.getElementById('life8SearchOverlay');if(!layer)return;layer.hidden=false;const input=document.getElementById('life8SearchInput');if(input){input.value='';l8UpdateSearch();input.focus();}}
  function l8CloseSearch(){const layer=document.getElementById('life8SearchOverlay');if(layer)layer.hidden=true;}
  document.addEventListener('input',ev=>{if(ev.target?.id==='life8SearchInput')l8UpdateSearch();});
  document.addEventListener('click',ev=>{
    if(ev.target.closest('#life8SearchButton')){l8OpenSearch();return;}
    if(ev.target.closest('[data-action="search-close"]')){l8CloseSearch();return;}
    const result=ev.target.closest('[data-action="search-result"]');if(result){const page=result.dataset.destPage;l8CloseSearch();setPage(page);return;}
  });
  document.addEventListener('keydown',ev=>{
    if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){ev.preventDefault();l8OpenSearch();}
    if(ev.key==='Escape')l8CloseSearch();
  });

  // Phase 8: the recommended next step of the Command Center becomes the focus of the day.
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-action="phase8-focus-task"]');
    if (!el) return;
    const task = data.tasks.find(t => String(t.id) === String(el.dataset.id));
    if (!task) { toast('Diese Aufgabe ist nicht mehr verfügbar.', 'error'); return; }
    todayRecord(todayISO()).focus = task.title || '';
    saveData('Aufgabe als Tagesfokus übernommen.');
    renderPage();
  });


  // Phase 18: AI Intelligence Studio (src/ui/studio.js). It calculates on this
  // device; a new task and a cloud request each need their own confirmation.
  const { aiCore:p18ai, personalMemory:p18memory, createStudio:p18create, dashboard:p18dashboard } = window.BelalLifeOSModules;
  p18studio = p18create({
    getData:()=>data, today:todayISO, eventsOn:date=>dayEvents(date), newId:()=>uid(), toast:text=>toast(text), confirm:text=>confirm(text), open:page=>setPage(page), rerender:()=>renderPage(),
    update:(change,message='')=>{ data.settings=change(data.settings||{}); saveData(message); },
    addTask:title=>{ try { data=p18ai.applyConfirmedAIAction(data,{type:'create_task',title,date:todayISO(),requiresConfirmation:true}); saveData('Aufgabe für heute angelegt.'); } catch { toast('Die Aufgabe konnte nicht angelegt werden.','error'); } },
  });
  const p18previousRenderPage = renderPage;
  renderPage = function() {
    const root = document.getElementById('appContent');
    root.dataset.view = activePage;
    if (activePage !== 'ai') { p18previousRenderPage(); return; }
    root.innerHTML = p18studio.render();
    navIconMarkup();
  };
  p18studio.mount();
  p18dashboard.mountDashboard({ today:todayISO, onNewDay:()=>renderPage() });

  document.addEventListener('click', ev => {
    const del = ev.target.closest('[data-ai13-delete]');
    if (!del) return;
    data.settings = data.settings || {};
    data.settings.personalMemory = (Array.isArray(data.settings.personalMemory) ? data.settings.personalMemory : []).filter(item => item?.id !== del.dataset.ai13Delete);
    saveData('Notiz gelöscht.');
    renderPage();
  });
  document.addEventListener('submit', ev => {
    if (ev.target?.id !== 'ai13MemoryForm') return;
    ev.preventDefault();
    const text = document.getElementById('ai13MemoryText').value.trim();
    if (!text) return;
    try {
      data.settings = data.settings || {};
      data.settings.personalMemory = p18memory.addPersonalMemory(data.settings.personalMemory || [], { text, category:document.getElementById('ai13MemoryCategory').value });
      saveData('Notiz in diesem Browser gespeichert.');
      renderPage();
    } catch (error) { toast(error.message || 'Die Notiz konnte nicht gespeichert werden.', 'error'); }
  });

  // Start on the refreshed dashboard and persist schema additions without altering existing data.
  try { saveData(); } catch (_) {}
  renderPage();
})();
