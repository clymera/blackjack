const http = require('http');
const ws = require('ws');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(15000);

function openClient(port) {
  return new Promise((resolve, reject) => {
    const client = new ws(`ws://localhost:${port}`);
    client.once('open', () => resolve(client));
    client.once('error', reject);
  });
}

function nextMsg(client) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for message')), 3000);
    client.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data));
    });
  });
}

function action(client, event, payload = {}) {
  client.send(JSON.stringify({ type: 'ACTION', event, payload }));
}

function closeClient(client) {
  return new Promise((resolve) => {
    if (client.readyState === ws.WebSocket.CLOSED) return resolve();
    client.once('close', resolve);
    client.close();
  });
}

function startServer(numDecks = 6) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks, reshuffleThreshold: 0.75 });
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => {
      const port = httpServer.address().port;
      resolve({ httpServer, shoe, tableManager, port });
    });
  });
}

function stopServer(httpServer) {
  return new Promise((resolve) => httpServer.close(resolve));
}

// Collects `count` messages with a single chained listener so no message is missed
// when multiple messages arrive in the same TCP chunk.
function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout collecting messages')), 8000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Joins, buys chips, bets, and returns [JOINED, GAME_STATE(PLAYING)].
// Handles rare blackjack-on-deal by retrying.
async function joinAndPlay(client, name) {
  action(client, 'JOIN', { name });
  const msgs = await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
  const joined = msgs[0];
  action(client, 'BUY_CHIPS', { amount: 500 });
  await collectMsgs(client, 1); // GAME_STATE (BETTING)

  let gs;
  do {
    action(client, 'PLACE_BET', { amount: 10 });
    gs = (await collectMsgs(client, 1))[0]; // GAME_STATE (PLAYING or ROUND_RESULT)
    if (gs.payload.phase === 'ROUND_RESULT') {
      await collectMsgs(client, 1); // ROUND_RESULT
      action(client, 'NEW_ROUND');
      await collectMsgs(client, 1); // GAME_STATE (BETTING)
    }
  } while (gs.payload.phase === 'ROUND_RESULT');

  return [joined, gs];
}

describe('WebSocketServer — JOIN flow', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer(6));
  });

  afterAll(() => stopServer(httpServer));

  test('accepts a connection and responds to JOIN', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'Alice' });
    const msg = await nextMsg(client);
    expect(msg.type).toBe('EVENT');
    expect(msg.event).toBe('JOINED');
    expect(msg.payload.name).toBe('Alice');
    await closeClient(client);
  });

  test('JOINED payload contains correct shoeInfo for a 6-deck shoe', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'Bob' });
    const msg = await nextMsg(client);
    const { shoeInfo } = msg.payload;
    expect(shoeInfo.totalCards).toBe(312);
    expect(shoeInfo.numDecks).toBe(6);
    expect(shoeInfo.reshuffleThreshold).toBe(0.75);
    expect(typeof shoeInfo.cardsRemaining).toBe('number');
    await closeClient(client);
  });

  test('JOIN without a name returns ERROR', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', {});
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });
});

describe('WebSocketServer — message validation', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('invalid message type returns ERROR', async () => {
    const client = await openClient(port);
    client.send(JSON.stringify({ type: 'INVALID', event: 'JOIN', payload: {} }));
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });

  test('malformed JSON returns ERROR', async () => {
    const client = await openClient(port);
    client.send('not json at all');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });

  test('unknown event returns ERROR', async () => {
    const client = await openClient(port);
    action(client, 'UNKNOWN_EVENT', {});
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });

  test('HIT without JOIN returns ERROR', async () => {
    const client = await openClient(port);
    action(client, 'HIT');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });

  test('STAND without JOIN returns ERROR', async () => {
    const client = await openClient(port);
    action(client, 'STAND');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });
});

describe('WebSocketServer — HINT_REQUEST', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('HINT_REQUEST returns HINT_RESPONSE with action and reasoning', async () => {
    const client = await openClient(port);
    await joinAndPlay(client, 'Dave');

    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(['hit', 'stand', 'double', 'split']).toContain(msg.payload.action);
    expect(typeof msg.payload.reasoning).toBe('string');
    expect(msg.payload.reasoning.length).toBeGreaterThan(0);
    await closeClient(client);
  });

  test('HINT_REQUEST without JOIN returns ERROR', async () => {
    const client = await openClient(port);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    await closeClient(client);
  });
});

describe('WebSocketServer — session cleanup', () => {
  let httpServer, tableManager, port;

  beforeAll(async () => {
    ({ httpServer, tableManager, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('disconnected client is removed from TableManager', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'Charlie' });
    await nextMsg(client); // JOINED

    expect(tableManager.size()).toBe(1);

    await closeClient(client);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(tableManager.size()).toBe(0);
  });
});

describe('WebSocketServer — LEAVE', () => {
  let httpServer, tableManager, port;

  beforeAll(async () => {
    ({ httpServer, tableManager, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('LEAVE returns LEFT and removes player from table synchronously', async () => {
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Leavey' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE

    expect(tableManager.size()).toBe(1);

    action(client, 'LEAVE');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('LEFT');
    expect(tableManager.size()).toBe(0);

    await closeClient(client);
  });

  test('LEAVE resets table to WAITING so next joiner can pick variant', async () => {
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Leavey2' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    action(client, 'LEAVE');
    await nextMsg(client); // LEFT

    // Table should be back to WAITING with no players.
    expect(tableManager.table.phase).toBe('WAITING');
    expect(tableManager.table.getOccupiedSeats().length).toBe(0);

    await closeClient(client);
  });
});
