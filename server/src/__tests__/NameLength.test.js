const http = require('http');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer, MAX_NAME_LENGTH } = require('../WebSocketServer');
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

describe('JOIN — player name length', () => {
  let httpServer, port;
  beforeEach(async () => { ({ httpServer, port } = await startServer()); });
  afterEach(() => new Promise((r) => httpServer.close(r)));

  async function joinWith(name) {
    const client = await openClient(port);
    action(client, 'JOIN', { name });
    const msg = await nextMsg(client);
    await closeClient(client);
    return msg;
  }

  test('limit is 20 characters', () => {
    expect(MAX_NAME_LENGTH).toBe(20);
  });

  test('a name longer than 20 characters is truncated to 20', async () => {
    const msg = await joinWith('A'.repeat(100));
    expect(msg.event).toBe('JOINED');
    expect(msg.payload.name).toBe('A'.repeat(20));
  });

  test('a normal name is unchanged', async () => {
    const msg = await joinWith('Alexis');
    expect(msg.payload.name).toBe('Alexis');
  });

  test('a name of exactly 20 characters is unchanged', async () => {
    const name = 'B'.repeat(20);
    const msg = await joinWith(name);
    expect(msg.payload.name).toBe(name);
  });

  test('surrounding whitespace is trimmed before truncating', async () => {
    const msg = await joinWith('   ' + 'C'.repeat(30));
    expect(msg.payload.name).toBe('C'.repeat(20));
  });
});
