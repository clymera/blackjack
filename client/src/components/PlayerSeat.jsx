import { useState, useEffect } from 'react';
import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';
import { BetDisplay } from './BetDisplay';

const STATUS_BADGES = {
  bust:      { label: 'Bust',      bg: '#8b0000' },
  blackjack: { label: 'Blackjack', bg: '#b8860b' },
  standing:  { label: 'Standing',  bg: '#1a3a5c' },
};

function IdleHoldCountdown({ deadline }) {
  const [secsLeft, setSecsLeft] = useState(null);

  useEffect(() => {
    if (!deadline) { setSecsLeft(null); return; }
    const tick = () => setSecsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadline]);

  if (secsLeft === null) return null;
  const mins = Math.floor(secsLeft / 60);
  const secs = secsLeft % 60;
  const label = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  const color = secsLeft <= 30 ? '#f44336' : secsLeft <= 60 ? '#ff9800' : '#aaa';
  return (
    <span style={{ fontSize: '0.65rem', color, marginLeft: '0.25rem' }}>
      ({label})
    </span>
  );
}

function TurnCountdown({ deadline }) {
  const [secsLeft, setSecsLeft] = useState(null);

  useEffect(() => {
    if (!deadline) { setSecsLeft(null); return; }
    const tick = () => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecsLeft(s);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadline]);

  if (secsLeft === null) return null;
  const color = secsLeft <= 5 ? '#f44336' : secsLeft <= 10 ? '#ff9800' : '#4caf50';
  return (
    <span style={{ fontSize: '0.7rem', color, fontWeight: 'bold', marginLeft: '0.4rem' }}>
      {secsLeft}s
    </span>
  );
}

function SingleHand({ hand, isActiveHand, isSplit }) {
  // Only show per-hand status badge inside split hands — single-hand badge lives in the header.
  const badge = isSplit ? STATUS_BADGES[hand.status] : null;
  return (
    <div style={{
      flex: 1,
      padding: isSplit ? '0.4rem 0.5rem' : 0,
      border: isSplit ? `1px solid ${isActiveHand ? '#3d8b3d' : '#333'}` : 'none',
      borderRadius: isSplit ? '4px' : 0,
      background: isSplit && isActiveHand ? '#0a1f0a' : 'transparent',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
        <ScoreBadge score={hand.score} />
        {badge && (
          <span
            data-testid={`status-badge-${hand.status}`}
            style={{
              fontSize: '0.7rem',
              padding: '0.15rem 0.45rem',
              background: badge.bg,
              borderRadius: '4px',
              color: '#fff',
              fontWeight: 'bold',
            }}
          >
            {badge.label}
          </span>
        )}
        {hand.boxed && (
          <span
            data-testid="boxed-badge"
            style={{
              fontSize: '0.7rem',
              padding: '0.15rem 0.45rem',
              background: '#1a4d2e',
              borderRadius: '4px',
              color: '#7fffa0',
              fontWeight: 'bold',
            }}
          >
            🧟 Boxed
          </span>
        )}
        {isSplit && isActiveHand && (
          <span style={{ fontSize: '0.65rem', color: '#3d8b3d', fontWeight: 'bold' }}>▶</span>
        )}
      </div>
      <HandDisplay cards={hand.cards} />
      {hand.bet > 0 && (
        <div style={{ marginTop: '0.25rem', fontSize: '0.75rem' }}>
          <BetDisplay bet={hand.bet} freeBetAmount={hand.freeBetAmount} />
        </div>
      )}
    </div>
  );
}

export function PlayerSeat({ player, isActive, isLocal, turnDeadline, isDisconnected }) {
  const hasSplit = player.hands && player.hands.length > 1;

  // For single-hand players, synthesise a hand object from top-level fields
  // so SingleHand can be used uniformly.
  const hands = hasSplit
    ? player.hands
    : [{ cards: player.cards, score: player.score, bet: player.currentBet,
         freeBetAmount: player.hands?.[0]?.freeBetAmount ?? 0, status: player.status,
         boxed: player.hands?.[0]?.boxed ?? false }];

  return (
    <div
      data-testid="player-seat"
      style={{
        padding: '0.75rem 1rem',
        background: isActive ? '#0f2d0f' : '#111827',
        border: `2px solid ${isActive ? '#3d8b3d' : '#2a2a3e'}`,
        borderRadius: '8px',
        minWidth: hasSplit ? '280px' : '150px',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 'bold', fontSize: '0.95rem' }}>
          {player.name}
          {isLocal && <span style={{ color: '#7ab', fontWeight: 'normal', fontSize: '0.8rem' }}> (you)</span>}
        </span>
        {!hasSplit && STATUS_BADGES[player.status] && (
          <span
            data-testid={`status-badge-${player.status}`}
            style={{
              fontSize: '0.7rem',
              padding: '0.15rem 0.45rem',
              background: STATUS_BADGES[player.status].bg,
              borderRadius: '4px',
              color: '#fff',
              fontWeight: 'bold',
              letterSpacing: '0.03em',
            }}
          >
            {STATUS_BADGES[player.status].label}
          </span>
        )}
        {player.zapped && (
          <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: '#4a1a6c', borderRadius: '4px', color: '#d9a7ff' }}>
            zapped
          </span>
        )}
        {isDisconnected && (
          <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: '#555', borderRadius: '4px', color: '#ccc' }}>
            disconnected
          </span>
        )}
        {player.isInactive && !isDisconnected && (
          <>
            <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: '#5a3a00', borderRadius: '4px', color: '#ffa726' }}>
              inactive
            </span>
            <IdleHoldCountdown deadline={player.idleHoldDeadline ?? null} />
          </>
        )}
        {isActive && turnDeadline && <TurnCountdown deadline={turnDeadline} />}
      </div>

      {player.sittingOut ? (
        <div style={{ fontSize: '0.75rem', color: '#888' }}>Sitting Out</div>
      ) : hasSplit ? (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {hands.map((hand, i) => (
            <SingleHand
              key={i}
              hand={hand}
              isActiveHand={isActive && i === player.activeHandIndex}
              isSplit={true}
            />
          ))}
        </div>
      ) : (
        <SingleHand hand={hands[0]} isActiveHand={false} isSplit={false} />
      )}
    </div>
  );
}
