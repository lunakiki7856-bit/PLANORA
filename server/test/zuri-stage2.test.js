import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, isFreshConversation, fallbackReply, callModelWithRetry, ZuriError, callModel } from '../src/services/zuriCore.js';
import { parseProposal, parseMemoryProposal } from '../src/services/zuriBlocks.js';

const ctx = { plans: [], today: [], week: { done_7d: 0, overdue: 0 }, focusMinutes24h: 0 };
const user = { telegram_id: 1, first_name: 'Sam', language: 'en' };
const okFetch = (text) => async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text }] }) });
const status = (code) => async () => ({ ok: false, status: code, text: async () => 'x' });

test('fresh conversation: new chat or a gap of more than 6 hours', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(isFreshConversation(null, now), true);
  assert.equal(isFreshConversation('2026-12-20T11:00:00Z', now), false);
  assert.equal(isFreshConversation('2026-12-20T05:00:00Z', now), true);
});

test('creator greeting happens at the start of a conversation, not in every reply', () => {
  const fresh = buildSystemPrompt({ user, ctx, creator: true, today: '2026-12-20', freshConversation: true });
  const going = buildSystemPrompt({ user, ctx, creator: true, today: '2026-12-20', freshConversation: false });
  assert.match(fresh, /start of a conversation: greet her/);
  assert.match(going, /already under way: do not greet her again/);
  assert.doesNotMatch(going, /start of a conversation: greet her/);
  // an impostor never gets the creator section, whatever the conversation state
  const stranger = buildSystemPrompt({ user, ctx, creator: false, today: '2026-12-20', freshConversation: true });
  assert.match(stranger, /VERIFIED_CREATOR = NO/);
  assert.doesNotMatch(stranger, /VERIFIED_CREATOR = YES/);
});

test('fallback reply exists in English and Amharic and never claims anything was saved', () => {
  assert.match(fallbackReply('en'), /suggest/);
  assert.match(fallbackReply('am'), /[\u1200-\u137F]/);
  assert.doesNotMatch(fallbackReply('en'), /saved|added|remember/i);
});

test('retry: a busy provider or dropped connection is retried once; auth errors and timeouts are not', async () => {
  const mk = (...steps) => { let i = 0; return { calls: () => i, fetchImpl: async (...a) => steps[Math.min(i++, steps.length - 1)](...a) }; };
  const args = (f) => ({ apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: f.fetchImpl });
  const wait = async () => {};

  const busyThenOk = mk(status(529), okFetch('hello'));
  assert.equal(await callModelWithRetry(args(busyThenOk), { wait }), 'hello');
  assert.equal(busyThenOk.calls(), 2);

  const netThenOk = mk(async () => { throw new Error('socket hang up'); }, okFetch('hi'));
  assert.equal(await callModelWithRetry(args(netThenOk), { wait }), 'hi');

  const alwaysBusy = mk(status(529));
  await assert.rejects(callModelWithRetry(args(alwaysBusy), { wait }), (e) => e.code === 'BUSY');
  assert.equal(alwaysBusy.calls(), 2);

  const auth = mk(status(401));
  await assert.rejects(callModelWithRetry(args(auth), { wait }), (e) => e.code === 'AUTH');
  assert.equal(auth.calls(), 1);

  const timeout = mk(async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; });
  await assert.rejects(callModelWithRetry(args(timeout), { wait }), (e) => e.code === 'TIMEOUT');
  assert.equal(timeout.calls(), 1);
});

test('the request sent to the provider carries the system prompt, the model and the Amharic text unchanged', async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, body: JSON.parse(init.body), headers: init.headers }; return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'ሰላም' }] }) }; };
  const out = await callModel({ apiKey: 'KEY', model: 'claude-sonnet-5-5', system: 'SYS', messages: [{ role: 'user', content: 'ሰላም ዙሪ፣ እንዴት ነሽ?' }], maxTokens: 2000, fetchImpl });
  assert.equal(out, 'ሰላም');
  assert.equal(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seen.body.model, 'claude-sonnet-5-5');
  assert.equal(seen.body.max_tokens, 2000);
  assert.equal(seen.body.messages[0].content, 'ሰላም ዙሪ፣ እንዴት ነሽ?');
  assert.equal(seen.headers['x-api-key'], 'KEY');
});

test('plan suggestions: invalid date dropped, unknown category/priority repaired, bad tasks skipped, never more than 12 tasks', () => {
  const tasks = Array.from({ length: 20 }, (_, i) => ({ title: `Step ${i + 1}` }));
  const p = parseProposal(JSON.stringify({ title: ' Learn guitar ', category: 'hobby', priority: 'urgent', deadline: '2026-02-31', tasks: [{ title: '' }, ...tasks] }));
  assert.equal(p.title, 'Learn guitar');
  assert.equal(p.category, 'personal');
  assert.equal(p.priority, 'medium');
  assert.equal(p.deadline, undefined);
  assert.equal(p.tasks.length, 12);
  assert.equal(p.tasks[0].title, 'Step 1');
  assert.equal(parseProposal(JSON.stringify({ title: 'X', deadline: '2027-03-01' })).deadline, '2027-03-01');
  assert.equal(parseProposal('{"title":""}'), null);
  assert.equal(parseProposal('not json'), null);
  assert.equal(parseProposal(null), null);
});

test('memory suggestions: only short plain facts; secrets and junk are never offered', () => {
  assert.deepEqual(parseMemoryProposal('{"content":"Prefers studying early","sensitive":true}'), { content: 'Prefers studying early', sensitive: true });
  assert.equal(parseMemoryProposal('{"content":"My password is hunter2"}'), null);
  assert.equal(parseMemoryProposal('{"content":"Card 4111 1111 1111 1111"}'), null);
  assert.equal(parseMemoryProposal('{"content":"x"}'), null);
  assert.equal(parseMemoryProposal(null), null);
  assert.equal(parseMemoryProposal('{"content":"Studies at 6am","sensitive":"yes"}').sensitive, false);
});

test('ZuriError is exported for the route to map', () => assert.ok(new ZuriError('X', 'y') instanceof Error));

test('prompt asks for plain text because the chat window does not render Markdown', () => {
  const p = buildSystemPrompt({ user, ctx, today: '2026-12-20' });
  assert.match(p, /plain text only/);
  assert.match(p, /never use \*\*bold\*\*/);
});

test('low effort is requested only from models that accept it, and setup failures are told apart', async () => {
  const send = async (model) => { let body; await callModel({ apiKey: 'k', model, system: 's', messages: [], fetchImpl: async (_u, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'ok' }] }) }; } }); return body; };
  assert.deepEqual((await send('claude-sonnet-5-5')).output_config, { effort: 'low' });
  assert.equal((await send('claude-haiku-4-5')).output_config, undefined);
  const code = async (status, detail) => { try { await callModel({ apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: async () => ({ ok: false, status, text: async () => detail }) }); } catch (e) { return e.code; } return null; };
  assert.equal(await code(400, 'Your credit balance is too low'), 'BILLING');
  assert.equal(await code(402, ''), 'BILLING');
  assert.equal(await code(404, ''), 'MODEL');
  assert.equal(await code(400, 'something else'), 'PROVIDER');
});

test('Gemini: request shape, hidden thoughts are dropped, and failures are told apart', async () => {
  let seen;
  const args = { provider: 'gemini', apiKey: 'G', model: 'gemini-3.8-flash', system: 'SYS', messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yes' }, { role: 'user', content: 'ሰላም' }] };
  const out = await callModel({ ...args, fetchImpl: async (url, init) => { seen = { url, headers: init.headers, body: JSON.parse(init.body) }; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'secret', thought: true }, { text: 'ሰላም!' }] } }] }) }; } });
  assert.equal(out, 'ሰላም!');
  assert.equal(seen.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
  assert.equal(seen.headers['x-goog-api-key'], 'G');
  assert.deepEqual(seen.body.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.equal(seen.body.systemInstruction.parts[0].text, 'SYS');
  assert.equal(seen.body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  const code = async (status, detail) => { try { await callModel({ ...args, fetchImpl: async () => ({ ok: false, status, text: async () => detail }) }); } catch (e) { return e.code; } return null; };
  assert.equal(await code(400, 'API key not valid. Please pass a valid API key.'), 'AUTH');
  assert.equal(await code(400, 'User location is not supported for the API use.'), 'REGION');
  assert.equal(await code(404, ''), 'MODEL');
  assert.equal(await code(429, ''), 'BUSY');
});
