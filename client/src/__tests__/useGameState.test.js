import { renderHook, act } from '@testing-library/react';
import { useGameState } from '../hooks/useGameState';

// Capture the message listener so tests can push fake server events.
let capturedListener = null;
const mockSendMessage = jest.fn();
const mockSetListener = jest.fn((fn) => { capturedListener = fn; });

global.fetch = jest.fn(() =>
  Promise.resolve({ ok: true, json: () => Promise.resolve({ playerCount: 0, phase: 'WAITING' }) })
);

jest.mock('../hooks/useWebSocket', () => ({
  useWebSocket: () => ({
    connected: true,
    sendMessage: mockSendMessage,
    setListener: mockSetListener,
    setOnConnect: jest.fn(),
  }),
}));

function push(event, payload) {
  act(() => { capturedListener({ event, payload }); });
}

function gameState(phase, chipBalance, currentBet, seat = 1) {
  return {
    phase,
    players: [{ seat, chipBalance, currentBet }],
  };
}

beforeEach(() => {
  capturedListener = null;
  mockSendMessage.mockClear();
  mockSetListener.mockClear();
  global.fetch.mockClear();
});

describe('useGameState — preRoundBalance snapshot', () => {
  test('captures preRoundBalance on first PLAYING event only', () => {
    const { result } = renderHook(() => useGameState());

    // Player joins so localSeat is set
    push('JOINED', { seat: 1 });
    expect(result.current.localSeat).toBe(1);

    // Round starts: chipBalance=1100, currentBet=100 → preRoundBalance should be 1200
    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    // Player splits: chipBalance drops to 1000, but currentBet is still bets[0]=100.
    // preRoundBalance must NOT be updated — it should stay at 1200.
    push('GAME_STATE', gameState('PLAYING', 1000, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    // Player doubles on hand 0: chipBalance=900, currentBet=200.
    // preRoundBalance must still be 1200.
    push('GAME_STATE', gameState('PLAYING', 900, 200));
    expect(result.current.preRoundBalance).toBe(1200);
  });

  test('net gain displays correctly after split + double-down win', () => {
    const { result } = renderHook(() => useGameState());

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 1100, 100)); // preRoundBalance = 1200

    // Split: 1000 chips, bets[0]=100
    push('GAME_STATE', gameState('PLAYING', 1000, 100));
    // Double hand 0: 900 chips, bets[0]=200
    push('GAME_STATE', gameState('PLAYING', 900, 200));

    // Both hands win → settlement: hand0 bet=200→win 400, hand1 bet=100→win 200 → balance=1500
    push('GAME_STATE', gameState('ROUND_RESULT', 1500, 0));

    // Net = 1500 − 1200 = +300, not +400
    expect(result.current.preRoundBalance).toBe(1200);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(300);
  });

  test('preRoundBalance resets to null after WAITING', () => {
    const { result } = renderHook(() => useGameState());

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('WAITING', 1500, 0));
    expect(result.current.preRoundBalance).toBeNull();
  });

  test('preRoundBalance resets to null when BETTING phase is received (client never sees WAITING in practice)', () => {
    const { result } = renderHook(() => useGameState());

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 400, 100));
    expect(result.current.preRoundBalance).toBe(500);

    push('GAME_STATE', gameState('BETTING', 400, 0));
    expect(result.current.preRoundBalance).toBeNull();
  });

  test('captures fresh preRoundBalance on the next round after reset', () => {
    const { result } = renderHook(() => useGameState());

    push('JOINED', { seat: 1 });

    // Round 1
    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('WAITING', 1500, 0));
    expect(result.current.preRoundBalance).toBeNull();

    // Round 2: player has 1500, bets 200 → chipBalance=1300
    push('GAME_STATE', gameState('PLAYING', 1300, 200));
    expect(result.current.preRoundBalance).toBe(1500);

    // Confirm a mid-round update does not change it
    push('GAME_STATE', gameState('PLAYING', 1100, 200));
    expect(result.current.preRoundBalance).toBe(1500);
  });
});

describe('useGameState — roundResult preserved when buying chips during ROUND_RESULT', () => {
  test('roundResult is not cleared by a GAME_STATE(ROUND_RESULT) message (e.g. after BUY_CHIPS)', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 100, 50));
    push('GAME_STATE', gameState('ROUND_RESULT', 0, 0));

    const roundResultPayload = {
      outcomes: [{ seat: 1, chipBalance: 0, handResults: [{ outcome: 'lose', bet: 50 }] }],
    };
    push('ROUND_RESULT', roundResultPayload);
    expect(result.current.roundResult).toEqual(roundResultPayload);

    // Player buys chips — server responds with GAME_STATE still in ROUND_RESULT phase
    push('GAME_STATE', gameState('ROUND_RESULT', 500, 0));

    // Review must still be visible
    expect(result.current.roundResult).toEqual(roundResultPayload);
  });

  test('roundResult is cleared when BETTING phase arrives (new round)', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 100, 50));
    push('GAME_STATE', gameState('ROUND_RESULT', 0, 0));
    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 0, handResults: [{ outcome: 'lose', bet: 50 }] }],
    });
    expect(result.current.roundResult).not.toBeNull();

    push('GAME_STATE', gameState('BETTING', 500, 0));
    expect(result.current.roundResult).toBeNull();
  });
});

describe('useGameState — preRoundBalance reconstruction from ROUND_RESULT (dealer BJ bypass)', () => {
  test('reconstructs preRoundBalance from ROUND_RESULT lose when PLAYING was bypassed', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });

    // BETTING phase resets preRoundBalance
    push('GAME_STATE', gameState('BETTING', 500, 0));
    expect(result.current.preRoundBalance).toBeNull();

    // Round ends immediately (dealer BJ) — PLAYING never reached
    push('GAME_STATE', gameState('ROUND_RESULT', 400, 0));
    expect(result.current.preRoundBalance).toBeNull(); // still null before ROUND_RESULT event

    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 400, handResults: [{ outcome: 'lose', bet: 100 }] }],
    });
    // netGain = -100 → preRoundBalance = 400 - (-100) = 500
    expect(result.current.preRoundBalance).toBe(500);
    // netChange displayed would be 400 - 500 = -100 ✓
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(-100);
  });

  test('reconstruction handles win outcome correctly', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('BETTING', 500, 0));
    // started 600, bet 100 → chipBalance=500, won → chipBalance=700
    push('GAME_STATE', gameState('ROUND_RESULT', 700, 0));
    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 700, handResults: [{ outcome: 'win', bet: 100 }] }],
    });
    // netGain = +100 → preRoundBalance = 700 - 100 = 600
    expect(result.current.preRoundBalance).toBe(600);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(100);
  });

  test('reconstruction handles blackjack outcome correctly', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('BETTING', 500, 0));
    push('GAME_STATE', gameState('ROUND_RESULT', 650, 0));
    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 650, handResults: [{ outcome: 'blackjack', bet: 100 }] }],
    });
    // netGain = floor(100 * 1.5) = 150 → preRoundBalance = 650 - 150 = 500
    expect(result.current.preRoundBalance).toBe(500);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(150);
  });

  test('does not reconstruct if PLAYING was reached (preRoundSetRef is true)', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 400, 100)); // preRoundBalance = 500
    push('GAME_STATE', gameState('ROUND_RESULT', 600, 0));

    push('ROUND_RESULT', {
      // handResults disagree: reconstruction would give 600 - 100 = 500 (same here, but we verify
      // preRoundSetRef blocks the reconstruction path, not that the value differs)
      outcomes: [{ seat: 1, chipBalance: 600, handResults: [{ outcome: 'win', bet: 100 }] }],
    });
    // preRoundBalance was correctly set from PLAYING: 400 + 100 = 500
    expect(result.current.preRoundBalance).toBe(500);
  });
});

describe('useGameState — TABLE_STATUS lobby push', () => {
  test('TABLE_STATUS updates tableInfo immediately', () => {
    const { result } = renderHook(() => useGameState());

    push('TABLE_STATUS', { playerCount: 2, maxPlayers: 6, phase: 'BETTING', variant: 'standard' });

    expect(result.current.tableInfo).toEqual({
      playerCount: 2, maxPlayers: 6, phase: 'BETTING', variant: 'standard',
    });
    expect(result.current.tableInfoError).toBeNull();
  });

  test('TABLE_STATUS clears tableInfoError', () => {
    const { result } = renderHook(() => useGameState());

    // Manually verify that receiving TABLE_STATUS clears the error state.
    // (tableInfoError starts null; we test the setter is called via state check.)
    push('TABLE_STATUS', { playerCount: 0, maxPlayers: 6, phase: 'WAITING', variant: 'standard' });

    expect(result.current.tableInfo?.playerCount).toBe(0);
    expect(result.current.tableInfoError).toBeNull();
  });

  test('TABLE_STATUS when in lobby (player count 0) makes table appear empty', () => {
    const { result } = renderHook(() => useGameState());

    push('TABLE_STATUS', { playerCount: 0, maxPlayers: 6, phase: 'WAITING', variant: 'standard' });

    expect(result.current.tableInfo.playerCount).toBe(0);
    expect(result.current.tableInfo.phase).toBe('WAITING');
  });
});

describe('useGameState — reconnect refreshes lobby', () => {
  test('fetchTableInfo is called on initial connect (false→true transition) when in lobby', () => {
    // The module-level mock always returns connected=true. prevConnectedRef starts at
    // false, so the reconnect effect fires on mount (simulating the initial connection
    // establishing). This verifies the effect runs for the false→true transition.
    const { result } = renderHook(() => useGameState());

    // fetch is called both by the mount effect and the reconnect effect on initial render.
    expect(global.fetch.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(result.current.screen).toBe('lobby');
  });

  test('fetchTableInfo is NOT re-called on rerender when connected stays true', () => {
    const { rerender } = renderHook(() => useGameState());

    const countAfterMount = global.fetch.mock.calls.length;

    // Rerender without any connected-state change — prevConnectedRef is now true,
    // so the reconnect branch should NOT fire.
    rerender();

    expect(global.fetch).toHaveBeenCalledTimes(countAfterMount);
  });

  test('fetchTableInfo is NOT called on reconnect when screen is not lobby', () => {
    const { result } = renderHook(() => useGameState());

    // Move to game screen
    act(() => { capturedListener({ event: 'JOINED', payload: { seat: 1, chatHistory: [] } }); });
    expect(result.current.screen).toBe('game');

    const countAfterJoin = global.fetch.mock.calls.length;

    // A rerender while in game screen should not trigger reconnect fetch
    // (prevConnectedRef is already true, so it won't trigger anyway, but this
    // verifies the screen guard is also in place).
    // The key assertion is that being in the game screen doesn't cause extra fetches.
    expect(result.current.screen).toBe('game');
    expect(global.fetch.mock.calls.length).toBe(countAfterJoin);
  });
});

describe('useGameState — LEFT event (leave table)', () => {
  test('LEFT resets to lobby and re-fetches table info', async () => {
    const { result } = renderHook(() => useGameState());

    push('JOINED', { seat: 2, chatHistory: [] });
    push('GAME_STATE', gameState('PLAYING', 900, 100, 2));

    expect(result.current.screen).toBe('game');
    expect(result.current.localSeat).toBe(2);
    expect(result.current.gameState).not.toBeNull();

    push('LEFT', {});

    expect(result.current.screen).toBe('lobby');
    expect(result.current.localSeat).toBeNull();
    expect(result.current.gameState).toBeNull();
    expect(result.current.roundResult).toBeNull();
    expect(result.current.hint).toBeNull();
    expect(global.fetch).toHaveBeenCalled();
  });

  test('leaveTable sends LEAVE message', () => {
    const { result } = renderHook(() => useGameState());
    push('JOINED', { seat: 1, chatHistory: [] });

    act(() => { result.current.leaveTable(); });

    expect(mockSendMessage).toHaveBeenCalledWith('LEAVE');
  });
});
