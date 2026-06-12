const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double', P = 'split';

// Maps dealer up-card rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// Hard totals — real money hands [playerTotal - 4][dealerIdx] (totals 4–21)
// Source: "REAL MONEY HAND, HARD TOTALS"
// FD (free double) maps to D — game logic determines whether the double is free.
const HARD_REAL = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4 (not in source; same as 5–8)
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, H, H, H, H, H, H, H], //  8
  [D, D, D, D, D, D, D, D, D, D], //  9  FD 2-A
  [D, D, D, D, D, D, D, D, D, D], // 10  FD 2-A
  [D, D, D, D, D, D, D, D, D, D], // 11  FD 2-A
  [H, H, H, S, S, H, H, H, H, H], // 12  H 2-4, S 5-6, H 7-A
  [H, S, S, S, S, H, H, H, H, H], // 13  H 2, S 3-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 14  S 2-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 15  S 2-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 16  S 2-6, H 7-A
  [S, S, S, S, S, S, S, S, S, S], // 17  S 2-A
  [S, S, S, S, S, S, S, S, S, S], // 18  S 2-A
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals — real money hands [softTotal - 13][dealerIdx] (soft 13–20)
// Source: "REAL MONEY HAND, SOFT TOTALS"
// Soft 12 (A+A) is always a pair → pairs table; soft 21 is blackjack.
const SOFT_REAL = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], // soft 13  A+2  H 2-A
  [H, H, H, H, H, H, H, H, H, H], // soft 14  A+3  H 2-A
  [H, H, H, H, H, H, H, H, H, H], // soft 15  A+4  H 2-A
  [H, H, H, H, D, H, H, H, H, H], // soft 16  A+5  H 2-5, D 6, H 7-A
  [H, H, H, D, D, H, H, H, H, H], // soft 17  A+6  H 2-4, D 5-6, H 7-A
  [S, S, S, D, D, S, S, H, H, H], // soft 18  A+7  S 2-4, D 5-6, S 7-8, H 9-A
  [S, S, S, S, S, S, S, S, S, S], // soft 19  A+8  S 2-A
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9  S 2-A
];

// Hard totals — free bet hands [playerTotal - 4][dealerIdx] (totals 4–21)
// Source: "FREE HAND, HARD TOTALS"
// NOTE: Hard 17 hits vs 7-9 and A — unusual but intentional for push-22 dynamics.
const HARD_FREE = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4  H 2-A
  [H, H, H, H, H, H, H, H, H, H], //  5  H 2-A
  [H, H, H, H, H, H, H, H, H, H], //  6  H 2-A
  [H, H, H, H, H, H, H, H, H, H], //  7  H 2-A
  [H, H, H, H, H, H, H, H, H, H], //  8  H 2-A
  [D, D, D, D, D, D, D, D, D, D], //  9  FD 2-A
  [D, D, D, D, D, D, D, D, D, D], // 10  FD 2-A
  [D, D, D, D, D, D, D, D, D, D], // 11  FD 2-A
  [H, H, H, S, S, H, H, H, H, H], // 12  H 2-4, S 5-6, H 7-A
  [H, S, S, S, S, H, H, H, H, H], // 13  H 2, S 3-6, H 7-A
  [H, S, S, S, S, H, H, H, H, H], // 14  H 2, S 3-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 15  S 2-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 16  S 2-6, H 7-A
  [S, S, S, S, S, H, H, H, S, H], // 17  S 2-6, H 7-9, S 10, H A
  [S, S, S, S, S, S, S, S, S, S], // 18  S 2-A
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals — free bet hands [softTotal - 13][dealerIdx] (soft 13–20)
// Source: "FREE HAND, SOFT TOTALS"
// Soft 21 (non-BJ, possible after splitting aces) falls through to hard 21 = S.
const SOFT_FREE = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], // soft 13  A+2  H 2-A
  [H, H, H, H, H, H, H, H, H, H], // soft 14  A+3  H 2-A
  [H, H, H, H, H, H, H, H, H, H], // soft 15  A+4  H 2-A
  [H, H, H, H, D, H, H, H, H, H], // soft 16  A+5  H 2-5, D 6, H 7-A
  [H, H, H, D, D, H, H, H, H, H], // soft 17  A+6  H 2-4, D 5-6, H 7-A
  [H, H, D, D, D, S, H, H, H, H], // soft 18  A+7  H 2-3, D 4-6, S 7, H 8-A
  [S, S, S, D, D, S, S, S, S, S], // soft 19  A+8  S 2-4, D 5-6, S 7-A
  [S, S, S, S, D, S, S, S, S, S], // soft 20  A+9  S 2-5, D 6, S 7-A
];

// Pairs — applies to both real and free bet hands [cardValue][dealerIdx]
// Source: "SPLITS"
// FP (free split) maps to P; FD (free double on 5s) maps to D.
// 10-value pairs (10/J/Q/K all have getValue()=10) stand — no free split.
const PAIRS = {
//        2  3  4  5  6  7  8  9  T  A
  2:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  3:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  4:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  5:  [D, D, D, D, D, D, D, D, D, D], // FD 2-A (hard 10 — free double)
  6:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  7:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  8:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  9:  [P, P, P, P, P, P, P, P, P, P], // FP 2-A
  10: [S, S, S, S, S, S, S, S, S, S], // S  2-A (10-value pairs — no free split)
  11: [P, P, P, P, P, P, P, P, P, P], // FP 2-A (Aces)
};

class FreeBetStrategyAdvisor extends IStrategyAdvisor {
  // isFreeHand: true when the active hand holds a free-bet token (split hand),
  // selecting the FREE HAND tables; false selects the REAL MONEY HAND tables.
  getRecommendation(hand, dealerUpCard, isFreeHand = false) {
    const cards = hand.getCards();
    const score = hand.getScore();
    const dealerIdx = DEALER_IDX[dealerUpCard.rank] ?? 8;
    const canDouble = cards.length === 2;

    // Pairs table applies to both real and free hands (checked before soft/hard).
    if (canDouble && cards[0].rank === cards[1].rank) {
      const cardValue = cards[0].getValue();
      const action = (PAIRS[cardValue] ?? PAIRS[10])[dealerIdx];
      // D in the pairs table (5s) = free double on hard 10; only valid on 2-card hand.
      if (action === D) return canDouble ? D : H;
      return action;
    }

    // Soft totals (soft 13–20).
    if (hand.isSoft() && score >= 13 && score <= 20) {
      const action = (isFreeHand ? SOFT_FREE : SOFT_REAL)[score - 13][dealerIdx];
      if (action === D) return canDouble ? D : H;
      return action;
    }

    // Hard totals (4–21).
    if (score >= 4 && score <= 21) {
      const action = (isFreeHand ? HARD_FREE : HARD_REAL)[score - 4][dealerIdx];
      if (action === D) return canDouble ? D : H;
      return action;
    }

    return H;
  }

  getActionLabel(hand, dealerUpCard, isFreeHand = false) {
    const action = this.getRecommendation(hand, dealerUpCard, isFreeHand);
    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split' };
    return labels[action] ?? action;
  }
}

module.exports = { FreeBetStrategyAdvisor };
