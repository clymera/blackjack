const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { Player } = require('../domain/Player');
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

function makeTable(cards) {
  const shoe = makeStackedShoe(cards);
  const table = new Table({ shoe, ruleSet: new GameRuleSet() });
  const p = new Player('Alice');
  p.chipBalance = 500;
  p.bets[0] = 50;
  table.addPlayer(p);
  return { table, p };
}

// ── Unit tests: dealer peek ───────────────────────────────────────────────────

describe('Table — dealer peek (US hole-card rule)', () => {
  test('dealer BJ with 10-value up card ends round immediately', () => {
    // P=[5,9]=14, D=[K,A]=BJ
    const { table } = makeTable([c('5'), c('K'), c('9'), c('A')]);
    table.startRound();

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.activeSeat).toBeNull();
    expect(table.getOutcome(1)).toBe('lose');
  });

  test('dealer BJ with Ace up card ends round immediately', () => {
    // P=[5,9]=14, D=[A,K]=BJ
    const { table } = makeTable([c('5'), c('A'), c('9'), c('K')]);
    table.startRound();

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.activeSeat).toBeNull();
    expect(table.getOutcome(1)).toBe('lose');
  });

  test('player BJ + dealer BJ → push, not lose', () => {
    // P=[A,K]=BJ, D=[K,A]=BJ
    const { table } = makeTable([c('A'), c('K'), c('K', 'diamonds'), c('A', 'diamonds')]);
    table.startRound();

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('push');
  });

  test('player non-BJ, player BJ in multi-seat — dealer BJ outcomes correct', () => {
    // Seat 1: [5,9]=14 → lose. Seat 2: [A,K]=BJ → push.
    // D=[K,A]=BJ
    // Deal order: P1-c1, P2-c1, D-c1, P1-c2, P2-c2, D-c2
    const shoe = makeStackedShoe([
      c('5'), c('A'), c('K'),             // P1-c1=5, P2-c1=A, D-c1=K (up card)
      c('9'), c('K', 'diamonds'),         // P1-c2=9, P2-c2=K(d) → P2=[A,K]=BJ
      c('A', 'diamonds'),                 // D-c2=A(d) → D=[K,A]=BJ
    ]);
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    const p1 = new Player('Alice');
    p1.chipBalance = 200; p1.bets[0] = 50;
    const p2 = new Player('Bob');
    p2.chipBalance = 200; p2.bets[0] = 50;
    table.addPlayer(p1);
    table.addPlayer(p2);
    table.startRound();

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('lose');   // p1: no BJ
    expect(table.getOutcome(2)).toBe('push');   // p2: BJ vs dealer BJ
  });

  test('dealer has 10-value up card but no BJ — play continues normally', () => {
    // P=[5,9]=14, D=[K,7]=17 — dealer peeks, no BJ, players act
    const { table } = makeTable([c('5'), c('K'), c('9'), c('7')]);
    table.startRound();

    expect(table.phase).toBe('PLAYING');
    expect(table.activeSeat).toBe(1);
  });

  test('dealer has Ace up card but no BJ — play continues normally', () => {
    // P=[5,9]=14, D=[A,7]=soft 18 — dealer peeks, no BJ, players act
    const { table } = makeTable([c('5'), c('A'), c('9'), c('7')]);
    table.startRound();

    expect(table.phase).toBe('PLAYING');
    expect(table.activeSeat).toBe(1);
  });

  test('dealer has 7 up — no peek, play continues', () => {
    // P=[5,9]=14, D=[7,K]=17 — no peek needed
    const { table } = makeTable([c('5'), c('7'), c('9'), c('K')]);
    table.startRound();

    expect(table.phase).toBe('PLAYING');
  });

  test('dealer has 2 up — no peek, play continues', () => {
    const { table } = makeTable([c('5'), c('2'), c('9'), c('K')]);
    table.startRound();

    expect(table.phase).toBe('PLAYING');
  });

  test('players cannot act when round ended via dealer peek', () => {
    // P=[5,9]=14, D=[K,A]=BJ
    const { table } = makeTable([c('5'), c('K'), c('9'), c('A')]);
    table.startRound();

    expect(() => table.playerHit(1)).toThrow('Not in playing phase');
    expect(() => table.playerStand(1)).toThrow('Not in playing phase');
  });

  test('cards are returned to shoe after dealer-peek round end', () => {
    const shoe = makeStackedShoe([c('5'), c('K'), c('9'), c('A')]);
    const discard = [];
    const wrappedShoe = { ...shoe, returnCards(cards) { discard.push(...cards); } };
    const table = new Table({ shoe: wrappedShoe, ruleSet: new GameRuleSet() });
    const p = new Player('Alice');
    p.chipBalance = 200; p.bets[0] = 50;
    table.addPlayer(p);
    table.startRound();

    // 2 player cards + 2 dealer cards
    expect(discard).toHaveLength(4);
  });
});

// ── WebSocket integration: dealer peek ───────────────────────────────────────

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
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}: ${msgs.map(m => m.event).join(',')}`)), 4000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

describe('WebSocket — dealer peek with 10-value up card', () => {
  // P=[5,9]=14, D=[K,A]=BJ → round ends immediately on PLACE_BET
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(
      makeStackedShoe([c('5'), c('K'), c('9'), c('A')])
    ));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1);
  });

  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('PLACE_BET immediately yields ROUND_RESULT when dealer has BJ', async () => {
    const p = collectMsgs(client, 2); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT
    action(client, 'PLACE_BET', { amount: 50 });
    const [gs, rr] = await p;

    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.phase).toBe('ROUND_RESULT');
    // Dealer hand fully revealed
    expect(gs.payload.dealer.cards).toHaveLength(2);
    expect(gs.payload.dealer.cards.every(c => !c.hidden)).toBe(true);
    expect(gs.payload.dealer.score).toBe(21);

    expect(rr.event).toBe('ROUND_RESULT');
    expect(rr.payload.outcomes[0].outcome).toBe('lose');
    // chipBalance: bought 500, bet 50 → 450; lost 50 → 400
    expect(rr.payload.outcomes[0].chipBalance).toBe(450);
  });
});

describe('WebSocket — dealer peek with Ace up card', () => {
  // P=[5,9]=14, D=[A,K]=BJ → round ends immediately
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(
      makeStackedShoe([c('5'), c('A'), c('9'), c('K')])
    ));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 2);
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1);
  });

  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('PLACE_BET immediately yields ROUND_RESULT when dealer has BJ (Ace up)', async () => {
    const p = collectMsgs(client, 2);
    action(client, 'PLACE_BET', { amount: 50 });
    const [gs, rr] = await p;

    expect(gs.payload.phase).toBe('ROUND_RESULT');
    expect(rr.payload.outcomes[0].outcome).toBe('lose');
    expect(rr.payload.outcomes[0].chipBalance).toBe(450);
  });
});

describe('WebSocket — dealer peek with 10-value up card but no BJ', () => {
  // P=[5,9]=14, D=[K,7]=17 — dealer peeks, no BJ, game continues
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(
      makeStackedShoe([c('5'), c('K'), c('9'), c('7'), c('2')])
    ));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 2);
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1);
  });

  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('PLACE_BET yields GAME_STATE(PLAYING) when dealer has no BJ', async () => {
    action(client, 'PLACE_BET', { amount: 50 });
    const [gs] = await collectMsgs(client, 1);

    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.phase).toBe('PLAYING');
    // Dealer down card hidden during play
    expect(gs.payload.dealer.cards[1].hidden).toBe(true);
  });
});
