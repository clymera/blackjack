import { useState, useEffect } from 'react';

const BUY_AMOUNTS = [100, 500, 1000];
const BET_INCREMENTS = [10, 25, 50, 100];

function BettingCountdown({ deadline }) {
  const [secsLeft, setSecsLeft] = useState(null);

  useEffect(() => {
    if (!deadline) { setSecsLeft(null); return; }
    const tick = () => setSecsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadline]);

  if (secsLeft === null) return null;
  const color = secsLeft <= 5 ? '#f44336' : secsLeft <= 10 ? '#ff9800' : '#aaa';
  return (
    <p style={{ color, fontSize: '0.85rem', margin: '0.5rem 0 0' }}>
      Time to bet: <strong>{secsLeft}s</strong>
    </p>
  );
}

export function BettingPanel({ gameState, localSeat, onBuyChips, onPlaceBet, onSitOut, onLeave, onBack, isMobile }) {
  const [betAmount, setBetAmount] = useState(0);
  const me = gameState?.players?.find(p => p.seat === localSeat) ?? gameState?.players?.[0];
  const balance = me?.chipBalance ?? 0;
  const betPlaced = (me?.currentBet ?? 0) > 0;
  const isSwitch = gameState?.variant === 'blackjack-switch';
  const maxBet = isSwitch ? Math.floor(balance / 2) : balance;
  const isSittingOut = me?.sittingOut ?? false;
  const isInactive = me?.isInactive ?? false;
  const bettingDeadline = gameState?.bettingDeadline ?? null;
  const others = gameState?.players?.filter(p => p.seat !== me?.seat) ?? [];
  const waitingFor = others.filter(p => p.currentBet === 0 && !p.sittingOut).map(p => p.name);

  const addToBet = (amt) => setBetAmount(b => Math.min(b + amt, maxBet));

  const btnGroupStyle = {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.4rem',
    justifyContent: 'center',
    marginBottom: '1.25rem',
  };
  const chipBtn = {
    flex: '1 1 0',
    minWidth: isMobile ? '70px' : '60px',
    minHeight: isMobile ? '44px' : undefined,
    padding: isMobile ? '0.5rem 0.5rem' : '0.3rem 0.7rem',
    fontSize: isMobile ? '0.95rem' : undefined,
  };

  if (isSittingOut) {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '440px', margin: isMobile ? '1.5rem auto' : '3rem auto', textAlign: 'center' }}>
        <h2>Sitting Out</h2>
        {isInactive ? (
          <>
            <p style={{ color: '#ffa726', marginTop: '0.5rem' }}>
              You were marked inactive. Click below to return — you&apos;ll join the next round.
            </p>
            {onBack && (
              <button
                onClick={onBack}
                style={{
                  marginTop: '1rem',
                  padding: '0.6rem 2rem',
                  fontSize: '1rem',
                  background: '#1a5c1a',
                  border: '1px solid #3d8b3d',
                  borderRadius: '6px',
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                I&apos;m Back
              </button>
            )}
          </>
        ) : (
          <p style={{ color: '#aaa', marginTop: '0.5rem' }}>
            You&apos;re sitting out this hand. You&apos;ll rejoin automatically next round.
          </p>
        )}
        <p style={{ color: '#888', marginTop: '1rem', fontSize: '0.9rem' }}>
          {waitingFor.length > 0
            ? `Waiting for ${waitingFor.join(', ')} to bet…`
            : 'All bets placed — starting round…'}
        </p>
      </div>
    );
  }

  if (betPlaced) {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '440px', margin: isMobile ? '1.5rem auto' : '3rem auto', textAlign: 'center' }}>
        <h2>Bet Placed</h2>
        <p style={{ fontSize: '1.1rem' }}>
          Your bet: <strong>{me.currentBet}</strong> &nbsp;|&nbsp; Chips remaining: <strong>{balance}</strong>
        </p>
        <p style={{ color: '#aaa', marginTop: '1rem' }}>
          {waitingFor.length > 0
            ? `Waiting for ${waitingFor.join(', ')} to bet…`
            : 'All bets placed — starting round…'}
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem', maxWidth: '440px', margin: isMobile ? '1rem auto' : '3rem auto', textAlign: 'center' }}>
      <h2>Place Your Bet</h2>
      <BettingCountdown deadline={bettingDeadline} />
      {isSwitch && (
        <p style={{ color: '#90caf9', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          Blackjack Switch: your bet is placed on both hands (2×).
          {maxBet > 0 ? ` Max bet: ${maxBet}.` : ' Buy more chips to play.'}
        </p>
      )}
      <p style={{ fontSize: '1.1rem' }}>
        Chips: <strong data-testid="chip-balance">{balance}</strong>
      </p>

      <div style={btnGroupStyle}>
        <span style={{ color: '#aaa', fontSize: '0.85rem', width: '100%', textAlign: 'center' }}>Buy:</span>
        {BUY_AMOUNTS.map(amt => (
          <button key={amt} onClick={() => onBuyChips(amt)} style={chipBtn}>
            +{amt}
          </button>
        ))}
      </div>

      <p style={{ fontSize: '1rem' }}>
        Bet: <strong data-testid="bet-amount">{betAmount}</strong>
      </p>
      <div style={btnGroupStyle}>
        {BET_INCREMENTS.map(amt => (
          <button
            key={amt}
            onClick={() => addToBet(amt)}
            disabled={maxBet === 0 || betAmount >= maxBet}
            style={chipBtn}
          >
            +{amt}
          </button>
        ))}
        <button onClick={() => setBetAmount(maxBet)} disabled={maxBet === 0} style={chipBtn}>
          {isSwitch ? 'Max' : 'All In'}
        </button>
        <button onClick={() => setBetAmount(0)} disabled={betAmount === 0} style={chipBtn}>
          Clear
        </button>
      </div>

      <button
        onClick={() => onPlaceBet(betAmount)}
        disabled={betAmount === 0 || betAmount > maxBet}
        style={{
          fontSize: '1.1rem',
          padding: isMobile ? '0.7rem 2rem' : '0.6rem 2rem',
          minHeight: isMobile ? '52px' : undefined,
          width: isMobile ? '100%' : undefined,
        }}
      >
        Place Bet
      </button>

      {(onSitOut || onLeave) && (
        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          {onSitOut && (
            <button
              onClick={onSitOut}
              style={{
                background: 'transparent',
                border: '1px solid #555',
                color: '#888',
                padding: '0.4rem 1.2rem',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                flex: isMobile ? '1 1 0' : undefined,
              }}
            >
              Sit Out This Hand
            </button>
          )}
          {onLeave && (
            <button
              onClick={onLeave}
              style={{
                background: 'transparent',
                border: '1px solid #555',
                color: '#888',
                padding: '0.4rem 1.2rem',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                flex: isMobile ? '1 1 0' : undefined,
              }}
            >
              Leave Table
            </button>
          )}
        </div>
      )}
    </div>
  );
}
