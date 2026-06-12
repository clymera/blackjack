export function ActionBar({ isPlayerTurn, canDoubleDown, canAffordDouble, isFreeDouble, canSplit, canAffordSplit, isFreeSplit, onHit, onStand, onDoubleDown, onSplit, onHint, onNewRound, showNewRound }) {
  return (
    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
      {showNewRound ? (
        <button onClick={onNewRound}>Play Again</button>
      ) : (
        <>
          <button onClick={onHit} disabled={!isPlayerTurn}>Hit</button>
          <button onClick={onStand} disabled={!isPlayerTurn}>Stand</button>
          {canDoubleDown && (
            <button
              onClick={onDoubleDown}
              disabled={!isPlayerTurn || !canAffordDouble}
              title={isPlayerTurn && !canAffordDouble ? 'Insufficient chips to double' : undefined}
            >
              {isFreeDouble ? 'Free Double' : 'Double Down'}
            </button>
          )}
          {canSplit && (
            <button
              onClick={onSplit}
              disabled={!isPlayerTurn || !canAffordSplit}
              title={isPlayerTurn && !canAffordSplit ? 'Insufficient chips to split' : undefined}
            >
              {isFreeSplit ? 'Free Split' : 'Split'}
            </button>
          )}
          <button onClick={onHint} disabled={!isPlayerTurn}>Hint</button>
        </>
      )}
    </div>
  );
}
