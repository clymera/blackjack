import { useGameState } from './hooks/useGameState';
import { JoinScreen } from './components/JoinScreen';
import { GameTable } from './components/GameTable';

export default function App() {
  const { screen, gameState, roundResult, reshuffled, hint, localSeat, preRoundBalance,
    join, ready, buyChips, placeBet, hit, stand, requestHint, newRound, leaveTable } = useGameState();

  if (screen === 'join') {
    return <JoinScreen onJoin={join} />;
  }

  return (
    <GameTable
      gameState={gameState}
      roundResult={roundResult}
      reshuffled={reshuffled}
      hint={hint}
      localSeat={localSeat}
      preRoundBalance={preRoundBalance}
      onReady={ready}
      onBuyChips={buyChips}
      onPlaceBet={placeBet}
      onHit={hit}
      onStand={stand}
      onHint={requestHint}
      onNewRound={newRound}
      onLeave={leaveTable}
    />
  );
}
