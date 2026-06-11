const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

// Down Under Blackjack electronic-reader color tier (server-side only).
// Used to reveal whether the dealer hole card is small, medium, or high.
const _COLOR_TIER = {
  '2': 'blue', '3': 'blue', '4': 'blue', '5': 'blue',
  '6': 'red',  '7': 'red',  '8': 'red',  '9': 'red',
  '10': 'gold', 'J': 'gold', 'Q': 'gold', 'K': 'gold', 'A': 'gold',
};

const CardColorTier = {
  fromRank(rank) { return _COLOR_TIER[rank] ?? null; },
};

class Card {
  constructor(suit, rank) {
    this.suit = suit;
    this.rank = rank;
  }

  getValue() {
    if (this.rank === 'A') return 11;
    if (['J', 'Q', 'K'].includes(this.rank)) return 10;
    return parseInt(this.rank, 10);
  }

  // Returns "blue" (2–5), "red" (6–9), or "gold" (10–A).
  getColorTier() { return CardColorTier.fromRank(this.rank); }

  toString() {
    return `${this.rank} of ${this.suit}`;
  }
}

module.exports = { Card, CardColorTier, SUITS, RANKS };
