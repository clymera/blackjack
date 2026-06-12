const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

const S = 'stand';

// Placeholder: all-stand until real strategy tables are populated.
// Hard totals 4–21 (18 rows), dealer 2–A (10 cols)
const HARD = Array.from({ length: 18 }, () => Array(10).fill(S));
// Soft totals soft-13 through soft-20 (8 rows)
const SOFT = Array.from({ length: 8 }, () => Array(10).fill(S));
// Pairs: 2–2 through A–A (10 rows)
const PAIRS = Array.from({ length: 10 }, () => Array(10).fill(S));

// Pair rank to row index (2=0, 3=1, 4=2, 5=3, 6=4, 7=5, 8=6, 9=7, 10/J/Q/K=8, A=9)
const PAIR_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

class BlackjackSwitchStrategyAdvisor extends IStrategyAdvisor {
  getRecommendation(playerHand, dealerUpCard) {
    const cards = playerHand.getCards();
    const di = DEALER_IDX[dealerUpCard.rank];
    if (di === undefined) return 'stand';

    // Pairs table takes priority
    if (cards.length === 2 && cards[0].rank === cards[1].rank) {
      const row = PAIR_IDX[cards[0].rank];
      return PAIRS[row][di];
    }

    // Soft totals
    if (playerHand.isSoft()) {
      const score = playerHand.getScore();
      if (score >= 13 && score <= 20) {
        return SOFT[score - 13][di];
      }
      return 'stand';
    }

    // Hard totals
    const score = playerHand.getScore();
    if (score <= 4) return HARD[0][di];
    if (score >= 21) return HARD[17][di];
    return HARD[score - 4][di];
  }

  getActionLabel(playerHand, dealerUpCard) {
    const rec = this.getRecommendation(playerHand, dealerUpCard);
    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double (or Hit)', split: 'Split' };
    return labels[rec] ?? 'Stand';
  }
}

module.exports = { BlackjackSwitchStrategyAdvisor };
