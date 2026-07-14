import { useState, useEffect, useRef, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';
import { WS_URL, API_URL } from '../config';

const TOKEN_KEY = 'bj_session_token';

export function useGameState() {
  const { connected, sendMessage, setListener, setOnConnect } = useWebSocket(WS_URL);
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
  const [disconnectedSeats, setDisconnectedSeats] = useState(new Set());
  const reshuffleTimer = useRef(null);
  const localSeatRef = useRef(null);
  const prevPhaseRef = useRef(null);
  const prevConnectedRef = useRef(false);
  const screenRef = useRef('lobby');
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

  useEffect(() => { fetchTableInfo(); }, [fetchTableInfo]);

  useEffect(() => { screenRef.current = screen; }, [screen]);

  useEffect(() => {
    if (connected && !prevConnectedRef.current && screenRef.current === 'lobby') {
      fetchTableInfo();
    }
    prevConnectedRef.current = connected;
  }, [connected, fetchTableInfo]);

  // On every WebSocket (re)connect: attempt REJOIN if we have a saved token and
  // were in-game. The server responds with RECONNECTED or SESSION_EXPIRED.
  useEffect(() => {
    setOnConnect(() => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (token && screenRef.current === 'game') {
        sendMessage('REJOIN', { token });
      }
    });
  }, [setOnConnect, sendMessage]);

  useEffect(() => {
    setListener((msg) => {
      switch (msg.event) {
      case 'JOINED':
        localStorage.setItem(TOKEN_KEY, msg.payload.token);
        setScreen('game');
        setJoinError(null);
        setLocalSeat(msg.payload.seat);
        localSeatRef.current = msg.payload.seat;
        setChatMessages(msg.payload.chatHistory ?? []);
        setDisconnectedSeats(new Set());
        break;

      case 'RECONNECTED':
        // Fresh token issued after successful rejoin
        localStorage.setItem(TOKEN_KEY, msg.payload.token);
        setScreen('game');
        setJoinError(null);
        setLocalSeat(msg.payload.seat);
        localSeatRef.current = msg.payload.seat;
        if (msg.payload.gameState) {
          setGameState(msg.payload.gameState);
          prevPhaseRef.current = msg.payload.gameState.phase;
        }
        setChatMessages(msg.payload.chatHistory ?? []);
        break;

      case 'SESSION_EXPIRED':
        localStorage.removeItem(TOKEN_KEY);
        setScreen('lobby');
        setGameState(null);
        setJoinError('Session expired — please rejoin.');
        fetchTableInfo();
        break;

      case 'ERROR':
        // ERROR fires for any rejected action, not just JOIN — e.g. a mistimed
        // in-game click can send "Not your turn." while screen is 'game'.
        // joinError is only ever rendered by the lobby's join form, so only
        // capture it here when we're actually looking at that screen;
        // otherwise a stale in-game error would sit in state and reappear as
        // a confusing, unrelated message the next time the player lands back
        // in the lobby (e.g. after leaving the table).
        if (screenRef.current === 'lobby') setJoinError(msg.payload.message);
        break;

      case 'GAME_STATE': {
        const gs = msg.payload;
        setGameState(gs);
        setHint(null);
        if (gs.phase !== 'ROUND_RESULT' && gs.phase !== 'ENDED') setRoundResult(null);
        if (gs.phase === 'BETTING' || gs.phase === 'WAITING') {
          setPreRoundBalance(null);
          preRoundSetRef.current = false;
        }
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
        if (!preRoundSetRef.current) {
          const meOutcome = msg.payload.outcomes?.find(o => o.seat === localSeatRef.current);
          if (meOutcome?.handResults?.length) {
            const netGain = meOutcome.handResults.reduce((total, h) => {
              const freeBet = h.freeBetAmount || 0;
              const realBet = h.bet - freeBet;
              if (h.outcome === 'win')       return total + h.bet;
              if (h.outcome === 'blackjack') return total + Math.floor(h.bet * 1.5);
              if (h.outcome === 'lose')      return total - realBet;
              return total;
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

      case 'PLAYER_DISCONNECTED':
        setDisconnectedSeats(prev => new Set([...prev, msg.payload.seat]));
        break;

      case 'PLAYER_RECONNECTED':
        setDisconnectedSeats(prev => {
          const next = new Set(prev);
          next.delete(msg.payload.seat);
          return next;
        });
        break;

      case 'PLAYER_LEFT':
        setDisconnectedSeats(prev => {
          const next = new Set(prev);
          next.delete(msg.payload.seat);
          return next;
        });
        break;

      case 'LEFT':
        localStorage.removeItem(TOKEN_KEY);
        setScreen('lobby');
        setGameState(null);
        setRoundResult(null);
        setHint(null);
        setLocalSeat(null);
        localSeatRef.current = null;
        prevPhaseRef.current = null;
        setDisconnectedSeats(new Set());
        fetchTableInfo();
        break;
      }
    });
  }, [setListener, fetchTableInfo]);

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
    disconnectedSeats,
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
    zap: () => { setHint(null); sendMessage('ZAP'); },
    declineZap: () => { setHint(null); sendMessage('DECLINE_ZAP'); },
    newRound: () => { setRoundResult(null); setHint(null); sendMessage('NEW_ROUND'); },
    leaveTable: () => sendMessage('LEAVE'),
    sendChat: (message) => sendMessage('CHAT', { message }),
    goBack: () => sendMessage('BACK'),
  };
}
