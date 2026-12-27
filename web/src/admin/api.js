export class AdminError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  const initData = window.Telegram?.WebApp?.initData;
  if (initData) headers.Authorization = `tma ${initData}`; // verified on the server on every call
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), path === '/zuri/test' ? 100_000 : 30_000);
  let res;
  try {
    res = await fetch(`/api/admin-app${path}`, { method, headers, body: body && JSON.stringify(body), signal: ctl.signal });
  } catch {
    throw new AdminError('NETWORK', 'No connection to the server. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new AdminError(json.error?.code || 'INTERNAL', json.error?.message || 'Something went wrong.');
  return json;
}

export const get = (path, params) => request('GET', params ? `${path}?${new URLSearchParams(params)}` : path);
export const post = (path, body = {}) => request('POST', path, body);
export const patch = (path, body) => request('PATCH', path, body);
