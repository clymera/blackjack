const http = require('http');
const { Shoe } = require('../domain/Shoe');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { openClient, action, closeClient, nextMsg, collectMsgs } = require('./wsTestHelpers');

jest.setTimeout(10000);

function startServer() {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 6, reshuffleThreshold: 0.75 });
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, table, port: httpServer.address().port }));
  });
}

describe('PLACE_BET — amount validation', () => {
  let httpServer, table, port, client, seat;

  beforeAll(async () => {
    ({ httpServer, table, port } = await startServer());
    client = await openClient(port);
    action(client, 'JOIN', { name: 'Bettor' });
    const [joined] = await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
    seat = joined.payload.seat;
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1);
  });

  afterAll(async () => {
    await closeClient(client);
    await new Promise((r) => httpServer.close(r));
  });

  test.each([
    ['a non-numeric string', 'abc'],
    ['a fractional number', 0.5],
    ['a negative number', -10],
    ['zero', 0],
    ['null', null],
    ['a numeric string', '10'],
  ])('rejects %s and leaves the chip balance unchanged', async (_label, amount) => {
    const before = table.getPlayer(seat).chipBalance;
    action(client, 'PLACE_BET', { amount });
    const msg = await nextMsg(client);
    expect(msg.event).toBe('ERROR');
    expect(msg.payload.message).toBe('Bet must be a positive whole number.');
    const player = table.getPlayer(seat);
    expect(player.chipBalance).toBe(before);
    expect(Number.isNaN(player.chipBalance)).toBe(false);
  });

  test('accepts a valid whole-number bet', async () => {
    action(client, 'PLACE_BET', { amount: 10 });
    const msg = await nextMsg(client);
    expect(msg.event).toBe('GAME_STATE');
    expect(Number.isFinite(table.getPlayer(seat).chipBalance)).toBe(true);
  });
});
