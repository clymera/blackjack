const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double', P = 'split';

// Maps dealer up-card rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// Hard totals [playerTotal - 4][dealerIdx]  (covers totals 4–21)
const HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, H, H, H, H, H, H, H], //  8
  [H, D, D, D, D, H, H, H, H, H], //  9
  [D, D, D, D, D, D, D, D, H, H], // 10
  [D, D, D, D, D, D, D, D, D, H], // 11
  [H, H, S, S, S, H, H, H, H, H], // 12
  [S, S, S, S, S, H, H, H, H, H], // 13
  [S, S, S, S, S, H, H, H, H, H], // 14
  [S, S, S, S, S, H, H, H, H, H], // 15
  [S, S, S, S, S, H, H, H, H, H], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals [softTotal - 13][dealerIdx]  (A+2 through A+9, totals 13–20)
const SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, D, D, H, H, H, H, H], // soft 13  A+2
  [H, H, H, D, D, H, H, H, H, H], // soft 14  A+3
  [H, H, D, D, D, H, H, H, H, H], // soft 15  A+4
  [H, H, D, D, D, H, H, H, H, H], // soft 16  A+5
  [H, D, D, D, D, H, H, H, H, H], // soft 17  A+6
  [S, D, D, D, D, S, S, H, H, H], // soft 18  A+7
  [S, S, S, S, D, S, S, S, S, S], // soft 19  A+8
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

// Pairs [cardValue][dealerIdx]  (card values 2–11, where 11 = Ace)
const PAIRS = {
//        2  3  4  5  6  7  8  9  T  A
  2:  [P, P, P, P, P, P, H, H, H, H],
  3:  [P, P, P, P, P, P, H, H, H, H],
  4:  [H, H, H, P, P, H, H, H, H, H],
  5:  [D, D, D, D, D, D, D, D, H, H], // never split 5s; play as hard 10
  6:  [P, P, P, P, P, H, H, H, H, H],
  7:  [P, P, P, P, P, P, H, H, H, H],
  8:  [P, P, P, P, P, P, P, P, P, P],
  9:  [P, P, P, P, P, S, P, P, S, S],
  10: [S, S, S, S, S, S, S, S, S, S], // never split 10s
  11: [P, P, P, P, P, P, P, P, P, P], // Aces — always split
};

class BasicStrategyAdvisor extends IStrategyAdvisor {
  getRecommendation(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const cards = playerHand.getCards();
    const score = playerHand.getScore();

    if (cards.length === 2) {
      const v0 = cards[0].getValue();
      const v1 = cards[1].getValue();
      if (v0 === v1 && PAIRS[v0] !== undefined) {
        return PAIRS[v0][di];
      }
    }

    // Double down is only valid on the initial 2-card hand; degrade to hit otherwise
    const canDouble = cards.length === 2;

    if (playerHand.isSoft() && score >= 13 && score <= 20) {
      const rec = SOFT[score - 13][di];
      return (!canDouble && rec === D) ? H : rec;
    }

    if (score >= 4 && score <= 21) {
      const rec = HARD[score - 4][di];
      return (!canDouble && rec === D) ? H : rec;
    }

    return H;
  }
}

module.exports = { BasicStrategyAdvisor };
