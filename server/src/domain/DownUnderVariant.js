const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { DownUnderStrategyAdvisor } = require('./DownUnderStrategyAdvisor');

const _ADVISORS = {
  small:  new DownUnderStrategyAdvisor('small'),
  medium: new DownUnderStrategyAdvisor('medium'),
  high:   new DownUnderStrategyAdvisor('high'),
};

class DownUnderVariant extends IGameVariant {
  get name() { return 'down-under'; }
  get description() { return 'Down Under Blackjack — push-22 rule, hole card tier reveal'; }

  // Dealer peeks on Ace or any 10-point upcard (same as default, explicit for clarity).
  shouldPeek(dealerUpCard) {
    return dealerUpCard.getValue() === 10 || dealerUpCard.rank === 'A';
  }

  // Map hole card color tier to size label.
  getHoleCardTier(holeCard) {
    const map = { blue: 'small', red: 'medium', gold: 'high' };
    return map[holeCard.getColorTier()] ?? null;
  }

  // Split aces receive one card and auto-stand; no re-splitting.
  // Detected by: exactly 2 cards, first card is an Ace.
  autoStandAfterSplitCard(hand) {
    const cards = hand.getCards();
    return cards.length === 2 && cards[0].rank === 'A';
  }

  // Barona-style push-22:
  //   - Dealer 22 → all standing hands push, EXCEPT player blackjack (which wins).
  //   - Dealer BJ → player BJ pushes, all others lose (standard US rules).
  //   - Player BJ vs no dealer BJ → blackjack payout.
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust }) {
    if (handStatus === PlayerStatus.BUST) return 'lose';
    if (dealerBJ) return handStatus === PlayerStatus.BLACKJACK ? 'push' : 'lose';
    if (dealerBust && dealerScore === 22) {
      return handStatus === PlayerStatus.BLACKJACK ? 'blackjack' : 'push';
    }
    if (dealerBust) return handStatus === PlayerStatus.BLACKJACK ? 'blackjack' : 'win';
    if (handStatus === PlayerStatus.BLACKJACK) return 'blackjack';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  // Return the tier-specific strategy advisor, or null if tier is unknown/null.
  getAdvisor(holeCardTier) {
    return _ADVISORS[holeCardTier] ?? null;
  }
}

module.exports = { DownUnderVariant };
