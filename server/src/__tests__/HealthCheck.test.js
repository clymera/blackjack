const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { MetricsStore } = require('../metrics/MetricsStore');
const { MetricsCollector } = require('../metrics/MetricsCollector');

function tempDbPath() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'health-check-')), 'metrics.db');
}

// NOTE: the /health handler below mirrors the one in src/index.js (which starts
// listening on import and so can't be required here). Keep the two in sync.
function startServer() {
  return new Promise((resolve) => {
    const ruleSet = new GameRuleSet();
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    const metricsStore = new MetricsStore(tempDbPath()).initialize();
    const metricsCollector = new MetricsCollector(metricsStore);
    let wsServer;

    const httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        try {
          const { activity } = metricsCollector.getFullMetrics();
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
            metrics: {
              totalRoundsAllTime:   activity.totalRoundsAllTime,
              totalRoundsToday:     activity.totalRoundsToday,
              currentActivePlayers: activity.currentActivePlayers,
            },
          }));
        } catch (err) {
          console.error('Health check failed:', err);
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'error', message: 'Health check failed' }));
        }
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    wsServer = new WebSocketServer({ httpServer, tableManager, metricsCollector });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port, metricsStore }));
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

describe('HTTP health check endpoint — failure', () => {
  let httpServer, port, metricsStore, errorSpy;

  beforeAll(async () => {
    ({ httpServer, port, metricsStore } = await startServer());
  });

  afterAll((done) => { metricsStore.close(); httpServer.close(done); });

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(MetricsCollector.prototype, 'getFullMetrics').mockImplementation(() => {
      throw new Error('SQLITE_CORRUPT: database disk image is malformed');
    });
  });

  afterEach(() => { jest.restoreAllMocks(); });

  test('returns 503 with a generic message, not the underlying error', async () => {
    const res = await get(port, '/health');
    expect(res.status).toBe(503);
    const body = JSON.parse(res.body);
    expect(body).toEqual({ status: 'error', message: 'Health check failed' });
    expect(res.body).not.toContain('SQLITE');
  });

  test('logs the real error with console.error', async () => {
    await get(port, '/health');
    expect(errorSpy).toHaveBeenCalledWith(
      'Health check failed:',
      expect.objectContaining({ message: expect.stringContaining('SQLITE_CORRUPT') }),
    );
  });
});

describe('HTTP health check endpoint', () => {
  let httpServer, port, metricsStore;

  beforeAll(async () => {
    ({ httpServer, port, metricsStore } = await startServer());
  });

  afterAll((done) => { metricsStore.close(); httpServer.close(done); });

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

  test('response includes a brief metrics summary (totals only, no player list)', async () => {
    const res = await get(port, '/health');
    const body = JSON.parse(res.body);
    expect(typeof body.metrics.totalRoundsAllTime).toBe('number');
    expect(typeof body.metrics.totalRoundsToday).toBe('number');
    expect(typeof body.metrics.currentActivePlayers).toBe('number');
    expect(body.metrics.players).toBeUndefined();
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
