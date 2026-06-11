const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double', P = 'split';
const DS = '_ds'; // double if allowed, otherwise stand

// Maps dealer upcard rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// ═══════════════════════════════════════════════════════════════════════════════
//  SMALL HOLE CARD  (hole card rank 2–5)
//  All entries are placeholder S — replace with WoO chart values.
// ═══════════════════════════════════════════════════════════════════════════════

// Hard totals [playerTotal - 4][dealerIdx]  (covers hard totals 4–21)
const SMALL_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], //  4
  [S, S, S, S, S, S, S, S, S, S], //  5
  [S, S, S, S, S, S, S, S, S, S], //  6
  [S, S, S, S, S, S, S, S, S, S], //  7
  [S, S, S, S, S, S, S, S, S, S], //  8
  [S, S, S, S, S, S, S, S, S, S], //  9
  [S, S, S, S, S, S, S, S, S, S], // 10
  [S, S, S, S, S, S, S, S, S, S], // 11
  [S, S, S, S, S, S, S, S, S, S], // 12
  [S, S, S, S, S, S, S, S, S, S], // 13
  [S, S, S, S, S, S, S, S, S, S], // 14
  [S, S, S, S, S, S, S, S, S, S], // 15
  [S, S, S, S, S, S, S, S, S, S], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals [softTotal - 13][dealerIdx]  (A+2 through A+9, soft totals 13–20)
const SMALL_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], // soft 13  A+2
  [S, S, S, S, S, S, S, S, S, S], // soft 14  A+3
  [S, S, S, S, S, S, S, S, S, S], // soft 15  A+4
  [S, S, S, S, S, S, S, S, S, S], // soft 16  A+5
  [S, S, S, S, S, S, S, S, S, S], // soft 17  A+6
  [S, S, S, S, S, S, S, S, S, S], // soft 18  A+7
  [S, S, S, S, S, S, S, S, S, S], // soft 19  A+8
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

// Pairs [cardValue][dealerIdx]  (card values 2–11, where 11 = Ace)
const SMALL_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [S, S, S, S, S, S, S, S, S, S],
   3: [S, S, S, S, S, S, S, S, S, S],
   4: [S, S, S, S, S, S, S, S, S, S],
   5: [S, S, S, S, S, S, S, S, S, S], // 5,5 — treat as hard 10, never split
   6: [S, S, S, S, S, S, S, S, S, S],
   7: [S, S, S, S, S, S, S, S, S, S],
   8: [S, S, S, S, S, S, S, S, S, S],
   9: [S, S, S, S, S, S, S, S, S, S],
  10: [S, S, S, S, S, S, S, S, S, S], // 10,10 — treat as hard 20, never split
  11: [S, S, S, S, S, S, S, S, S, S], // A,A
};

// ═══════════════════════════════════════════════════════════════════════════════
//  MEDIUM HOLE CARD  (hole card rank 6–9)
//  All entries are placeholder S — replace with WoO chart values.
// ═══════════════════════════════════════════════════════════════════════════════

const MEDIUM_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], //  4
  [S, S, S, S, S, S, S, S, S, S], //  5
  [S, S, S, S, S, S, S, S, S, S], //  6
  [S, S, S, S, S, S, S, S, S, S], //  7
  [S, S, S, S, S, S, S, S, S, S], //  8
  [S, S, S, S, S, S, S, S, S, S], //  9
  [S, S, S, S, S, S, S, S, S, S], // 10
  [S, S, S, S, S, S, S, S, S, S], // 11
  [S, S, S, S, S, S, S, S, S, S], // 12
  [S, S, S, S, S, S, S, S, S, S], // 13
  [S, S, S, S, S, S, S, S, S, S], // 14
  [S, S, S, S, S, S, S, S, S, S], // 15
  [S, S, S, S, S, S, S, S, S, S], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

const MEDIUM_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], // soft 13  A+2
  [S, S, S, S, S, S, S, S, S, S], // soft 14  A+3
  [S, S, S, S, S, S, S, S, S, S], // soft 15  A+4
  [S, S, S, S, S, S, S, S, S, S], // soft 16  A+5
  [S, S, S, S, S, S, S, S, S, S], // soft 17  A+6
  [S, S, S, S, S, S, S, S, S, S], // soft 18  A+7
  [S, S, S, S, S, S, S, S, S, S], // soft 19  A+8
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

const MEDIUM_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [S, S, S, S, S, S, S, S, S, S],
   3: [S, S, S, S, S, S, S, S, S, S],
   4: [S, S, S, S, S, S, S, S, S, S],
   5: [S, S, S, S, S, S, S, S, S, S],
   6: [S, S, S, S, S, S, S, S, S, S],
   7: [S, S, S, S, S, S, S, S, S, S],
   8: [S, S, S, S, S, S, S, S, S, S],
   9: [S, S, S, S, S, S, S, S, S, S],
  10: [S, S, S, S, S, S, S, S, S, S],
  11: [S, S, S, S, S, S, S, S, S, S],
};

// ═══════════════════════════════════════════════════════════════════════════════
//  HIGH HOLE CARD  (hole card rank 10–A)
//  All entries are placeholder S — replace with WoO chart values.
// ═══════════════════════════════════════════════════════════════════════════════

const HIGH_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], //  4
  [S, S, S, S, S, S, S, S, S, S], //  5
  [S, S, S, S, S, S, S, S, S, S], //  6
  [S, S, S, S, S, S, S, S, S, S], //  7
  [S, S, S, S, S, S, S, S, S, S], //  8
  [S, S, S, S, S, S, S, S, S, S], //  9
  [S, S, S, S, S, S, S, S, S, S], // 10
  [S, S, S, S, S, S, S, S, S, S], // 11
  [S, S, S, S, S, S, S, S, S, S], // 12
  [S, S, S, S, S, S, S, S, S, S], // 13
  [S, S, S, S, S, S, S, S, S, S], // 14
  [S, S, S, S, S, S, S, S, S, S], // 15
  [S, S, S, S, S, S, S, S, S, S], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

const HIGH_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [S, S, S, S, S, S, S, S, S, S], // soft 13  A+2
  [S, S, S, S, S, S, S, S, S, S], // soft 14  A+3
  [S, S, S, S, S, S, S, S, S, S], // soft 15  A+4
  [S, S, S, S, S, S, S, S, S, S], // soft 16  A+5
  [S, S, S, S, S, S, S, S, S, S], // soft 17  A+6
  [S, S, S, S, S, S, S, S, S, S], // soft 18  A+7
  [S, S, S, S, S, S, S, S, S, S], // soft 19  A+8
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

const HIGH_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [S, S, S, S, S, S, S, S, S, S],
   3: [S, S, S, S, S, S, S, S, S, S],
   4: [S, S, S, S, S, S, S, S, S, S],
   5: [S, S, S, S, S, S, S, S, S, S],
   6: [S, S, S, S, S, S, S, S, S, S],
   7: [S, S, S, S, S, S, S, S, S, S],
   8: [S, S, S, S, S, S, S, S, S, S],
   9: [S, S, S, S, S, S, S, S, S, S],
  10: [S, S, S, S, S, S, S, S, S, S],
  11: [S, S, S, S, S, S, S, S, S, S],
};

// ───────────────────────────────────────────────────────────────────────────────

const TABLES = {
  small:  { hard: SMALL_HARD,  soft: SMALL_SOFT,  pairs: SMALL_PAIRS  },
  medium: { hard: MEDIUM_HARD, soft: MEDIUM_SOFT, pairs: MEDIUM_PAIRS },
  high:   { hard: HIGH_HARD,   soft: HIGH_SOFT,   pairs: HIGH_PAIRS   },
};

class DownUnderStrategyAdvisor extends IStrategyAdvisor {
  constructor(tier) {
    super();
    if (!TABLES[tier]) throw new Error(`DownUnderStrategyAdvisor: unknown tier "${tier}"`);
    this._tier = tier;
    this._t = TABLES[tier];
  }

  get tier() { return this._tier; }

  _rawLookup(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const cards = playerHand.getCards();
    const score = playerHand.getScore();

    if (cards.length === 2) {
      const v0 = cards[0].getValue();
      const v1 = cards[1].getValue();
      if (v0 === v1 && this._t.pairs[v0] !== undefined) return this._t.pairs[v0][di];
    }

    if (playerHand.isSoft() && score >= 13 && score <= 20) return this._t.soft[score - 13][di];
    if (score >= 4 && score <= 21) return this._t.hard[score - 4][di];
    return H;
  }

  getRecommendation(playerHand, dealerUpCard) {
    const raw = this._rawLookup(playerHand, dealerUpCard);
    const canDouble = playerHand.getCards().length === 2;
    if (raw === D)  return canDouble ? 'double' : H;
    if (raw === DS) return canDouble ? 'double' : S;
    return raw;
  }
}

module.exports = { DownUnderStrategyAdvisor };
