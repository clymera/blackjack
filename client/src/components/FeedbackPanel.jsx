const ACTION_LABELS = {
  hit: 'Hit', stand: 'Stand', doubleDown: 'Double Down', split: 'Split',
  switch: 'Switch', keep: 'Keep',
  zap: 'Zap', decline: 'Decline',
};

// Normalize action to the strategy advisor's vocab for comparison.
function normalizeAction(action) {
  if (action === 'doubleDown') return 'double';
  return action;
}

function verdict(action, recommendation) {
  if (!recommendation) return 'neutral';
  const normalized = normalizeAction(action);
  if (normalized === recommendation) return 'correct';
  if (recommendation === 'double' && normalized === 'hit') return 'acceptable';
  if (recommendation === 'split' && normalized === 'hit') return 'acceptable';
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

function FeedbackRow({ label, action, recommendation, reasoning, _index }) {
  const v = verdict(action, recommendation);
  return (
    <div
      data-testid="feedback-row"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
        padding: '0.3rem 0.5rem',
        marginBottom: '0.25rem',
        background: COLORS[v] + '33',
        border: `1px solid ${COLORS[v]}`,
        borderRadius: '4px',
        fontSize: '0.82rem',
      }}
    >
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        <span style={{ color: '#aaa', minWidth: '1.5rem' }}>{label}</span>
        <span>
          You: <strong>{(ACTION_LABELS[action] ?? action).toUpperCase()}</strong>
        </span>
        <span style={{ color: '#888' }}>
          Strategy: <strong>{recommendation ? recommendation.toUpperCase() : 'N/A'}</strong>
        </span>
        <span style={{ color: COLORS[v], marginLeft: 'auto', fontWeight: 'bold' }}>
          {BADGES[v]}
        </span>
      </div>
      {reasoning && (
        <div style={{ color: '#999', fontSize: '0.78rem', paddingLeft: '1.8rem' }}>
          {reasoning}
        </div>
      )}
    </div>
  );
}

export function FeedbackPanel({ actionLog, switchAction, zapAction }) {
  const hasSwitch = switchAction && switchAction.action;
  const hasZap = zapAction && zapAction.action;
  const hasPlay = actionLog && actionLog.length > 0;

  if (!hasSwitch && !hasZap && !hasPlay) {
    return <p style={{ color: '#aaa', fontSize: '0.85rem' }}>No decisions to review.</p>;
  }

  return (
    <div data-testid="feedback-panel" style={{ marginTop: '0.75rem' }}>
      <h4 style={{ margin: '0 0 0.5rem', color: '#ccc', fontSize: '0.9rem' }}>Decision Review</h4>
      {hasZap && (
        <FeedbackRow
          label="ZAP"
          action={zapAction.action}
          recommendation={zapAction.recommendation}
          reasoning={zapAction.reasoning}
        />
      )}
      {hasSwitch && (
        <FeedbackRow
          label="SW"
          action={switchAction.action}
          recommendation={switchAction.recommendation}
          reasoning={switchAction.reasoning}
        />
      )}
      {hasPlay && actionLog.map((entry, i) => (
        <FeedbackRow
          key={i}
          label={`#${i + 1}`}
          action={entry.action}
          recommendation={entry.recommendation}
        />
      ))}
    </div>
  );
}
