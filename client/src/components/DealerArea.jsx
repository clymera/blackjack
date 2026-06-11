import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';

const TIER_CONFIG = {
  small:  { label: 'Small',  range: '2–5',  bg: '#0d2b5e', border: '#1976D2', color: '#90CAF9' },
  medium: { label: 'Medium', range: '6–9',  bg: '#5c0000', border: '#c62828', color: '#FFCDD2' },
  high:   { label: 'High',   range: '10–A', bg: '#4a2800', border: '#F57F17', color: '#FFE0B2' },
};

function HoleCardTierBadge({ tier }) {
  const cfg = TIER_CONFIG[tier];
  if (!cfg) return null;
  return (
    <span
      data-testid="hole-card-tier-badge"
      title={`Dealer's hole card is ${cfg.label.toLowerCase()} (${cfg.range})`}
      style={{
        fontSize: '0.75rem',
        padding: '0.2rem 0.55rem',
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        borderRadius: '12px',
        color: cfg.color,
        fontWeight: 'bold',
        whiteSpace: 'nowrap',
      }}
    >
      Hole: {cfg.label} ({cfg.range})
    </span>
  );
}

export function DealerArea({ dealer }) {
  return (
    <section
      style={{
        padding: '0.75rem 1rem',
        background: '#111827',
        border: '2px solid #2a2a3e',
        borderRadius: '8px',
        display: 'inline-block',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <span style={{ fontWeight: 'bold' }}>Dealer</span>
        <ScoreBadge score={dealer.score} />
        {dealer.holeCardTier && <HoleCardTierBadge tier={dealer.holeCardTier} />}
      </div>
      <HandDisplay cards={dealer.cards} />
    </section>
  );
}
