const { IGameVariant } = require('./IGameVariant');
const { PlayerStatus } = require('./Player');
const { FreeBetStrategyAdvisor } = require('./FreeBetStrategyAdvisor');

const _ADVISOR = new FreeBetStrategyAdvisor();

// 10-value card ranks that are NOT free-split eligible
const TEN_VALUE_RANKS = new Set(['10', 'J', 'Q', 'K']);

class FreeBetVariant extends IGameVariant {
  get name() { return 'free-bet'; }
  get description() { return 'Free Bet Blackjack — free doubles on 9/10/11, free splits on non-10 pairs, dealer 22 pushes'; }

  // Dealer hits soft 17 (same as base default — explicit for clarity).
  modifyRuleSet(baseRuleSet) { return baseRuleSet; }

  // Double only on two-card hands (same as standard default).
  canDoubleDown(hand) { return hand.getCards().length === 2; }

  // Always stand after double (same as standard default).
  standsAfterDouble(_hand) { return true; }

  // Splits allowed on pairs, excluding 10-value pairs only for FREE splits;
  // regular splits are never restricted by this variant — handled via Table/standard rules.
  canSplit(_hand) { return true; }

  // Returns true when the double on this hand qualifies as a FREE double:
  // exactly two cards with a hard total of 9, 10, or 11.
  isFreeDouble(hand) {
    const cards = hand.getCards();
    if (cards.length !== 2) return false;
    if (hand.isSoft()) return false;
    const score = hand.getScore();
    return score === 9 || score === 10 || score === 11;
  }

  // Returns true when the split on this pair qualifies as a FREE split:
  // any pair EXCEPT 10-value pairs (10, J, Q, K).
  isFreeSplit(hand) {
    const cards = hand.getCards();
    if (cards.length !== 2) return false;
    if (cards[0].rank !== cards[1].rank) return false;
    return !TEN_VALUE_RANKS.has(cards[0].rank);
  }

  // Dealer 22 → push for all non-bust player hands (player BJ still wins).
  computeOutcome({ handStatus, playerScore, dealerScore, dealerBJ, dealerBust }) {
    if (handStatus === PlayerStatus.BUST) return 'lose';
    if (dealerBJ) return handStatus === PlayerStatus.BLACKJACK ? 'push' : 'lose';
    if (dealerBust && dealerScore === 22) {
      // Dealer busts with 22 — all non-bust hands push, including blackjack
      return 'push';
    }
    if (dealerBust) return handStatus === PlayerStatus.BLACKJACK ? 'blackjack' : 'win';
    if (handStatus === PlayerStatus.BLACKJACK) return 'blackjack';
    return playerScore > dealerScore ? 'win' : playerScore < dealerScore ? 'lose' : 'push';
  }

  getAdvisor(_holeCardTier) { return _ADVISOR; }
}

module.exports = { FreeBetVariant };
