class IStrategyAdvisor {
  // eslint-disable-next-line no-unused-vars
  getRecommendation(_playerHand, _dealerUpCard) {
    throw new Error('getRecommendation() must be implemented by subclass');
  }
}

module.exports = { IStrategyAdvisor };
