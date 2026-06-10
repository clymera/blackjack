const { IGameVariant } = require('./IGameVariant');

class DoubleDownMadnessVariant extends IGameVariant {
  get name() { return 'double-down-madness'; }
  get description() { return 'Double Down Madness — double down on any number of cards.'; }

  // Override: allow double down on any hand with 2 or more cards (not just the initial two).
  canDoubleDown(hand) { return hand.getCards().length >= 2; }
}

module.exports = { DoubleDownMadnessVariant };
