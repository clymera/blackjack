import { useGameState } from './hooks/useGameState';
import { JoinScreen } from './components/JoinScreen';
import { GameTable } from './components/GameTable';

export default function App() {
  const { screen, gameState, roundResult, reshuffled, hint, join, hit, stand, requestHint, newRound } = useGameState();

  if (screen === 'join') {
    return <JoinScreen onJoin={join} />;
  }

  return (
    <GameTable
      gameState={gameState}
      roundResult={roundResult}
      reshuffled={reshuffled}
      hint={hint}
      onHit={hit}
      onStand={stand}
      onHint={requestHint}
      onNewRound={newRound}
    />
  );
}
