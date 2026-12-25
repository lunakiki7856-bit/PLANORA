/** "123, 456,abc" -> ['123','456']. Only plain numeric Telegram ids are accepted; everything else is dropped. */
export const parseIds = (value) => String(value || '').split(',').map((s) => s.trim()).filter((s) => /^\d{3,15}$/.test(s));

/** Whole number of days from an environment variable. 0 is a real value ("never delete"); anything unreadable falls back to `fallback`. */
export const parseDays = (value, fallback) => {
  const n = Number.parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
