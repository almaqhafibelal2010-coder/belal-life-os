/**
 * The one chart of the app: columns or lines over time.
 *
 * Sizes are CSS pixels, not a scaled drawing, so labels stay readable on a
 * phone and on a large screen. A step without an entry is a gap, never a zero.
 * Every chart can be read by touch, mouse and arrow keys and has a table.
 */
import { number } from '../core/format.js';
import { escapeHTML as escape } from '../core/utils.js';

const COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)'];
const NONE = 'kein Eintrag';
const known = value => typeof value === 'number' && Number.isFinite(value);

/** Round steps, three to four lines, and no half steps where only whole numbers exist. */
function scaleFor(values, { zero, whole }) {
  let low = zero ? Math.min(0, ...values) : Math.min(...values), high = Math.max(...values);
  if (high === low) { high += Math.abs(high) * 0.1 || 1; if (!zero) low -= Math.abs(low) * 0.1 || 1; }
  const size = 10 ** Math.floor(Math.log10((high - low) / 3));
  let step = [1, 2, 2.5, 5, 10].map(factor => factor * size).find(value => (high - low) / value <= 3.001);
  if (whole) step = Math.max(1, Math.ceil(step));
  const min = Math.floor(low / step + 1e-9) * step, max = Math.ceil(high / step - 1e-9) * step;
  return { min, max, lines:Array.from({ length:Math.round((max - min) / step) + 1 }, (_, index) => min + index * step), digits:Number.isInteger(step) && Number.isInteger(min) ? 0 : Math.max(1, -Math.floor(Math.log10(step))) };
}

/**
 * items:  { text, tick, value } or { text, tick, values:[…] } for several series, optional note;
 *         none replaces "kein Eintrag" where the reason for the gap is known
 * series: names, in the fixed colour order. More than one name shows a legend.
 */
export function chart({ items, label, unit = '', digits = 1, type = 'column', series = [], colors = COLORS, stacked = false, zero = true, column = 'Zeitraum', empty = 'Für diesen Zeitraum gibt es noch keine Werte.', table = true }) {
  const tones = (series.length > 1 ? colors : ['var(--fill)']);
  const rows = items.map(item => ({ ...item, values:(item.values ?? [item.value]).map(value => known(value) ? value : null) }));
  const all = rows.flatMap(row => stacked ? [row.values.reduce((sum, value) => sum + (value ?? 0), 0)] : row.values).filter(known);
  if (!all.length || (type === 'column' && !all.some(value => value > 0))) return `<p class="mlx-empty">${empty}</p>`;
  const scale = scaleFor(all, { zero:zero || type === 'column', whole:digits === 0 }), at = value => (value - scale.min) / (scale.max - scale.min) * 100, x = index => (index + 0.5) / rows.length * 100;
  const show = value => value === null ? NONE : `${number(value, digits)}${unit}`;
  const read = row => `${row.text}: ${row.none && !row.values.some(known) ? row.none : series.length > 1 ? row.values.map((value, index) => `${series[index]} ${show(value)}`).join(', ') : show(row.values[0])}${row.note ? `, ${row.note}` : ''}`;
  const lone = (list, index) => !known(list[index - 1]) && !known(list[index + 1]);
  const names = Math.max(1, Math.ceil(rows.length / 7)), latest = rows.reduce((last, row, index) => row.values.some(known) ? index : last, 0);

  let drawing = '';
  if (type === 'line') {
    drawing = rows[0].values.map((_, line) => {
      const list = rows.map(row => row.values[line]), parts = [];
      list.forEach((value, index) => { if (!known(value)) return; if (known(list[index - 1])) parts.at(-1).push([x(index), 100 - at(value)]); else parts.push([[x(index), 100 - at(value)]]); });
      const path = parts.filter(part => part.length > 1).map(part => part.map(([left, top], index) => `${index ? 'L' : 'M'}${left.toFixed(2)} ${top.toFixed(2)}`).join('')).join('');
      const area = rows[0].values.length === 1 && zero ? parts.filter(part => part.length > 1).map(part => `M${part[0][0].toFixed(2)} 100${part.map(([left, top]) => `L${left.toFixed(2)} ${top.toFixed(2)}`).join('')}L${part.at(-1)[0].toFixed(2)} 100Z`).join('') : '';
      return `${area ? `<path class="mlx-area" d="${area}"/>` : ''}<path class="mlx-line" pathLength="1" style="stroke:${tones[line]}" d="${path}"/>`;
    }).join('');
    drawing = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${drawing}</svg>`;
  }
  const mark = (row, index) => {
    if (!row.values.some(known)) return '<em class="mlx-gap"></em>';
    if (type === 'line') return row.values.map((value, line) => known(value) ? `<b class="mlx-dot${rows.length <= 14 || lone(rows.map(item => item.values[line]), index) ? ' is-shown' : ''}" style="bottom:${at(value).toFixed(2)}%;background:${tones[line]}"></b>` : '').join('');
    return `<span class="mlx-bars${stacked ? ' is-stacked' : ''}">${row.values.map((value, line) => value ? `<i style="height:${Math.max(1, at(value)).toFixed(2)}%;background:${tones[line]}"></i>` : '').join('')}</span>`;
  };
  const longest = Math.max(...scale.lines.map(value => number(value, scale.digits).length));
  return `<figure class="mlx-chart${series.length > 1 ? '' : ' is-single'}" data-chart>
      ${series.length > 1 ? `<div class="mlx-legend">${series.map((name, index) => `<span><i style="background:${tones[index]}"></i>${escape(name)}</span>`).join('')}</div>` : ''}
      <div class="mlx-plot" tabindex="0" role="group" aria-label="${escape(label)}. Pfeiltasten zeigen die einzelnen Werte." style="--axis:${longest}">
        <div class="mlx-marks">
          ${scale.lines.map(value => `<span class="mlx-rule" style="bottom:${at(value).toFixed(2)}%" aria-hidden="true"><em>${number(value, scale.digits)}</em></span>`).join('')}
          ${drawing}
          <div class="mlx-steps" aria-hidden="true">${rows.map((row, index) => `<span class="mlx-step${index === latest ? ' is-active' : ''}" data-read="${escape(read(row))}"${index === latest ? ' data-start' : ''}>${mark(row, index)}</span>`).join('')}</div>
        </div>
        <div class="mlx-ticks" aria-hidden="true">${rows.map((row, index) => index % names === 0 ? `<span style="left:${x(index).toFixed(2)}%">${escape(row.tick)}</span>` : '').join('')}</div>
      </div>
      <p class="mlx-readout" aria-live="polite">${escape(read(rows[latest]))}</p>
      ${table ? `<details class="mlx-details"><summary>Als Tabelle</summary><div class="mlx-scroll"><table class="mlx-table"><thead><tr><th scope="col">${escape(column)}</th>${(series.length > 1 ? series : [label]).map(name => `<th scope="col">${escape(name)}</th>`).join('')}</tr></thead><tbody>${rows.slice().reverse().map(row => `<tr><th scope="row">${escape(row.text)}</th>${row.none && !row.values.some(known) ? `<td colspan="${row.values.length}">${escape(row.none)}</td>` : row.values.map(value => `<td>${value === null ? '–' : show(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}
    </figure>`;
}

/** Names with a bar each, for shares and rankings. `of` is the whole that every bar is measured against. */
export function ranking(rows, { unit = '', digits = 0, of = null } = {}) {
  const highest = of ?? Math.max(1, ...rows.map(row => row.value));
  return `<div class="mlx-ranking">${rows.map(row => `<div><span>${escape(row.name)}</span><b>${number(row.value, digits)}${unit}</b><i><u style="width:${(row.value / highest * 100).toFixed(1)}%"></u></i></div>`).join('')}</div>`;
}

/** A small trend without axis; the numbers stand beside it. */
export function sparkline(values, { zero = false } = {}) {
  const real = values.filter(known);
  if (real.length < 2) return '';
  const low = zero ? 0 : Math.min(...real), range = Math.max(...real) - low || 1, step = 100 / (values.length - 1);
  let open = false;
  const path = values.map((value, index) => { if (!known(value)) { open = false; return ''; } const point = `${open ? 'L' : 'M'}${(index * step).toFixed(1)} ${(26 - (value - low) / range * 22).toFixed(1)}`; open = true; return point; }).join('');
  return `<svg class="mlx-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${path}"/></svg>`;
}

/** Progress ring. The share stands inside as text. */
export function ring(share, text, note = '') {
  const known = share !== null;
  return `<div class="mlx-ring" role="img" aria-label="${escape(`${text} ${note}`.trim())}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/>${known && share > 0 ? `<circle class="is-value" cx="60" cy="60" r="52" pathLength="100" style="--share:${Math.min(100, share)}"/>` : ''}</svg><div><b>${escape(text)}</b>${note ? `<small>${escape(note)}</small>` : ''}</div></div>`;
}

/** One set of listeners for all charts, also for charts that are drawn later. */
export function mountCharts(root = document) {
  const select = step => {
    const box = step.closest('[data-chart]');
    if (step.classList.contains('is-active')) return;
    box.querySelector('.mlx-step.is-active')?.classList.remove('is-active');
    step.classList.add('is-active');
    box.querySelector('.mlx-readout').textContent = step.dataset.read;
  };
  const point = event => { const step = event.target.closest?.('.mlx-step'); if (step) select(step); };
  root.addEventListener('pointerover', point);
  root.addEventListener('pointerdown', point);
  root.addEventListener('focusin', event => { if (event.target.classList?.contains('mlx-plot')) select(event.target.querySelector('.is-active, [data-start]')); });
  root.addEventListener('keydown', event => {
    if (!event.target.classList?.contains('mlx-plot')) return;
    const steps = [...event.target.querySelectorAll('.mlx-step')], index = steps.findIndex(step => step.classList.contains('is-active'));
    const next = { ArrowRight:index + 1, ArrowLeft:index - 1, Home:0, End:steps.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(steps[Math.max(0, Math.min(steps.length - 1, next))]);
  });
}
