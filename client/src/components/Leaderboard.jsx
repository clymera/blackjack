// Leaderboard sidebar — shows bought/bank/bets for every player at the table.
// During ROUND_RESULT the game-state bets are zeroed by settlement, so bets are
// pulled from roundResult.outcomes instead to keep them visible.

function getBetsForSeat(seat, phase, players, roundResult) {
  // During BETTING the previous round's hands are stale and the new bet hasn't
  // been confirmed yet — show only bought/bank, no bet rows.
  if (phase === 'BETTING') return [];

  if (phase === 'ROUND_RESULT' && roundResult) {
    const outcome = roundResult.outcomes?.find(o => o.seat === seat);
    if (outcome?.handResults?.length) {
      return outcome.handResults.map(h => h.bet);
    }
  }
  const player = players.find(p => p.seat === seat);
  if (!player) return [];
  return (player.hands || []).map(h => h.bet).filter(b => b > 0);
}

export function Leaderboard({ players, activeSeat, localSeat, phase, roundResult, isMobile }) {
  if (!players || players.length === 0) return null;

  if (isMobile) {
    return (
      <div>
        <h4 style={{
          margin: '0 0 0.5rem',
          color: '#aaa',
          fontSize: '0.8rem',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}>
          Players
        </h4>
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
          {players.map(p => {
            const isActive = p.seat === activeSeat;
            const isLocal  = p.seat === localSeat;
            const bets     = getBetsForSeat(p.seat, phase, players, roundResult);

            return (
              <div
                key={p.seat}
                data-testid="leaderboard-entry"
                style={{
                  flexShrink: 0,
                  minWidth: '100px',
                  background: '#0d0d1a',
                  border: `1px solid ${isActive ? '#3d8b3d' : '#2a2a3e'}`,
                  borderRadius: '6px',
                  padding: '0.4rem 0.6rem',
                }}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  color: isLocal ? '#7ab' : '#e8e8e8',
                  fontWeight: isActive ? 'bold' : 'normal',
                  fontSize: '0.82rem',
                  marginBottom: '0.25rem',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}>
                  {isActive && <span style={{ color: '#3d8b3d', fontSize: '0.7rem' }}>▶</span>}
                  <span>{p.name}{isLocal ? ' (you)' : ''}</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: '#bbb', lineHeight: '1.5' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                    <span style={{ color: '#888' }}>Bank</span>
                    <span data-testid="stat-bank"
                      style={{ color: p.chipBalance === 0 ? '#f44336' : '#e8e8e8' }}>
                      {p.chipBalance}
                    </span>
                  </div>
                  {bets.length > 0 && bets.map((bet, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <span style={{ color: '#888' }}>{bets.length > 1 ? `H${i + 1}` : 'Bet'}</span>
                      <span data-testid="stat-bet" style={{ color: '#f0c040' }}>{bet}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <aside style={{ width: '180px', flexShrink: 0 }}>
      <h4 style={{
        margin: '0 0 0.75rem',
        color: '#aaa',
        fontSize: '0.85rem',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
      }}>
        Players
      </h4>

      {players.map(p => {
        const isActive = p.seat === activeSeat;
        const isLocal  = p.seat === localSeat;
        const bets     = getBetsForSeat(p.seat, phase, players, roundResult);

        return (
          <div
            key={p.seat}
            data-testid="leaderboard-entry"
            style={{
              marginBottom: '0.9rem',
              paddingBottom: '0.7rem',
              borderBottom: '1px solid #2a2a2a',
            }}
          >
            {/* Name row */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              marginBottom: '0.3rem',
              color: isLocal ? '#7ab' : '#e8e8e8',
              fontWeight: isActive ? 'bold' : 'normal',
              fontSize: '0.9rem',
            }}>
              <span style={{ width: '0.75rem', color: '#3d8b3d', fontSize: '0.75rem' }}>
                {isActive ? '▶' : ''}
              </span>
              <span>{p.name}{isLocal ? ' (you)' : ''}</span>
            </div>

            {/* Stats rows */}
            <div style={{ paddingLeft: '1.1rem', fontSize: '0.78rem', color: '#bbb', lineHeight: '1.6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#888' }}>Bought</span>
                <span data-testid="stat-bought">{p.totalBought ?? 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#888' }}>Bank</span>
                <span data-testid="stat-bank"
                  style={{ color: p.chipBalance === 0 ? '#f44336' : '#e8e8e8' }}>
                  {p.chipBalance}
                </span>
              </div>

              {bets.length > 0 && (
                <div style={{ marginTop: '0.2rem' }}>
                  {bets.length === 1 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#888' }}>Bet</span>
                      <span data-testid="stat-bet" style={{ color: '#f0c040' }}>{bets[0]}</span>
                    </div>
                  ) : (
                    bets.map((bet, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#888' }}>Hand {i + 1}</span>
                        <span data-testid="stat-bet" style={{ color: '#f0c040' }}>{bet}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
}
