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
  const [chatMessages, setChatMessages] = useState([]);
  const reshuffleTimer = useRef(null);
  const localSeatRef = useRef(null);
  const prevPhaseRef = useRef(null);
  const prevConnectedRef = useRef(false);
  const screenRef = useRef('lobby');
  // Tracks whether preRoundBalance was captured via the PLAYING transition for
  // the current round. False means the round bypassed PLAYING (e.g., dealer BJ
  // in DDM), so we reconstruct it from the ROUND_RESULT handResults instead.
  const preRoundSetRef = useRef(false);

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

  // Keep screenRef in sync so the reconnect effect can read it without
  // adding screen as a dependency (which would re-register the effect on
  // every navigation).
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // On reconnection, re-fetch table info so the lobby shows current state.
  // TABLE_STATUS pushes keep the lobby live, but a reconnecting client may
  // have missed updates that occurred while disconnected.
  useEffect(() => {
    if (connected && !prevConnectedRef.current && screenRef.current === 'lobby') {
      fetchTableInfo();
    }
    prevConnectedRef.current = connected;
  }, [connected, fetchTableInfo]);

  useEffect(() => {
    setListener((msg) => {
      switch (msg.event) {
      case 'JOINED':
        setScreen('game');
        setJoinError(null);
        setLocalSeat(msg.payload.seat);
        localSeatRef.current = msg.payload.seat;
        setChatMessages(msg.payload.chatHistory ?? []);
        break;
      case 'ERROR':
        setJoinError(msg.payload.message);
        break;
      case 'GAME_STATE': {
        const gs = msg.payload;
        setGameState(gs);
        setHint(null);
        if (gs.phase !== 'ROUND_RESULT' && gs.phase !== 'ENDED') setRoundResult(null);
        // Reset at the start of each new betting phase (client never sees WAITING
        // because the server transitions WAITING→BETTING before broadcasting).
        if (gs.phase === 'BETTING' || gs.phase === 'WAITING') {
          setPreRoundBalance(null);
          preRoundSetRef.current = false;
        }
        // Capture preRoundBalance on the transition INTO SWITCHING (for Blackjack Switch)
        // or INTO PLAYING. Use total bets across all hands (switch has two equal bets).
        // Re-capturing on every update during the round is wrong: after a split,
        // chipBalance drops by the split-bet but currentBet reflects only bets[0].
        const isFirstActivePhase =
          (gs.phase === 'PLAYING' && prevPhaseRef.current !== 'PLAYING' && prevPhaseRef.current !== 'SWITCHING') ||
          (gs.phase === 'SWITCHING' && prevPhaseRef.current !== 'SWITCHING');
        if (isFirstActivePhase) {
          const me = gs.players?.find(p => p.seat === localSeatRef.current);
          if (me) {
            const totalBet = me.hands?.reduce((s, h) => s + (h.bet ?? 0), 0) ?? me.currentBet;
            setPreRoundBalance(me.chipBalance + totalBet);
            preRoundSetRef.current = true;
          }
        }
        prevPhaseRef.current = gs.phase;
        break;
      }
      case 'ROUND_RESULT': {
        setRoundResult(msg.payload);
        setHint(null);
        // If the round bypassed PLAYING (dealer BJ with no player actions),
        // preRoundBalance was never set for this round. Reconstruct it from
        // the settled hand data so the displayed net change is correct.
        if (!preRoundSetRef.current) {
          const meOutcome = msg.payload.outcomes?.find(o => o.seat === localSeatRef.current);
          if (meOutcome?.handResults?.length) {
            const netGain = meOutcome.handResults.reduce((total, h) => {
              const freeBet = h.freeBetAmount || 0;
              const realBet = h.bet - freeBet;
              // Net change vs pre-round: win/BJ measured on full bet; lose only costs realBet.
              if (h.outcome === 'win')       return total + h.bet;
              if (h.outcome === 'blackjack') return total + Math.floor(h.bet * 1.5);
              if (h.outcome === 'lose')      return total - realBet;
              return total; // push: net 0
            }, 0);
            setPreRoundBalance(meOutcome.chipBalance - netGain);
          }
        }
        break;
      }
      case 'HINT_RESPONSE':
        setHint(msg.payload);
        break;
      case 'SHOE_RESHUFFLED':
        setReshuffled(true);
        clearTimeout(reshuffleTimer.current);
        reshuffleTimer.current = setTimeout(() => setReshuffled(false), 3000);
        break;
      case 'CHAT_MESSAGE':
        setChatMessages(prev => {
          const next = [...prev, msg.payload];
          return next.length > 20 ? next.slice(-20) : next;
        });
        break;
      case 'TABLE_STATUS':
        setTableInfo(msg.payload);
        setTableInfoError(null);
        break;
      case 'LEFT':
        setScreen('lobby');
        setGameState(null);
        setRoundResult(null);
        setHint(null);
        setLocalSeat(null);
        localSeatRef.current = null;
        prevPhaseRef.current = null;
        fetchTableInfo();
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
    chatMessages,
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
    switchCards: () => { setHint(null); sendMessage('SWITCH_CARDS'); },
    keepCards: () => { setHint(null); sendMessage('KEEP_CARDS'); },
    requestSwitchHint: () => sendMessage('SWITCH_HINT_REQUEST'),
    newRound: () => { setRoundResult(null); setHint(null); sendMessage('NEW_ROUND'); },
    leaveTable: () => sendMessage('LEAVE'),
    sendChat: (message) => sendMessage('CHAT', { message }),
  };
}
