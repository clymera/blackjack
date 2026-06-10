const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { DoubleDownMadnessAdvisor } = require('./DoubleDownMadnessAdvisor');

// Double Down Madness rules:
//   - Each player receives ONE card to start (dealer gets two: one face-up, one hole).
//   - Double down is available on any hand with one or more cards.
//   - Re-doubling is allowed: each successive additional wager equals
//     the previous additional wager doubled (original $10 → +$10 → +$20 → +$40…).
//     This is automatically satisfied by the existing BettingService.doubleDown
//     logic, which doubles the current accumulated bet each time.
//   - Exception: if the player doubles with only a single Ace, the hand is
//     locked after receiving exactly one more card (cannot hit or double again).
//   - Splitting is not allowed.
//   - Dealer hits soft 17 (same as the standard GameRuleSet default — no override needed).
//   - If the dealer draws to exactly 22, all standing (non-bust) wagers push
//     instead of winning.
//   - Dealer blackjack beats all player hands, including any player with a
//     natural 21 on two cards (no push for player blackjack).
class DoubleDownMadnessVariant extends IGameVariant {
  get name() { return 'double-down-madness'; }
  get description() { return 'Double Down Madness — one-card start, double on any hand, re-doubling allowed, no splits, dealer 22 pushes.'; }

  // Players receive one card initially; dealer still receives two (handled by Table).
  getInitialPlayerCards() { return 1; }

  // Double down is available on any hand with at least one card.
  canDoubleDown(hand) { return hand.getCards().length >= 1; }

  // Lock the hand after doubling only when the player doubled with a single Ace:
  // "If the player doubles with only an ace, he shall get one additional card only."
  standsAfterDouble(hand) {
    const cards = hand.getCards();
    return cards.length === 1 && cards[0].rank === 'A';
  }

  // Splitting is not allowed in this variant.
  canSplit(_hand) { return false; }

  // Outcome computation for DDM:
  //   1. Player bust → lose.
  //   2. Dealer blackjack → all remaining hands lose (no BJ push for the player).
  //   3. Dealer total of 22 → all standing wagers push (not a normal dealer win/bust).
  //   4. All other dealer busts → player wins.
  //   5. Otherwise: standard high-card comparison.
  getAdvisor() { return new DoubleDownMadnessAdvisor(); }

  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust }) {
    if (handStatus === PlayerStatus.BUST) return 'lose';
    // Dealer blackjack beats all hands in DDM — including any player natural 21.
    if (dealerBJ) return 'lose';
    if (dealerBust && dealerScore === 22) return 'push';
    if (dealerBust) return 'win';
    // Natural 21 (set by playerDoubleDown when the two-card hand scores 21) pays 3:2.
    if (handStatus === PlayerStatus.BLACKJACK) return 'blackjack';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }
}

module.exports = { DoubleDownMadnessVariant };
