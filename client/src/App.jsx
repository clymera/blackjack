import { useGameState } from './hooks/useGameState';
import { LobbyScreen } from './components/LobbyScreen';
import { GameTable } from './components/GameTable';

export default function App() {
  const {
    screen, connected, gameState, roundResult, reshuffled, hint, localSeat, preRoundBalance,
    joinError, join, buyChips, placeBet, sitOut, hit, stand, doubleDown, split,
    requestHint, switchCards, keepCards, requestSwitchHint, newRound, leaveTable,
    tableInfo, tableInfoError, fetchTableInfo,
  } = useGameState();

  if (screen === 'lobby') {
    return (
      <LobbyScreen
        tableInfo={tableInfo}
        tableInfoError={tableInfoError}
        connected={connected}
        onJoin={join}
        onRefresh={fetchTableInfo}
        joinError={joinError}
      />
    );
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
      onSwitch={switchCards}
      onKeep={keepCards}
      onSwitchHint={requestSwitchHint}
      onNewRound={newRound}
      onLeave={leaveTable}
    />
  );
}
