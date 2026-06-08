const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(5000);

// ─── helpers ────────────────────────────────────────────────────────────────

function c(rank, suit = 'hearts') { return new Card(suit, rank); }

function makeStackedShoe(cards, { threshold = 0.75 } = {}) {
  const total = cards.length;
  const pile = [...cards].reverse(); // pop() returns first card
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
    discardCount() { return discard.length; },
    totalCards() { return total; },
    numDecks() { return 1; },
    reshuffleThreshold() { return threshold; },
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
      resolve({ httpServer, port: httpServer.address().port });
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

function nextMsg(client) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), 3000);
    client.once('message', data => { clearTimeout(t); resolve(JSON.parse(data)); });
  });
}

function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}`)), 3000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

function action(client, event, payload = {}) {
  client.send(JSON.stringify({ type: 'ACTION', event, payload }));
}

// JOIN, buy chips, READY, PLACE_BET → returns [JOINED, GAME_STATE(PLAYING)]
async function join(client, name = 'Alice') {
  action(client, 'JOIN', { name });
  const [joined] = await collectMsgs(client, 1); // JOINED
  action(client, 'BUY_CHIPS', { amount: 500 });
  await collectMsgs(client, 1); // GAME_STATE (WAITING)
  action(client, 'READY');
  await collectMsgs(client, 1); // GAME_STATE (BETTING)
  action(client, 'PLACE_BET', { amount: 10 });
  const [gameState] = await collectMsgs(client, 1); // GAME_STATE (PLAYING)
  return [joined, gameState];
}

// ─── tests ──────────────────────────────────────────────────────────────────

describe('Game flow — player wins by score', () => {
  // Deal order: P1, D1, P2, D2, then player hits: H1
  // Player: 5 + 6 + 8 = 19; Dealer: 7 + K = 17 (stands)
  const shoe = makeStackedShoe([
    c('5'), c('7'), c('6'), c('K'), c('8'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('JOIN+READY deals cards and sends JOINED + GAME_STATE', async () => {
    const [joined, gameState] = await join(client);
    expect(joined.event).toBe('JOINED');
    expect(gameState.event).toBe('GAME_STATE');
    expect(gameState.payload.players[0].score).toBe(11); // 5+6
    expect(gameState.payload.dealer.cards[0]).toEqual({ suit: 'hearts', rank: '7' });
    expect(gameState.payload.dealer.cards[1]).toEqual({ hidden: true });
  });

  test('HIT deals a card and sends GAME_STATE', async () => {
    action(client, 'HIT');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('GAME_STATE');
    expect(msg.payload.players[0].score).toBe(19); // 5+6+8
    expect(msg.payload.phase).toBe('PLAYING');
  });

  test('STAND runs dealer turn and sends GAME_STATE + ROUND_RESULT', async () => {
    action(client, 'STAND');
    const [gameState, result] = await collectMsgs(client, 2);
    expect(gameState.event).toBe('GAME_STATE');
    expect(gameState.payload.dealer.cards.every(c => c.suit)).toBe(true); // all revealed
    expect(gameState.payload.dealer.score).toBe(17);
    expect(result.event).toBe('ROUND_RESULT');
    expect(result.payload.outcomes[0].outcome).toBe('win');
    expect(result.payload.outcomes[0].playerScore).toBe(19);
    expect(result.payload.dealerScore).toBe(17);
  });
});

describe('Game flow — player busts', () => {
  // Player: K + J = 20 → hits → 7 = 27 (bust); Dealer: 2 + 3 = 5 → hits 5 → 10 → hits 8 → 18
  const shoe = makeStackedShoe([
    c('K'), c('2'), c('J'), c('3'), c('7'), c('5'), c('8'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('bust ends round immediately with lose outcome', async () => {
    await join(client);
    action(client, 'HIT');
    const [gameState, result] = await collectMsgs(client, 2);
    expect(gameState.event).toBe('GAME_STATE');
    expect(gameState.payload.players[0].status).toBe('bust');
    expect(result.event).toBe('ROUND_RESULT');
    expect(result.payload.outcomes[0].outcome).toBe('lose');
  });
});

describe('Game flow — dealer busts', () => {
  // Player: 9 + 8 = 17 (stands); Dealer: 6 + 7 = 13 → hits → K = 23 (bust)
  const shoe = makeStackedShoe([
    c('9'), c('6'), c('8'), c('7'), c('K'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('dealer bust sends win outcome', async () => {
    await join(client);
    action(client, 'STAND');
    const [, result] = await collectMsgs(client, 2);
    expect(result.event).toBe('ROUND_RESULT');
    expect(result.payload.outcomes[0].outcome).toBe('win');
  });
});

describe('Game flow — push', () => {
  // Player: K + 7 = 17; Dealer: K + 7 = 17
  const shoe = makeStackedShoe([
    c('K'), c('K', 'diamonds'), c('7'), c('7', 'diamonds'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('equal scores produce push outcome', async () => {
    await join(client);
    action(client, 'STAND');
    const [, result] = await collectMsgs(client, 2);
    expect(result.payload.outcomes[0].outcome).toBe('push');
  });
});

describe('Game flow — cards go to discard pile after round', () => {
  // Player: K + 7 = 17; Dealer: K + 7 = 17
  const shoe = makeStackedShoe([
    c('K'), c('K', 'diamonds'), c('7'), c('7', 'diamonds'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('4 dealt cards land in discard pile after STAND', async () => {
    expect(shoe.discardCount()).toBe(0);
    await join(client);
    action(client, 'STAND');
    await collectMsgs(client, 2); // GAME_STATE + ROUND_RESULT
    expect(shoe.discardCount()).toBe(4);
    expect(shoe.cardsRemaining()).toBe(0); // all 4 cards dealt, none returned to draw pile
  });
});

describe('Game flow — shoe reshuffle', () => {
  // 8-card shoe, threshold 0.5 → reshuffle after 4 cards dealt
  // Round 1: P=K, D=7, P=8, D=K → player 18 vs dealer 17, player wins (4 cards dealt)
  // After round 1: dealtCount=4, needsReshuffle = 4/8 >= 0.5 = true
  // NEW_ROUND → WAITING; READY → SHOE_RESHUFFLED + GAME_STATE
  const shoe = makeStackedShoe([
    c('K'), c('7'), c('8'), c('K', 'diamonds'),
    c('9'), c('6'), c('8', 'diamonds'), c('K', 'clubs'),
  ], { threshold: 0.5 });
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('SHOE_RESHUFFLED broadcast when threshold crossed on next PLACE_BET', async () => {
    await join(client);               // deals 4 cards, dealtCount=4 → needsReshuffle=true
    action(client, 'STAND');
    await collectMsgs(client, 2);    // GAME_STATE + ROUND_RESULT

    action(client, 'NEW_ROUND');
    await collectMsgs(client, 1);    // GAME_STATE (WAITING)

    action(client, 'READY');
    await collectMsgs(client, 1);    // GAME_STATE (BETTING)

    action(client, 'PLACE_BET', { amount: 10 });
    const msgs = await collectMsgs(client, 2); // SHOE_RESHUFFLED + GAME_STATE
    const reshuffle = msgs.find(m => m.event === 'SHOE_RESHUFFLED');
    expect(reshuffle).toBeDefined();
    expect(reshuffle.payload.cardsRemaining).toBe(shoe.totalCards());
    expect(shoe.wasReshuffled).toBe(true);
  });
});

describe('Game flow — NEW_ROUND starts a fresh round', () => {
  // Two rounds with different outcomes
  // Round 1: P=5+6=11 (stands), D=7+K=17 → lose; Round 2: P=K+8=18, D=9+7=16→hits→A=17 → win
  const shoe = makeStackedShoe([
    c('5'), c('7'), c('6'), c('K'),           // round 1
    c('K'), c('9'), c('8'), c('7'), c('A'),   // round 2
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('second round deals fresh cards after NEW_ROUND + READY + PLACE_BET', async () => {
    await join(client);
    action(client, 'STAND');
    const [, r1] = await collectMsgs(client, 2);
    expect(r1.payload.outcomes[0].outcome).toBe('lose'); // 11 < 17

    action(client, 'NEW_ROUND');
    await collectMsgs(client, 1); // GAME_STATE (WAITING)

    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)

    action(client, 'PLACE_BET', { amount: 10 });
    const [gs2] = await collectMsgs(client, 1); // GAME_STATE (PLAYING)
    expect(gs2.event).toBe('GAME_STATE');
    expect(gs2.payload.players[0].score).toBe(18); // K+8
  });
});

describe('Game flow — dealer hidden card', () => {
  // Player: 9+8=17; Dealer: 6+7=13 → hits → K=23 (bust)
  const shoe = makeStackedShoe([
    c('9'), c('6'), c('8'), c('7'), c('K'),
  ]);
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(shoe));
    client = await openClient(port);
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('dealer second card is hidden during PLAYING phase', async () => {
    const [, gameState] = await join(client);
    const dealerCards = gameState.payload.dealer.cards;
    expect(dealerCards).toHaveLength(2);
    expect(dealerCards[0].hidden).toBeUndefined(); // first card visible
    expect(dealerCards[1]).toEqual({ hidden: true }); // hole card hidden
  });

  test('dealer cards all revealed in GAME_STATE after STAND', async () => {
    action(client, 'STAND');
    const [revealedState] = await collectMsgs(client, 2);
    const dealerCards = revealedState.payload.dealer.cards;
    expect(dealerCards.every(card => card.suit && card.rank)).toBe(true);
  });
});
