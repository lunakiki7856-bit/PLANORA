// Removes anything that looks like a secret before text is stored or shown.
export const redact = (s) => String(s ?? '')
  .replace(/\d{6,}:[A-Za-z0-9_-]{30,}/g, '[token]')
  .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[key]')
  .replace(/sk-[A-Za-z0-9_-]{16,}/g, '[key]')
  .replace(/postgres(ql)?:\/\/[^\s'"]+/g, '[database-url]');
