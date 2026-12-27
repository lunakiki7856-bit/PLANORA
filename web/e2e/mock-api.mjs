// Test-only stand-in for the PLANORA API. It lets the real, compiled Mini App run in a browser without PostgreSQL or Telegram.
// It is NOT used in production and says nothing about the real server: that is covered by the server tests.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = { '.js': 'text/javascript', '.webp': 'image/webp', '.css': 'text/css', '.html': 'text/html' };
const today = new Date().toISOString().slice(0, 10);
const user = { id: 1, firstName: 'Sara', lastName: 'Bekele', username: 'sara', photoUrl: null, language: 'en', theme: 'system', timezone: 'UTC',
  notifyReminders: true, notifyDeadlines: true, notifySummary: true, summaryHour: 8, universeName: 'My Sky', universeTheme: 'amethyst', createdAt: '2026-01-05T10:00:00Z', premium: false, premiumUntil: null };

export function startMock(dist, port = 0) {
  const log = []; // every API call, so the test can assert what the app really sent
  const state = { me: { ...user }, messages: [], memories: [{ id: 1, content: 'Studies best in the morning', sensitive: false, source: 'zuri', updatedAt: '2026-12-01T00:00:00Z' }] };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/api')) {
      let f = path.join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const p = url.pathname.slice(4); const m = req.method;
      let json = {}; try { json = body ? JSON.parse(body) : {}; } catch { /* not json */ }
      log.push({ method: m, path: p, headers: req.headers, body: json });
      const send = (obj, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      const planA = { id: 1, title: 'Learn guitar', description: 'Three songs by June', category: 'education', customCategory: null, priority: 'high', deadline: today, status: 'active', createdAt: '2026-12-01T00:00:00Z', completedAt: null, total: 4, done: 1 };
      if (p === '/me' && m === 'GET') return send({ user: state.me });
      if (p === '/me' && m === 'PATCH') { state.me = { ...state.me, ...json }; return send({ user: state.me }); }
      if (p === '/me/data' && m === 'DELETE') {
        if (req.headers['x-confirm'] !== 'delete-my-data') return send({ error: { code: 'CONFIRM_REQUIRED', message: 'Confirmation required.' } }, 400);
        state.me.universeName = null; return send({ ok: true, removed: {}, retained: [] });
      }
      if (p === '/me' && m === 'DELETE') return send({ ok: true, removed: {}, retained: [], subscriptionMayRenew: true });
      if (p === '/home') return send({ today, tasks: [{ id: 1, planId: 1, title: 'Practise chords', dueDate: today, completedAt: null, planTitle: 'Learn guitar', overdue: false }, { id: 2, planId: null, title: 'A very long task title that should wrap onto several lines without breaking the layout of the phone screen at all', dueDate: today, completedAt: null, planTitle: null, overdue: false }], progress: { done: 0, total: 2 }, deadlines: [{ id: 1, title: 'Learn guitar', deadline: today, priority: 'high' }], goals: [{ id: 1, title: 'Learn guitar', category: 'education', customCategory: null, total: 4, done: 1 }], streak: 2, level: { level: 1, xp: 30, floor: 0, next: 100, progress: 0.3 } });
      if (p === '/plans') return send({ plans: url.searchParams.get('status') === 'active' ? [planA] : [] });
      if (p === '/plans/1') return send({ plan: planA, tasks: [{ id: 1, planId: 1, title: 'Practise chords', dueDate: today, completedAt: null }, { id: 3, planId: 1, title: 'Learn a song', dueDate: null, completedAt: '2026-12-10T00:00:00Z' }] });
      if (p === '/plans' && m === 'POST') return send({ plan: planA, newAchievements: [] }, 201);
      if (p === '/tasks' && m === 'POST') return send({ task: { id: 9, title: json.title } }, 201);
      if (p === '/stats') return send({ stats: { today, tasksTotal: 4, tasksDone: 1, plansTotal: 1, plansActive: 1, plansCompleted: 0, completionRate: 25, streak: 2, focusDone: 0, dreamsAchieved: 0, lettersDelivered: 0, goalsReached: 0, week: Array.from({ length: 7 }, (_, i) => ({ date: today, count: i % 3 })), month: Array.from({ length: 30 }, (_, i) => ({ date: today, count: i % 4 })), achievements: [{ code: 'first_step', unlockedAt: '2026-12-02T00:00:00Z' }], xp: 10, level: { level: 1, xp: 10, floor: 0, next: 100, progress: 0.1 } } });
      if (p === '/universe') return send({ name: state.me.universeName, theme: 'amethyst', xp: 10, level: { level: 1, xp: 10, floor: 0, next: 100, progress: 0.1 }, stars: 5, beacons: 1, game: { streak: 2, quests: { task: true, focus: false } }, themeLevels: { rose: 2, emerald: 4 }, seed: 1, planets: [{ id: 1, title: 'Done plan', category: 'personal' }], unlocks: [{ code: 'stardust', level: 1, unlocked: true }, { code: 'constellation', level: 2, unlocked: false }], badges: [{ code: 'first_step', unlockedAt: '2026-12-02T00:00:00Z' }, { code: 'ten_tasks', unlockedAt: null }] });
      if (p === '/zuri/status') return send({ configured: true, usedToday: 1, dailyLimit: 30 });
      if (p === '/zuri/messages' && m === 'GET') return send({ messages: [{ id: 1, role: 'user', content: 'ሰላም ዙሪ', created_at: '2026-12-19T10:00:00Z' }, { id: 2, role: 'assistant', content: 'ሰላም! እንዴት ልርዳዎት?', created_at: '2026-12-19T10:00:05Z' }] });
      if (p === '/zuri/chat') return send({ reply: 'Here is a gentle plan for you.', proposal: { title: 'Run a 5k', description: '', category: 'health', priority: 'medium', tasks: [{ title: 'Walk 20 minutes' }, { title: 'Jog 1 minute' }] }, memoryProposal: { content: 'Wants to run a 5k', sensitive: true } });
      if (p === '/zuri/memories' && m === 'GET') return send({ memories: state.memories, limit: 60 });
      if (p === '/zuri/memories' && m === 'POST') { const mem = { id: 50 + state.memories.length, content: json.content, sensitive: Boolean(json.sensitive), source: req.headers['x-memory-source'] === 'user' ? 'user' : 'zuri', updatedAt: new Date().toISOString() }; state.memories.unshift(mem); return send({ memory: mem }, 201); }
      if (p.startsWith('/zuri/memories/') && m === 'DELETE') { state.memories = state.memories.filter((x) => String(x.id) !== p.split('/').pop()); return send({ ok: true }); }
      if (p === '/savings') return send({ goals: [{ id: 1, name: 'Laptop', currency: 'ETB', targetMinor: 5000000, targetDate: null, currentMinor: 1250000, contributions: 2, percent: 25 }], currencies: ['ETB', 'USD'], limit: 3 });
      if (p === '/savings/1') return send({ goal: { id: 1, name: 'Laptop', currency: 'ETB', targetMinor: 5000000, targetDate: null, currentMinor: 1250000, contributions: 2, percent: 25 }, contributions: [{ id: 1, amountMinor: 1000000, note: 'Salary', date: today }, { id: 2, amountMinor: 250000, note: '', date: today }] });
      if (p === '/focus/summary') return send({ today: { seconds: 1500, sessions: 1 }, week: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${14 + i}`, seconds: i * 300 })), streak: 1, total: { sessions: 3, seconds: 4500 } });
      if (p === '/focus/history') return send({ sessions: [{ id: 1, kind: 'focus', plannedSeconds: 1500, actualSeconds: 1500, completed: true, label: 'Reading', date: today, at: '2026-12-19T09:00:00Z' }], nextBefore: null });
      if (p === '/memories') return send({ memories: [{ id: 1, title: 'Graduation day', body: 'A long happy story '.repeat(12), category: 'milestones', date: '2026-06-01', photoId: null }], nextCursor: null, categories: [{ category: 'milestones', n: 1 }, { category: 'family', n: 2 }] });
      if (p === '/dreams/boards') return send({ boards: [{ id: 1, title: 'My dreams', description: '', dreams: 1, achieved: 0, coverId: null }], limit: 1 });
      if (p === '/dreams') return send({ dreams: [{ id: 1, boardId: 1, title: 'Visit Lalibela', description: '', category: 'travel', targetDate: null, progress: 20, inspiration: false, imageId: null, achievedAt: null }], nextCursor: null, categories: [{ category: 'travel', n: 1 }] });
      if (p === '/letters') return send({ letters: [{ id: 1, title: 'To me in 2027', status: 'scheduled', deliverOn: '2027-01-01', deliveredAt: null, opened: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }], earliest: '2026-12-21', limit: 3 });
      if (p === '/letters/unread') return send({ unread: 0 });
      if (p === '/premium') return send({ active: false, until: null, plan: null, autoRenews: false, plans: [{ code: 'monthly', stars: 250, days: 30, recurring: true }, { code: 'yearly', stars: 2000, days: 365, recurring: false }], limits: { free: { zuriPerDay: 30, savingsGoals: 3, dreamBoards: 1, scheduledLetters: 3, images: 40 }, premium: { zuriPerDay: 300, savingsGoals: 50, dreamBoards: 20, scheduledLetters: 100, images: 400 } }, paymentsReady: true });
      return send({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, log, state, port: server.address().port, close: () => server.close() })));
}
