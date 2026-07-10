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
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'metrics-endpoint-')), 'metrics.db');
}

function startServer() {
  return new Promise((resolve) => {
    const ruleSet = new GameRuleSet();
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    const metricsStore = new MetricsStore(tempDbPath()).initialize();
    const metricsCollector = new MetricsCollector(metricsStore);

    const httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/metrics') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(metricsCollector.getFullMetrics()));
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    new WebSocketServer({ httpServer, tableManager, metricsCollector });
    httpServer.listen(0, () => resolve({
      httpServer, port: httpServer.address().port, metricsStore, metricsCollector,
    }));
  });
}

function get(port, urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${port}${urlPath}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

describe('GET /metrics', () => {
  let httpServer, port, metricsStore, metricsCollector;

  beforeAll(async () => {
    ({ httpServer, port, metricsStore, metricsCollector } = await startServer());
    metricsCollector.onServerStart();
  });

  afterAll((done) => { metricsStore.close(); httpServer.close(done); });

  test('returns 200 with the correct top-level keys', async () => {
    const res = await get(port, '/metrics');
    expect(res.status).toBe(200);

    const body = JSON.parse(res.body);
    expect(Object.keys(body).sort()).toEqual(['activity', 'health', 'players']);
  });

  test('health section contains all required fields', async () => {
    const res = await get(port, '/metrics');
    const { health } = JSON.parse(res.body);

    expect(typeof health.uptime).toBe('number');
    expect(typeof health.memoryUsedMB).toBe('number');
    expect(typeof health.memoryTotalMB).toBe('number');
    expect(typeof health.activeConnections).toBe('number');
    expect(typeof health.environment).toBe('string');
    expect(typeof health.serverVersion).toBe('string');
    expect(typeof health.lastRestartAt).toBe('string');
  });

  test('activity section contains all required fields', async () => {
    const res = await get(port, '/metrics');
    const { activity } = JSON.parse(res.body);

    expect(typeof activity.totalRoundsAllTime).toBe('number');
    expect(typeof activity.totalRoundsToday).toBe('number');
    expect(typeof activity.handsPerHour).toBe('number');
    expect(Array.isArray(activity.hourlyRoundCounts)).toBe(true);
    expect(activity.hourlyRoundCounts).toHaveLength(12);
    expect(typeof activity.peakConcurrentPlayers).toBe('number');
    expect(typeof activity.currentActivePlayers).toBe('number');
    expect(typeof activity.averageRoundDuration).toBe('number');
    expect(typeof activity.variantBreakdown).toBe('object');
  });

  test('players array is empty with no rounds played yet', async () => {
    const res = await get(port, '/metrics');
    const { players } = JSON.parse(res.body);
    expect(players).toEqual([]);
  });

  test('players array contains correct data after known rounds played', async () => {
    metricsCollector.onRoundCompleted({
      variant: 'standard',
      playerCount: 1,
      durationSecs: 30,
      outcomes: ['win'],
    });
    metricsCollector.onPlayerHandCompleted('Alice', {
      outcome: 'win',
      wasBlackjack: true,
      decisions: [{ correct: true }, { correct: false }],
      variant: 'standard',
    });

    const res = await get(port, '/metrics');
    const { players, activity } = JSON.parse(res.body);

    expect(activity.totalRoundsAllTime).toBe(1);
    expect(players).toEqual([
      expect.objectContaining({
        name: 'Alice',
        totalHands: 1,
        wins: 1,
        losses: 0,
        pushes: 0,
        winRate: 100,
        blackjacksHit: 1,
        mostCommonOutcome: 'win',
        strategyAccuracy: 50,
        favoriteVariant: 'standard',
      }),
    ]);
  });
});
