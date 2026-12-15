import { useState } from 'react';
import { TableCard } from './TableCard';

// Keep in sync with MAX_NAME_LENGTH in server/src/WebSocketServer.js (the server enforces it).
const MAX_NAME_LENGTH = 20;

export function LobbyScreen({ tableInfo, tableInfoError, connected, joinError, onJoin, onRefresh }) {
  const [name, setName] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [showCardCount, setShowCardCount] = useState(false);

  const tableIsEmpty = tableInfo?.phase === 'WAITING' && tableInfo?.playerCount === 0;
  const canPickVariant = tableIsEmpty;

  const effectiveVariant = canPickVariant
    ? (selectedVariant || tableInfo?.variant || 'standard')
    : tableInfo?.variant;

  function handleJoin(e) {
    e.preventDefault();
    if (!name.trim()) return;
    onJoin(name.trim(), canPickVariant ? effectiveVariant : undefined, showCardCount);
  }

  const inputStyle = {
    padding: '0.5rem 0.75rem', borderRadius: '4px', border: '1px solid #444',
    background: '#111', color: '#fff', fontSize: '1rem', width: '100%', boxSizing: 'border-box',
  };
  const labelStyle = { display: 'block', marginBottom: '0.3rem', color: '#aaa', fontSize: '0.85rem' };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '400px', margin: '3rem auto' }}>
      <h2 style={{ marginTop: 0, marginBottom: '1.5rem' }}>Blackjack</h2>

      {tableInfoError && (
        <p style={{ color: '#f44336', fontSize: '0.85rem' }}>
          Could not reach server: {tableInfoError}.{' '}
          <button onClick={onRefresh} style={{ background: 'none', border: 'none', color: '#90caf9', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
            Retry
          </button>
        </p>
      )}

      <TableCard tableInfo={tableInfo} />

      <form onSubmit={handleJoin}>
        {canPickVariant && tableInfo?.availableVariants?.length > 1 && (
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>Variant</label>
            <div style={{ position: 'relative' }}>
              <select
                value={effectiveVariant}
                onChange={e => setSelectedVariant(e.target.value)}
                style={{
                  ...inputStyle,
                  cursor: 'pointer',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                  paddingRight: '2rem',
                }}
              >
                {tableInfo.availableVariants.map(v => (
                  <option key={v.name} value={v.name}>{v.name}</option>
                ))}
              </select>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: '50%',
                  right: '0.75rem',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                  color: '#aaa',
                  fontSize: '0.7rem',
                }}
              >
                &#9660;
              </span>
            </div>
            {effectiveVariant && (
              <p style={{ margin: '0.4rem 0 0', color: '#888', fontSize: '0.78rem' }}>
                {tableInfo.availableVariants.find(v => v.name === effectiveVariant)?.description}
              </p>
            )}
          </div>
        )}

        <div style={{ marginBottom: '1rem' }}>
          <label style={labelStyle}>Your name</label>
          <input
            type="text"
            placeholder="Enter your name"
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH}
            autoFocus
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#ccc', fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={showCardCount}
              onChange={e => setShowCardCount(e.target.checked)}
            />
            Show Hi-Lo card counting
          </label>
        </div>

        {joinError && (
          <p style={{ color: '#f44336', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{joinError}</p>
        )}

        <button
          type="submit"
          disabled={!connected || !name.trim()}
          style={{ width: '100%', padding: '0.6rem', fontSize: '1rem', borderRadius: '4px' }}
        >
          {!connected ? 'Connecting…' : tableInfo?.playerCount > 0 ? 'Join Table' : 'Create Table'}
        </button>
      </form>
    </div>
  );
}
