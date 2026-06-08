const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(5000);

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
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}`)), 3000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Player: K+8=18, Dealer: 7+K-d=17 → player wins
function winShoe() {
  return makeStackedShoe([c('K'), c('7'), c('8'), c('K', 'diamonds')]);
}

// Player: A+K (BJ), Dealer: 7+J (no BJ)
function blackjackShoe() {
  return makeStackedShoe([c('A'), c('7'), c('K'), c('J')]);
}

// ── PHASE_ERROR guards ────────────────────────────────────────────────────────

describe('BettingFlow — PHASE_ERROR guards', () => {
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(winShoe()));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 1); // JOINED
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('PLACE_BET before READY (WAITING phase) returns PHASE_ERROR', async () => {
    action(client, 'PLACE_BET', { amount: 10 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('PHASE_ERROR');
    expect(msg.payload.currentPhase).toBe('WAITING');
  });

  test('BUY_CHIPS in PLAYING returns PHASE_ERROR', async () => {
    action(client, 'BUY_CHIPS', { amount: 100 });
    await collectMsgs(client, 1); // GAME_STATE (WAITING, balance=100)
    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)
    action(client, 'PLACE_BET', { amount: 10 });
    await collectMsgs(client, 1); // GAME_STATE (PLAYING)

    action(client, 'BUY_CHIPS', { amount: 100 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('PHASE_ERROR');
    expect(msg.payload.currentPhase).toBe('PLAYING');
  });
});

describe('BettingFlow — PLACE_BET in PLAYING returns PHASE_ERROR', () => {
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(makeStackedShoe([
      c('K'), c('7'), c('8'), c('K', 'diamonds'), c('9'),
    ])));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 1); // JOINED
    action(client, 'BUY_CHIPS', { amount: 100 });
    await collectMsgs(client, 1); // GAME_STATE
    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)
    action(client, 'PLACE_BET', { amount: 10 });
    await collectMsgs(client, 1); // GAME_STATE (PLAYING)
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('PLACE_BET during PLAYING phase returns PHASE_ERROR', async () => {
    action(client, 'PLACE_BET', { amount: 10 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('PHASE_ERROR');
    expect(msg.payload.currentPhase).toBe('PLAYING');
  });
});

// ── chip tracking through a full round ───────────────────────────────────────

describe('BettingFlow — chip tracking: win (1:1)', () => {
  // Player: K+8=18, Dealer: 7+K-d=17 → player wins
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(winShoe()));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 1); // JOINED
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('GAME_STATE(WAITING) includes chipBalance=0 and currentBet=0', async () => {
    action(client, 'BUY_CHIPS', { amount: 500 });
    const [gs] = await collectMsgs(client, 1);
    expect(gs.payload.players[0].chipBalance).toBe(500);
    expect(gs.payload.players[0].currentBet).toBe(0);
  });

  test('GAME_STATE(PLAYING) shows currentBet and deducted balance', async () => {
    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)
    action(client, 'PLACE_BET', { amount: 50 });
    const [gs] = await collectMsgs(client, 1); // GAME_STATE (PLAYING)
    expect(gs.payload.phase).toBe('PLAYING');
    expect(gs.payload.players[0].currentBet).toBe(50);
    expect(gs.payload.players[0].chipBalance).toBe(450); // 500 - 50
  });

  test('STAND: GAME_STATE(ROUND_RESULT) and ROUND_RESULT show settled chips', async () => {
    action(client, 'STAND');
    const [gsResult, result] = await collectMsgs(client, 2);
    // GAME_STATE post-settlement
    expect(gsResult.payload.players[0].chipBalance).toBe(550); // 450 + 50*2
    expect(gsResult.payload.players[0].currentBet).toBe(0);
    // ROUND_RESULT outcome
    expect(result.payload.outcomes[0].outcome).toBe('win');
    expect(result.payload.outcomes[0].chipBalance).toBe(550);
  });
});

describe('BettingFlow — chip tracking: blackjack (3:2)', () => {
  // Player: A+K = blackjack, Dealer: 7+J (no BJ)
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(blackjackShoe()));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 1); // JOINED
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1); // GAME_STATE (WAITING, balance=500)
    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('blackjack: ROUND_RESULT shows 3:2 payout', async () => {
    // PLACE_BET triggers _startRound → BJ → ROUND_RESULT immediately → 2 msgs
    action(client, 'PLACE_BET', { amount: 100 });
    const [gsResult, roundResult] = await collectMsgs(client, 2);
    expect(gsResult.payload.phase).toBe('ROUND_RESULT');
    expect(roundResult.payload.outcomes[0].outcome).toBe('blackjack');
    // balance was 400 after bet deducted; floor(100 * 2.5) = 250 → 400 + 250 = 650
    expect(roundResult.payload.outcomes[0].chipBalance).toBe(650);
  });
});

// ── BUY_CHIPS valid phases ────────────────────────────────────────────────────

describe('BettingFlow — BUY_CHIPS valid in WAITING and ROUND_RESULT', () => {
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(winShoe()));
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 1); // JOINED
  });
  afterAll(async () => { client.close(); await stopServer(httpServer); });

  test('BUY_CHIPS valid in WAITING', async () => {
    action(client, 'BUY_CHIPS', { amount: 100 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('GAME_STATE');
    expect(msg.payload.players[0].chipBalance).toBe(100);
  });

  test('BUY_CHIPS valid in ROUND_RESULT', async () => {
    // Buy enough to bet: add 400 (now 500)
    action(client, 'BUY_CHIPS', { amount: 400 });
    await collectMsgs(client, 1); // GAME_STATE (WAITING, 500)
    action(client, 'READY');
    await collectMsgs(client, 1); // GAME_STATE (BETTING)
    action(client, 'PLACE_BET', { amount: 10 });
    await collectMsgs(client, 1); // GAME_STATE (PLAYING)
    action(client, 'STAND');
    await collectMsgs(client, 2); // GAME_STATE + ROUND_RESULT

    // Now in ROUND_RESULT — BUY_CHIPS should work
    action(client, 'BUY_CHIPS', { amount: 100 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('GAME_STATE');
    expect(msg.payload.phase).toBe('ROUND_RESULT');
  });

  test('invalid BUY_CHIPS amount returns ERROR', async () => {
    action(client, 'BUY_CHIPS', { amount: 75 });
    const [msg] = await collectMsgs(client, 1);
    expect(msg.event).toBe('ERROR');
  });
});
