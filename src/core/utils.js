/**
 * Core date, formatting and general utility functions for Belal Life OS.
 * Kept framework-independent so future features can reuse the same logic.
 */
export const DAY_MS = 86400000;

export const todayISO = () => toISO(new Date());
export const toISO = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const fromISO = s => { const [y,m,d]=String(s).split('-').map(Number); return new Date(y,m-1,d,12); };
export const addDays = (date, n) => { const d=fromISO(typeof date==='string'?date:toISO(date)); d.setDate(d.getDate()+n); return d; };
export const mondayOf = date => { const d=fromISO(typeof date==='string'?date:toISO(date)); const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); return d; };
export const fmtDate = (date, opts={weekday:'long',day:'numeric',month:'long'}) => fromISO(typeof date==='string'?date:toISO(date)).toLocaleDateString('de-DE',opts);
export const shortDate = date => fmtDate(date,{day:'2-digit',month:'2-digit'});
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
export const clamp = (n,min,max) => Math.min(max,Math.max(min,n));

const optionalNumber = value => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
/** True for a real calendar date in ISO format (rejects e.g. 2026-02-31). */
export const isISODate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toISO(fromISO(value)) === value;

function minutesBetween(bedtime, wake) {
  if (!/^\d{1,2}:\d{2}$/.test(String(bedtime || '')) || !/^\d{1,2}:\d{2}$/.test(String(wake || ''))) return null;
  const [bh,bm] = bedtime.split(':').map(Number);
  const [wh,wm] = wake.split(':').map(Number);
  if (bh > 23 || wh > 23 || bm > 59 || wm > 59) return null;
  let minutes = wh * 60 + wm - (bh * 60 + bm);
  if (minutes <= 0) minutes += 1440;
  return minutes;
}

/** Sleep duration in hours, shared by the analysis and the evidence layer. */
export function sleepDurationHours(row) {
  const directMinutes = optionalNumber(row?.durationMinutes ?? row?.sleepMinutes);
  if (directMinutes !== null && directMinutes > 0) return directMinutes / 60;
  const directHours = optionalNumber(row?.sleepHours);
  if (directHours !== null && directHours > 0) return directHours;
  const inBed = minutesBetween(row?.bedtime, row?.wake);
  if (inBed === null) return null;
  // Manual bedtime/wake entries are time-in-bed estimates. Subtract separately
  // recorded latency and awake minutes when available; do not invent sleep stages.
  const latency = Math.max(0, optionalNumber(row?.latency) ?? 0);
  const awake = Math.max(0, optionalNumber(row?.awake) ?? 0);
  const estimatedSleep = Math.max(0, inBed - latency - awake);
  return estimatedSleep > 0 ? estimatedSleep / 60 : null;
}
