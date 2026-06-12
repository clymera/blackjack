const FREE_BET_STYLE = {
  color: '#4dd0e1',
  fontWeight: 'bold',
  fontSize: '0.72em',
  background: '#0a2a30',
  border: '1px solid #4dd0e1',
  borderRadius: '3px',
  padding: '0.05em 0.35em',
  letterSpacing: '0.02em',
};

// Shows a bet amount, splitting real vs free-bet-token portions when applicable.
// bet: total displayed bet; freeBetAmount: the free-token portion (0 if none).
export function BetDisplay({ bet, freeBetAmount = 0, style = {} }) {
  const realBet = bet - freeBetAmount;

  if (!freeBetAmount) {
    return (
      <span style={{ color: '#f0a500', ...style }}>
        Bet: {bet}
      </span>
    );
  }

  return (
    <span style={style}>
      <span style={{ color: '#f0a500' }}>
        {realBet > 0 ? `Bet: ${realBet}` : 'Bet:'}
      </span>
      {realBet > 0 && ' + '}
      <span style={FREE_BET_STYLE}>FREE {freeBetAmount}</span>
    </span>
  );
}
