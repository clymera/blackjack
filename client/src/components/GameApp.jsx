import { useState } from 'react';
import { useGameState } from '../hooks/useGameState';
import { LobbyScreen } from './LobbyScreen';
import { GameTable } from './GameTable';

export function GameApp() {
  const [showCardCount, setShowCardCount] = useState(false);

  const {
    screen, connected, gameState, roundResult, reshuffled, hint, localSeat, preRoundBalance,
    joinError, join, buyChips, placeBet, sitOut, hit, stand, doubleDown, split,
    requestHint, switchCards, keepCards, requestSwitchHint, zap, declineZap, newRound, leaveTable,
    tableInfo, tableInfoError, fetchTableInfo, chatMessages, sendChat, disconnectedSeats, goBack,
  } = useGameState();

  function handleJoin(name, variant, showCount) {
    setShowCardCount(!!showCount);
    join(name, variant);
  }

  if (screen === 'lobby') {
    return (
      <LobbyScreen
        tableInfo={tableInfo}
        tableInfoError={tableInfoError}
        connected={connected}
        onJoin={handleJoin}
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
      showCardCount={showCardCount}
      chatMessages={chatMessages}
      disconnectedSeats={disconnectedSeats}
      onSendChat={sendChat}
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
      onZap={zap}
      onDeclineZap={declineZap}
      onNewRound={newRound}
      onLeave={leaveTable}
      onBack={goBack}
    />
  );
}
