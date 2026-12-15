const http = require('http');
const path = require('path');
const { ServerConfig } = require('./ServerConfig');
const { GameRuleSet } = require('./domain/GameRuleSet');
const { Shoe } = require('./domain/Shoe');
const { Table } = require('./domain/Table');
const { TableManager } = require('./TableManager');
const { WebSocketServer } = require('./WebSocketServer');
const { registry } = require('./domain/VariantRegistry');
const { MetricsStore } = require('./metrics/MetricsStore');
const { MetricsCollector } = require('./metrics/MetricsCollector');

const METRICS_BROADCAST_INTERVAL_MS = 30000;

const config = ServerConfig.parse();
const ruleSet = new GameRuleSet({ numDecks: config.numDecks, reshuffleThreshold: config.reshuffleThreshold });
const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
const variantName = process.env.VARIANT || 'standard';
const variant = registry.get(variantName) || registry.get('standard');
const table = new Table({ shoe, ruleSet, variant });
const tableManager = new TableManager(table);

const metricsStore = new MetricsStore(path.join(__dirname, '..', 'data', 'metrics.db')).initialize();
const metricsCollector = new MetricsCollector(metricsStore);

// wsServer is assigned after httpServer is created; the health handler closure
// captures the binding so it sees the live value by the time requests arrive.
let wsServer;

// Respond to health checks so Render (and other proxies) know the service is
// alive. Without this handler the HTTP server returns no response, causing
// Render to mark the instance unhealthy, restart it, and briefly overlap two
// instances — which means players land on different in-memory tables.
const httpServer = http.createServer((req, res) => {
  // Allow cross-origin requests so the React dev server (different port) can call the API.
  res.setHeader('Access-Control-Allow-Origin', '*');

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
        // Brief totals only (no player list) — lets CI smoke tests confirm
        // metrics are being collected without a separate /metrics call.
        metrics: {
          totalRoundsAllTime:   activity.totalRoundsAllTime,
          totalRoundsToday:     activity.totalRoundsToday,
          currentActivePlayers: activity.currentActivePlayers,
        },
      }));
    } catch (err) {
      // Log the real error server-side; don't leak internals to unauthenticated callers.
      console.error('Health check failed:', err);
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'error', message: 'Health check failed' }));
    }
  } else if (req.method === 'GET' && req.url === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(metricsCollector.getFullMetrics()));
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

wsServer = new WebSocketServer({ httpServer, tableManager, metricsCollector });

metricsCollector.onServerStart();
setInterval(() => metricsCollector.broadcastMetricsUpdate(), METRICS_BROADCAST_INTERVAL_MS).unref();

httpServer.listen(config.port, () => {
  console.log(`Blackjack server listening on port ${config.port}`);
  console.log(`Shoe: ${ruleSet.numDecks} decks, reshuffle at ${ruleSet.reshuffleThreshold * 100}%`);
  const soft17 = ruleSet.dealerHitsSoft17 ? `hits soft ${ruleSet.dealerStandThreshold}` : `stands on all ${ruleSet.dealerStandThreshold}+`;
  console.log(`Dealer: ${soft17}`);
  console.log(`Variant: ${variant.name} — ${variant.description}`);
});
