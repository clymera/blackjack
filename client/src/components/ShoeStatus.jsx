
export function ShoeStatus({ cardsRemaining, totalCards, reshuffled, runningCount, trueCount }) {
  const pct = totalCards > 0 ? (cardsRemaining / totalCards) * 100 : 100;

  const hasCount = runningCount != null && trueCount != null;
  const countColor = runningCount > 0 ? '#4caf50' : runningCount < 0 ? '#f44336' : '#aaa';

  return (
    <div style={{ fontSize: '0.8rem', color: '#aaa', marginTop: '1rem' }}>
      <span>Shoe: {cardsRemaining} / {totalCards}</span>
      <div style={{ width: '150px', height: '6px', background: '#444', borderRadius: '3px', margin: '4px 0' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: pct < 25 ? '#c44' : '#4a4',
            borderRadius: '3px',
            transition: 'width 0.3s',
          }}
        />
      </div>
      {hasCount && (
        <div style={{ marginTop: '0.4rem' }}>
          <span style={{ color: countColor, fontWeight: 'bold' }}>
            RC: {runningCount > 0 ? `+${runningCount}` : runningCount}
          </span>
          <span style={{ marginLeft: '0.75rem', color: countColor, fontWeight: 'bold' }}>
            TC: {trueCount > 0 ? `+${trueCount}` : trueCount}
          </span>
          <span style={{ marginLeft: '0.5rem', color: '#666', fontSize: '0.75rem' }}>Hi-Lo</span>
        </div>
      )}
      {reshuffled && (
        <span style={{ color: '#fa0', fontWeight: 'bold' }}>Shoe reshuffled!</span>
      )}
    </div>
  );
}
