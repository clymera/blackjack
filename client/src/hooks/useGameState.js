import { useState, useEffect, useRef } from 'react';
import { useWebSocket } from './useWebSocket';

const WS_URL = 'ws://localhost:8080';

export function useGameState() {
  const { connected, sendMessage, setListener } = useWebSocket(WS_URL);
  const [screen, setScreen] = useState('join');
  const [gameState, setGameState] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [reshuffled, setReshuffled] = useState(false);
  const [hint, setHint] = useState(null);
  const [localSeat, setLocalSeat] = useState(null);
  const reshuffleTimer = useRef(null);

  useEffect(() => {
    setListener((msg) => {
      switch (msg.event) {
      case 'JOINED':
        setScreen('game');
        setLocalSeat(msg.payload.seat);
        break;
      case 'GAME_STATE':
        setGameState(msg.payload);
        setHint(null);
        if (msg.payload.phase !== 'ENDED') setRoundResult(null);
        break;
      case 'ROUND_RESULT':
        setRoundResult(msg.payload);
        setHint(null);
        break;
      case 'HINT_RESPONSE':
        setHint(msg.payload);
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
    hint,
    localSeat,
    join: (name) => sendMessage('JOIN', { name }),
    ready: () => sendMessage('READY'),
    buyChips: (amount) => sendMessage('BUY_CHIPS', { amount }),
    placeBet: (amount) => sendMessage('PLACE_BET', { amount }),
    hit: () => { setHint(null); sendMessage('HIT'); },
    stand: () => { setHint(null); sendMessage('STAND'); },
    requestHint: () => sendMessage('HINT_REQUEST'),
    newRound: () => { setRoundResult(null); setHint(null); sendMessage('NEW_ROUND'); },
  };
}
