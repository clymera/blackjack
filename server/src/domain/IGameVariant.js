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

  // Number of hands each player starts the round with.
  // Standard: 1. Blackjack Switch: 2.
  getInitialHandCount() { return 1; }

  // Return true if this variant has a switch phase between the deal and play.
  // During the switch phase, players may swap second cards between their hands.
  requiresSwitchPhase() { return false; }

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
  // switchHappened: true if this seat performed a card switch (used by Blackjack Switch).
  // eslint-disable-next-line no-unused-vars
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust, switchHappened }) {
    if (handStatus === PlayerStatus.BLACKJACK) {
      return dealerBJ ? 'push' : 'blackjack';
    }
    if (handStatus === PlayerStatus.BUST || dealerBJ) return 'lose';
    if (dealerBust) return 'win';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  // Return true if the dealer should peek for blackjack with this upcard.
  // Default: US hole-card rule — peek on Ace or any 10-point card.
  shouldPeek(dealerUpCard) {
    return dealerUpCard.getValue() === 10 || dealerUpCard.rank === 'A';
  }

  // Return the hole card's tier label ("small"|"medium"|"high") or null if this
  // variant does not reveal the hole card tier (default: never reveal).
  getHoleCardTier(_holeCard) { return null; }

  // Return true if a split hand should automatically stand after receiving its
  // second card (e.g. split aces in Down Under Blackjack). Default: never.
  autoStandAfterSplitCard(_hand) { return false; }

  // Return true if this variant offers a pre-peek zap/redraw decision (Zappit).
  // When true, every active seat must zap or decline before the dealer peek
  // check runs. Default: no zap phase.
  requiresZapPhase() { return false; }

  // Return true if the given hand is eligible to zap: must be exactly the
  // original two dealt cards, with a score in the variant's zappable range.
  // Default: never eligible.
  canZap(_hand) { return false; }

  // Return true if a busted hand's bet is "boxed" (held for a chance to win
  // if the dealer subsequently busts) rather than lost immediately, given the
  // dealer's up-card (Zombie). Default: never — a bust always loses outright.
  isBoxedBust(_dealerUpCard) { return false; }

  // Return true if a BJ hand should be auto-marked and skipped without player action
  // when it becomes the active hand mid-play. Default: false (player may choose to stand on 21).
  // Blackjack Switch uses this so switched-to-BJ hands are automatically advanced past.
  autoPassBJHand(_hand) { return false; }

  // Return true if this double action qualifies as a "free double" (no chip deduction).
  // Default: never free.
  isFreeDouble(_hand) { return false; }

  // Return true if this split action qualifies as a "free split" (no chip deduction
  // for the new hand). Default: never free.
  isFreeSplit(_hand) { return false; }

  // Return any extra actions available to the player beyond hit/stand/double/split.
  getSpecialActions(_hand, _gameState) { return []; }

  // Apply a special action returned by getSpecialActions.
  applySpecialAction(_action, _table, _seat) {}

  // Return a custom IStrategyAdvisor for this variant, or null to use the default.
  // holeCardTier is passed by Down Under; other variants ignore it.
  getAdvisor(_holeCardTier) { return null; }
}

module.exports = { IGameVariant };
