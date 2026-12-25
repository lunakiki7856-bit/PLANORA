export class ApiError extends Error {
  constructor(code, message, details) { super(message); this.code = code; this.details = details; }
}

const initData = () => window.Telegram?.WebApp?.initData || '';

// AbortSignal.timeout is missing in older Android WebViews, so fall back to a plain AbortController.
const timeoutSignal = (ms) => {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};
const TIMEOUT_MS = 30_000; // a request that never answers must end with a clear error, not a frozen screen

async function request(method, path, body, extraHeaders = {}, timeoutMs = TIMEOUT_MS) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  const data = initData();
  if (data) headers.Authorization = `tma ${data}`; // verified on the server; the user id is never sent by the client
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: timeoutSignal(timeoutMs) });
  } catch {
    throw new ApiError('NETWORK', 'Network error');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.error?.code || 'INTERNAL', json.error?.message || 'Error', json.error?.details);
  return json;
}

const qs = (o = {}) => { const e = Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''); return e.length ? `?${new URLSearchParams(e)}` : ''; };
const get = (p) => request('GET', p);
const post = (p, b, ms) => request('POST', p, b, {}, ms);
const patch = (p, b) => request('PATCH', p, b);
const del = (p, h) => request('DELETE', p, undefined, h);

export const api = {
  me: () => get('/me'),
  updateMe: (b) => patch('/me', b),
  deleteMyData: () => del('/me/data', { 'x-confirm': 'delete-my-data' }),
  deleteAccount: () => del('/me', { 'x-confirm': 'delete-my-account' }),
  home: () => get('/home'),
  stats: () => get('/stats'),
  universe: () => get('/universe'),
  plans: (status) => get(`/plans?status=${status}`),
  plan: (id) => get(`/plans/${id}`),
  createPlan: (b) => post('/plans', b),
  updatePlan: (id, b) => patch(`/plans/${id}`, b),
  deletePlan: (id) => del(`/plans/${id}`),
  createTask: (b) => post('/tasks', b),
  updateTask: (id, b) => patch(`/tasks/${id}`, b),
  deleteTask: (id) => del(`/tasks/${id}`),
  zuriStatus: () => get('/zuri/status'),
  zuriMessages: () => get('/zuri/messages'),
  zuriChat: (message) => post('/zuri/chat', { message }, 75_000), // the AI can take a while; the server gives up after 45 s plus one retry
  zuriClear: () => del('/zuri/messages'),
  zuriMemories: () => get('/zuri/memories'),
  zuriAddMemory: (b, fromUser = false) => request('POST', '/zuri/memories', b, fromUser ? { 'x-memory-source': 'user' } : {}),
  zuriEditMemory: (id, content) => patch(`/zuri/memories/${id}`, { content }),
  zuriDeleteMemory: (id) => del(`/zuri/memories/${id}`),
  zuriDeleteAllMemories: () => del('/zuri/memories'),

  savings: () => get('/savings'),
  savingsGoal: (id) => get(`/savings/${id}`),
  createGoal: (b) => post('/savings', b),
  updateGoal: (id, b) => patch(`/savings/${id}`, b),
  deleteGoal: (id) => del(`/savings/${id}`),
  addSaving: (id, b) => post(`/savings/${id}/contributions`, b),
  deleteSaving: (id, cid) => del(`/savings/${id}/contributions/${cid}`),

  focusSummary: () => get('/focus/summary'),
  focusHistory: (before) => get(`/focus/history${qs({ before })}`),
  saveFocus: (b) => post('/focus/sessions', b),
  deleteFocus: (id) => del(`/focus/sessions/${id}`),

  memories: (p) => get(`/memories${qs(p)}`),
  createMemory: (b) => post('/memories', b),
  updateMemory: (id, b) => patch(`/memories/${id}`, b),
  deleteMemory: (id) => del(`/memories/${id}`),

  boards: () => get('/dreams/boards'),
  createBoard: (b) => post('/dreams/boards', b),
  updateBoard: (id, b) => patch(`/dreams/boards/${id}`, b),
  deleteBoard: (id) => del(`/dreams/boards/${id}`),
  dreams: (p) => get(`/dreams${qs(p)}`),
  createDream: (b) => post('/dreams', b),
  updateDream: (id, b) => patch(`/dreams/${id}`, b),
  deleteDream: (id) => del(`/dreams/${id}`),

  letters: () => get('/letters'),
  lettersUnread: () => get('/letters/unread'),
  letter: (id) => get(`/letters/${id}`),
  createLetter: (b) => post('/letters', b),
  updateLetter: (id, b) => patch(`/letters/${id}`, b),
  deleteLetter: (id) => del(`/letters/${id}`),

  premium: () => get('/premium'),
  premiumInvoice: (plan) => post('/premium/invoice', { plan }),

  /** Uploads an already-resized image blob and returns its id. */
  async uploadImage(blob) {
    const headers = { 'Content-Type': blob.type };
    const data = initData();
    if (data) headers.Authorization = `tma ${data}`;
    let res;
    try { res = await fetch('/api/files', { method: 'POST', headers, body: blob, signal: timeoutSignal(60_000) }); } catch { throw new ApiError('NETWORK', 'Network error'); }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(json.error?.code || 'INTERNAL', json.error?.message || 'Error');
    return json.id;
  },
  /** Images are private, so they are fetched with the login header and shown from a local blob. */
  async fetchImage(id) {
    const headers = {};
    const data = initData();
    if (data) headers.Authorization = `tma ${data}`;
    const res = await fetch(`/api/files/${id}`, { headers, signal: timeoutSignal(30_000) });
    if (!res.ok) throw new ApiError('NOT_FOUND', 'Image not found');
    return res.blob();
  },
};
