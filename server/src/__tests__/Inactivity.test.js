/**
 * Inactivity & Reconnection tests.
 *
 * Each server uses short configurable timeouts so tests complete quickly
 * without fake timers. INACTIVITY_MS must be large enough that the async
 * test setup (WS connections, JOINs, chip buys) finishes before timers fire.
 */

const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(15000);

// Large enough for setup to complete; small enough for tests to be fast.
const INACTIVITY_MS = 600;
const SEAT_HOLD_MS  = 400; // shorter than INACTIVITY_MS to test sequence

function c(rank, suit = 'hearts') { return new Card(suit, rank); }

function makeStackedShoe(cards) {
  const total = cards.length;
  const pile = [...cards].reverse();
  return {
    deal() { return pile.pop(); },
    returnCards() {},
    needsReshuffle() { return false; },
    shuffle() {},
    cardsRemaining() { return pile.length; },
    totalCards() { return total; },
    numDecks() { return 1; },
    reshuffleThreshold() { return 0.75; },
    runningCount() { return 0; },
    trueCount() { return 0; },
  };
}

function startServer(shoe) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet();
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    const wss = new WebSocketServer({
      httpServer,
      tableManager,
      inactivityTimeoutMs: INACTIVITY_MS,
      seatHoldMs: SEAT_HOLD_MS,
    });
    httpServer.listen(0, () => resolve({ httpServer, tableManager, wss, port: httpServer.address().port }));
  });
}

function stopServer(s) { return new Promise(r => s.close(r)); }

function openClient(port) {
  return new Promise((resolve, reject) => {
    const client = new ws(`ws://localhost:${port}`);
    client.once('open', () => resolve(client));
    client.once('error', reject);
  });
}

function action(client, event, payload = {}) {
  client.send(JSON.stringify({ type: 'ACTION', event, payload }));
}

function nextMsg(client) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for message')), 5000);
    client.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data));
    });
  });
}

function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}`)), 5000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Drain messages from a client until no new message arrives within `idleMs`.
// Returns all collected messages.
function drainFor(client, idleMs) {
  return new Promise(resolve => {
    const msgs = [];
    let timer = null;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        client.removeListener('message', onMsg);
        resolve(msgs);
      }, idleMs);
    };
    const onMsg = (data) => {
      msgs.push(JSON.parse(data));
      reset();
    };
    client.on('message', onMsg);
    reset();
  });
}

// P1=K+5(15), P2=7+9(16), Dealer=8+4→K (bust)
function twoPlayerShoe() {
  return makeStackedShoe([
    c('K'), c('7'), c('8'),
    c('5'), c('9'), c('4'),
    c('Q'), c('K', 'diamonds'), c('J'), c('2'),
  ]);
}

// Helper: join two players, buy chips for both, return their clients
async function setupTwoPlayers(port) {
  const p1 = await openClient(port);
  const p2 = await openClient(port);

  // Collect P1's JOINED + GAME_STATE atomically to avoid a race with GAME_STATE.
  const p2drain = collectMsgs(p2, 1); // TABLE_STATUS to unseated P2
  action(p1, 'JOIN', { name: 'Alice' });
  const [[joined1]] = await Promise.all([collectMsgs(p1, 2), p2drain]);

  // P1 gets PLAYER_JOINED; P2 gets JOINED + GAME_STATE.
  const p1wait = collectMsgs(p1, 1);
  action(p2, 'JOIN', { name: 'Bob' });
  await Promise.all([collectMsgs(p2, 2), p1wait]);

  action(p1, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]);
  action(p2, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]);

  return { p1, p2, token1: joined1.payload.token };
}

// ── Session token ─────────────────────────────────────────────────────────────

describe('Inactivity — session token', () => {
  test('JOINED payload includes a session token', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Alice' });
    const [joined] = await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    expect(joined.event).toBe('JOINED');
    expect(typeof joined.payload.token).toBe('string');
    expect(joined.payload.token.length).toBeGreaterThan(10);

    client.close();
    await stopServer(httpServer);
  });

  test('REJOIN with valid token returns RECONNECTED with game state and new token', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const { p1, p2, token1 } = await setupTwoPlayers(port);
    const seat1 = 1;

    // P1 disconnects — P2 receives PLAYER_DISCONNECTED
    const c2event = nextMsg(p2);
    p1.close();
    await c2event;

    // P1 opens a new connection and REJOINs
    const p1new = await openClient(port);
    const c2reconn = nextMsg(p2);
    action(p1new, 'REJOIN', { token: token1 });
    const [reconnected, c2msg] = await Promise.all([nextMsg(p1new), c2reconn]);

    expect(reconnected.event).toBe('RECONNECTED');
    expect(reconnected.payload.seat).toBe(seat1);
    expect(reconnected.payload.name).toBe('Alice');
    expect(typeof reconnected.payload.token).toBe('string');
    expect(reconnected.payload.token).not.toBe(token1); // fresh token issued
    expect(reconnected.payload.gameState).toBeDefined();

    expect(c2msg.event).toBe('PLAYER_RECONNECTED');
    expect(c2msg.payload.name).toBe('Alice');

    p1new.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('REJOIN with invalid token returns SESSION_EXPIRED', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'REJOIN', { token: 'not-a-real-token' });
    const [msg] = await collectMsgs(client, 1);

    expect(msg.event).toBe('SESSION_EXPIRED');

    client.close();
    await stopServer(httpServer);
  });
});

// ── Betting inactivity ────────────────────────────────────────────────────────

describe('Inactivity — betting timeout', () => {
  test('player who does not bet in time is auto-sat-out and marked inactive', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // P1 bets. Drain the immediate GAME_STATE(BETTING) first, then wait for timer events.
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([nextMsg(p1), nextMsg(p2)]);

    // After draining, register for PLAYER_INACTIVE + GAME_STATE(PLAYING) from P2's timeout.
    const p1after = collectMsgs(p1, 2);
    const p2after = collectMsgs(p2, 2);
    const [msgs1, msgs2] = await Promise.all([p1after, p2after]);

    const inactive1 = msgs1.find(m => m.event === 'PLAYER_INACTIVE');
    expect(inactive1).toBeDefined();
    expect(inactive1.payload.seat).toBe(2); // P2 seat
    expect(inactive1.payload.phase).toBe('BETTING');

    // Round started because P1 bet + P2 auto-sat-out → allBetsPlaced
    const gs1 = msgs1.find(m => m.event === 'GAME_STATE');
    expect(gs1.payload.phase).toBe('PLAYING');

    const bob = gs1.payload.players.find(p => p.name === 'Bob');
    expect(bob.sittingOut).toBe(true);
    expect(bob.isInactive).toBe(true);

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('inactive player signals "I\'m back" during BETTING, re-enters next round', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Let P2 time out during BETTING
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([nextMsg(p1), nextMsg(p2)]); // drain intermediate GAME_STATE(BETTING)
    await Promise.all([collectMsgs(p1, 2), collectMsgs(p2, 2)]); // PLAYER_INACTIVE + GAME_STATE(PLAYING)

    // Finish round: P1 stands
    const [r1, r2] = [collectMsgs(p1, 2), collectMsgs(p2, 2)];
    action(p1, 'STAND');
    await Promise.all([r1, r2]); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT

    // P2 sends BACK (clears inactive, signals ready for next round)
    const [bk1, bk2] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p2, 'BACK');
    await Promise.all([bk1, bk2]); // PLAYER_BACK or GAME_STATE

    // P1 starts new round
    const [n1, n2] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'NEW_ROUND');
    const [[gs1], [gs2]] = await Promise.all([n1, n2]);

    expect(gs1.payload.phase).toBe('BETTING');
    const bob1 = gs1.payload.players.find(p => p.name === 'Bob');
    const bob2 = gs2.payload.players.find(p => p.name === 'Bob');
    expect(bob1.isInactive).toBe(false);
    expect(bob1.sittingOut).toBe(false);
    expect(bob2.isInactive).toBe(false);

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });
});

// ── Playing inactivity ────────────────────────────────────────────────────────

describe('Inactivity — playing timeout', () => {
  test('active player auto-stood after timeout; PLAYER_INACTIVE broadcast; turn advances', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Both bet → PLAYING (P1 is active, seat 1)
    const [b1, b2] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([b1, b2]);
    const [b3, b4] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p2, 'PLACE_BET', { amount: 10 });
    await Promise.all([b3, b4]); // GAME_STATE(PLAYING)

    expect(tableManager.table.activeSeat).toBe(1); // P1 acts first

    // Pre-register: PLAYER_INACTIVE + GAME_STATE broadcast after P1 times out
    const p1after = collectMsgs(p1, 2);
    const p2after = collectMsgs(p2, 2);

    const [msgs1, msgs2] = await Promise.all([p1after, p2after]);

    const inactive = msgs1.find(m => m.event === 'PLAYER_INACTIVE');
    expect(inactive).toBeDefined();
    expect(inactive.payload.seat).toBe(1);
    expect(inactive.payload.phase).toBe('PLAYING');

    const gs = msgs1.find(m => m.event === 'GAME_STATE');
    expect(gs).toBeDefined();
    expect(gs.payload.activeSeat).not.toBe(1); // turn advanced past P1

    const alice = gs.payload.players.find(p => p.name === 'Alice');
    expect(alice.isInactive).toBe(true);

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });
});

// ── Sole player removal ───────────────────────────────────────────────────────

describe('Inactivity — sole player removal', () => {
  test('sole player who does not bet is removed after inactivity timeout', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Loner' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    // Inactivity fires → PLAYER_INACTIVE + GAME_STATE + LEFT (sole inactive check removes player)
    const [inactive, _gs, left] = await collectMsgs(client, 3);
    expect(inactive.event).toBe('PLAYER_INACTIVE');
    expect(left.event).toBe('LEFT');

    expect(tableManager.table.getOccupiedSeats().length).toBe(0);
    expect(tableManager.table.phase).toBe('WAITING');

    client.close();
    await stopServer(httpServer);
  });
});

// ── Disconnection seat hold ───────────────────────────────────────────────────

describe('Inactivity — disconnect seat hold', () => {
  test('P2 receives PLAYER_DISCONNECTED when P1 disconnects; seat is held', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Register listener BEFORE disconnect so we catch the first message
    const c2event = nextMsg(p2);
    p1.close();
    const disconnMsg = await c2event;

    expect(disconnMsg.event).toBe('PLAYER_DISCONNECTED');
    expect(disconnMsg.payload.name).toBe('Alice');

    // Seat 1 should still be held
    expect(tableManager.table.getOccupiedSeats()).toContain(1);

    p2.close();
    await stopServer(httpServer);
  });

  test('player can rejoin with token before inactivity fires', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2, token1 } = await setupTwoPlayers(port);

    // P1 disconnects
    const c2disconn = nextMsg(p2);
    p1.close();
    await c2disconn; // PLAYER_DISCONNECTED

    // Reconnect immediately (within INACTIVITY_MS window)
    const p1new = await openClient(port);
    const c2reconn = nextMsg(p2);
    action(p1new, 'REJOIN', { token: token1 });
    const [reconnMsg] = await Promise.all([nextMsg(p1new), c2reconn]);

    expect(reconnMsg.event).toBe('RECONNECTED');
    expect(reconnMsg.payload.seat).toBe(1);
    expect(reconnMsg.payload.name).toBe('Alice');

    p1new.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('seat hold expires after seatHoldMs; PLAYER_LEFT eventually reaches remaining player', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Collect all messages c2 receives until PLAYER_LEFT arrives
    const c2leftProm = new Promise((resolve, reject) => {
      const msgs = [];
      const timeout = setTimeout(() => reject(new Error('PLAYER_LEFT never received')), 5000);
      function onMsg(data) {
        const m = JSON.parse(data);
        msgs.push(m);
        if (m.event === 'PLAYER_LEFT') {
          clearTimeout(timeout);
          p2.removeListener('message', onMsg);
          resolve(msgs);
        } else {
          p2.once('message', onMsg);
        }
      }
      p2.once('message', onMsg);
    });

    p1.close();
    const msgs = await c2leftProm;

    const types = msgs.map(m => m.event);
    expect(types).toContain('PLAYER_DISCONNECTED');
    expect(types).toContain('PLAYER_LEFT');
    // After seat hold, P1's seat freed
    expect(tableManager.table.getOccupiedSeats()).not.toContain(1);

    p2.close();
    await stopServer(httpServer);
  });
});
