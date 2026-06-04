
export function ShoeStatus({ cardsRemaining, totalCards, reshuffled }) {
  const pct = totalCards > 0 ? (cardsRemaining / totalCards) * 100 : 100;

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
      {reshuffled && (
        <span style={{ color: '#fa0', fontWeight: 'bold' }}>Shoe reshuffled!</span>
      )}
    </div>
  );
}
