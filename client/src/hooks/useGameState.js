import { useState, useEffect } from 'react';
import { useWebSocket } from './useWebSocket';

const WS_URL = 'ws://localhost:8080';

export function useGameState() {
  const { lastMessage, connected, sendMessage } = useWebSocket(WS_URL);
  const [screen, setScreen] = useState('join');
  const [gameState, setGameState] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [reshuffled, setReshuffled] = useState(false);

  useEffect(() => {
    if (!lastMessage) return;
    switch (lastMessage.event) {
    case 'JOINED':
      setScreen('game');
      break;
    case 'GAME_STATE':
      setGameState(lastMessage.payload);
      if (lastMessage.payload.phase !== 'ENDED') setRoundResult(null);
      break;
    case 'ROUND_RESULT':
      setRoundResult(lastMessage.payload);
      break;
    case 'SHOE_RESHUFFLED':
      setReshuffled(true);
      setTimeout(() => setReshuffled(false), 3000);
      break;
    }
  }, [lastMessage]);

  return {
    screen,
    connected,
    gameState,
    roundResult,
    reshuffled,
    join: (name) => sendMessage('JOIN', { name }),
    hit: () => sendMessage('HIT'),
    stand: () => sendMessage('STAND'),
    newRound: () => { setRoundResult(null); sendMessage('NEW_ROUND'); },
  };
}
