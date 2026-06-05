const http = require('http');
const { ServerConfig } = require('./ServerConfig');
const { GameRuleSet } = require('./domain/GameRuleSet');
const { Shoe } = require('./domain/Shoe');
const { SessionManager } = require('./SessionManager');
const { WebSocketServer } = require('./WebSocketServer');

const config = ServerConfig.parse();
const ruleSet = new GameRuleSet({ numDecks: config.numDecks, reshuffleThreshold: config.reshuffleThreshold });
const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
const sessionManager = new SessionManager();
const httpServer = http.createServer();

new WebSocketServer({ httpServer, shoe, ruleSet, sessionManager });

httpServer.listen(config.port, () => {
  console.log(`Blackjack server listening on port ${config.port}`);
  console.log(`Shoe: ${ruleSet.numDecks} decks, reshuffle at ${ruleSet.reshuffleThreshold * 100}%`);
  console.log(`Dealer: stand on ${ruleSet.dealerHitsSoft17 ? 'hard' : 'all'} ${ruleSet.dealerStandThreshold}+`);
});
