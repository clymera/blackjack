const { Hand } = require('./Hand');

class Dealer {
  constructor(ruleSet) {
    this.hand = new Hand();
    this._ruleSet = ruleSet;
  }

  receiveCard(card) {
    this.hand.addCard(card);
  }

  shouldHit() {
    const score = this.hand.getScore();
    return score < this._ruleSet.dealerStandThreshold ||
      (score === this._ruleSet.dealerStandThreshold &&
        this._ruleSet.dealerHitsSoft17 &&
        this.hand.isSoft());
  }

  reset() {
    this.hand = new Hand();
  }
}

module.exports = { Dealer };
