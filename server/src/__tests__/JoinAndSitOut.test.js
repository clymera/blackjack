const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(6000);

function c(rank, suit = 'hearts') { return new Card(suit, rank); }

function makeStackedShoe(cards) {
  const total = cards.length;
  const pile = [...cards].reverse();
  const discard = [];
  return {
    deal() { return pile.pop(); },
    returnCards(returned) { discard.push(...returned); },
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
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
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

function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}`)), 4000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Round 1 (P1 only): P1=K+8=18, Dealer=7+K-d=17 → P1 wins (4 cards)
// Round 2 (P1+P2): 6 cards for initial deal (test ends at PLAYING, no further actions needed)
function joinDuringPlayShoe() {
  return makeStackedShoe([
    c('K'), c('7'), c('8'), c('K', 'diamonds'),
    c('9'), c('6'), c('3'), c('5'), c('4'), c('J'),
  ]);
}

// Two-player shoe: P1=K+5, P2=7+9, Dealer=8+4→K (bust)
function twoPlayerShoe() {
  return makeStackedShoe([
    c('K'), c('7'), c('8'),
    c('5'), c('9'), c('4'),
    c('Q'), c('K', 'diamonds'), c('J'), c('2'),
  ]);
}

// ── Join during PLAYING ───────────────────────────────────────────────────────

describe('JoinAndSitOut — join during PLAYING', () => {
  let httpServer, port, p1, p2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(joinDuringPlayShoe()));
    p1 = await openClient(port);
    p2 = await openClient(port);

    // P1 joins empty table → p2 (unseated) receives TABLE_STATUS. Drain it.
    const p2StatusDrain = collectMsgs(p2, 1);
    action(p1, 'JOIN', { name: 'Alice' });
    await Promise.all([
      collectMsgs(p1, 2), // JOINED + GAME_STATE(BETTING)
      p2StatusDrain,      // TABLE_STATUS (drain from p2 buffer)
    ]);
    action(p1, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(p1, 1); // GAME_STATE(BETTING)
    action(p1, 'PLACE_BET', { amount: 10 });
    await collectMsgs(p1, 1); // GAME_STATE(PLAYING)
  });

  afterAll(async () => {
    p1.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('joining during PLAYING: P2 gets JOINED+GAME_STATE(PLAYING), P1 gets PLAYER_JOINED', async () => {
    // Register P1 listener BEFORE JOIN fires to avoid the race where PLAYER_JOINED
    // arrives while no listener is registered (EventEmitter drops un-listened events).
    const p1Msg = collectMsgs(p1, 1);
    action(p2, 'JOIN', { name: 'Bob' });
    const [[pj], [joined, gs]] = await Promise.all([p1Msg, collectMsgs(p2, 2)]);

    expect(pj.event).toBe('PLAYER_JOINED');
    expect(pj.payload.name).toBe('Bob');

    expect(joined.event).toBe('JOINED');
    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.phase).toBe('PLAYING');
    const bob = gs.payload.players.find(p => p.name === 'Bob');
    expect(bob).toBeDefined();
    expect(bob.sittingOut).toBe(true); // auto-sat-out for current round
  });

  test('P2 can bet in the next round after joining during PLAYING', async () => {
    // Finish the current round: P1 stands
    const [p1gs, p2gs] = [collectMsgs(p1, 2), collectMsgs(p2, 2)];
    action(p1, 'STAND');
    await Promise.all([p1gs, p2gs]); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT for both

    // P1 starts new round → GAME_STATE(BETTING) for both
    const [p1new, p2new] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'NEW_ROUND');
    await Promise.all([p1new, p2new]);

    // P2 buys chips and bets → should trigger round once P1 also bets
    action(p2, 'BUY_CHIPS', { amount: 500 });
    const [p1buy, p2buy] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    await Promise.all([p1buy, p2buy]);

    action(p2, 'PLACE_BET', { amount: 10 });
    const [p1betGs, p2betGs] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    await Promise.all([p1betGs, p2betGs]); // GAME_STATE(BETTING) — not all bets placed yet

    action(p1, 'PLACE_BET', { amount: 10 });
    const [p1play, p2play] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    const [[gs1], [gs2]] = await Promise.all([p1play, p2play]);

    expect(gs1.payload.phase).toBe('PLAYING');
    expect(gs2.payload.phase).toBe('PLAYING');
    // Both players have 2 cards
    expect(gs1.payload.players).toHaveLength(2);
    expect(gs1.payload.players[0].cards).toHaveLength(2);
    expect(gs1.payload.players[1].cards).toHaveLength(2);
  });
});

// ── SIT_OUT ───────────────────────────────────────────────────────────────────

describe('JoinAndSitOut — SIT_OUT in two-player game', () => {
  let httpServer, port, p1, p2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(twoPlayerShoe()));
    p1 = await openClient(port);
    p2 = await openClient(port);

    // Both join
    action(p1, 'JOIN', { name: 'Alice' });
    await collectMsgs(p1, 2); // JOINED + GAME_STATE(BETTING)
    const p1w = collectMsgs(p1, 1); // PLAYER_JOINED
    action(p2, 'JOIN', { name: 'Bob' });
    await collectMsgs(p2, 2); // JOINED + GAME_STATE(BETTING)
    await p1w;

    // Both buy chips
    const [b1a, b1b] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'BUY_CHIPS', { amount: 500 });
    await Promise.all([b1a, b1b]);
    const [b2a, b2b] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p2, 'BUY_CHIPS', { amount: 500 });
    await Promise.all([b2a, b2b]);
  });

  afterAll(async () => {
    p1.close();
    p2.close();
    await stopServer(httpServer);
  });

  test('SIT_OUT broadcasts GAME_STATE with sittingOut=true on the player', async () => {
    const [p1gs, p2gs] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p2, 'SIT_OUT');
    const [[gs1], [gs2]] = await Promise.all([p1gs, p2gs]);
    expect(gs1.event).toBe('GAME_STATE');
    const bob = gs1.payload.players.find(p => p.name === 'Bob');
    expect(bob.sittingOut).toBe(true);
    expect(gs2.payload.players.find(p => p.name === 'Bob').sittingOut).toBe(true);
  });

  test('P1 bet starts round without P2 (P2 is sitting out)', async () => {
    const [p1gs, p2gs] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'PLACE_BET', { amount: 10 });
    const [[gs1], [gs2]] = await Promise.all([p1gs, p2gs]);
    expect(gs1.payload.phase).toBe('PLAYING');
    expect(gs2.payload.phase).toBe('PLAYING');
    // Only P1 has cards; P2 (sitting out) has none
    const alice = gs1.payload.players.find(p => p.name === 'Alice');
    const bob = gs1.payload.players.find(p => p.name === 'Bob');
    expect(alice.cards).toHaveLength(2);
    expect(bob.cards).toHaveLength(0);
  });

  test('ROUND_RESULT has no entry for sitting-out player', async () => {
    // Stand to end round
    const [p1res, p2res] = [collectMsgs(p1, 2), collectMsgs(p2, 2)];
    action(p1, 'STAND');
    const [[, rr1], [, rr2]] = await Promise.all([p1res, p2res]);
    expect(rr1.event).toBe('ROUND_RESULT');
    expect(rr1.payload.outcomes).toHaveLength(1);
    expect(rr1.payload.outcomes[0].name).toBe('Alice');
    expect(rr2.payload.outcomes).toHaveLength(1);
  });

  test('sittingOut resets after NEW_ROUND — P2 can bet next round', async () => {
    const [p1new, p2new] = [collectMsgs(p1, 1), collectMsgs(p2, 1)];
    action(p1, 'NEW_ROUND');
    const [[gs1], [gs2]] = await Promise.all([p1new, p2new]);
    expect(gs1.payload.phase).toBe('BETTING');
    const bob1 = gs1.payload.players.find(p => p.name === 'Bob');
    const bob2 = gs2.payload.players.find(p => p.name === 'Bob');
    expect(bob1.sittingOut).toBe(false);
    expect(bob2.sittingOut).toBe(false);
  });
});

// ── SIT_OUT edge cases ────────────────────────────────────────────────────────

describe('JoinAndSitOut — SIT_OUT edge cases', () => {
  let httpServer, port, solo;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(joinDuringPlayShoe()));
    solo = await openClient(port);
    action(solo, 'JOIN', { name: 'Alice' });
    await collectMsgs(solo, 2); // JOINED + GAME_STATE(BETTING)
  });

  afterAll(async () => { solo.close(); await stopServer(httpServer); });

  test('SIT_OUT as the only player returns ERROR', async () => {
    action(solo, 'SIT_OUT');
    const [msg] = await collectMsgs(solo, 1);
    expect(msg.event).toBe('ERROR');
  });

  test('SIT_OUT during PLAYING returns PHASE_ERROR', async () => {
    action(solo, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(solo, 1);
    action(solo, 'PLACE_BET', { amount: 10 });
    await collectMsgs(solo, 1); // GAME_STATE(PLAYING)

    action(solo, 'SIT_OUT');
    const [msg] = await collectMsgs(solo, 1);
    expect(msg.event).toBe('PHASE_ERROR');
    expect(msg.payload.currentPhase).toBe('PLAYING');
  });
});
