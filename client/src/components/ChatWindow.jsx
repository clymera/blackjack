import { useState, useEffect, useRef } from 'react';

export function ChatWindow({ messages, localSeat, onSend, isMobile }) {
  const [draft, setDraft] = useState('');
  const [isOpen, setIsOpen] = useState(!isMobile);
  const [unreadCount, setUnreadCount] = useState(0);
  const bottomRef = useRef(null);
  const prevMsgCountRef = useRef(messages.length);

  // Track unread messages when chat is collapsed on mobile
  useEffect(() => {
    const newCount = messages.length - prevMsgCountRef.current;
    if (isMobile && !isOpen && newCount > 0) {
      setUnreadCount(c => c + newCount);
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, isMobile, isOpen]);

  // Reset unread count when chat is opened
  useEffect(() => {
    if (isOpen) setUnreadCount(0);
  }, [isOpen]);

  // Sync isOpen when isMobile changes (e.g. screen rotation)
  useEffect(() => {
    if (!isMobile) setIsOpen(true);
  }, [isMobile]);

  useEffect(() => {
    if (isOpen) bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, isOpen]);

  function handleSubmit(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  }

  if (isMobile) {
    return (
      <div style={{ border: '1px solid #2a2a3e', borderRadius: '6px', background: '#0d0d1a' }}>
        {/* Collapsible header */}
        <button
          onClick={() => setIsOpen(o => !o)}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close chat' : 'Open chat'}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.6rem 0.8rem',
            background: 'transparent',
            border: 'none',
            color: '#e8e8e8',
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: 'bold',
          }}
        >
          <span>Chat</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {!isOpen && unreadCount > 0 && (
              <span
                data-testid="unread-badge"
                style={{
                  background: '#f44336',
                  color: '#fff',
                  borderRadius: '999px',
                  padding: '0.1rem 0.45rem',
                  fontSize: '0.72rem',
                  fontWeight: 'bold',
                  lineHeight: 1.5,
                }}
              >
                {unreadCount}
              </span>
            )}
            <span style={{ fontSize: '0.75rem', color: '#888' }}>{isOpen ? '▲' : '▼'}</span>
          </span>
        </button>

        {isOpen && (
          <>
            <div style={{
              height: '200px',
              overflowY: 'auto',
              padding: '0.4rem 0.6rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
              borderTop: '1px solid #2a2a3e',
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
                  fontSize: '0.9rem',
                  padding: '0.4rem 0.5rem',
                }}
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                style={{
                  padding: '0.4rem 0.8rem',
                  fontSize: '0.9rem',
                  borderRadius: '4px',
                  cursor: draft.trim() ? 'pointer' : 'default',
                  minHeight: '44px',
                }}
              >
                Send
              </button>
            </form>
          </>
        )}
      </div>
    );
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
