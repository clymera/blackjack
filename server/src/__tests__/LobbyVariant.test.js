const http = require('http');
const ws = require('ws');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { Player } = require('../domain/Player');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { registry } = require('../domain/VariantRegistry');
const { StandardVariant } = require('../domain/StandardVariant');
const { DoubleDownMadnessVariant } = require('../domain/DoubleDownMadnessVariant');

jest.setTimeout(5000);

// ── helpers ──────────────────────────────────────────────────────────────────

function makeTable(variantName) {
  const ruleSet = new GameRuleSet();
  const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
  const variant = registry.get(variantName) ?? registry.get('standard');
  return new Table({ shoe, ruleSet, variant });
}

function startServer(variantName = 'standard') {
  return new Promise((resolve) => {
    const ruleSet = new GameRuleSet();
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const variant = registry.get(variantName) ?? registry.get('standard');
    const table = new Table({ shoe, ruleSet, variant });
    const tableManager = new TableManager(table);

    const httpServer = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('ok');
      } else if (req.method === 'GET' && req.url === '/api/table') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          variant: table.variant.name,
          variantDescription: table.variant.description,
          availableVariants: registry.list(),
          playerCount: table.getOccupiedSeats().length,
          maxPlayers: table.maxSeats,
          phase: table.phase,
        }));
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, table, port: httpServer.address().port }));
  });
}

function get(port, path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${port}${path}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
    }).on('error', reject);
  });
}

function openClient(port) {
  return new Promise((resolve, reject) => {
    const client = new ws(`ws://localhost:${port}`);
    client.once('open', () => resolve(client));
    client.once('error', reject);
  });
}

function nextMsg(client) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out waiting for message')), 3000);
    client.once('message', (data) => { clearTimeout(t); resolve(JSON.parse(data)); });
  });
}

// Collects `count` messages safely — sets up next listener before awaiting.
function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout collecting messages')), 3000);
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

function closeClient(client) {
  return new Promise((resolve) => {
    if (client.readyState === ws.WebSocket.CLOSED) return resolve();
    client.once('close', resolve);
    client.close();
  });
}

// ── Table.setVariant unit tests ──────────────────────────────────────────────

describe('Table.setVariant', () => {
  test('changes variant when table is WAITING and empty', () => {
    const table = makeTable('standard');
    expect(table.variant.name).toBe('standard');
    table.setVariant(registry.get('double-down-madness'));
    expect(table.variant.name).toBe('double-down-madness');
  });

  test('throws when table is not WAITING', () => {
    const table = makeTable('standard');
    const p = new Player('Alice');
    p.chipBalance = 200;
    p.bets[0] = 50;
    table.addPlayer(p);
    table.startBetting();
    expect(() => table.setVariant(registry.get('double-down-madness')))
      .toThrow('Cannot change variant while game is in progress');
  });

  test('throws when players are already seated', () => {
    const table = makeTable('standard');
    table.addPlayer(new Player('Alice'));
    expect(() => table.setVariant(registry.get('double-down-madness')))
      .toThrow('Cannot change variant with players seated');
  });

  test('can be called multiple times without stacking modifyRuleSet', () => {
    const table = makeTable('standard');
    table.setVariant(registry.get('double-down-madness'));
    table.setVariant(registry.get('standard'));
    expect(table.variant.name).toBe('standard');
  });
});

// ── GET /api/table REST endpoint ─────────────────────────────────────────────

describe('GET /api/table', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer('standard'));
  });

  afterAll((done) => { httpServer.close(done); });

  test('returns 200 with JSON', async () => {
    const res = await get(port, '/api/table');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
  });

  test('includes CORS header', async () => {
    const res = await get(port, '/api/table');
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  test('body has expected fields', async () => {
    const res = await get(port, '/api/table');
    const data = JSON.parse(res.body);
    expect(data).toMatchObject({
      variant: 'standard',
      availableVariants: expect.any(Array),
      playerCount: 0,
      maxPlayers: 6,
      phase: 'WAITING',
    });
    expect(typeof data.variantDescription).toBe('string');
  });

  test('availableVariants lists all registered variants', async () => {
    const res = await get(port, '/api/table');
    const data = JSON.parse(res.body);
    const names = data.availableVariants.map(v => v.name);
    expect(names).toContain('standard');
    expect(names).toContain('double-down-madness');
  });
});

// ── JOIN with variant payload ─────────────────────────────────────────────────

describe('JOIN with variant payload', () => {
  let httpServer, table, port, client;

  beforeEach(async () => {
    ({ httpServer, table, port } = await startServer('standard'));
    client = await openClient(port);
  });

  afterEach(async () => {
    await closeClient(client);
    await new Promise((resolve) => httpServer.close(resolve));
  });

  test('first joiner can set variant to double-down-madness', async () => {
    action(client, 'JOIN', { name: 'Alice', variant: 'double-down-madness' });
    const msg = await nextMsg(client);
    expect(msg.event).toBe('JOINED');
    expect(table.variant.name).toBe('double-down-madness');
  });

  test('first joiner with unknown variant leaves variant unchanged', async () => {
    action(client, 'JOIN', { name: 'Alice', variant: 'nonexistent-variant' });
    const msg = await nextMsg(client);
    expect(msg.event).toBe('JOINED');
    expect(table.variant.name).toBe('standard');
  });

  test('GAME_STATE after JOIN reports the applied variant', async () => {
    const msgs = collectMsgs(client, 2); // register listener before action
    action(client, 'JOIN', { name: 'Alice', variant: 'double-down-madness' });
    const [joined, gs] = await msgs;
    expect(joined.event).toBe('JOINED');
    expect(gs.event).toBe('GAME_STATE');
    expect(gs.payload.variant).toBe('double-down-madness');
  });

  test('second joiner cannot override variant already set by first', async () => {
    // First player joins and sets DDM
    const aliceMsgs = collectMsgs(client, 2);
    action(client, 'JOIN', { name: 'Alice', variant: 'double-down-madness' });
    await aliceMsgs; // consume JOINED + GAME_STATE

    const client2 = await openClient(port);
    try {
      const bobMsgs = collectMsgs(client2, 2); // register before JOIN to avoid race
      action(client2, 'JOIN', { name: 'Bob', variant: 'standard' });
      const [joined] = await bobMsgs;
      expect(joined.event).toBe('JOINED');
      // Variant must still be DDM — second joiner cannot change it
      expect(table.variant.name).toBe('double-down-madness');
    } finally {
      await closeClient(client2);
    }
  });
});
