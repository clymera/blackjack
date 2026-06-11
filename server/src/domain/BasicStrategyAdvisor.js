const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double', P = 'split';
// DS = "double if allowed, otherwise stand" (distinct from D = "double if allowed, otherwise hit")
const DS = '_ds';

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
  [D, D, D, D, D, D, D, D, D, D], // 11  (D vs A: dealer hits soft 17)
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
  [DS,DS,DS,DS,DS, S, S, H, H, H], // soft 18  A+7  (DS 2-6; S 7-8; H 9-A)
  [ S, S, S, S,DS, S, S, S, S, S], // soft 19  A+8  (DS on 6 only)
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

// Raw label text for each table entry, used by getActionLabel().
const RAW_LABELS = {
  [H]:  'Hit',
  [S]:  'Stand',
  [D]:  'Double (or Hit)',
  [DS]: 'Double (or Stand)',
  [P]:  'Split',
};

class BasicStrategyAdvisor extends IStrategyAdvisor {
  // Returns the raw table entry (H, S, D, DS, or P) before fallback resolution.
  _rawLookup(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const cards = playerHand.getCards();
    const score = playerHand.getScore();

    if (cards.length === 2) {
      const v0 = cards[0].getValue();
      const v1 = cards[1].getValue();
      if (v0 === v1 && PAIRS[v0] !== undefined) return PAIRS[v0][di];
    }

    if (playerHand.isSoft() && score >= 13 && score <= 20) return SOFT[score - 13][di];
    if (score >= 4 && score <= 21) return HARD[score - 4][di];
    return H;
  }

  getRecommendation(playerHand, dealerUpCard) {
    const raw = this._rawLookup(playerHand, dealerUpCard);
    // Double down is only valid on the initial 2-card hand; degrade to hit/stand otherwise.
    // D  = double if allowed, otherwise hit
    // DS = double if allowed, otherwise stand
    const canDouble = playerHand.getCards().length === 2;
    if (raw === D)  return canDouble ? 'double' : H;
    if (raw === DS) return canDouble ? 'double' : S;
    return raw;
  }

  // Returns a human-readable label that exposes the D vs DS fallback distinction.
  getActionLabel(playerHand, dealerUpCard) {
    return RAW_LABELS[this._rawLookup(playerHand, dealerUpCard)] ?? 'Hit';
  }
}

module.exports = { BasicStrategyAdvisor };
