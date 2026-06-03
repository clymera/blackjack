const http = require('http');
const { ServerConfig } = require('./ServerConfig');
const { Shoe } = require('./domain/Shoe');
const { SessionManager } = require('./SessionManager');
const { WebSocketServer } = require('./WebSocketServer');

const config = ServerConfig.parse();
const shoe = new Shoe(config.numDecks, config.reshuffleThreshold);
const sessionManager = new SessionManager();
const httpServer = http.createServer();

new WebSocketServer({ httpServer, shoe, sessionManager });

httpServer.listen(config.port, () => {
  console.log(`Blackjack server listening on port ${config.port}`);
  console.log(`Shoe: ${config.numDecks} decks, reshuffle at ${config.reshuffleThreshold * 100}%`);
});
