// IGameVariant — base class for pluggable rule variants (Open/Closed Principle).
// Subclasses override only what they change; defaults match standard blackjack.
class IGameVariant {
  get name() { throw new Error('Subclass must implement name'); }
  get description() { throw new Error('Subclass must implement description'); }

  // Return a (possibly modified) copy of the given ruleSet for this variant.
  modifyRuleSet(baseRuleSet) { return baseRuleSet; }

  // Return true if double down is allowed given the player's current hand.
  // Standard: only on the initial two cards.
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // Return any extra actions available to the player beyond hit/stand/double/split.
  getSpecialActions(_hand, _gameState) { return []; }

  // Apply a special action returned by getSpecialActions.
  applySpecialAction(_action, _table, _seat) {}

  // Return a custom IStrategyAdvisor for this variant, or null to use the default.
  getAdvisor() { return null; }
}

module.exports = { IGameVariant };
