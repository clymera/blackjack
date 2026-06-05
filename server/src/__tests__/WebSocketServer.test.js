const http = require('http');
const ws = require('ws');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { SessionManager } = require('../SessionManager');
const { WebSocketServer } = require('../WebSocketServer');

jest.setTimeout(5000);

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
    const sessionManager = new SessionManager();
    new WebSocketServer({ httpServer, shoe, ruleSet, sessionManager });
    httpServer.listen(0, () => {
      const port = httpServer.address().port;
      resolve({ httpServer, shoe, sessionManager, port });
    });
  });
}

function stopServer(httpServer) {
  return new Promise((resolve) => httpServer.close(resolve));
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

describe('WebSocketServer — session cleanup', () => {
  let httpServer, sessionManager, port;

  beforeAll(async () => {
    ({ httpServer, sessionManager, port } = await startServer());
  });

  afterAll(() => stopServer(httpServer));

  test('disconnected client is removed from SessionManager', async () => {
    const client = await openClient(port);
    action(client, 'JOIN', { name: 'Charlie' });
    await nextMsg(client); // JOINED

    expect(sessionManager.size()).toBe(1);

    await closeClient(client);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(sessionManager.size()).toBe(0);
  });
});
