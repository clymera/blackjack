import { useGameState } from './hooks/useGameState';
import { JoinScreen } from './components/JoinScreen';
import { GameTable } from './components/GameTable';

export default function App() {
  const { screen, gameState, roundResult, reshuffled, hint, localSeat, preRoundBalance,
    joinError, join, buyChips, placeBet, sitOut, hit, stand, doubleDown, split, requestHint, newRound, leaveTable } = useGameState();

  if (screen === 'join') {
    return <JoinScreen onJoin={join} error={joinError} />;
  }

  return (
    <GameTable
      gameState={gameState}
      roundResult={roundResult}
      reshuffled={reshuffled}
      hint={hint}
      localSeat={localSeat}
      preRoundBalance={preRoundBalance}
      onBuyChips={buyChips}
      onPlaceBet={placeBet}
      onSitOut={sitOut}
      onHit={hit}
      onStand={stand}
      onDoubleDown={doubleDown}
      onSplit={split}
      onHint={requestHint}
      onNewRound={newRound}
      onLeave={leaveTable}
    />
  );
}
