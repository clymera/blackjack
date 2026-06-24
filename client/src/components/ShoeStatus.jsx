import { useState } from 'react';

function CardCountTooltip() {
  return (
    <div style={{
      position: 'absolute',
      bottom: 'calc(100% + 6px)',
      left: 0,
      width: '260px',
      background: '#1a1a2e',
      border: '1px solid #3a3a5e',
      borderRadius: '6px',
      padding: '0.6rem 0.75rem',
      fontSize: '0.78rem',
      color: '#ccc',
      zIndex: 10,
      lineHeight: '1.5',
      pointerEvents: 'none',
    }}>
      <p style={{ margin: '0 0 0.4rem', fontWeight: 'bold', color: '#fff' }}>Hi-Lo Card Counting</p>
      <p style={{ margin: '0 0 0.35rem' }}>
        <strong style={{ color: '#8cf' }}>RC (Running Count):</strong> Cumulative sum of card values dealt.
        Low cards (2–6) add <span style={{ color: '#4caf50' }}>+1</span>, neutral cards (7–9) add 0, and high cards (10–Ace) subtract <span style={{ color: '#f44336' }}>1</span>.
      </p>
      <p style={{ margin: 0 }}>
        <strong style={{ color: '#8cf' }}>TC (True Count):</strong> RC ÷ Decks Remaining.
        Positive values favor the player; negative values favor the house.
      </p>
    </div>
  );
}

export function ShoeStatus({ cardsRemaining, totalCards, reshuffled, runningCount, trueCount, showCardCount }) {
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const pct = totalCards > 0 ? (cardsRemaining / totalCards) * 100 : 100;

  const hasCount = showCardCount && runningCount !== null && runningCount !== undefined && trueCount !== null && trueCount !== undefined;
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem', position: 'relative' }}>
          <span style={{ color: countColor, fontWeight: 'bold' }}>
            RC: {runningCount > 0 ? `+${runningCount}` : runningCount}
          </span>
          <span style={{ color: countColor, fontWeight: 'bold' }}>
            TC: {trueCount > 0 ? `+${trueCount}` : trueCount}
          </span>
          <span style={{ color: '#666', fontSize: '0.75rem' }}>Hi-Lo</span>
          <button
            aria-label="Card counting info"
            onMouseEnter={() => setTooltipVisible(true)}
            onMouseLeave={() => setTooltipVisible(false)}
            onFocus={() => setTooltipVisible(true)}
            onBlur={() => setTooltipVisible(false)}
            style={{
              background: 'none',
              border: '1px solid #555',
              borderRadius: '50%',
              color: '#888',
              cursor: 'help',
              fontSize: '0.7rem',
              width: '16px',
              height: '16px',
              padding: 0,
              lineHeight: '14px',
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            ?
          </button>
          {tooltipVisible && <CardCountTooltip />}
        </div>
      )}
      {reshuffled && (
        <span style={{ color: '#fa0', fontWeight: 'bold' }}>Shoe reshuffled!</span>
      )}
    </div>
  );
}
