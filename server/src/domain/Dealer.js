const { Hand } = require('./Hand');

class Dealer {
  constructor() {
    this.hand = new Hand();
  }

  receiveCard(card) {
    this.hand.addCard(card);
  }

  shouldHit() {
    return this.hand.getScore() < 17;
  }

  reset() {
    this.hand = new Hand();
  }
}

module.exports = { Dealer };
