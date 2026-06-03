class GameRuleSet {
  constructor({ numDecks = 6, reshuffleThreshold = 0.75, dealerStandThreshold = 17 } = {}) {
    this.numDecks = numDecks;
    this.reshuffleThreshold = reshuffleThreshold;
    this.dealerStandThreshold = dealerStandThreshold;
    Object.freeze(this);
  }
}

module.exports = { GameRuleSet };
