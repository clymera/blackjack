const http = require('http');
const { ServerConfig } = require('./ServerConfig');
const { GameRuleSet } = require('./domain/GameRuleSet');
const { Shoe } = require('./domain/Shoe');
const { Table } = require('./domain/Table');
const { TableManager } = require('./TableManager');
const { WebSocketServer } = require('./WebSocketServer');
const { registry } = require('./domain/VariantRegistry');

const config = ServerConfig.parse();
const ruleSet = new GameRuleSet({ numDecks: config.numDecks, reshuffleThreshold: config.reshuffleThreshold });
const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
const variantName = process.env.VARIANT || 'standard';
const variant = registry.get(variantName) || registry.get('standard');
const table = new Table({ shoe, ruleSet, variant });
const tableManager = new TableManager(table);

// Respond to health checks so Render (and other proxies) know the service is
// alive. Without this handler the HTTP server returns no response, causing
// Render to mark the instance unhealthy, restart it, and briefly overlap two
// instances — which means players land on different in-memory tables.
const httpServer = http.createServer((req, res) => {
  // Allow cross-origin requests so the React dev server (different port) can call the API.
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

httpServer.listen(config.port, () => {
  console.log(`Blackjack server listening on port ${config.port}`);
  console.log(`Shoe: ${ruleSet.numDecks} decks, reshuffle at ${ruleSet.reshuffleThreshold * 100}%`);
  console.log(`Dealer: stand on ${ruleSet.dealerHitsSoft17 ? 'hard' : 'all'} ${ruleSet.dealerStandThreshold}+`);
  console.log(`Variant: ${variant.name} — ${variant.description}`);
});
