import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import ZuriAvatar from '../components/ZuriAvatar.jsx';
import { ConfirmSheet, Empty, ErrorState, Loading, Sheet } from '../components/ui.jsx';

function MemorySheet({ onClose }) {
  const { t, notify, errorText } = useApp();
  const { data, error, reload } = useAsync(() => api.zuriMemories(), []);
  const [text, setText] = useState(''); const [editing, setEditing] = useState(null); const [draft, setDraft] = useState(''); const [wipe, setWipe] = useState(false);
  const run = async (fn, ok) => { try { await fn(); if (ok) notify(ok); reload(); } catch (e) { notify(errorText(e), 'error'); } };
  const add = (e) => { e.preventDefault(); run(async () => { await api.zuriAddMemory({ content: text }, true); setText(''); }, t('zuri.memorySaved')); };
  const saveEdit = () => run(async () => { await api.zuriEditMemory(editing, draft); setEditing(null); }, t('common.saved'));
  return (
    <Sheet title={t('zuri.memories')} onClose={onClose}>
      <p className="muted small" style={{ marginBottom: 16 }}>{t('zuri.memoriesSub')}</p>
      <form className="mem-edit" onSubmit={add} style={{ marginBottom: 16 }}>
        <input className="input" maxLength={300} value={text} placeholder={t('zuri.memoryPh')} aria-label={t('zuri.memoryAdd')} onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={text.trim().length < 2}>{t('common.add')}</button>
      </form>
      {error && !data && <ErrorState error={error} onRetry={reload} />}
      {!data && !error && <Loading rows={2} />}
      {data && data.memories.length === 0 && <Empty icon="star" title={t('zuri.memoriesEmptyTitle')} body={t('zuri.memoriesEmptyBody')} />}
      {data && data.memories.length > 0 && (
        <ul className="rows">
          {data.memories.map((m) => (
            <li className="row mem-row" key={m.id}>
              {editing === m.id ? (
                <div className="mem-edit"><input className="input" maxLength={300} value={draft} aria-label={t('common.edit')} onChange={(e) => setDraft(e.target.value)} /><button className="btn small" onClick={saveEdit}>{t('common.save')}</button></div>
              ) : (
                <>
                  <div className="grow"><div className="title">{m.content}</div>{m.sensitive && <span className="tag">{t('zuri.memoryPersonal')}</span>}</div>
                  <div className="icon-row">
                    <button className="icon-btn" aria-label={t('common.edit')} onClick={() => { setEditing(m.id); setDraft(m.content); }}><Icon name="edit" /></button>
                    <button className="icon-btn" aria-label={t('common.delete')} onClick={() => run(() => api.zuriDeleteMemory(m.id), t('zuri.memoryDeleted'))}><Icon name="trash" /></button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.memories.length > 0 && <button className="btn danger block" style={{ marginTop: 16 }} onClick={() => setWipe(true)}>{t('zuri.memoryDeleteAll')}</button>}
      {wipe && <ConfirmSheet title={t('zuri.memoryDeleteAll')} body={t('zuri.memoryDeleteAllBody')} confirmLabel={t('zuri.memoryDeleteAll')} onClose={() => setWipe(false)}
        onConfirm={() => { setWipe(false); run(() => api.zuriDeleteAllMemories(), t('zuri.memoryDeleted')); }} />}
    </Sheet>
  );
}

export default function Zuri({ go }) {
  const { t, bump, notify, errorText } = useApp();
  const status = useAsync(() => api.zuriStatus(), []);
  const history = useAsync(() => api.zuriMessages(), []);
  const [local, setLocal] = useState([]); // messages added during this session (with optional proposals)
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showMemories, setShowMemories] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const speakTimer = useRef(null);
  useEffect(() => () => clearTimeout(speakTimer.current), []);
  const endRef = useRef(null);

  const connected = status.data?.configured;
  const messages = [...(history.data?.messages || []).map((m) => ({ id: `h${m.id}`, role: m.role, content: m.content })), ...local];
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages.length, busy]);

  const send = async (content) => {
    const msg = content.trim();
    if (!msg || busy) return;
    setText(''); setBusy(true);
    setLocal((l) => [...l, { id: `u${Date.now()}`, role: 'user', content: msg }]);
    try {
      const r = await api.zuriChat(msg);
      setLocal((l) => [...l, { id: `a${Date.now()}`, role: 'assistant', content: r.reply, proposal: r.proposal, memory: r.memoryProposal }]);
      setSpeaking(true); clearTimeout(speakTimer.current); speakTimer.current = setTimeout(() => setSpeaking(false), Math.min(6000, 1200 + r.reply.length * 25));
    } catch (e) {
      notify(errorText(e), 'error');
      setLocal((l) => l.slice(0, -1)); setText(msg); // give the message back so nothing is lost
    } finally { setBusy(false); }
  };

  const accept = async (msgId, proposal) => {
    try {
      await api.createPlan({ title: proposal.title, description: proposal.description || '', category: proposal.category, priority: proposal.priority, deadline: proposal.deadline || null, tasks: proposal.tasks });
      bump(); notify(t('zuri.added'));
      setLocal((l) => l.map((m) => (m.id === msgId ? { ...m, proposal: null } : m)));
    } catch (e) { notify(errorText(e), 'error'); }
  };

  // ZURI only asks. The memory is saved by the server when the user taps, and we say "saved" only after it confirms.
  const keepMemory = async (msgId, memory) => {
    try { await api.zuriAddMemory(memory); notify(t('zuri.memorySaved')); setLocal((l) => l.map((m) => (m.id === msgId ? { ...m, memory: null } : m))); } catch (e) { notify(errorText(e), 'error'); }
  };
  const declineMemory = (msgId) => setLocal((l) => l.map((m) => (m.id === msgId ? { ...m, memory: null } : m)));

  const clear = async () => {
    try { await api.zuriClear(); setLocal([]); history.reload(); status.reload(); } catch (e) { notify(errorText(e), 'error'); }
    setConfirmClear(false);
  };

  return (
    <>
      <header style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <ZuriAvatar size={84} state={busy ? 'thinking' : speaking ? 'speaking' : text.trim() ? 'listening' : 'idle'} />
        <div style={{ flex: 1 }}>
          <h1>{t('zuri.title')} <span className="tag">AI</span></h1>
          <p className="muted">{t('zuri.tagline')}</p>
          {connected && status.data.dailyLimit && <p className="muted small">{t('zuri.usage', { used: Math.min(status.data.usedToday + local.filter((m) => m.role === 'user').length, status.data.dailyLimit), limit: status.data.dailyLimit })}</p>}
        </div>
        <button className="icon-btn" aria-label={t('zuri.memories')} onClick={() => setShowMemories(true)}><Icon name="star" /></button>
        {messages.length > 0 && <button className="icon-btn" aria-label={t('zuri.clear')} onClick={() => setConfirmClear(true)}><Icon name="trash" /></button>}
      </header>

      {status.loading && !status.data && <Loading rows={2} />}
      {status.error && <ErrorState error={status.error} onRetry={status.reload} />}

      {status.data && !connected && (
        <div className="notice">
          <h3>{t('zuri.notConnected.title')}</h3>
          <p style={{ marginTop: 4 }}>{t('zuri.notConnected.body')}</p>
        </div>
      )}

      {connected && (
        <>
          {status.data.provider === 'gemini' && <p className="muted small" style={{ marginBottom: 16 }}>{t('zuri.geminiNotice')}</p>}
          {messages.length === 0 && (
            <div className="stack">
              <p className="nudge" style={{ marginTop: 0 }}>{t('zuri.intro')}</p>
              <div className="chips">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} className="chip" onClick={() => send(t(`zuri.p${n}q`))}>{t(`zuri.p${n}`)}</button>)}</div>
            </div>
          )}
          <div className="chat" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`bubble ${m.role}`}>
                {m.role === 'assistant' && <span className="bubble-av"><ZuriAvatar size={26} face /></span>}
                {m.content}
                {m.proposal && (
                  <div className="proposal">
                    <strong>{t('zuri.proposal')}: {m.proposal.title}</strong>
                    {m.proposal.tasks.length > 0 && <ul>{m.proposal.tasks.map((x, i) => <li key={i}>{x.title}</li>)}</ul>}
                    <button className="btn small" onClick={() => accept(m.id, m.proposal)}><Icon name="plus" />{t('zuri.addToPlans')}</button>
                    <p className="muted small" style={{ marginTop: 8 }}>{t('zuri.note')}</p>
                  </div>
                )}
                {m.memory && (
                  <div className="memory-ask">
                    <p><strong>{t('zuri.memoryAsk')}</strong> {m.memory.content}</p>
                    {m.memory.sensitive && <p className="muted small">{t('zuri.memorySensitive')}</p>}
                    <div className="actions"><button className="btn small" onClick={() => keepMemory(m.id, m.memory)}>{t('zuri.memorySave')}</button><button className="btn ghost small" onClick={() => declineMemory(m.id)}>{t('zuri.memoryNotNow')}</button></div>
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="bubble assistant" role="status"><span className="sr-only">{t('zuri.thinking')}</span><span className="dots"><i /><i /><i /></span></div>}
            <div ref={endRef} />
          </div>
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <input className="input" value={text} maxLength={2000} placeholder={t('zuri.placeholder')} aria-label={t('zuri.placeholder')} onChange={(e) => setText(e.target.value)} />
            <button className="btn" disabled={busy || !text.trim()} aria-label={t('zuri.send')}><Icon name="send" /></button>
          </form>
        </>
      )}
      {showMemories && <MemorySheet onClose={() => setShowMemories(false)} />}
      {confirmClear && <ConfirmSheet title={t('zuri.clearTitle')} body={t('zuri.clearBody')} confirmLabel={t('zuri.clear')} onConfirm={clear} onClose={() => setConfirmClear(false)} />}
    </>
  );
}
