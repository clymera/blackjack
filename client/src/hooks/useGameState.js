import { useState, useEffect, useRef } from 'react';
import { useWebSocket } from './useWebSocket';

const WS_URL = 'ws://localhost:8080';

export function useGameState() {
  const { connected, sendMessage, setListener } = useWebSocket(WS_URL);
  const [screen, setScreen] = useState('join');
  const [gameState, setGameState] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [reshuffled, setReshuffled] = useState(false);
  const reshuffleTimer = useRef(null);

  useEffect(() => {
    setListener((msg) => {
      switch (msg.event) {
      case 'JOINED':
        setScreen('game');
        break;
      case 'GAME_STATE':
        setGameState(msg.payload);
        if (msg.payload.phase !== 'ENDED') setRoundResult(null);
        break;
      case 'ROUND_RESULT':
        setRoundResult(msg.payload);
        break;
      case 'SHOE_RESHUFFLED':
        setReshuffled(true);
        clearTimeout(reshuffleTimer.current);
        reshuffleTimer.current = setTimeout(() => setReshuffled(false), 3000);
        break;
      }
    });
  }, [setListener]);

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
