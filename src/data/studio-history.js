/**
 * Project Infinity Phase 18 — history of analyses and conversations.
 *
 * Stored on this device in data.settings.aiStudio, an optional addition that
 * older versions ignore. A stored entry keeps the question, the scope and the
 * short result, never a copy of the entries behind it.
 *
 * This module is pure: no DOM access, no storage access, no network requests.
 */
import { isISODate } from '../core/utils.js';
import { DOMAIN_IDS } from './reasoning-engine.js';
import { QUESTION_LIMIT, STUDIO_MODES, STUDIO_PERIODS } from './studio.js';

export const HISTORY_LIMIT = 40;
const text = (value, length) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, length) : '';

function readEntry(row) {
  if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !row.id || !STUDIO_MODES.some(mode => mode.id === row.mode) || Number.isNaN(Date.parse(row.at))) return null;
  const areas = Array.isArray(row.areas) ? row.areas.filter(id => DOMAIN_IDS.includes(id)) : [];
  return {
    id:row.id, thread:typeof row.thread === 'string' && row.thread ? row.thread : row.id, at:row.at, mode:row.mode, question:text(row.question, QUESTION_LIMIT), areas,
    days:STUDIO_PERIODS.includes(row.days) ? row.days : 28, against:row.against === 'year' || isISODate(row.against) ? row.against : 'previous',
    summary:(Array.isArray(row.summary) ? row.summary : []).map(item => text(item, 400)).filter(Boolean).slice(0, 4), confidence:text(row.confidence, 60), source:row.source === 'cloud' ? 'cloud' : 'local',
  };
}

/** Damaged entries are left out; nothing is repaired by guessing. */
export function readStudio(settings) {
  const stored = settings?.aiStudio, rows = Array.isArray(stored?.history) ? stored.history.map(readEntry).filter(Boolean) : [], ids = new Set();
  return { keep:stored?.keep !== false, history:rows.filter(row => !ids.has(row.id) && ids.add(row.id)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, HISTORY_LIMIT) };
}
const write = (settings, studio) => ({ ...settings, aiStudio:{ version:1, keep:studio.keep, history:studio.history } });

export function rememberAnalysis(settings, entry) {
  const studio = readStudio(settings), row = readEntry(entry);
  if (!studio.keep || !row) return settings;
  return write(settings, { ...studio, history:[row, ...studio.history.filter(item => item.id !== row.id)].slice(0, HISTORY_LIMIT) });
}
export const forgetAnalysis = (settings, id) => { const studio = readStudio(settings); return write(settings, { ...studio, history:studio.history.filter(row => row.id !== id) }); };
export const forgetAll = settings => write(settings, { ...readStudio(settings), history:[] });
/** Switching the history off keeps what is already there until it is deleted on purpose. */
export const keepHistory = (settings, keep) => write(settings, { ...readStudio(settings), keep:Boolean(keep) });

/** Conversations: questions that were asked one after the other, newest conversation first. */
export function conversationsOf(history) {
  const threads = new Map();
  history.forEach(row => threads.set(row.thread, [...(threads.get(row.thread) ?? []), row]));
  return [...threads].map(([id, rows]) => ({ id, entries:rows.sort((a, b) => a.at.localeCompare(b.at)), last:rows.map(row => row.at).sort().at(-1) })).sort((a, b) => b.last.localeCompare(a.last));
}
