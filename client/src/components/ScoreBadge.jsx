
export function ScoreBadge({ score }) {
  return (
    <span
      data-testid="score-badge"
      style={{
        display: 'inline-block',
        padding: '0.2rem 0.6rem',
        borderRadius: '999px',
        background: score > 21 ? '#c00' : '#333',
        color: '#fff',
        fontSize: '0.85rem',
        fontWeight: 'bold',
      }}
    >
      {score}
    </span>
  );
}
