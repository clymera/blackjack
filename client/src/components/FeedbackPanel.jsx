function verdict(action, recommendation) {
  if (!recommendation) return 'neutral';
  if (action === recommendation) return 'correct';
  if (recommendation === 'double' && action === 'hit') return 'acceptable';
  if (recommendation === 'split' && action === 'hit') return 'acceptable';
  return 'wrong';
}

const COLORS = {
  correct:    '#2a7a2a',
  acceptable: '#7a6000',
  wrong:      '#7a2020',
  neutral:    '#444',
};

const BADGES = {
  correct:    '✓ Correct',
  acceptable: '~ Acceptable',
  wrong:      '✗ Wrong',
  neutral:    '—',
};

export function FeedbackPanel({ actionLog }) {
  if (!actionLog || actionLog.length === 0) {
    return <p style={{ color: '#aaa', fontSize: '0.85rem' }}>No decisions to review.</p>;
  }

  return (
    <div data-testid="feedback-panel" style={{ marginTop: '0.75rem' }}>
      <h4 style={{ margin: '0 0 0.5rem', color: '#ccc', fontSize: '0.9rem' }}>Decision Review</h4>
      {actionLog.map((entry, i) => {
        const v = verdict(entry.action, entry.recommendation);
        return (
          <div
            key={i}
            data-testid="feedback-row"
            style={{
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'center',
              padding: '0.3rem 0.5rem',
              marginBottom: '0.25rem',
              background: COLORS[v] + '33',
              border: `1px solid ${COLORS[v]}`,
              borderRadius: '4px',
              fontSize: '0.82rem',
            }}
          >
            <span style={{ color: '#aaa', minWidth: '1.5rem' }}>#{i + 1}</span>
            <span>
              You: <strong>{entry.action.toUpperCase()}</strong>
            </span>
            <span style={{ color: '#888' }}>
              Strategy: <strong>{entry.recommendation ? entry.recommendation.toUpperCase() : 'N/A'}</strong>
            </span>
            <span style={{ color: COLORS[v], marginLeft: 'auto', fontWeight: 'bold' }}>
              {BADGES[v]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
