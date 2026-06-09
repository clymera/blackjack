import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';

const STATUS_BADGES = {
  bust:      { label: 'Bust',      bg: '#8b0000' },
  blackjack: { label: 'Blackjack', bg: '#b8860b' },
  standing:  { label: 'Standing',  bg: '#1a3a5c' },
};

export function PlayerSeat({ player, isActive, isLocal }) {
  const badge = STATUS_BADGES[player.status];

  return (
    <div
      data-testid="player-seat"
      style={{
        padding: '0.75rem 1rem',
        background: isActive ? '#0f2d0f' : '#111827',
        border: `2px solid ${isActive ? '#3d8b3d' : '#2a2a3e'}`,
        borderRadius: '8px',
        minWidth: '150px',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 'bold', fontSize: '0.95rem' }}>
          {player.name}
          {isLocal && <span style={{ color: '#7ab', fontWeight: 'normal', fontSize: '0.8rem' }}> (you)</span>}
        </span>
        <ScoreBadge score={player.score} />
        {badge && (
          <span
            data-testid={`status-badge-${player.status}`}
            style={{
              fontSize: '0.7rem',
              padding: '0.15rem 0.45rem',
              background: badge.bg,
              borderRadius: '4px',
              color: '#fff',
              fontWeight: 'bold',
              letterSpacing: '0.03em',
            }}
          >
            {badge.label}
          </span>
        )}
      </div>
      <HandDisplay cards={player.cards} />
      {player.sittingOut
        ? <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: '#888' }}>Sitting Out</div>
        : player.currentBet > 0 && (
          <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: '#f0a500' }}>
            Bet: {player.currentBet}
          </div>
        )
      }
    </div>
  );
}
