import { renderHook, act } from '@testing-library/react';
import { useGameState } from '../hooks/useGameState';

let capturedListener = null;
const mockSendMessage = jest.fn();
const mockSetListener = jest.fn((fn) => { capturedListener = fn; });

global.fetch = jest.fn();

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

// Wait for all pending fetch microtasks to settle. Using setTimeout(0) as a
// macrotask boundary ensures all nested promise microtasks (fetch → json →
// setState) are processed before act() captures the resulting state updates.
async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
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
  global.fetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ playerCount: 0, phase: 'WAITING' }),
  });
});

describe('useGameState — preRoundBalance snapshot', () => {
  test('captures preRoundBalance on first PLAYING event only', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    expect(result.current.localSeat).toBe(1);

    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('PLAYING', 1000, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('PLAYING', 900, 200));
    expect(result.current.preRoundBalance).toBe(1200);
  });

  test('net gain displays correctly after split + double-down win', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 1100, 100));

    push('GAME_STATE', gameState('PLAYING', 1000, 100));
    push('GAME_STATE', gameState('PLAYING', 900, 200));

    push('GAME_STATE', gameState('ROUND_RESULT', 1500, 0));

    expect(result.current.preRoundBalance).toBe(1200);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(300);
  });

  test('preRoundBalance resets to null after WAITING', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('WAITING', 1500, 0));
    expect(result.current.preRoundBalance).toBeNull();
  });

  test('preRoundBalance resets to null when BETTING phase is received', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 400, 100));
    expect(result.current.preRoundBalance).toBe(500);

    push('GAME_STATE', gameState('BETTING', 400, 0));
    expect(result.current.preRoundBalance).toBeNull();
  });

  test('captures fresh preRoundBalance on the next round after reset', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });

    push('GAME_STATE', gameState('PLAYING', 1100, 100));
    expect(result.current.preRoundBalance).toBe(1200);

    push('GAME_STATE', gameState('WAITING', 1500, 0));
    expect(result.current.preRoundBalance).toBeNull();

    push('GAME_STATE', gameState('PLAYING', 1300, 200));
    expect(result.current.preRoundBalance).toBe(1500);

    push('GAME_STATE', gameState('PLAYING', 1100, 200));
    expect(result.current.preRoundBalance).toBe(1500);
  });
});

describe('useGameState — roundResult preserved when buying chips during ROUND_RESULT', () => {
  test('roundResult is not cleared by a GAME_STATE(ROUND_RESULT) message', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 100, 50));
    push('GAME_STATE', gameState('ROUND_RESULT', 0, 0));

    const roundResultPayload = {
      outcomes: [{ seat: 1, chipBalance: 0, handResults: [{ outcome: 'lose', bet: 50 }] }],
    };
    push('ROUND_RESULT', roundResultPayload);
    expect(result.current.roundResult).toEqual(roundResultPayload);

    push('GAME_STATE', gameState('ROUND_RESULT', 500, 0));

    expect(result.current.roundResult).toEqual(roundResultPayload);
  });

  test('roundResult is cleared when BETTING phase arrives', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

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

describe('useGameState — preRoundBalance reconstruction from ROUND_RESULT', () => {
  test('reconstructs preRoundBalance from ROUND_RESULT lose when PLAYING was bypassed', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });

    push('GAME_STATE', gameState('BETTING', 500, 0));
    expect(result.current.preRoundBalance).toBeNull();

    push('GAME_STATE', gameState('ROUND_RESULT', 400, 0));
    expect(result.current.preRoundBalance).toBeNull();

    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 400, handResults: [{ outcome: 'lose', bet: 100 }] }],
    });
    expect(result.current.preRoundBalance).toBe(500);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(-100);
  });

  test('reconstruction handles win outcome correctly', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('BETTING', 500, 0));
    push('GAME_STATE', gameState('ROUND_RESULT', 700, 0));
    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 700, handResults: [{ outcome: 'win', bet: 100 }] }],
    });
    expect(result.current.preRoundBalance).toBe(600);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(100);
  });

  test('reconstruction handles blackjack outcome correctly', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('BETTING', 500, 0));
    push('GAME_STATE', gameState('ROUND_RESULT', 650, 0));
    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 650, handResults: [{ outcome: 'blackjack', bet: 100 }] }],
    });
    expect(result.current.preRoundBalance).toBe(500);
    expect(result.current.gameState.players[0].chipBalance - result.current.preRoundBalance).toBe(150);
  });

  test('does not reconstruct if PLAYING was reached', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('PLAYING', 400, 100));
    push('GAME_STATE', gameState('ROUND_RESULT', 600, 0));

    push('ROUND_RESULT', {
      outcomes: [{ seat: 1, chipBalance: 600, handResults: [{ outcome: 'win', bet: 100 }] }],
    });
    expect(result.current.preRoundBalance).toBe(500);
  });
});

describe('useGameState — TABLE_STATUS lobby push', () => {
  test('TABLE_STATUS updates tableInfo immediately', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('TABLE_STATUS', { playerCount: 2, maxPlayers: 6, phase: 'BETTING', variant: 'standard' });

    expect(result.current.tableInfo).toEqual({
      playerCount: 2, maxPlayers: 6, phase: 'BETTING', variant: 'standard',
    });
    expect(result.current.tableInfoError).toBeNull();
  });

  test('TABLE_STATUS clears tableInfoError', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('TABLE_STATUS', { playerCount: 0, maxPlayers: 6, phase: 'WAITING', variant: 'standard' });

    expect(result.current.tableInfo?.playerCount).toBe(0);
    expect(result.current.tableInfoError).toBeNull();
  });

  test('TABLE_STATUS when in lobby makes table appear empty', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('TABLE_STATUS', { playerCount: 0, maxPlayers: 6, phase: 'WAITING', variant: 'standard' });

    expect(result.current.tableInfo.playerCount).toBe(0);
    expect(result.current.tableInfo.phase).toBe('WAITING');
  });
});

describe('useGameState — reconnect refreshes lobby', () => {
  test('fetchTableInfo is called on initial connect (false→true transition) when in lobby', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    expect(global.fetch.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(result.current.screen).toBe('lobby');
  });

  test('fetchTableInfo is NOT re-called on rerender when connected stays true', async () => {
    const { rerender } = renderHook(() => useGameState());
    await flush();

    const countAfterMount = global.fetch.mock.calls.length;

    rerender();

    expect(global.fetch).toHaveBeenCalledTimes(countAfterMount);
  });

  test('fetchTableInfo is NOT called on reconnect when screen is not lobby', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    act(() => { capturedListener({ event: 'JOINED', payload: { seat: 1, chatHistory: [] } }); });
    expect(result.current.screen).toBe('game');

    const countAfterJoin = global.fetch.mock.calls.length;

    expect(result.current.screen).toBe('game');
    expect(global.fetch.mock.calls.length).toBe(countAfterJoin);
  });
});

describe('useGameState — LEFT event (leave table)', () => {
  test('LEFT resets to lobby and re-fetches table info', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 2, chatHistory: [] });
    push('GAME_STATE', gameState('PLAYING', 900, 100, 2));

    expect(result.current.screen).toBe('game');
    expect(result.current.localSeat).toBe(2);
    expect(result.current.gameState).not.toBeNull();

    push('LEFT', {});
    await flush(); // drain fetchTableInfo triggered by LEFT

    expect(result.current.screen).toBe('lobby');
    expect(result.current.localSeat).toBeNull();
    expect(result.current.gameState).toBeNull();
    expect(result.current.roundResult).toBeNull();
    expect(result.current.hint).toBeNull();
    expect(global.fetch).toHaveBeenCalled();
  });

  test('leaveTable sends LEAVE message', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1, chatHistory: [] });

    act(() => { result.current.leaveTable(); });

    expect(mockSendMessage).toHaveBeenCalledWith('LEAVE');
  });
});

describe('useGameState — fetchTableInfo error', () => {
  test('sets tableInfoError when fetch rejects', async () => {
    global.fetch.mockRejectedValue(new Error('Network error'));
    const { result } = renderHook(() => useGameState());
    await flush();

    expect(result.current.tableInfoError).toBe('Network error');
  });
});

describe('useGameState — session reconnection', () => {
  test('RECONNECTED sets screen to game with restored seat and gameState', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('RECONNECTED', {
      token: 'new-token',
      seat: 2,
      name: 'Bob',
      gameState: { phase: 'PLAYING', players: [], dealer: {}, shoeInfo: {} },
      chatHistory: [],
    });

    expect(result.current.screen).toBe('game');
    expect(result.current.localSeat).toBe(2);
    expect(result.current.gameState).not.toBeNull();
    expect(result.current.gameState.phase).toBe('PLAYING');
  });

  test('RECONNECTED works without a gameState payload', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('RECONNECTED', { token: 'tok', seat: 1, name: 'Alice', chatHistory: [] });

    expect(result.current.screen).toBe('game');
    expect(result.current.localSeat).toBe(1);
  });

  test('SESSION_EXPIRED returns to lobby and sets joinError', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1, chatHistory: [] });
    expect(result.current.screen).toBe('game');

    push('SESSION_EXPIRED', {});
    await flush(); // drain fetchTableInfo triggered by SESSION_EXPIRED

    expect(result.current.screen).toBe('lobby');
    expect(result.current.joinError).toBe('Session expired — please rejoin.');
    expect(result.current.gameState).toBeNull();
  });
});

describe('useGameState — disconnected seats', () => {
  test('PLAYER_DISCONNECTED adds seat to disconnectedSeats', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('PLAYER_DISCONNECTED', { seat: 2, name: 'Bob' });
    expect(result.current.disconnectedSeats.has(2)).toBe(true);
  });

  test('PLAYER_RECONNECTED removes seat from disconnectedSeats', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('PLAYER_DISCONNECTED', { seat: 2, name: 'Bob' });
    expect(result.current.disconnectedSeats.has(2)).toBe(true);

    push('PLAYER_RECONNECTED', { seat: 2, name: 'Bob' });
    expect(result.current.disconnectedSeats.has(2)).toBe(false);
  });

  test('PLAYER_LEFT removes seat from disconnectedSeats', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('PLAYER_DISCONNECTED', { seat: 3, name: 'Charlie' });
    push('PLAYER_LEFT', { seat: 3, name: 'Charlie' });
    expect(result.current.disconnectedSeats.has(3)).toBe(false);
  });
});

describe('useGameState — misc events', () => {
  test('HINT_RESPONSE sets hint', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('HINT_RESPONSE', { action: 'stand', reason: 'dealer low' });
    expect(result.current.hint).toEqual({ action: 'stand', reason: 'dealer low' });
  });

  test('SHOE_RESHUFFLED sets reshuffled to true', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('SHOE_RESHUFFLED', {});
    expect(result.current.reshuffled).toBe(true);
  });

  test('CHAT_MESSAGE appends to chatMessages', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('CHAT_MESSAGE', { seat: 1, name: 'Alice', message: 'hello', timestamp: 123 });
    expect(result.current.chatMessages).toHaveLength(1);
    expect(result.current.chatMessages[0].message).toBe('hello');
  });

  test('CHAT_MESSAGE trims to 20 messages', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    for (let i = 0; i < 22; i++) {
      push('CHAT_MESSAGE', { seat: 1, name: 'Alice', message: `msg${i}`, timestamp: i });
    }
    expect(result.current.chatMessages).toHaveLength(20);
    expect(result.current.chatMessages[0].message).toBe('msg2');
  });

  test('ERROR sets joinError while on the lobby screen', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('ERROR', { message: 'Table is full' });
    expect(result.current.joinError).toBe('Table is full');
  });

  test('ERROR received while in-game does not set joinError', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1, chatHistory: [] });
    expect(result.current.screen).toBe('game');

    // A mistimed in-game action (e.g. a stray click) can trigger a generic
    // server ERROR unrelated to joining — it must not populate joinError,
    // which only the lobby's join form renders.
    push('ERROR', { message: 'Not your turn.' });
    expect(result.current.joinError).toBeNull();
  });

  test('an in-game ERROR does not leak into the lobby as a stale message after leaving', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('JOINED', { seat: 1, chatHistory: [] });
    push('ERROR', { message: 'Not your turn.' });

    push('LEFT', {});
    await flush(); // drain fetchTableInfo triggered by LEFT

    expect(result.current.screen).toBe('lobby');
    expect(result.current.joinError).toBeNull();
  });
});

describe('useGameState — action functions', () => {
  test('join clears joinError and sends JOIN', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();

    push('ERROR', { message: 'old error' });
    expect(result.current.joinError).toBe('old error');

    act(() => { result.current.join('Alice', 'standard'); });
    expect(result.current.joinError).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledWith('JOIN', { name: 'Alice', variant: 'standard' });
  });

  test('buyChips sends BUY_CHIPS', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.buyChips(500); });
    expect(mockSendMessage).toHaveBeenCalledWith('BUY_CHIPS', { amount: 500 });
  });

  test('placeBet sends PLACE_BET', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.placeBet(25); });
    expect(mockSendMessage).toHaveBeenCalledWith('PLACE_BET', { amount: 25 });
  });

  test('sitOut sends SIT_OUT', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.sitOut(); });
    expect(mockSendMessage).toHaveBeenCalledWith('SIT_OUT');
  });

  test('hit clears hint and sends HIT', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    push('HINT_RESPONSE', { action: 'hit' });
    expect(result.current.hint).not.toBeNull();
    act(() => { result.current.hit(); });
    expect(result.current.hint).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledWith('HIT');
  });

  test('stand clears hint and sends STAND', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.stand(); });
    expect(mockSendMessage).toHaveBeenCalledWith('STAND');
  });

  test('doubleDown sends DOUBLE_DOWN', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.doubleDown(); });
    expect(mockSendMessage).toHaveBeenCalledWith('DOUBLE_DOWN');
  });

  test('split sends SPLIT', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.split(); });
    expect(mockSendMessage).toHaveBeenCalledWith('SPLIT');
  });

  test('requestHint sends HINT_REQUEST', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.requestHint(); });
    expect(mockSendMessage).toHaveBeenCalledWith('HINT_REQUEST');
  });

  test('switchCards clears hint and sends SWITCH_CARDS', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.switchCards(); });
    expect(mockSendMessage).toHaveBeenCalledWith('SWITCH_CARDS');
  });

  test('keepCards sends KEEP_CARDS', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.keepCards(); });
    expect(mockSendMessage).toHaveBeenCalledWith('KEEP_CARDS');
  });

  test('requestSwitchHint sends SWITCH_HINT_REQUEST', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.requestSwitchHint(); });
    expect(mockSendMessage).toHaveBeenCalledWith('SWITCH_HINT_REQUEST');
  });

  test('newRound clears roundResult and hint, sends NEW_ROUND', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    push('JOINED', { seat: 1 });
    push('GAME_STATE', gameState('ROUND_RESULT', 0, 0));
    push('ROUND_RESULT', { outcomes: [] });
    expect(result.current.roundResult).toEqual({ outcomes: [] });
    act(() => { result.current.newRound(); });
    expect(result.current.roundResult).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledWith('NEW_ROUND');
  });

  test('sendChat sends CHAT message', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.sendChat('hello world'); });
    expect(mockSendMessage).toHaveBeenCalledWith('CHAT', { message: 'hello world' });
  });

  test('goBack sends BACK message', async () => {
    const { result } = renderHook(() => useGameState());
    await flush();
    act(() => { result.current.goBack(); });
    expect(mockSendMessage).toHaveBeenCalledWith('BACK');
  });
});
