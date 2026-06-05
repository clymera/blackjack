class GameRuleSet {
  constructor({ numDecks = 6, reshuffleThreshold = 0.75, dealerStandThreshold = 17, dealerHitsSoft17 = true } = {}) {
    this.numDecks = numDecks;
    this.reshuffleThreshold = reshuffleThreshold;
    this.dealerStandThreshold = dealerStandThreshold;
    this.dealerHitsSoft17 = dealerHitsSoft17;
    Object.freeze(this);
  }
}

module.exports = { GameRuleSet };
