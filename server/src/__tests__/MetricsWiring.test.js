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

function makeMockCollector() {
  return {
    setWss: jest.fn(),
    onServerStart: jest.fn(),
    onPlayerConnected: jest.fn(),
    onPlayerDisconnected: jest.fn(),
    onRoundCompleted: jest.fn(),
    onPlayerHandCompleted: jest.fn(),
    broadcastMetricsUpdate: jest.fn(),
  };
}

function startServer(shoe, metricsCollector) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet();
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager, metricsCollector });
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

// Player: K+8=18, Dealer: 7+Kd=17 → player wins by stand
function winShoe() {
  return makeStackedShoe([c('K'), c('7'), c('8'), c('K', 'diamonds')]);
}

// Player: A+K (natural blackjack), Dealer: 7+J (no blackjack)
function blackjackShoe() {
  return makeStackedShoe([c('A'), c('7'), c('K'), c('J')]);
}

// P1=K+5(15), P2=7+9(16), Dealer=8+4(12, hits later — round never reaches result in this test)
function twoPlayerShoe() {
  return makeStackedShoe([
    c('K'), c('7'), c('8'),
    c('5'), c('9'), c('4'),
  ]);
}

async function joinBuyAndBet(client, name, metrics) {
  action(client, 'JOIN', { name });
  await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
  action(client, 'BUY_CHIPS', { amount: 500 });
  await collectMsgs(client, 1); // GAME_STATE (BETTING)
  action(client, 'PLACE_BET', { amount: 10 });
  return metrics; // caller awaits the resulting message(s) itself
}

describe('MetricsCollector wiring — connection lifecycle', () => {
  test('JOIN calls onPlayerConnected with the player name', async () => {
    const metrics = makeMockCollector();
    const { httpServer, port } = await startServer(winShoe(), metrics);
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Alice' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    expect(metrics.onPlayerConnected).toHaveBeenCalledWith('Alice');

    client.close();
    await stopServer(httpServer);
  });

  test('WebSocketServer wires its wss into the collector via setWss()', async () => {
    const metrics = makeMockCollector();
    const { httpServer } = await startServer(winShoe(), metrics);

    expect(metrics.setWss).toHaveBeenCalledTimes(1);
    expect(metrics.setWss.mock.calls[0][0]).toBeInstanceOf(ws.WebSocketServer);

    await stopServer(httpServer);
  });

  test('disconnect mid-round still calls onPlayerDisconnected', async () => {
    const metrics = makeMockCollector();
    const { httpServer, port } = await startServer(twoPlayerShoe(), metrics);
    const p1 = await openClient(port);
    const p2 = await openClient(port);

    const p2drain = collectMsgs(p2, 1); // TABLE_STATUS to unseated P2
    action(p1, 'JOIN', { name: 'Alice' });
    await Promise.all([collectMsgs(p1, 2), p2drain]);

    const p1wait = collectMsgs(p1, 1); // PLAYER_JOINED
    action(p2, 'JOIN', { name: 'Bob' });
    await Promise.all([collectMsgs(p2, 2), p1wait]);

    action(p1, 'BUY_CHIPS', { amount: 500 });
    await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]);
    action(p2, 'BUY_CHIPS', { amount: 500 });
    await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]);

    action(p1, 'PLACE_BET', { amount: 10 });
    await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]);
    action(p2, 'PLACE_BET', { amount: 10 });
    await Promise.all([collectMsgs(p1, 1), collectMsgs(p2, 1)]); // both bets placed → PLAYING

    expect(metrics.onPlayerConnected).toHaveBeenCalledWith('Alice');
    expect(metrics.onPlayerConnected).toHaveBeenCalledWith('Bob');

    const c2event = nextMsg(p2); // PLAYER_DISCONNECTED — resolves once server has processed the close
    p1.close();
    await c2event;

    expect(metrics.onPlayerDisconnected).toHaveBeenCalledWith('Alice');

    p2.close();
    await stopServer(httpServer);
  });
});

describe('MetricsCollector wiring — round completion', () => {
  test('STAND win: onRoundCompleted then onPlayerHandCompleted with mapped outcome', async () => {
    const metrics = makeMockCollector();
    const { httpServer, port } = await startServer(winShoe(), metrics);
    const client = await openClient(port);

    await joinBuyAndBet(client, 'Alice', metrics);
    await collectMsgs(client, 1); // GAME_STATE (PLAYING)

    action(client, 'STAND');
    await collectMsgs(client, 2); // GAME_STATE + ROUND_RESULT

    expect(metrics.onRoundCompleted).toHaveBeenCalledTimes(1);
    expect(metrics.onRoundCompleted).toHaveBeenCalledWith({
      variant: 'standard',
      playerCount: 1,
      durationSecs: expect.any(Number),
      outcomes: ['win'],
    });

    expect(metrics.onPlayerHandCompleted).toHaveBeenCalledTimes(1);
    expect(metrics.onPlayerHandCompleted).toHaveBeenCalledWith('Alice', {
      outcome: 'win',
      wasBlackjack: false,
      decisions: expect.any(Array),
      variant: 'standard',
    });

    const roundOrder = metrics.onRoundCompleted.mock.invocationCallOrder[0];
    const handOrder = metrics.onPlayerHandCompleted.mock.invocationCallOrder[0];
    expect(roundOrder).toBeLessThan(handOrder);

    client.close();
    await stopServer(httpServer);
  });

  test('natural blackjack: outcome mapped to "win", wasBlackjack is true', async () => {
    const metrics = makeMockCollector();
    const { httpServer, port } = await startServer(blackjackShoe(), metrics);
    const client = await openClient(port);

    await joinBuyAndBet(client, 'Alice', metrics);
    await collectMsgs(client, 2); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT — dealt-in blackjack ends immediately

    expect(metrics.onRoundCompleted).toHaveBeenCalledWith(expect.objectContaining({
      outcomes: ['win'],
    }));
    expect(metrics.onPlayerHandCompleted).toHaveBeenCalledWith('Alice', expect.objectContaining({
      outcome: 'win',
      wasBlackjack: true,
    }));

    client.close();
    await stopServer(httpServer);
  });
});
