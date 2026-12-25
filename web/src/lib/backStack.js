// Anything that can be dismissed with the Back button (an open sheet) registers here. Telegram's Back button and
// the in-app Back handler call handleBack() first, so Back closes the sheet before it leaves the page.
const closers = [];
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export function pushCloser(fn) {
  const entry = { fn };
  closers.push(entry);
  emit();
  return () => { const i = closers.indexOf(entry); if (i >= 0) closers.splice(i, 1); emit(); };
}
/** Closes the top-most sheet. Returns true if something was closed. */
export function handleBack() {
  const top = closers[closers.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}
export const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const openCount = () => closers.length;
