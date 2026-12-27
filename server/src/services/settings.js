// Settings the owner can change from the admin Mini App, plus the list of suspended accounts.
// Both are read on almost every request, so they are cached briefly and refreshed after each change.
import { query } from '../db.js';
import { LIMITS } from './premiumCore.js';

export const DEFAULTS = Object.freeze({
  maintenanceOn: false,
  maintenanceMessage: '',
  zuriEnabled: true,
  zuriModel: '', // empty = the model from the server environment
  zuriFreeDaily: LIMITS.free.zuriPerDay,
  zuriPremiumDaily: LIMITS.premium.zuriPerDay,
  notifyPayments: true,
  notifyZuriFailures: true,
  userReminders: true,
});

const TTL = 15_000;
let cache = null;

async function load() {
  const [s, b] = await Promise.all([query('SELECT key, value FROM app_settings'), query('SELECT telegram_id FROM suspensions')]);
  const settings = { ...DEFAULTS };
  for (const r of s.rows) if (r.key in DEFAULTS) settings[r.key] = r.value;
  LIMITS.free.zuriPerDay = settings.zuriFreeDaily; // the Premium screen and the server both read LIMITS
  LIMITS.premium.zuriPerDay = settings.zuriPremiumDaily;
  return { at: Date.now(), settings, suspended: new Set(b.rows.map((r) => String(r.telegram_id))) };
}

async function current() {
  if (!cache || Date.now() - cache.at > TTL) cache = await load();
  return cache;
}
export const refresh = () => { cache = null; };
export const getSettings = async () => (await current()).settings;
export const isSuspended = async (telegramId) => (await current()).suspended.has(String(telegramId));

export async function saveSettings(patch, adminId) {
  for (const [key, value] of Object.entries(patch)) {
    await query(
      `INSERT INTO app_settings (key, value, updated_by) VALUES ($1,$2,$3)
       ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()`,
      [key, JSON.stringify(value), adminId]);
  }
  refresh();
  return getSettings();
}
