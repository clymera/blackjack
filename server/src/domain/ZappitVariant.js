const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { ZappitStrategyAdvisor } = require('./ZappitStrategyAdvisor');

const _ADVISOR = new ZappitStrategyAdvisor();

// Zappit rules:
//   - On the first two dealt cards, a HARD hand totaling 15-18 may be
//     "zapped": both cards are replaced with two fresh cards from the shoe.
//     Zapping happens before the dealer peeks for blackjack. Soft 15-18
//     (e.g. A+4 through A+7) is not eligible — only hard totals qualify.
//   - Blackjack before zapping pays 3:2 (standard natural-blackjack rules —
//     pushes only against a dealer blackjack).
//   - Blackjack after zapping is an immediate winner, paid even money (1:1),
//     even against a dealer blackjack or a dealer bust to 22.
//   - Dealer hits soft 17.
//   - Dealer draws to exactly 22: all other standing (non-bust) hands push
//     instead of winning.
//   - Double down allowed on any two-card hand, including after a split.
//   - Split aces receive one card each and cannot be re-split.
class ZappitVariant extends IGameVariant {
  get name() { return 'zappit'; }
  get description() { return 'Zappit — zap a hard 15-18 for two fresh cards before the dealer peeks; dealer 22 pushes.'; }

  // Dealer hits soft 17 (same as base default — explicit for clarity).
  modifyRuleSet(baseRuleSet) { return baseRuleSet; }

  // Offers the pre-peek zap decision.
  requiresZapPhase() { return true; }

  // Eligible to zap: exactly the original two dealt cards, hard total 15-18.
  // Soft hands (e.g. A+4-A+7) are never eligible, even though their score
  // falls in the same 15-18 range.
  canZap(hand) {
    const cards = hand.getCards();
    if (cards.length !== 2) return false;
    if (hand.isSoft()) return false;
    const score = hand.getScore();
    return score >= 15 && score <= 18;
  }

  // Double allowed on any two-card hand, including after a split (standard default).
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // Split aces receive one card and auto-stand; no re-splitting.
  autoStandAfterSplitCard(hand) {
    const cards = hand.getCards();
    return cards.length === 2 && cards[0].rank === 'A';
  }

  // Outcome computation:
  //   - Bust always loses.
  //   - Zapped blackjack is an immediate winner (1:1) — beats a dealer
  //     blackjack and is unaffected by the dealer-22 push rule.
  //   - Natural (non-zapped) blackjack pays 3:2 and pushes only against a
  //     dealer blackjack — unaffected by the dealer-22 push rule.
  //   - Dealer blackjack beats any other hand.
  //   - Dealer busts at exactly 22: all other standing hands push.
  //   - Any other dealer bust wins; otherwise compare scores.
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust, zapHappened }) {
    if (handStatus === PlayerStatus.BUST) return 'lose';
    if (handStatus === PlayerStatus.BLACKJACK) {
      if (zapHappened) return 'win';
      return dealerBJ ? 'push' : 'blackjack';
    }
    if (dealerBJ) return 'lose';
    if (dealerBust && dealerScore === 22) return 'push';
    if (dealerBust) return 'win';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  getAdvisor(_holeCardTier) { return _ADVISOR; }
}

module.exports = { ZappitVariant };
