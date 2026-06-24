const http = require('http');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

function startServer() {
  return new Promise((resolve) => {
    const ruleSet = new GameRuleSet();
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    let wsServer;

    const httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        try {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            status:      'ok',
            environment: process.env.NODE_ENV || 'development',
            uptime:      process.uptime(),
            timestamp:   new Date().toISOString(),
            websocket:   wsServer?.clients ? 'initialized' : 'not ready',
            shoe: {
              totalCards:     shoe.totalCards(),
              cardsRemaining: shoe.cardsRemaining(),
            },
          }));
        } catch (err) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'error', message: err.message }));
        }
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    wsServer = new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function get(port, path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${port}${path}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

describe('HTTP health check endpoint', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll((done) => { httpServer.close(done); });

  test('GET /health returns 200', async () => {
    const res = await get(port, '/health');
    expect(res.status).toBe(200);
  });

  test('response has status: "ok"', async () => {
    const res = await get(port, '/health');
    const body = JSON.parse(res.body);
    expect(body.status).toBe('ok');
  });

  test('response includes websocket: "initialized" after server starts', async () => {
    const res = await get(port, '/health');
    const body = JSON.parse(res.body);
    expect(body.websocket).toBe('initialized');
  });

  test('response includes valid shoe info', async () => {
    const res = await get(port, '/health');
    const body = JSON.parse(res.body);
    expect(typeof body.shoe.totalCards).toBe('number');
    expect(body.shoe.totalCards).toBeGreaterThan(0);
    expect(typeof body.shoe.cardsRemaining).toBe('number');
    expect(body.shoe.cardsRemaining).toBeLessThanOrEqual(body.shoe.totalCards);
  });

  test('response includes environment, uptime, and timestamp', async () => {
    const before = Date.now();
    const res = await get(port, '/health');
    const body = JSON.parse(res.body);
    expect(typeof body.environment).toBe('string');
    expect(typeof body.uptime).toBe('number');
    expect(body.uptime).toBeGreaterThan(0);
    expect(new Date(body.timestamp).getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  test('GET / returns 404', async () => {
    const res = await get(port, '/');
    expect(res.status).toBe(404);
  });

  test('GET /other returns 404', async () => {
    const res = await get(port, '/other');
    expect(res.status).toBe(404);
  });
});
