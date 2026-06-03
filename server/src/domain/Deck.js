const { Card, SUITS, RANKS } = require('./Card');

class Deck {
  constructor() {
    this._cards = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        this._cards.push(new Card(suit, rank));
      }
    }
  }

  getCards() {
    return [...this._cards];
  }
}

module.exports = { Deck };
