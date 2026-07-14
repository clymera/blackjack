const btnBase = { minWidth: '70px' };
const mobileBtn = { flex: '1 1 0', minWidth: '70px', minHeight: '52px', fontSize: '1rem', borderRadius: '6px' };

export function ActionBar({
  isPlayerTurn, canDoubleDown, canAffordDouble, isFreeDouble,
  canSplit, canAffordSplit, isFreeSplit,
  isPreSwitchTurn, canViewSwitchHint,
  isPreZapTurn,
  onHit, onStand, onDoubleDown, onSplit, onHint,
  onSwitch, onKeep, onSwitchHint,
  onZap, onDeclineZap,
  onNewRound, showNewRound,
  isMobile,
}) {
  const rowStyle = {
    display: 'flex',
    gap: isMobile ? '0.5rem' : '0.75rem',
    marginTop: '1rem',
    flexWrap: 'wrap',
  };
  const btn = isMobile ? mobileBtn : btnBase;

  if (showNewRound) {
    return (
      <div style={rowStyle}>
        <button style={btn} onClick={onNewRound}>Play Again</button>
      </div>
    );
  }

  // Active player's zap/decline decision turn (Zappit): Zap, Decline, and Zap Hint.
  if (isPreZapTurn) {
    return (
      <div style={rowStyle}>
        <button style={btn} onClick={onZap}>Zap</button>
        <button style={btn} onClick={onDeclineZap}>Decline</button>
        <button style={btn} onClick={onHint}>Zap Hint</button>
      </div>
    );
  }

  // Active player's switch/keep decision turn: Switch, Keep, and Switch Hint.
  if (isPreSwitchTurn) {
    return (
      <div style={rowStyle}>
        <button style={btn} onClick={onSwitch}>Switch</button>
        <button style={btn} onClick={onKeep}>Keep</button>
        <button style={btn} onClick={onSwitchHint}>Switch Hint</button>
      </div>
    );
  }

  // Waiting for another player's switch turn — show Switch Hint (available to
  // any player who hasn't yet decided).
  if (canViewSwitchHint && !isPlayerTurn) {
    return (
      <div style={rowStyle}>
        <button style={btn} onClick={onSwitchHint}>Switch Hint</button>
      </div>
    );
  }

  const primaryButtons = [
    <button key="hit" style={btn} onClick={onHit} disabled={!isPlayerTurn}>Hit</button>,
    <button key="stand" style={btn} onClick={onStand} disabled={!isPlayerTurn}>Stand</button>,
    ...(canDoubleDown ? [
      <button
        key="double"
        style={btn}
        onClick={onDoubleDown}
        disabled={!isPlayerTurn || !canAffordDouble}
        title={isPlayerTurn && !canAffordDouble ? 'Insufficient chips to double' : undefined}
      >
        {isFreeDouble ? 'Free Double' : 'Double Down'}
      </button>
    ] : []),
    ...(canSplit ? [
      <button
        key="split"
        style={btn}
        onClick={onSplit}
        disabled={!isPlayerTurn || !canAffordSplit}
        title={isPlayerTurn && !canAffordSplit ? 'Insufficient chips to split' : undefined}
      >
        {isFreeSplit ? 'Free Split' : 'Split'}
      </button>
    ] : []),
    <button key="hint" style={btn} onClick={onHint} disabled={!isPlayerTurn}>Hint</button>,
  ];

  return (
    <div style={rowStyle}>
      {primaryButtons}
    </div>
  );
}
