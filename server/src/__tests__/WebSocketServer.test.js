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
    const wss = new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => {
      const port = httpServer.address().port;
      resolve({ httpServer, shoe, tableManager, wss, port });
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
  let httpServer, port, wss;

  beforeAll(async () => {
    ({ httpServer, port, wss } = await startServer());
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

  test('PING is answered with PONG, even before JOIN', async () => {
    const client = await openClient(port);
    action(client, 'PING');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('PONG');
    await closeClient(client);
  });

  test('an unexpected error inside a handler sends ERROR instead of crashing the server', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'CrashTest' });
    await nextMsg(client); // JOINED (drain)

    // Force a handler to throw, simulating an unforeseen bug (e.g. a domain
    // invariant violated by a message-timing edge case) without depending on
    // reproducing one exactly. An uncaught exception here would otherwise
    // take down the whole process — every table, every player — for a
    // problem scoped to one message.
    const original = wss._handleSitOut;
    wss._handleSitOut = () => { throw new Error('boom'); };
    try {
      action(client, 'SIT_OUT');
      const msg = await nextMsg(client);
      expect(msg.event).toBe('ERROR');
    } finally {
      wss._handleSitOut = original;
    }

    // Server is still alive and responsive to a normal action afterward.
    action(client, 'BUY_CHIPS', { amount: 100 });
    const gs = await nextMsg(client);
    expect(gs.event).toBe('GAME_STATE');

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

  test('GAME_STATE during PLAYING phase includes a non-null turnDeadline', async () => {
    const client = await openClient(port);
    const [, gs] = await joinAndPlay(client, 'TurnTimerTest');

    expect(gs.payload.phase).toBe('PLAYING');
    expect(gs.payload.turnDeadline).not.toBeNull();
    expect(typeof gs.payload.turnDeadline).toBe('number');
    expect(gs.payload.turnDeadline).toBeGreaterThan(Date.now());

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

  test('LEAVE sends TABLE_STATUS then LEFT and removes player from table', async () => {
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Leavey' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE

    expect(tableManager.size()).toBe(1);

    action(client, 'LEAVE');
    // Leaving player receives TABLE_STATUS (now unseated) then LEFT.
    const msgs = await collectMsgs(client, 2);

    expect(msgs[0].event).toBe('TABLE_STATUS');
    expect(msgs[0].payload.playerCount).toBe(0);
    expect(msgs[1].event).toBe('LEFT');
    expect(tableManager.size()).toBe(0);

    await closeClient(client);
  });

  test('LEAVE resets table to WAITING so next joiner can pick variant', async () => {
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Leavey2' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)

    action(client, 'LEAVE');
    await collectMsgs(client, 2); // TABLE_STATUS + LEFT

    // Table should be back to WAITING with no players.
    expect(tableManager.table.phase).toBe('WAITING');
    expect(tableManager.table.getOccupiedSeats().length).toBe(0);

    await closeClient(client);
  });
});

describe('WebSocketServer — TABLE_STATUS lobby push', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('lobby client receives TABLE_STATUS when first player joins (empty→1)', async () => {
    const lobbyClient = await openClient(port);
    const gameClient = await openClient(port);

    // gameClient joins empty table → lobbyClient (unseated) gets TABLE_STATUS
    action(gameClient, 'JOIN', { name: 'First' });
    const [gameClientMsgs, lobbyMsg] = await Promise.all([
      collectMsgs(gameClient, 2), // JOINED + GAME_STATE
      nextMsg(lobbyClient),       // TABLE_STATUS (empty→1)
    ]);

    expect(gameClientMsgs[0].event).toBe('JOINED');
    expect(lobbyMsg.event).toBe('TABLE_STATUS');
    expect(lobbyMsg.payload.playerCount).toBe(1);
    expect(typeof lobbyMsg.payload.variant).toBe('string');

    // Clean up
    action(gameClient, 'LEAVE');
    await collectMsgs(gameClient, 2); // TABLE_STATUS + LEFT
    await closeClient(lobbyClient);
    await closeClient(gameClient);
  });

  test('lobby client and departing player receive TABLE_STATUS when table empties', async () => {
    const gameClient = await openClient(port);
    action(gameClient, 'JOIN', { name: 'Solo' });
    await collectMsgs(gameClient, 2); // JOINED + GAME_STATE

    const lobbyClient = await openClient(port);

    action(gameClient, 'LEAVE');
    // gameClient (unseated, table now empty) → TABLE_STATUS + LEFT
    // lobbyClient (unseated) → TABLE_STATUS
    const [gameClientMsgs, lobbyMsg] = await Promise.all([
      collectMsgs(gameClient, 2),
      nextMsg(lobbyClient),
    ]);

    expect(gameClientMsgs[0].event).toBe('TABLE_STATUS');
    expect(gameClientMsgs[0].payload.playerCount).toBe(0);
    expect(gameClientMsgs[0].payload.phase).toBe('WAITING');
    expect(gameClientMsgs[1].event).toBe('LEFT');

    expect(lobbyMsg.event).toBe('TABLE_STATUS');
    expect(lobbyMsg.payload.playerCount).toBe(0);

    await closeClient(lobbyClient);
    await closeClient(gameClient);
  });

  test('TABLE_STATUS is sent when table reaches max capacity', async () => {
    // Use a 1-seat table to hit capacity with a single join.
    const hs = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const { Table } = require('../domain/Table');
    const tinyTable = new Table({ shoe, ruleSet, maxSeats: 1 });
    const { TableManager: TM } = require('../TableManager');
    const tm = new TM(tinyTable);
    new WebSocketServer({ httpServer: hs, tableManager: tm });
    await new Promise(r => hs.listen(0, r));
    const pp = hs.address().port;

    const lobbyClient = await openClient(pp);
    const gameClient = await openClient(pp);

    action(gameClient, 'JOIN', { name: 'Max' });
    // gameClient gets JOINED + GAME_STATE; lobbyClient gets TABLE_STATUS (table full)
    const [gameClientMsgs, lobbyMsg] = await Promise.all([
      collectMsgs(gameClient, 2),
      nextMsg(lobbyClient),
    ]);

    expect(gameClientMsgs[0].event).toBe('JOINED');
    expect(lobbyMsg.event).toBe('TABLE_STATUS');
    expect(lobbyMsg.payload.playerCount).toBe(1);
    expect(lobbyMsg.payload.playerCount).toBe(lobbyMsg.payload.maxPlayers);

    await closeClient(lobbyClient);
    await closeClient(gameClient);
    await stopServer(hs);
  });

  test('TABLE_STATUS is NOT sent on intermediate player count changes (1→2, 2→1)', async () => {
    const client1 = await openClient(port);
    const client2 = await openClient(port);

    // client1 joins empty table (0→1) — TABLE_STATUS IS sent to unseated client2.
    // Drain it so client2's buffer is clean before the intermediate-change assertions.
    const c2StatusDrain = collectMsgs(client2, 1);
    action(client1, 'JOIN', { name: 'P1' });
    await Promise.all([
      collectMsgs(client1, 2), // JOINED + GAME_STATE
      c2StatusDrain,           // TABLE_STATUS (empty→1, expected)
    ]);

    // client2 joins (table 1→2, intermediate) — client1 gets PLAYER_JOINED only.
    // No TABLE_STATUS to either client.
    const c1JoinProm = collectMsgs(client1, 1);
    action(client2, 'JOIN', { name: 'P2' });
    const [c2JoinMsgs, [c1JoinMsg]] = await Promise.all([
      collectMsgs(client2, 2), // JOINED + GAME_STATE for client2
      c1JoinProm,
    ]);
    expect(c2JoinMsgs[0].event).toBe('JOINED');
    expect(c1JoinMsg.event).toBe('PLAYER_JOINED'); // no TABLE_STATUS

    // client2 leaves (table 2→1, intermediate, wasn't full) — no TABLE_STATUS.
    const c1LeaveProm = collectMsgs(client1, 2); // PLAYER_LEFT + GAME_STATE
    action(client2, 'LEAVE');
    const [c2LeaveMsg, c1LeaveMsgs] = await Promise.all([
      nextMsg(client2), // LEFT only (no TABLE_STATUS)
      c1LeaveProm,
    ]);
    expect(c2LeaveMsg.event).toBe('LEFT');
    expect(c1LeaveMsgs.every(m => m.event !== 'TABLE_STATUS')).toBe(true);

    // client1 leaves (table 1→0 = empty) — TABLE_STATUS IS sent before LEFT
    action(client1, 'LEAVE');
    const c1FinalMsgs = await collectMsgs(client1, 2); // TABLE_STATUS + LEFT
    expect(c1FinalMsgs[0].event).toBe('TABLE_STATUS');
    expect(c1FinalMsgs[0].payload.playerCount).toBe(0);
    expect(c1FinalMsgs[1].event).toBe('LEFT');

    await closeClient(client1);
    await closeClient(client2);
  });
});
