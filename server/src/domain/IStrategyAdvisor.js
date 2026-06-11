class IStrategyAdvisor {
  // eslint-disable-next-line no-unused-vars
  getRecommendation(_playerHand, _dealerUpCard) {
    throw new Error('getRecommendation() must be implemented by subclass');
  }

  // Returns a human-readable label for the recommendation, e.g. "Double (or Hit)".
  // Subclasses may override to expose D vs DS distinctions; the default maps the
  // getRecommendation() result to a plain label.
  getActionLabel(playerHand, dealerUpCard) {
    const rec = this.getRecommendation(playerHand, dealerUpCard);
    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double (or Hit)', split: 'Split' };
    return labels[rec] ?? 'Hit';
  }
}

module.exports = { IStrategyAdvisor };
