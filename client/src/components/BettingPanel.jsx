import { useState } from 'react';

const BUY_AMOUNTS = [100, 500, 1000];
const BET_INCREMENTS = [10, 25, 50, 100];

export function BettingPanel({ gameState, localSeat, onBuyChips, onPlaceBet, onSitOut, onLeave }) {
  const [betAmount, setBetAmount] = useState(0);
  const me = gameState?.players?.find(p => p.seat === localSeat) ?? gameState?.players?.[0];
  const balance = me?.chipBalance ?? 0;
  const betPlaced = (me?.currentBet ?? 0) > 0;
  const isSwitch = gameState?.variant === 'blackjack-switch';
  // Switch requires two equal bets; cap at half the balance (floored).
  const maxBet = isSwitch ? Math.floor(balance / 2) : balance;
  const isSittingOut = me?.sittingOut ?? false;
  const others = gameState?.players?.filter(p => p.seat !== me?.seat) ?? [];
  const waitingFor = others.filter(p => p.currentBet === 0 && !p.sittingOut).map(p => p.name);

  const addToBet = (amt) => setBetAmount(b => Math.min(b + amt, maxBet));

  if (isSittingOut) {
    return (
      <div style={{ padding: '1.5rem', maxWidth: '440px', margin: '3rem auto', textAlign: 'center' }}>
        <h2>Sitting Out</h2>
        <p style={{ color: '#aaa', marginTop: '0.5rem' }}>
          You&apos;re sitting out this hand. You&apos;ll rejoin automatically next round.
        </p>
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
      <div style={{ padding: '1.5rem', maxWidth: '440px', margin: '3rem auto', textAlign: 'center' }}>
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
    <div style={{ padding: '1.5rem', maxWidth: '440px', margin: '3rem auto', textAlign: 'center' }}>
      <h2>Place Your Bet</h2>
      {isSwitch && (
        <p style={{ color: '#90caf9', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          Blackjack Switch: your bet is placed on both hands (2×).
          {maxBet > 0 ? ` Max bet: ${maxBet}.` : ' Buy more chips to play.'}
        </p>
      )}
      <p style={{ fontSize: '1.1rem' }}>
        Chips: <strong data-testid="chip-balance">{balance}</strong>
      </p>

      <div style={{ marginBottom: '1.25rem' }}>
        <span style={{ color: '#aaa', fontSize: '0.85rem', marginRight: '0.5rem' }}>Buy:</span>
        {BUY_AMOUNTS.map(amt => (
          <button key={amt} onClick={() => onBuyChips(amt)}
            style={{ margin: '0 0.2rem', padding: '0.3rem 0.7rem' }}>
            +{amt}
          </button>
        ))}
      </div>

      <p style={{ fontSize: '1rem' }}>
        Bet: <strong data-testid="bet-amount">{betAmount}</strong>
      </p>
      <div style={{ marginBottom: '1.25rem' }}>
        {BET_INCREMENTS.map(amt => (
          <button
            key={amt}
            onClick={() => addToBet(amt)}
            disabled={maxBet === 0 || betAmount >= maxBet}
            style={{ margin: '0 0.2rem', padding: '0.3rem 0.7rem' }}
          >
            +{amt}
          </button>
        ))}
        <button onClick={() => setBetAmount(maxBet)} disabled={maxBet === 0}
          style={{ margin: '0 0.2rem', padding: '0.3rem 0.7rem' }}>
          {isSwitch ? 'Max' : 'All In'}
        </button>
        <button onClick={() => setBetAmount(0)} disabled={betAmount === 0}
          style={{ margin: '0 0.2rem', padding: '0.3rem 0.7rem' }}>
          Clear
        </button>
      </div>

      <button
        onClick={() => onPlaceBet(betAmount)}
        disabled={betAmount === 0 || betAmount > maxBet}
        style={{ fontSize: '1.1rem', padding: '0.6rem 2rem' }}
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
