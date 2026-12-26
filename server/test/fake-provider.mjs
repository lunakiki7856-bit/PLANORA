// Test-only: preloaded into the server process to stand in for the Anthropic API. Never used by the app.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.anthropic.com/')) return realFetch(url, init);
  if (!init.body) return Response.json({ id: 'model' });
  const body = JSON.parse(init.body);
  const last = body.messages.at(-1).content;
  if (last.includes('NO_CREDIT')) return Response.json({ error: { message: 'Your credit balance is too low' } }, { status: 400 });
  const remembered = body.system.includes('Prefers mornings');
  const text = `${remembered ? 'I know you prefer mornings.' : 'Hello from the fake provider.'}\n\`\`\`planora-memory\n{"content":"Prefers mornings","sensitive":false}\n\`\`\``;
  return Response.json({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
};
