// IGameVariant — base class for pluggable rule variants (Open/Closed Principle).
// Subclasses override only what they change; defaults match standard blackjack.
const { PlayerStatus } = require('./Player');

class IGameVariant {
  get name() { throw new Error('Subclass must implement name'); }
  get description() { throw new Error('Subclass must implement description'); }

  // Return a (possibly modified) rule set for this variant.
  // Default: return the base rule set unchanged.
  modifyRuleSet(baseRuleSet) { return baseRuleSet; }

  // Number of cards dealt to each player at the start of a round.
  // Standard: 2 (one card per player, then a second round).
  getInitialPlayerCards() { return 2; }

  // Return true if double down is allowed given the player's current hand.
  // Standard: only on the initial two cards.
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // Return true if the hand should automatically stand after a double-down card
  // is dealt. Called with the hand state BEFORE the new card is added.
  // Standard: always stand (double down ends the hand).
  standsAfterDouble(_hand) { return true; }

  // Return true if split is allowed on this hand.
  // Standard: pairs only (handled by Table; variant can disable entirely).
  canSplit(_hand) { return true; }

  // Compute the outcome string for one player hand.
  // handStatus: PlayerStatus value; dealerBust: dealer.hand.isBust().
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust }) {
    if (handStatus === PlayerStatus.BLACKJACK) {
      return dealerBJ ? 'push' : 'blackjack';
    }
    if (handStatus === PlayerStatus.BUST || dealerBJ) return 'lose';
    if (dealerBust) return 'win';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  // Return any extra actions available to the player beyond hit/stand/double/split.
  getSpecialActions(_hand, _gameState) { return []; }

  // Apply a special action returned by getSpecialActions.
  applySpecialAction(_action, _table, _seat) {}

  // Return a custom IStrategyAdvisor for this variant, or null to use the default.
  getAdvisor() { return null; }
}

module.exports = { IGameVariant };
