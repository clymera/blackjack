export function TableCard({ tableInfo }) {
  if (!tableInfo) return null;

  const { variant, variantDescription, playerCount, maxPlayers, phase } = tableInfo;

  const phaseLabel = {
    WAITING: 'Waiting for players',
    BETTING:  'Betting in progress',
    PLAYING:  'Round in progress',
    ROUND_RESULT: 'Round finishing',
  }[phase] ?? phase;

  const phaseColor = phase === 'WAITING' ? '#4caf50' : '#f0a500';

  return (
    <div style={{
      background: '#1a1a2e', border: '1px solid #2a2a3e', borderRadius: '8px',
      padding: '1rem 1.25rem', marginBottom: '1.25rem',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <span style={{ fontWeight: 'bold', fontSize: '1rem' }}>Current Table</span>
        <span style={{ fontSize: '0.8rem', color: phaseColor }}>{phaseLabel}</span>
      </div>
      <div style={{ fontSize: '0.9rem', color: '#ccc', marginBottom: '0.25rem' }}>
        <span style={{ color: '#aaa' }}>Variant: </span>
        <span title={variantDescription} style={{ cursor: 'help', textDecoration: 'underline dotted', color: '#90caf9' }}>
          {variant}
        </span>
      </div>
      <div style={{ fontSize: '0.9rem', color: '#ccc' }}>
        <span style={{ color: '#aaa' }}>Players: </span>
        {playerCount} / {maxPlayers}
      </div>
    </div>
  );
}
