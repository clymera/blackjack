const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(6000);

function c(rank, suit = 'hearts') { return new Card(suit, rank); }

function makeStackedShoe(cards, { threshold = 0.75 } = {}) {
  const total = cards.length;
  const pile = [...cards].reverse();
  const discard = [];
  let dealtCount = 0;
  let reshuffled = false;
  return {
    deal() { dealtCount++; return pile.pop(); },
    returnCards(returned) { discard.push(...returned); },
    needsReshuffle() { return dealtCount / total >= threshold; },
    shuffle() {
      pile.push(...discard.reverse());
      discard.length = 0;
      dealtCount = 0;
      reshuffled = true;
    },
    cardsRemaining() { return pile.length; },
    totalCards() { return total; },
    numDecks() { return 1; },
    reshuffleThreshold() { return threshold; },
    runningCount() { return 0; },
    trueCount() { return 0; },
    get wasReshuffled() { return reshuffled; },
  };
}

function startServer(shoe) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet();
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => {
      resolve({ httpServer, port: httpServer.address().port, tableManager });
    });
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
    const t = setTimeout(() => reject(new Error(`timeout collecting — got ${msgs.length}/${count}`)), 4000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Helpers to drive both clients through join → buy chips → bet → PLAYING.
// Returns the GAME_STATE(PLAYING) for client1.
async function joinBothClients(client1, client2, port) {
  client1 = client1 || await openClient(port);
  client2 = client2 || await openClient(port);

  // client2 is unseated when client1 joins an empty table, so it receives
  // TABLE_STATUS. Drain it before client2 sends its own JOIN.
  const p2StatusDrain = collectMsgs(client2, 1);
  action(client1, 'JOIN', { name: 'Alice' });
  await Promise.all([
    collectMsgs(client1, 2), // JOINED + GAME_STATE(BETTING)
    p2StatusDrain,           // TABLE_STATUS (empty→1 player)
  ]);
  const p1W = collectMsgs(client1, 1); // PLAYER_JOINED
  action(client2, 'JOIN', { name: 'Bob' });
  await collectMsgs(client2, 2); // JOINED + GAME_STATE(BETTING) (1→2, no TABLE_STATUS)
  await p1W;
}

async function buyChipsBoth(client1, client2) {
  // client1 buys → both get GAME_STATE
  const [c1b1, c2b1] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client1, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([c1b1, c2b1]);

  // client2 buys → both get GAME_STATE
  const [c1b2, c2b2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client2, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([c1b2, c2b2]);
}

async function startRoundBoth(client1, client2) {
  // client1 bets → not allBetsPlaced → GAME_STATE(BETTING) for both
  const [c1b1, c2b1] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client1, 'PLACE_BET', { amount: 10 });
  await Promise.all([c1b1, c2b1]);

  // client2 bets → allBetsPlaced → GAME_STATE(PLAYING) for both
  const [c1b2, c2b2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client2, 'PLACE_BET', { amount: 10 });
  const [msgs1] = await Promise.all([c1b2, c2b2]);
  return msgs1[0]; // GAME_STATE(PLAYING)
}

// 2-player shoe with extra cards so dealer can always complete its turn.
// P1=K+5=15, P2=7+9=16, Dealer=8+4=12→K(bust). P1 can HIT once (Q→25 or won't matter).
// 10 cards total, well beyond the 6 needed for initial deal.
function twoPlayerShoe() {
  return makeStackedShoe([
    c('K'), c('7'), c('8'),           // P1C1, P2C1, DC1
    c('5'), c('9'), c('4'),           // P1C2, P2C2, DC2
    c('Q'), c('K', 'diamonds'),       // extra cards for dealer/P1 hit
    c('J'), c('2'),                   // more safety cards
  ]);
}

// ── join flow ─────────────────────────────────────────────────────────────────

describe('Multiplayer — join flow', () => {
  let httpServer, port, client1, client2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(twoPlayerShoe()));
    client1 = await openClient(port);
    client2 = await openClient(port);
  });

  afterAll(async () => {
    client1.close();
    client2.close();
    await stopServer(httpServer);
  });

  test('first player receives JOINED with seat and shoeInfo', async () => {
    // client2 is unseated when client1 joins the empty table → gets TABLE_STATUS.
    // Drain it concurrently to avoid polluting client2's buffer for the next test.
    const p2StatusDrain = collectMsgs(client2, 1);
    action(client1, 'JOIN', { name: 'Alice' });
    const [[joined]] = await Promise.all([
      collectMsgs(client1, 2), // JOINED + GAME_STATE(BETTING)
      p2StatusDrain,           // TABLE_STATUS (drain)
    ]);
    expect(joined.event).toBe('JOINED');
    expect(joined.payload.seat).toBe(1);
    expect(joined.payload.name).toBe('Alice');
    expect(joined.payload.shoeInfo).toBeDefined();
  });

  test('second player receives JOINED; first player receives PLAYER_JOINED', async () => {
    // client2 joins (table 1→2, not empty) — no TABLE_STATUS. Buffer is clean.
    const p1Waiter = collectMsgs(client1, 1); // will receive PLAYER_JOINED
    action(client2, 'JOIN', { name: 'Bob' });
    const [c2msgs, [playerJoined]] = await Promise.all([
      collectMsgs(client2, 2), // JOINED + GAME_STATE(BETTING)
      p1Waiter,
    ]);
    const joined2 = c2msgs[0];
    expect(joined2.event).toBe('JOINED');
    expect(joined2.payload.seat).toBe(2);
    expect(playerJoined.event).toBe('PLAYER_JOINED');
    expect(playerJoined.payload.name).toBe('Bob');
    expect(playerJoined.payload.seat).toBe(2);
  });

  test('JOINED payload includes all seated players', async () => {
    const hs = http.createServer();
    const tbl2 = new Table({ shoe: twoPlayerShoe(), ruleSet: new GameRuleSet() });
    const tm2 = new TableManager(tbl2);
    new WebSocketServer({ httpServer: hs, tableManager: tm2 });
    await new Promise(r => hs.listen(0, r));
    const pp = hs.address().port;
    const ca = await openClient(pp);
    const cb = await openClient(pp);
    // cb is unseated when ca joins empty table → gets TABLE_STATUS. Drain it.
    const cbStatusDrain = collectMsgs(cb, 1);
    action(ca, 'JOIN', { name: 'Eve' });
    await Promise.all([
      collectMsgs(ca, 2), // JOINED + GAME_STATE(BETTING)
      cbStatusDrain,      // TABLE_STATUS (drain)
    ]);
    const caWait = collectMsgs(ca, 1); // PLAYER_JOINED
    action(cb, 'JOIN', { name: 'Frank' });
    const [joined] = await collectMsgs(cb, 2); // JOINED + GAME_STATE(BETTING) (1→2, no TABLE_STATUS)
    await caWait;
    expect(joined.payload.players).toHaveLength(2);
    expect(joined.payload.players.map(p => p.name)).toContain('Eve');
    expect(joined.payload.players.map(p => p.name)).toContain('Frank');
    ca.close();
    cb.close();
    await stopServer(hs);
  });
});

// ── BETTING → PLACE_BET starts round for all players ─────────────────────────

describe('Multiplayer — all bets placed starts round for all players', () => {
  let httpServer, port, client1, client2, gameStateAfterBets;
  const SHOE = [
    c('K'), c('7'), c('8'),
    c('5'), c('9'), c('4'),
    c('Q'), c('K', 'diamonds'), c('J'), c('2'),
  ];

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(makeStackedShoe(SHOE)));
    client1 = await openClient(port);
    client2 = await openClient(port);

    await joinBothClients(client1, client2, port);
    await buyChipsBoth(client1, client2);
    gameStateAfterBets = await startRoundBoth(client1, client2);
  });

  afterAll(async () => {
    client1.close();
    client2.close();
    await stopServer(httpServer);
  });

  test('all bets placed broadcasts GAME_STATE(PLAYING) to all players', () => {
    expect(gameStateAfterBets.event).toBe('GAME_STATE');
    expect(gameStateAfterBets.payload.phase).toBe('PLAYING');
    expect(gameStateAfterBets.payload.activeSeat).toBe(1);
  });

  test('both players have 2 cards each after bets placed', () => {
    expect(gameStateAfterBets.payload.players).toHaveLength(2);
    expect(gameStateAfterBets.payload.players[0].cards).toHaveLength(2);
    expect(gameStateAfterBets.payload.players[1].cards).toHaveLength(2);
  });

  test('shoeInfo reflects cards dealt to ALL players (not just one)', () => {
    const { shoeInfo } = gameStateAfterBets.payload;
    expect(shoeInfo.totalCards).toBe(SHOE.length);
    expect(shoeInfo.cardsRemaining).toBe(SHOE.length - 6);
  });
});

// ── GAME_STATE broadcast on HIT ───────────────────────────────────────────────

describe('Multiplayer — all players receive GAME_STATE broadcast on HIT', () => {
  let httpServer, port, client1, client2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(makeStackedShoe([
      c('K'), c('7'), c('8'),
      c('5'), c('9'), c('4'),
      c('Q'),                   // P1 HIT → K+5+Q=25 (bust)
      c('K', 'diamonds'),       // dealer hit → 8+4+K=22 (bust)
      c('J'), c('2'),           // safety cards
    ])));
    client1 = await openClient(port);
    client2 = await openClient(port);

    await joinBothClients(client1, client2, port);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);
  });

  afterAll(async () => {
    client1.close();
    client2.close();
    await stopServer(httpServer);
  });

  test('P1\'s HIT sends GAME_STATE to both P1 and P2', async () => {
    const c1Waiter = collectMsgs(client1, 1);
    const c2Waiter = collectMsgs(client2, 1);

    action(client1, 'HIT');

    const [[msg1], [msg2]] = await Promise.all([c1Waiter, c2Waiter]);
    expect(msg1.event).toBe('GAME_STATE');
    expect(msg2.event).toBe('GAME_STATE');
    const p1 = msg1.payload.players.find(p => p.seat === 1);
    expect(p1.cards.length).toBe(3);
    expect(p1.status).toBe('bust');
    expect(msg1.payload.activeSeat).toBe(2);
  });
});

// ── PLAYER_LEFT mid-round ─────────────────────────────────────────────────────

describe('Multiplayer — PLAYER_LEFT broadcast', () => {
  let httpServer, port, client1, client2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(makeStackedShoe([
      c('K'), c('7'), c('8'),
      c('5'), c('9'), c('4'),
      c('Q'), c('K', 'diamonds'), c('J'), c('2'),
    ])));
    client1 = await openClient(port);
    client2 = await openClient(port);

    await joinBothClients(client1, client2, port);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);
  });

  afterAll(async () => {
    client2.close();
    await stopServer(httpServer);
  });

  test('P2 receives PLAYER_DISCONNECTED when P1 disconnects mid-round (seat held)', async () => {
    const c2Waiter = collectMsgs(client2, 1);
    client1.close();
    const [msg] = await c2Waiter;
    expect(msg.event).toBe('PLAYER_DISCONNECTED');
    expect(msg.payload.seat).toBe(1);
  });
});

// ── SHOE_RESHUFFLED broadcasts to all ─────────────────────────────────────────

describe('Multiplayer — SHOE_RESHUFFLED reaches all players', () => {
  // 14-card shoe, threshold=0.5 → triggers reshuffle when 7 cards dealt (after round 1).
  // Round 1: P1=K+9=19, P2=7+J=17, Dealer=8+4=12→K(d)(bust). 7 cards total.
  // dealtCount=7, 7/14=0.5 → needsReshuffle=true before round 2.
  const round1 = [c('K'), c('7'), c('8'), c('9'), c('J'), c('4'), c('K', 'diamonds')];
  const round2 = [c('Q'), c('6'), c('9', 'diamonds'), c('8', 'clubs'), c('J', 'spades'), c('5'), c('K', 'clubs')];
  const shoe = makeStackedShoe([...round1, ...round2], { threshold: 0.5 });

  let httpServer, port, client1, client2;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client1 = await openClient(port);
    client2 = await openClient(port);

    await joinBothClients(client1, client2, port);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);

    // P1 stands → P2 becomes active
    const [s1a, s1b] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'STAND');
    await Promise.all([s1a, s1b]);

    // P2 stands → dealer runs (bust) → GAME_STATE + ROUND_RESULT for both
    const [e1, e2] = [collectMsgs(client1, 2), collectMsgs(client2, 2)];
    action(client2, 'STAND');
    await Promise.all([e1, e2]);
    // dealtCount is now 7 (6 initial + 1 dealer hit), needsReshuffle=true
  });

  afterAll(async () => {
    client1.close();
    client2.close();
    await stopServer(httpServer);
  });

  test('SHOE_RESHUFFLED is broadcast to all players when threshold crossed on next bets', async () => {
    // NEW_ROUND → GAME_STATE(BETTING) for both (auto-start)
    const [c1New, c2New] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'NEW_ROUND');
    await Promise.all([c1New, c2New]);

    // c1 PLACE_BET → GAME_STATE(BETTING) for both (not allBetsPlaced yet)
    const [c1Bet1, c2Bet1] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'PLACE_BET', { amount: 10 });
    await Promise.all([c1Bet1, c2Bet1]);

    // c2 PLACE_BET → allBetsPlaced → reshuffle → SHOE_RESHUFFLED + GAME_STATE for both
    const [c1Bet2, c2Bet2] = [collectMsgs(client1, 2), collectMsgs(client2, 2)];
    action(client2, 'PLACE_BET', { amount: 10 });
    const [msgs1, msgs2] = await Promise.all([c1Bet2, c2Bet2]);

    const reshuffle1 = msgs1.find(m => m.event === 'SHOE_RESHUFFLED');
    const reshuffle2 = msgs2.find(m => m.event === 'SHOE_RESHUFFLED');
    expect(reshuffle1).toBeDefined();
    expect(reshuffle2).toBeDefined();
    expect(reshuffle1.payload.cardsRemaining).toBe(shoe.totalCards());
    expect(reshuffle2.payload.cardsRemaining).toBe(shoe.totalCards());
    expect(shoe.wasReshuffled).toBe(true);
  });
});

// ── Stale state reset on last-player disconnect ───────────────────────────────

describe('Multiplayer — last player disconnect resets stale phase', () => {
  function makeRoundShoe() {
    // P=K+5=15 (stands), D=7+K=17 → player loses; enough cards for a second round
    return makeStackedShoe([
      c('K'), c('7'), c('5'), c('K', 'diamonds'),
      c('9'), c('6'), c('8'), c('4'),
    ]);
  }

  async function runToRoundResult(port) {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1); // GAME_STATE(BETTING)
    action(client, 'PLACE_BET', { amount: 10 });
    await collectMsgs(client, 1); // GAME_STATE(PLAYING)
    action(client, 'STAND');
    await collectMsgs(client, 2); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT
    return client;
  }

  test('next joiner starts fresh BETTING after solo player disconnects in ROUND_RESULT', async () => {
    const { httpServer, port } = await startServer(makeRoundShoe());
    const client1 = await runToRoundResult(port);

    // Disconnect while in ROUND_RESULT
    await new Promise(resolve => {
      client1.once('close', resolve);
      client1.close();
    });
    await new Promise(r => setTimeout(r, 50)); // let the server process close

    // New player joins — should get WAITING→BETTING, not stuck in ROUND_RESULT
    const client2 = await openClient(port);
    action(client2, 'JOIN', { name: 'Bob' });
    const [joined, gameState] = await collectMsgs(client2, 2);
    expect(joined.event).toBe('JOINED');
    expect(gameState.event).toBe('GAME_STATE');
    expect(gameState.payload.phase).toBe('BETTING');

    client2.close();
    await stopServer(httpServer);
  });

  test('next joiner starts fresh BETTING after solo player disconnects in BETTING', async () => {
    const { httpServer, port } = await startServer(makeRoundShoe());
    const client1 = await openClient(port);

    action(client1, 'JOIN', { name: 'Alice' });
    await collectMsgs(client1, 2); // JOINED + GAME_STATE(BETTING)
    // Disconnect while still in BETTING (no bet placed)
    await new Promise(resolve => {
      client1.once('close', resolve);
      client1.close();
    });
    await new Promise(r => setTimeout(r, 50));

    const client2 = await openClient(port);
    action(client2, 'JOIN', { name: 'Bob' });
    const [joined, gameState] = await collectMsgs(client2, 2);
    expect(joined.event).toBe('JOINED');
    expect(gameState.event).toBe('GAME_STATE');
    expect(gameState.payload.phase).toBe('BETTING');

    client2.close();
    await stopServer(httpServer);
  });

  test('remaining player is unaffected when one of two disconnects in ROUND_RESULT', async () => {
    const { httpServer, port } = await startServer(twoPlayerShoe());

    const client1 = await openClient(port);
    const client2 = await openClient(port);

    await joinBothClients(client1, client2, port);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);

    // Drive both players to stand so round ends
    const [s1a, s1b] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'STAND');
    await Promise.all([s1a, s1b]);

    const [e1, e2] = [collectMsgs(client1, 2), collectMsgs(client2, 2)];
    action(client2, 'STAND');
    await Promise.all([e1, e2]);
    // Both in ROUND_RESULT

    // client1 disconnects — client2 gets PLAYER_DISCONNECTED (seat held for 10 min)
    const c2Disconn = collectMsgs(client2, 1);
    client1.close();
    await c2Disconn;

    action(client2, 'NEW_ROUND');
    const [gs] = await collectMsgs(client2, 1);
    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.phase).toBe('BETTING');

    client2.close();
    await stopServer(httpServer);
  });
});

// ── TABLE_FULL ────────────────────────────────────────────────────────────────

describe('Multiplayer — TABLE_FULL', () => {
  let httpServer, port, clients;

  beforeAll(async () => {
    const hs = http.createServer();
    const ruleSet = new GameRuleSet();
    const cards = Array.from({ length: 60 }, (_, i) =>
      c(['2', '3', '4', '5', '6', '7', '8', '9', 'K', 'Q'][i % 10])
    );
    const sh = makeStackedShoe(cards);
    const tbl = new Table({ shoe: sh, ruleSet, maxSeats: 6 });
    const tm = new TableManager(tbl);
    new WebSocketServer({ httpServer: hs, tableManager: tm });
    await new Promise(r => hs.listen(0, r));
    port = hs.address().port;
    httpServer = hs;
    clients = [];
  });

  afterAll(async () => {
    for (const cl of clients) cl.close();
    await stopServer(httpServer);
  });

  test('7th JOIN returns TABLE_FULL', async () => {
    for (let i = 1; i <= 6; i++) {
      const cl = await openClient(port);
      clients.push(cl);
      action(cl, 'JOIN', { name: `P${i}` });
      const [joined] = await collectMsgs(cl, 2); // JOINED + GAME_STATE(BETTING)
      expect(joined.event).toBe('JOINED');
    }

    const extra = await openClient(port);
    clients.push(extra);
    action(extra, 'JOIN', { name: 'TooMany' });
    const [msg] = await collectMsgs(extra, 1);
    expect(msg.event).toBe('TABLE_FULL');
  });
});
