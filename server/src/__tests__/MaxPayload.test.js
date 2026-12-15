const http = require('http');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer, MAX_PAYLOAD_BYTES } = require('../WebSocketServer');
const { openClient, action, closeClient, nextMsg } = require('./wsTestHelpers');

jest.setTimeout(10000);

function startServer() {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 6, reshuffleThreshold: 0.75 });
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const tableManager = new TableManager(new Table({ shoe, ruleSet }));
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

describe('WebSocket max payload', () => {
  let httpServer, port;
  beforeAll(async () => { ({ httpServer, port } = await startServer()); });
  afterAll(() => new Promise((r) => httpServer.close(r)));

  test('limit is 16 KB', () => {
    expect(MAX_PAYLOAD_BYTES).toBe(16 * 1024);
  });

  test('a message larger than 16 KB closes the connection', async () => {
    const client = await openClient(port);
    const closed = new Promise((resolve) => client.once('close', (code) => resolve(code)));
    client.send(JSON.stringify({ type: 'ACTION', event: 'CHAT', payload: { text: 'x'.repeat(MAX_PAYLOAD_BYTES + 1) } }));
    expect(await closed).toBe(1009); // "message too big"
    // The oversized message must not take the server down for other clients.
    const other = await openClient(port);
    action(other, 'PING');
    expect((await nextMsg(other)).event).toBe('PONG');
    await closeClient(other);
  });

  test('a normal-size message still works', async () => {
    const client = await openClient(port);
    action(client, 'PING');
    const msg = await nextMsg(client);
    expect(msg.event).toBe('PONG');
    await closeClient(client);
  });

  test('a message just under the limit is not rejected', async () => {
    const client = await openClient(port);
    const filler = 'y'.repeat(MAX_PAYLOAD_BYTES - 200);
    client.send(JSON.stringify({ type: 'ACTION', event: 'PING', payload: { filler } }));
    const msg = await nextMsg(client);
    expect(msg.event).toBe('PONG');
    await closeClient(client);
  });
});
