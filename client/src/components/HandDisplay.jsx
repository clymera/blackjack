
const SUIT_SYMBOLS = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };
const RED_SUITS = new Set(['hearts', 'diamonds']);

export function HandDisplay({ cards = [] }) {
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
      {cards.map((card, i) =>
        card.hidden ? (
          <div key={i} data-testid="card" className="card-deal" style={cardStyle('#334')}>
            <span style={{ fontSize: '1.5rem' }}>?</span>
          </div>
        ) : (
          <div
            key={i}
            data-testid="card"
            className="card-deal"
            style={cardStyle('#fff', RED_SUITS.has(card.suit) ? '#c00' : '#111')}
          >
            <span style={{ fontWeight: 'bold' }}>{card.rank}</span>
            <span>{SUIT_SYMBOLS[card.suit]}</span>
          </div>
        )
      )}
    </div>
  );
}

function cardStyle(bg, color = '#fff') {
  return {
    width: '3rem',
    height: '4.5rem',
    background: bg,
    color,
    border: '1px solid #999',
    borderRadius: '4px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.9rem',
  };
}
