export function ChipDisplay({ balance, prevBalance }) {
  const delta = prevBalance !== null && prevBalance !== undefined ? balance - prevBalance : null;
  return (
    <div data-testid="chip-display" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.95rem' }}>
      <span style={{ color: '#aaa' }}>Chips:</span>
      <strong style={{ color: '#e8e8e8' }}>{balance}</strong>
      {delta !== null && delta !== 0 && (
        <span style={{ color: delta > 0 ? '#4caf50' : '#f44336', fontWeight: 'bold' }}>
          ({delta > 0 ? '+' : ''}{delta})
        </span>
      )}
    </div>
  );
}
