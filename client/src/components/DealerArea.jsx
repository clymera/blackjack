import { HandDisplay } from './HandDisplay';
import { ScoreBadge } from './ScoreBadge';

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
      </div>
      <HandDisplay cards={dealer.cards} />
    </section>
  );
}
