const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const S = 'stand';

// Maps dealer up-card rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// Hard totals — real money hands [playerTotal - 4][dealerIdx] (totals 4–21)
// Placeholder: all Stand
const HARD_REAL = [
  [S,S,S,S,S,S,S,S,S,S], //  4
  [S,S,S,S,S,S,S,S,S,S], //  5
  [S,S,S,S,S,S,S,S,S,S], //  6
  [S,S,S,S,S,S,S,S,S,S], //  7
  [S,S,S,S,S,S,S,S,S,S], //  8
  [S,S,S,S,S,S,S,S,S,S], //  9
  [S,S,S,S,S,S,S,S,S,S], // 10
  [S,S,S,S,S,S,S,S,S,S], // 11
  [S,S,S,S,S,S,S,S,S,S], // 12
  [S,S,S,S,S,S,S,S,S,S], // 13
  [S,S,S,S,S,S,S,S,S,S], // 14
  [S,S,S,S,S,S,S,S,S,S], // 15
  [S,S,S,S,S,S,S,S,S,S], // 16
  [S,S,S,S,S,S,S,S,S,S], // 17
  [S,S,S,S,S,S,S,S,S,S], // 18
  [S,S,S,S,S,S,S,S,S,S], // 19
  [S,S,S,S,S,S,S,S,S,S], // 20
  [S,S,S,S,S,S,S,S,S,S], // 21
];

// Soft totals — real money hands [softTotal - 13][dealerIdx] (soft 13–20)
const SOFT_REAL = [
  [S,S,S,S,S,S,S,S,S,S], // soft 13  A+2
  [S,S,S,S,S,S,S,S,S,S], // soft 14  A+3
  [S,S,S,S,S,S,S,S,S,S], // soft 15  A+4
  [S,S,S,S,S,S,S,S,S,S], // soft 16  A+5
  [S,S,S,S,S,S,S,S,S,S], // soft 17  A+6
  [S,S,S,S,S,S,S,S,S,S], // soft 18  A+7
  [S,S,S,S,S,S,S,S,S,S], // soft 19  A+8
  [S,S,S,S,S,S,S,S,S,S], // soft 20  A+9
];

// Hard totals — free bet hands [playerTotal - 4][dealerIdx] (totals 4–21)
const HARD_FREE = [
  [S,S,S,S,S,S,S,S,S,S], //  4
  [S,S,S,S,S,S,S,S,S,S], //  5
  [S,S,S,S,S,S,S,S,S,S], //  6
  [S,S,S,S,S,S,S,S,S,S], //  7
  [S,S,S,S,S,S,S,S,S,S], //  8
  [S,S,S,S,S,S,S,S,S,S], //  9
  [S,S,S,S,S,S,S,S,S,S], // 10
  [S,S,S,S,S,S,S,S,S,S], // 11
  [S,S,S,S,S,S,S,S,S,S], // 12
  [S,S,S,S,S,S,S,S,S,S], // 13
  [S,S,S,S,S,S,S,S,S,S], // 14
  [S,S,S,S,S,S,S,S,S,S], // 15
  [S,S,S,S,S,S,S,S,S,S], // 16
  [S,S,S,S,S,S,S,S,S,S], // 17
  [S,S,S,S,S,S,S,S,S,S], // 18
  [S,S,S,S,S,S,S,S,S,S], // 19
  [S,S,S,S,S,S,S,S,S,S], // 20
  [S,S,S,S,S,S,S,S,S,S], // 21
];

// Soft totals — free bet hands [softTotal - 13][dealerIdx] (soft 13–20)
const SOFT_FREE = [
  [S,S,S,S,S,S,S,S,S,S], // soft 13  A+2
  [S,S,S,S,S,S,S,S,S,S], // soft 14  A+3
  [S,S,S,S,S,S,S,S,S,S], // soft 15  A+4
  [S,S,S,S,S,S,S,S,S,S], // soft 16  A+5
  [S,S,S,S,S,S,S,S,S,S], // soft 17  A+6
  [S,S,S,S,S,S,S,S,S,S], // soft 18  A+7
  [S,S,S,S,S,S,S,S,S,S], // soft 19  A+8
  [S,S,S,S,S,S,S,S,S,S], // soft 20  A+9
];

// Pairs — applies to both real and free bet hands [cardValue][dealerIdx]
// cardValue: 2–10 for number cards, 11 for Ace
const PAIRS = {
//        2  3  4  5  6  7  8  9  T  A
  2:  [S, S, S, S, S, S, S, S, S, S],
  3:  [S, S, S, S, S, S, S, S, S, S],
  4:  [S, S, S, S, S, S, S, S, S, S],
  5:  [S, S, S, S, S, S, S, S, S, S],
  6:  [S, S, S, S, S, S, S, S, S, S],
  7:  [S, S, S, S, S, S, S, S, S, S],
  8:  [S, S, S, S, S, S, S, S, S, S],
  9:  [S, S, S, S, S, S, S, S, S, S],
  10: [S, S, S, S, S, S, S, S, S, S],
  11: [S, S, S, S, S, S, S, S, S, S],
};

class FreeBetStrategyAdvisor extends IStrategyAdvisor {
  // isFreeHand: true if the hand being advised is a free-bet hand (split hand with free bet token)
  getRecommendation(hand, dealerUpCard, isFreeHand = false) {
    const cards = hand.getCards();
    const score = hand.getScore();
    const dealerIdx = DEALER_IDX[dealerUpCard.rank] ?? 8;

    // Pairs table applies to both real and free hands
    if (cards.length === 2 && cards[0].rank === cards[1].rank) {
      const cardValue = cards[0].getValue();
      const row = PAIRS[cardValue] ?? PAIRS[10];
      return row[dealerIdx];
    }

    // Soft totals
    if (hand.isSoft() && score >= 13 && score <= 20) {
      const table = isFreeHand ? SOFT_FREE : SOFT_REAL;
      return table[score - 13][dealerIdx];
    }

    // Hard totals
    if (score >= 4 && score <= 21) {
      const table = isFreeHand ? HARD_FREE : HARD_REAL;
      return table[score - 4][dealerIdx];
    }

    return S;
  }

  getActionLabel(hand, dealerUpCard, isFreeHand = false) {
    const action = this.getRecommendation(hand, dealerUpCard, isFreeHand);
    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split', _ds: 'Stand (or Double)' };
    return labels[action] ?? action;
  }
}

module.exports = { FreeBetStrategyAdvisor };
