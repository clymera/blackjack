import { useState, useEffect, useRef } from 'react';

export function ChatWindow({ messages, localSeat, onSend }) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);

  function handleSubmit(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  }

  return (
    <div style={{
      marginTop: '1rem',
      border: '1px solid #2a2a3e',
      borderRadius: '6px',
      background: '#0d0d1a',
      display: 'flex',
      flexDirection: 'column',
      height: '160px',
    }}>
      {/* message list */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '0.4rem 0.6rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
      }}>
        {messages.length === 0 && (
          <span style={{ color: '#444', fontSize: '0.75rem', alignSelf: 'center', marginTop: 'auto', marginBottom: 'auto' }}>
            No messages yet
          </span>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ fontSize: '0.78rem', lineHeight: '1.35' }}>
            <span style={{ color: msg.seat === localSeat ? '#90caf9' : '#aaa', fontWeight: 'bold' }}>
              {msg.name}:
            </span>
            {' '}
            <span style={{ color: '#ddd' }}>{msg.message}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* input */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          borderTop: '1px solid #2a2a3e',
          padding: '0.3rem',
          gap: '0.3rem',
        }}
      >
        <input
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          maxLength={200}
          placeholder="Say something…"
          aria-label="Chat message"
          style={{
            flex: 1,
            background: '#111',
            border: '1px solid #333',
            borderRadius: '4px',
            color: '#fff',
            fontSize: '0.78rem',
            padding: '0.25rem 0.4rem',
          }}
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          style={{
            padding: '0.25rem 0.6rem',
            fontSize: '0.78rem',
            borderRadius: '4px',
            cursor: draft.trim() ? 'pointer' : 'default',
          }}
        >
          Send
        </button>
      </form>
    </div>
  );
}
