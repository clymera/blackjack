class Hand {
  constructor() {
    this._cards = [];
  }

  addCard(card) {
    this._cards.push(card);
  }

  getCards() {
    return [...this._cards];
  }

  getScore() {
    let score = this._cards.reduce((sum, card) => sum + card.getValue(), 0);
    let aces = this._cards.filter(c => c.rank === 'A').length;
    while (score > 21 && aces > 0) {
      score -= 10;
      aces--;
    }
    return score;
  }

  isBust() {
    return this.getScore() > 21;
  }

  isBlackjack() {
    if (this._cards.length !== 2) return false;
    return this.getScore() === 21;
  }

  isSoft() {
    const aces = this._cards.filter(c => c.rank === 'A').length;
    if (aces === 0) return false;
    const rawScore = this._cards.reduce((sum, card) => sum + card.getValue(), 0);
    let adjusted = rawScore;
    let reduced = 0;
    while (adjusted > 21 && reduced < aces) {
      adjusted -= 10;
      reduced++;
    }
    return reduced < aces;
  }

  toString() {
    return this._cards.map(c => c.toString()).join(', ');
  }
}

module.exports = { Hand };
