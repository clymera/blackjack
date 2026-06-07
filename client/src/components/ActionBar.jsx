export function ActionBar({ isPlayerTurn, onHit, onStand, onHint, onNewRound, showNewRound }) {
  return (
    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
      {showNewRound ? (
        <button onClick={onNewRound}>Play Again</button>
      ) : (
        <>
          <button onClick={onHit} disabled={!isPlayerTurn}>Hit</button>
          <button onClick={onStand} disabled={!isPlayerTurn}>Stand</button>
          <button onClick={onHint} disabled={!isPlayerTurn}>Hint</button>
        </>
      )}
    </div>
  );
}
