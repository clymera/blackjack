const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { ZombieStrategyAdvisor } = require('./ZombieStrategyAdvisor');

const _ADVISOR = new ZombieStrategyAdvisor();

// Zombie rules:
//   - Standard blackjack rules: dealer hits soft 17, dealer peeks for
//     blackjack (default US hole-card rule — Ace or 10-value up-card).
//   - Double allowed on any two-card hand, including after a split — except
//     split aces, which receive one card each and cannot act further.
//   - If the dealer's up-card is 7 through Ace, a player hand that busts
//     (including after doubling or splitting) has its bet "boxed" instead of
//     lost outright:
//       - Dealer busts with 23+  → boxed bet comes back to life, pays 1:1.
//       - Dealer busts with 22   → boxed bet loses.
//       - Dealer does not bust   → boxed bet loses.
//     A dealer up-card of 2-6 never boxes a bust — it just loses normally.
//   - Push-22 (funds the boxed-bet upside): dealer busts with exactly 22 →
//     every other standing (non-bust) hand pushes instead of winning,
//     except a natural blackjack, which still wins.
class ZombieVariant extends IGameVariant {
  get name() { return 'zombie'; }
  get description() { return 'Zombie — a bust vs. dealer 7-A is boxed for a chance to win if the dealer busts; dealer 22 pushes.'; }

  // Dealer hits soft 17 (same as base default — explicit for clarity).
  modifyRuleSet(baseRuleSet) { return baseRuleSet; }

  // Double allowed on any two-card hand, including after a split (standard default).
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // Split aces receive one card and auto-stand — no hit, no double, no re-split.
  autoStandAfterSplitCard(hand) {
    const cards = hand.getCards();
    return cards.length === 2 && cards[0].rank === 'A';
  }

  // A bust is "boxed" only when the dealer's up-card is 7 through Ace
  // (getValue() >= 7 covers 7,8,9,10-value cards, and Ace at 11).
  isBoxedBust(dealerUpCard) {
    return !!dealerUpCard && dealerUpCard.getValue() >= 7;
  }

  // Outcome computation:
  //   - Bust: boxed (dealer up 7-A) → wins only if dealer busts 23+, else
  //     loses (dealer 22 or no bust). Not boxed (dealer up 2-6) → always loses.
  //   - Blackjack: pays 3:2, pushes only against a dealer blackjack —
  //     exempt from the push-22 rule.
  //   - Dealer blackjack beats any other hand.
  //   - Dealer busts at exactly 22: all other standing hands push.
  //   - Any other dealer bust wins; otherwise compare scores.
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust, dealerUpCard }) {
    if (handStatus === PlayerStatus.BUST) {
      if (this.isBoxedBust(dealerUpCard)) {
        return (dealerBust && dealerScore >= 23) ? 'win' : 'lose';
      }
      return 'lose';
    }
    if (handStatus === PlayerStatus.BLACKJACK) {
      return dealerBJ ? 'push' : 'blackjack';
    }
    if (dealerBJ) return 'lose';
    if (dealerBust && dealerScore === 22) return 'push';
    if (dealerBust) return 'win';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  getAdvisor(_holeCardTier) { return _ADVISOR; }
}

module.exports = { ZombieVariant };
