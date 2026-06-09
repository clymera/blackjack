import { useState } from 'react';

export function JoinScreen({ onJoin, error }) {
  const [name, setName] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed) onJoin(trimmed);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '2rem' }}>
      <h1>Blackjack</h1>
      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
        <input
          type="text"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Your name"
        />
        <button type="submit">Join</button>
      </form>
      {error && (
        <p role="alert" style={{ color: '#f44336', marginTop: '0.75rem', fontSize: '0.9rem' }}>
          {error}
        </p>
      )}
    </div>
  );
}
