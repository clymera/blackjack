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
const INACTIVITY_MS  = 600;
const SEAT_HOLD_MS   = 400; // shorter than INACTIVITY_MS to test sequence
const IDLE_HOLD_MS   = 500; // idle hold window used in idle-hold tests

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

function startServer(shoe, { idleHoldMs, inactivityTimeoutMs } = {}) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet();
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    const wss = new WebSocketServer({
      httpServer,
      tableManager,
      inactivityTimeoutMs: inactivityTimeoutMs ?? INACTIVITY_MS,
      seatHoldMs: SEAT_HOLD_MS,
      idleHoldMs: idleHoldMs ?? IDLE_HOLD_MS,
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

// Waits for the first message matching `predicate`, ignoring (and not
// consuming past) any others — needed when multiple unrelated broadcasts
// (e.g. two players' inactivity timers firing together) can interleave.
function waitForMsg(client, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out waiting for matching message')), timeoutMs);
    function onMsg(data) {
      const m = JSON.parse(data);
      if (predicate(m)) { clearTimeout(t); resolve(m); return; }
      client.once('message', onMsg);
    }
    client.once('message', onMsg);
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
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // P1 bets. Drain the immediate GAME_STATE(BETTING) first, then wait for timer events.
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([nextMsg(p1), nextMsg(p2)]);

    // After draining, register for PLAYER_INACTIVE + GAME_STATE(PLAYING) from P2's timeout.
    const p1after = collectMsgs(p1, 2);
    const p2after = collectMsgs(p2, 2);
    const [msgs1] = await Promise.all([p1after, p2after]);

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

  test('a bet arriving just as its own seat is auto-sat-out does not crash the server', async () => {
    const { httpServer, port, wss } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Deterministically simulate both players' 30s betting timeouts having
    // *just* fired (rather than racing real timers) — both are sitting out,
    // neither has bet yet.
    wss._onInactivityTimeout(1);
    wss._onInactivityTimeout(2);

    // Simulate the race: P1's PLACE_BET was already in flight when their own
    // timeout landed, so it's processed immediately after they were marked
    // sitting out. Previously, _allBetsPlaced() counted this stale bet even
    // though every seat was sitting out, and Table.startRound() would throw
    // ("No active players — all are sitting out") — an uncaught exception
    // that crashed the whole process (every table, every player) in
    // production.
    // Match specifically on the outcome we expect (or an ERROR) rather than
    // the first GAME_STATE/ERROR seen — the two _onInactivityTimeout calls
    // above already queued their own (still-BETTING) broadcasts to p1.
    const response = waitForMsg(
      p1, m => m.event === 'ERROR' || (m.event === 'GAME_STATE' && m.payload.phase === 'PLAYING'),
    );
    action(p1, 'PLACE_BET', { amount: 10 });
    const gs = await response;

    // The bet counts as proof of activity: P1 is un-sat-out and the round
    // starts with them playing (P2 remains sitting out).
    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.phase).toBe('PLAYING');
    const alice = gs.payload.players.find(p => p.name === 'Alice');
    expect(alice.sittingOut).toBe(false);
    expect(alice.isInactive).toBe(false);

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

    const [msgs1] = await Promise.all([p1after, p2after]);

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

// ── Idle seat hold ────────────────────────────────────────────────────────────

describe('Inactivity — idle seat hold', () => {
  test('sole inactive player is not removed immediately — seat held for idle hold window', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Loner' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    // Inactivity fires → PLAYER_INACTIVE + GAME_STATE, but no LEFT yet
    const [inactive, gs] = await collectMsgs(client, 2);
    expect(inactive.event).toBe('PLAYER_INACTIVE');

    // Seat is still held — player not removed
    expect(tableManager.table.getOccupiedSeats()).toContain(1);

    // GAME_STATE includes idleHoldDeadline so the client can show a countdown
    const loner = gs.payload.players.find(p => p.name === 'Loner');
    expect(typeof loner.idleHoldDeadline).toBe('number');
    expect(loner.idleHoldDeadline).toBeGreaterThan(Date.now());

    client.close();
    await stopServer(httpServer);
  });

  test('idle hold expires → player receives LEFT and table resets', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Loner' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    // Wait for PLAYER_INACTIVE + GAME_STATE (inactivity timeout fires first)
    await collectMsgs(client, 2);

    // Once idle hold expires: TABLE_STATUS (unseated socket gets lobby push) then LEFT
    const [tableStatus, left] = await collectMsgs(client, 2);
    expect(tableStatus.event).toBe('TABLE_STATUS');
    expect(left.event).toBe('LEFT');

    expect(tableManager.table.getOccupiedSeats().length).toBe(0);
    expect(tableManager.table.phase).toBe('WAITING');

    client.close();
    await stopServer(httpServer);
  });

  test('player returns (BACK) within idle hold — seat restored, no LEFT sent', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Loner' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    // Wait for inactivity to fire
    await collectMsgs(client, 2); // PLAYER_INACTIVE + GAME_STATE

    // Player comes back
    action(client, 'BACK');
    const [gs] = await collectMsgs(client, 2); // GAME_STATE + PLAYER_BACK (order may vary)

    // Should not be inactive anymore
    const loner = gs.payload ? gs.payload.players?.find(p => p.name === 'Loner') : null;
    if (loner) expect(loner.isInactive).toBe(false);

    // Seat still occupied
    expect(tableManager.table.getOccupiedSeats()).toContain(1);

    // No LEFT should arrive (idle hold was cancelled)
    let gotLeft = false;
    await new Promise(resolve => {
      const t = setTimeout(resolve, IDLE_HOLD_MS + 100);
      client.once('message', (data) => {
        if (JSON.parse(data).event === 'LEFT') { gotLeft = true; clearTimeout(t); resolve(); }
      });
    });
    expect(gotLeft).toBe(false);

    client.close();
    await stopServer(httpServer);
  });

  test('new player can join during idle hold; idle player auto-sits-out each round', async () => {
    const shoe = makeStackedShoe([
      c('K'), c('7'), c('5'), c('9'), c('3'), c('K', 'diamonds'),
    ]);
    const { httpServer, tableManager, port } = await startServer(shoe);

    // Sole player joins, buys chips, then goes idle
    const loner = await openClient(port);
    action(loner, 'JOIN', { name: 'Loner' });
    await collectMsgs(loner, 2); // JOINED + GAME_STATE(BETTING)
    action(loner, 'BUY_CHIPS', { amount: 500 });
    await nextMsg(loner); // GAME_STATE

    // Wait for inactivity timeout to fire
    await collectMsgs(loner, 2); // PLAYER_INACTIVE + GAME_STATE

    // New player joins while loner is idle
    const newbie = await openClient(port);
    const lonerJoinEvt = nextMsg(loner); // loner gets PLAYER_JOINED
    action(newbie, 'JOIN', { name: 'Newbie' });
    const [newbieMsgs] = await Promise.all([collectMsgs(newbie, 2), lonerJoinEvt]);

    const gs = newbieMsgs.find(m => m.event === 'GAME_STATE');
    expect(gs).toBeDefined();

    // Both seats occupied
    expect(tableManager.table.getOccupiedSeats().length).toBe(2);

    // Loner is sitting out (idle)
    const lonerState = gs.payload.players.find(p => p.name === 'Loner');
    expect(lonerState.sittingOut).toBe(true);
    expect(lonerState.isInactive).toBe(true);

    loner.close();
    newbie.close();
    await stopServer(httpServer);
  });

  test('inactive player in multi-player game is removed after idle hold expires', async () => {
    const { httpServer, tableManager, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // P1 bets, P2 does not — P2 times out and is marked inactive
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([nextMsg(p1), nextMsg(p2)]); // GAME_STATE(BETTING after P1 bet)
    await Promise.all([collectMsgs(p1, 2), collectMsgs(p2, 2)]); // PLAYER_INACTIVE + GAME_STATE(PLAYING)

    // P2 is inactive but still seated
    expect(tableManager.table.getOccupiedSeats()).toContain(2);
    expect(tableManager.table.getPlayer(2).isInactive).toBe(true);

    // After the round finishes P1 stands, goes to ROUND_RESULT
    const [r1, r2] = [collectMsgs(p1, 2), collectMsgs(p2, 2)];
    action(p1, 'STAND');
    await Promise.all([r1, r2]); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT

    // Wait for idle hold to expire — P2 receives PLAYER_LEFT (P1) then LEFT (P2)
    const p2Left = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('P2 LEFT never arrived')), IDLE_HOLD_MS + 2000);
      function onMsg(data) {
        const m = JSON.parse(data);
        if (m.event === 'LEFT') { clearTimeout(t); resolve(m); }
        else p2.once('message', onMsg);
      }
      p2.once('message', onMsg);
    });
    const p1PlayerLeft = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('PLAYER_LEFT never arrived on P1')), IDLE_HOLD_MS + 2000);
      function onMsg(data) {
        const m = JSON.parse(data);
        if (m.event === 'PLAYER_LEFT') { clearTimeout(t); resolve(m); }
        else p1.once('message', onMsg);
      }
      p1.once('message', onMsg);
    });

    const [left, playerLeft] = await Promise.all([p2Left, p1PlayerLeft]);
    expect(left.event).toBe('LEFT');
    expect(playerLeft.payload.seat).toBe(2);

    // P2 removed; P1 still at table
    expect(tableManager.table.getOccupiedSeats()).not.toContain(2);
    expect(tableManager.table.getOccupiedSeats()).toContain(1);

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });
});

// ── Round result inactivity ───────────────────────────────────────────────────

describe('Inactivity — round result timeout', () => {
  // Reaches ROUND_RESULT with two active, freshly-bet players using twoPlayerShoe.
  async function reachRoundResult(port) {
    const { p1, p2 } = await setupTwoPlayers(port);

    // Both bet → PLAYING
    const [b1, b2] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([b1, b2]);
    const [b3, b4] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p2, 'PLACE_BET', { amount: 10 });
    await Promise.all([b3, b4]); // GAME_STATE(PLAYING)

    // P1 stands → P2's turn
    const [s1, s2] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'STAND');
    await Promise.all([s1, s2]);

    // P2 stands → dealer busts → ROUND_RESULT + ROUND_RESULT event
    const [rr1, rr2] = [collectMsgs(p1, 2), collectMsgs(p2, 2)];
    action(p2, 'STAND');
    await Promise.all([rr1, rr2]);

    return { p1, p2 };
  }

  test('players who do not click New Round are marked inactive after timeout', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await reachRoundResult(port);

    const inactiveEvents = [];
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Did not receive 2 PLAYER_INACTIVE events')), INACTIVITY_MS * 4);
      function onMsg(data) {
        const m = JSON.parse(data);
        if (m.event === 'PLAYER_INACTIVE') {
          inactiveEvents.push(m);
          if (inactiveEvents.length === 2) { clearTimeout(t); resolve(); return; }
        }
        p1.once('message', onMsg);
      }
      p1.once('message', onMsg);
    });

    expect(inactiveEvents).toHaveLength(2);
    const seats = inactiveEvents.map(m => m.payload.seat).sort();
    expect(seats).toEqual([1, 2]);
    inactiveEvents.forEach(m => expect(m.payload.phase).toBe('ROUND_RESULT'));

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('clicking New Round before timeout cancels timers and starts new betting phase', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await reachRoundResult(port);

    // Immediately click New Round before timers fire
    const [n1, n2] = [nextMsg(p1), nextMsg(p2)];
    action(p1, 'NEW_ROUND');
    const [g1] = await Promise.all([n1, n2]);

    expect(g1.payload.phase).toBe('BETTING');
    const alice = g1.payload.players.find(p => p.name === 'Alice');
    const bob = g1.payload.players.find(p => p.name === 'Bob');
    expect(alice.isInactive).toBe(false);
    expect(alice.sittingOut).toBe(false);
    expect(bob.isInactive).toBe(false);
    expect(bob.sittingOut).toBe(false);

    p1.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('clicking "I\'m Back" after a ROUND_RESULT timeout gives a fresh window, not a ~1s stale one', async () => {
    // A generous window makes the difference between the buggy stale-deadline
    // behaviour (re-fires after a hardcoded ~1s floor, since the shared
    // ROUND_RESULT deadline that just marked them inactive is already past)
    // and a correct fresh window (re-fires a full window later) easy to see.
    // Both players' timers fire ~together, so filter on seat rather than
    // assuming message order/count (avoids racing P2's own broadcasts).
    const freshWindowMs = 2500;
    const { httpServer, port } = await startServer(twoPlayerShoe(), { inactivityTimeoutMs: freshWindowMs });
    const { p1, p2 } = await reachRoundResult(port);

    try {
      await waitForMsg(p1, m => m.event === 'PLAYER_INACTIVE' && m.payload.seat === 1, freshWindowMs * 2);

      // P1 clicks "I'm Back". Filter for a GAME_STATE that actually reflects
      // the reset (not just the next one) — P2's own timer fires around the
      // same moment and can broadcast an intervening GAME_STATE first.
      const backState = waitForMsg(
        p1, m => m.event === 'GAME_STATE' && m.payload.players.find(p => p.seat === 1)?.isInactive === false,
      );
      action(p1, 'BACK');
      await backState;

      // Well past the buggy ~1s floor, but comfortably before a fresh window
      // would elapse — P1 must not have been re-marked inactive yet.
      const reinactivated = await waitForMsg(
        p1, m => m.event === 'PLAYER_INACTIVE' && m.payload.seat === 1, freshWindowMs * 0.65,
      ).then(() => true, () => false);

      expect(reinactivated).toBe(false);
    } finally {
      p1.close();
      p2.close();
      await stopServer(httpServer);
    }
  });

  test('buying chips during ROUND_RESULT gives a fresh window instead of leaving the original deadline in place', async () => {
    const windowMs = 3000;
    const { httpServer, port } = await startServer(twoPlayerShoe(), { inactivityTimeoutMs: windowMs });
    const { p1, p2 } = await reachRoundResult(port);

    try {
      // Buy chips shortly before the original deadline would fire.
      await new Promise(r => setTimeout(r, windowMs - 200));
      const buyState = waitForMsg(p1, m => m.event === 'GAME_STATE');
      action(p1, 'BUY_CHIPS', { amount: 100 });
      await buyState;

      // Comfortably past where the original deadline would have fired, but
      // well before a fresh full window from the BUY_CHIPS moment would elapse.
      const stayedActive = await waitForMsg(
        p1, m => m.event === 'PLAYER_INACTIVE' && m.payload.seat === 1, 1800,
      ).then(() => false, () => true);

      expect(stayedActive).toBe(true);
    } finally {
      p1.close();
      p2.close();
      await stopServer(httpServer);
    }
  });
});

// ── Disconnection seat hold ───────────────────────────────────────────────────

describe('Inactivity — disconnect seat hold', () => {
  test('P2 receives PLAYER_DISCONNECTED when P1 disconnects; seat is held', async () => {
    const { httpServer, tableManager: tm, port } = await startServer(twoPlayerShoe());
    const { p1, p2 } = await setupTwoPlayers(port);

    // Register listener BEFORE disconnect so we catch the first message
    const c2event = nextMsg(p2);
    p1.close();
    const disconnMsg = await c2event;

    expect(disconnMsg.event).toBe('PLAYER_DISCONNECTED');
    expect(disconnMsg.payload.name).toBe('Alice');

    // Seat 1 should still be held
    expect(tm.table.getOccupiedSeats()).toContain(1);

    p2.close();
    await stopServer(httpServer);
  });

  test('player can rejoin with token before inactivity fires', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());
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
