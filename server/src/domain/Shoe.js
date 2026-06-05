const { Deck } = require('./Deck');

class Shoe {
  constructor(numDecks = 6, reshuffleThreshold = 0.75) {
    this._numDecks = numDecks;
    this._reshuffleThreshold = reshuffleThreshold;
    this._total = numDecks * 52;
    this._cards = [];
    this._discardPile = [];
    this._dealtCount = 0;
    this._buildShoe();
    this.shuffle();
  }

  _buildShoe() {
    for (let i = 0; i < this._numDecks; i++) {
      this._cards.push(...new Deck().getCards());
    }
  }

  shuffle() {
    this._cards = [...this._cards, ...this._discardPile];
    this._discardPile = [];
    for (let i = this._cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this._cards[i], this._cards[j]] = [this._cards[j], this._cards[i]];
    }
    this._dealtCount = 0;
  }

  deal() {
    if (this._cards.length === 0) throw new Error('Shoe is empty');
    this._dealtCount++;
    return this._cards.pop();
  }

  returnCards(cards) {
    this._discardPile.push(...cards);
  }

  discardCount() {
    return this._discardPile.length;
  }

  needsReshuffle() {
    return this._dealtCount / this._total >= this._reshuffleThreshold;
  }

  cardsRemaining() {
    return this._cards.length;
  }

  totalCards() {
    return this._total;
  }

  numDecks() {
    return this._numDecks;
  }

  reshuffleThreshold() {
    return this._reshuffleThreshold;
  }
}

module.exports = { Shoe };
