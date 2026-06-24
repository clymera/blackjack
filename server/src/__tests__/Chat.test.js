const http = require('http');
const ws = require('ws');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(8000);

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

function closeClient(client) {
  return new Promise((resolve) => {
    if (client.readyState === ws.WebSocket.CLOSED) return resolve();
    client.once('close', resolve);
    client.close();
  });
}

function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout collecting messages')), 4000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

function nextMsg(client) {
  return collectMsgs(client, 1).then(msgs => msgs[0]);
}

function startServer() {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 6, reshuffleThreshold: 0.75 });
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function stopServer(httpServer) {
  return new Promise((resolve) => httpServer.close(resolve));
}

describe('Chat — basic messaging', () => {
  let httpServer, port, alice, bob;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
    alice = await openClient(port);
    bob   = await openClient(port);

    // Alice joins first; she triggers BETTING → receives JOINED + GAME_STATE
    action(alice, 'JOIN', { name: 'Alice' });
    await collectMsgs(alice, 2);

    // Bob joins; receives JOINED + GAME_STATE; Alice receives PLAYER_JOINED
    action(bob, 'JOIN', { name: 'Bob' });
    await collectMsgs(bob, 2);
    await collectMsgs(alice, 1); // PLAYER_JOINED
  });

  afterAll(async () => {
    await closeClient(alice);
    await closeClient(bob);
    await stopServer(httpServer);
  });

  test('CHAT broadcasts CHAT_MESSAGE to all players', async () => {
    action(alice, 'CHAT', { message: 'Hello table!' });

    const [aliceMsg, bobMsg] = await Promise.all([
      nextMsg(alice),
      nextMsg(bob),
    ]);

    expect(aliceMsg.event).toBe('CHAT_MESSAGE');
    expect(aliceMsg.payload.name).toBe('Alice');
    expect(aliceMsg.payload.message).toBe('Hello table!');
    expect(aliceMsg.payload.seat).toBeDefined();

    expect(bobMsg.event).toBe('CHAT_MESSAGE');
    expect(bobMsg.payload.message).toBe('Hello table!');
  });

  test('CHAT_MESSAGE includes seat and timestamp', async () => {
    const before = Date.now();
    action(alice, 'CHAT', { message: 'Timestamp test' });
    const msg = await nextMsg(alice);
    await nextMsg(bob); // consume Bob's copy

    expect(msg.payload.seat).toBeDefined();
    expect(msg.payload.timestamp).toBeGreaterThanOrEqual(before);
  });

  test('CHAT rejects empty message', async () => {
    action(alice, 'CHAT', { message: '' });
    const msg = await nextMsg(alice);
    expect(msg.event).toBe('ERROR');
  });

  test('CHAT rejects whitespace-only message', async () => {
    action(alice, 'CHAT', { message: '   ' });
    const msg = await nextMsg(alice);
    expect(msg.event).toBe('ERROR');
  });

  test('CHAT truncates messages longer than 200 characters', async () => {
    const long = 'x'.repeat(300);
    action(alice, 'CHAT', { message: long });
    const aliceMsg = await nextMsg(alice);
    await nextMsg(bob);
    expect(aliceMsg.payload.message.length).toBe(200);
  });

  test('late joiner receives chat history in JOINED payload', async () => {
    // Send a known message first
    action(alice, 'CHAT', { message: 'History message' });
    await nextMsg(alice);
    await nextMsg(bob);

    // New player joins after the message was sent
    const carol = await openClient(port);
    action(carol, 'JOIN', { name: 'Carol' });
    const [joinedMsg] = await collectMsgs(carol, 1);
    await closeClient(carol);

    // Flush PLAYER_JOINED from Alice and Bob
    await nextMsg(alice);
    await nextMsg(bob);

    expect(joinedMsg.event).toBe('JOINED');
    const history = joinedMsg.payload.chatHistory;
    expect(Array.isArray(history)).toBe(true);
    const found = history.find(m => m.message === 'History message');
    expect(found).toBeDefined();
    expect(found.name).toBe('Alice');
  });
});

describe('Chat — history cleared when all players leave', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll(async () => {
    await stopServer(httpServer);
  });

  test('new joiner gets empty chat history after previous session ends', async () => {
    // First session: Alice joins, sends a message, then leaves.
    const alice = await openClient(port);
    action(alice, 'JOIN', { name: 'Alice' });
    await collectMsgs(alice, 2); // JOINED + GAME_STATE

    action(alice, 'CHAT', { message: 'Old message from Alice' });
    await nextMsg(alice); // CHAT_MESSAGE

    await closeClient(alice);
    // Allow server to process the disconnect.
    await new Promise(r => setTimeout(r, 100));

    // Second session: Bob joins fresh — should see no chat history.
    const bob = await openClient(port);
    action(bob, 'JOIN', { name: 'Bob' });
    const [joinedMsg] = await collectMsgs(bob, 1);
    await closeClient(bob);

    expect(joinedMsg.event).toBe('JOINED');
    expect(joinedMsg.payload.chatHistory).toEqual([]);
  });
});

describe('Chat — history cap', () => {
  let httpServer, port, client;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Tester' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE
  });

  afterAll(async () => {
    await closeClient(client);
    await stopServer(httpServer);
  });

  test('server keeps at most 20 chat messages', async () => {
    // Send 25 messages and collect them all
    for (let i = 1; i <= 25; i++) {
      action(client, 'CHAT', { message: `msg${i}` });
    }
    await collectMsgs(client, 25);

    // A new joiner should only receive the last 20
    const late = await openClient(port);
    action(late, 'JOIN', { name: 'Late' });
    const [joinedMsg] = await collectMsgs(late, 1);
    await closeClient(late);
    // flush PLAYER_JOINED on original client
    await nextMsg(client);

    const history = joinedMsg.payload.chatHistory;
    expect(history.length).toBe(20);
    expect(history[0].message).toBe('msg6');
    expect(history[19].message).toBe('msg25');
  });
});
