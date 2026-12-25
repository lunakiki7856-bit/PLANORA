export const tg = () => window.Telegram?.WebApp;
export const haptic = (kind = 'success') => {
  try { const h = tg()?.HapticFeedback; if (kind === 'tap') h?.impactOccurred('light'); else h?.notificationOccurred(kind); } catch { /* haptics are optional */ }
};
export const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be blocked */ } },
  del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};
