// DoubleDownMadnessAdvisor — optimal strategy for the Double Down Madness variant.
//
// Source: Wizard of Odds
//   Hard totals: wizardofodds.com/media/content_images/599/double-down-madness-hard.jpg
//   Soft totals: wizardofodds.com/media/content_images/600/double-down-madness-soft.jpg
//
// Decision order:
//   1. One card + 10-point → double
//   2. One card + Ace      → double
//   3. Soft hand (Ace = 11): soft total table (totals 12–21)
//   4. Hard hand:           hard total table  (totals 2–21)

const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double';

// Maps dealer up-card rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// Hard total table — row 0 = hard 2, row 1 = hard 3, …, row 19 = hard 21.
// Index = score - 2.
const HARD_DDM = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, D, D, H, H, H, H], //  2  D vs 6-7
  [H, H, H, H, D, H, H, H, H, H], //  3  D vs 6
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, H, D, D, H, H, H, H], //  8  D vs 6-7
  [H, D, D, D, D, D, D, H, H, H], //  9  D vs 3-8
  [D, D, D, D, D, D, D, D, H, H], // 10  D vs 2-9
  [D, D, D, D, D, D, D, D, D, D], // 11  D vs all
  [H, H, H, S, S, H, H, H, H, H], // 12  S vs 5-6
  [H, S, S, S, S, H, H, H, H, H], // 13  S vs 3-6
  [S, S, S, S, S, H, H, H, H, H], // 14  S vs 2-6
  [S, S, S, S, S, H, H, H, H, H], // 15  S vs 2-6
  [S, S, S, S, S, H, H, H, H, H], // 16  S vs 2-6
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft total table — row 0 = soft 12 (A+A), …, row 7 = soft 19+.
// Index = min(score - 12, 7).
const SOFT_DDM = [
//   2  3  4  5  6  7  8  9  T  A
  [H, D, D, D, D, D, D, H, H, H], // soft 12  A+A    D vs 3-8
  [H, H, D, D, D, D, D, H, H, H], // soft 13  A+2    D vs 4-8
  [H, H, D, D, D, D, D, H, H, H], // soft 14  A+3    D vs 4-8
  [H, H, H, D, D, D, D, H, H, H], // soft 15  A+4    D vs 5-8
  [H, H, H, H, D, D, D, H, H, H], // soft 16  A+5    D vs 6-8
  [D, D, D, D, D, S, S, H, H, H], // soft 17  A+6    D vs 2-6, S vs 7-8, H vs 9-A
  [S, S, S, D, D, S, S, H, H, H], // soft 18  A+7    S vs 2-4, D vs 5-6, S vs 7-8, H vs 9-A
  [S, S, S, S, S, S, S, S, S, S], // soft 19+  A+8+  all S
];

class DoubleDownMadnessAdvisor extends IStrategyAdvisor {
  getRecommendation(playerHand, dealerUpCard) {
    const cards = playerHand.getCards();
    const di = DEALER_IDX[dealerUpCard.rank];

    // FIRST CARD RULES (single-card hand)
    if (cards.length === 1) {
      if (cards[0].getValue() === 10) return D;
      if (cards[0].rank === 'A') return D;
    }

    const score = playerHand.getScore();

    // Soft total (Ace counted as 11)
    if (playerHand.isSoft() && score >= 12 && score <= 21) {
      return SOFT_DDM[Math.min(score - 12, 7)][di];
    }

    // Hard total
    if (score >= 2 && score <= 21) {
      return HARD_DDM[Math.min(score - 2, 19)][di];
    }

    return H;
  }
}

module.exports = { DoubleDownMadnessAdvisor };
