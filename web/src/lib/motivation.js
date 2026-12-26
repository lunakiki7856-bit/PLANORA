import { daysBetween, ymd } from '../hooks.js';
import { store } from './tg.js';

const KEY = 'planora.lastVisit';
const LINES = 7; // motivate.1 ... motivate.7 in the translations
let away = null; // worked out once per app launch, so the welcome stays while moving between screens

/** The message under the greeting: a welcome back after 2+ days away, otherwise a different line each day. */
export function motivationKey(today = ymd()) {
  if (away === null) {
    const last = store.get(KEY, null);
    away = typeof last === 'string' && daysBetween(last, today) >= 2;
    store.set(KEY, today);
  }
  return away ? 'motivate.back' : `motivate.${(((daysBetween('2026-01-01', today) % LINES) + LINES) % LINES) + 1}`;
}
