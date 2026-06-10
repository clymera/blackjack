import { useState, useEffect, useRef, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080';
const API_URL = WS_URL.replace('wss://', 'https://').replace('ws://', 'http://');

export function useGameState() {
  const { connected, sendMessage, setListener } = useWebSocket(WS_URL);
  const [screen, setScreen] = useState('lobby');
  const [joinError, setJoinError] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [reshuffled, setReshuffled] = useState(false);
  const [hint, setHint] = useState(null);
  const [localSeat, setLocalSeat] = useState(null);
  const [preRoundBalance, setPreRoundBalance] = useState(null);
  const [tableInfo, setTableInfo] = useState(null);
  const [tableInfoError, setTableInfoError] = useState(null);
  const reshuffleTimer = useRef(null);
  const localSeatRef = useRef(null);
  const prevPhaseRef = useRef(null);

  const fetchTableInfo = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/table`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTableInfo(data);
      setTableInfoError(null);
    } catch (err) {
      setTableInfoError(err.message);
    }
  }, []);

  // Fetch table info once on mount to populate the lobby.
  useEffect(() => { fetchTableInfo(); }, [fetchTableInfo]);

  useEffect(() => {
    setListener((msg) => {
      switch (msg.event) {
      case 'JOINED':
        setScreen('game');
        setJoinError(null);
        setLocalSeat(msg.payload.seat);
        localSeatRef.current = msg.payload.seat;
        break;
      case 'ERROR':
        setJoinError(msg.payload.message);
        break;
      case 'GAME_STATE': {
        const gs = msg.payload;
        setGameState(gs);
        setHint(null);
        if (gs.phase !== 'ENDED') setRoundResult(null);
        // Capture preRoundBalance only on the transition INTO PLAYING.
        // Re-capturing on every update during the round is wrong: after a
        // split, chipBalance drops by the split-bet but currentBet still
        // reflects only bets[0], so repeated captures undercount the total
        // wagered and inflate the displayed net gain.
        if (gs.phase === 'PLAYING' && prevPhaseRef.current !== 'PLAYING') {
          const me = gs.players?.find(p => p.seat === localSeatRef.current);
          if (me) setPreRoundBalance(me.chipBalance + me.currentBet);
        }
        prevPhaseRef.current = gs.phase;
        if (gs.phase === 'WAITING') setPreRoundBalance(null);
        break;
      }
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
    joinError,
    gameState,
    roundResult,
    reshuffled,
    hint,
    localSeat,
    preRoundBalance,
    tableInfo,
    tableInfoError,
    fetchTableInfo,
    join: (name, variant) => {
      setJoinError(null);
      sendMessage('JOIN', { name, variant });
    },
    buyChips: (amount) => sendMessage('BUY_CHIPS', { amount }),
    placeBet: (amount) => sendMessage('PLACE_BET', { amount }),
    sitOut: () => sendMessage('SIT_OUT'),
    hit: () => { setHint(null); sendMessage('HIT'); },
    stand: () => { setHint(null); sendMessage('STAND'); },
    doubleDown: () => { setHint(null); sendMessage('DOUBLE_DOWN'); },
    split: () => { setHint(null); sendMessage('SPLIT'); },
    requestHint: () => sendMessage('HINT_REQUEST'),
    newRound: () => { setRoundResult(null); setHint(null); sendMessage('NEW_ROUND'); },
    leaveTable: () => window.location.reload(),
  };
}
