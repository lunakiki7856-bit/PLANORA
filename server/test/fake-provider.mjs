// Test-only: preloaded into the server process to stand in for the AI APIs. Never used by the app.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const gemini = String(url).startsWith('https://generativelanguage.googleapis.com/');
  if (!gemini && !String(url).startsWith('https://api.anthropic.com/')) return realFetch(url, init);
  if (!init.body) return Response.json({ id: 'model' });
  const body = JSON.parse(init.body);
  const last = gemini ? body.contents.at(-1).parts[0].text : body.messages.at(-1).content;
  if (last.includes('NO_CREDIT')) return Response.json({ error: { message: 'Your credit balance is too low' } }, { status: 400 });
  const system = gemini ? body.systemInstruction.parts[0].text : body.system;
  const remembered = system.includes('Prefers mornings');
  const text = `${remembered ? 'I know you prefer mornings.' : 'Hello from the fake provider.'}${system.includes('chose a male ZURI') ? ' [male]' : ''}\n\`\`\`planora-memory\n{"content":"Prefers mornings","sensitive":false}\n\`\`\``;
  if (gemini) return Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
  return Response.json({ content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
};
