const { IStrategyAdvisor } = require('./IStrategyAdvisor');

// Placeholder strategy for Zappit: every decision recommends standing.
// Real basic-strategy tables (accounting for the zap option) will replace
// this in a follow-up change.
class ZappitStrategyAdvisor extends IStrategyAdvisor {
  // eslint-disable-next-line no-unused-vars
  getRecommendation(_playerHand, _dealerUpCard) {
    return 'stand';
  }
}

module.exports = { ZappitStrategyAdvisor };
