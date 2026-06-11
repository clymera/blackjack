const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double', P = 'split';

// Maps dealer upcard rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// ═══════════════════════════════════════════════════════════════════════════════
//  SMALL HOLE CARD  (hole card rank 2–5 / blue tier)
// ═══════════════════════════════════════════════════════════════════════════════

// Hard totals [playerTotal - 4][dealerIdx]  (hard totals 4–21)
const SMALL_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, H, H, H, H, H, H, H], //  8
  [H, H, H, H, H, H, H, H, D, H], //  9
  [D, D, D, H, H, H, H, D, D, D], // 10
  [D, D, D, D, H, D, D, D, D, D], // 11
  [H, H, H, H, H, H, H, S, S, H], // 12
  [H, H, H, H, H, H, H, S, S, H], // 13
  [S, H, H, H, H, H, S, S, S, S], // 14
  [S, S, H, H, H, H, S, S, S, S], // 15
  [S, S, H, H, H, S, S, S, S, S], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals [softTotal - 13][dealerIdx]  (A+2 through A+9, soft totals 13–20)
const SMALL_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, D, H], // soft 13  A+2
  [H, H, H, H, H, H, H, H, D, H], // soft 14  A+3
  [H, H, H, H, H, H, H, H, D, H], // soft 15  A+4
  [H, H, H, H, H, H, H, H, D, H], // soft 16  A+5
  [H, H, H, H, H, H, H, H, D, H], // soft 17  A+6
  [S, S, S, S, H, H, S, S, D, H], // soft 18  A+7
  [S, S, S, S, S, S, S, S, D, S], // soft 19  A+8
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

// Pairs [cardValue][dealerIdx]  (card values 2–11, where 11 = Ace pair)
const SMALL_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [P, P, H, H, H, H, H, H, P, H],
   3: [H, H, H, H, H, H, H, H, P, H],
   4: [H, H, H, H, H, H, H, H, P, H],
   5: [D, D, D, H, H, H, H, D, D, D], // treat as hard 10 (no split)
   6: [H, H, H, H, H, H, H, P, P, H],
   7: [P, P, P, H, H, H, S, P, P, S],
   8: [P, P, P, P, P, S, P, P, P, P],
   9: [P, P, P, S, S, S, S, P, P, S],
  10: [S, S, S, S, S, S, S, S, S, S],
  11: [P, P, P, P, P, P, P, P, P, P], // A,A
};

// ═══════════════════════════════════════════════════════════════════════════════
//  MEDIUM HOLE CARD  (hole card rank 6–9 / red tier)
// ═══════════════════════════════════════════════════════════════════════════════

const MEDIUM_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, D, H, H, H, H], //  7
  [H, H, H, H, H, D, D, H, H, H], //  8
  [H, H, H, H, D, D, D, D, H, H], //  9
  [H, H, H, D, D, D, D, D, H, H], // 10
  [H, D, D, D, D, D, D, D, H, H], // 11
  [H, H, H, S, S, S, H, H, H, H], // 12
  [H, H, H, S, S, S, S, H, H, H], // 13
  [H, H, S, S, S, S, S, H, H, H], // 14
  [H, H, S, S, S, S, S, H, H, H], // 15
  [H, S, S, S, S, S, S, H, H, H], // 16
  [S, S, S, S, S, S, S, S, S, H], // 17
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

const MEDIUM_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, D, D, D, H, H, H], // soft 13  A+2
  [H, H, H, H, D, D, D, H, H, H], // soft 14  A+3
  [H, H, H, H, D, D, D, H, H, H], // soft 15  A+4
  [H, H, H, H, D, D, D, H, H, H], // soft 16  A+5
  [H, H, H, H, D, D, D, H, H, H], // soft 17  A+6
  [H, H, S, S, D, D, D, S, S, H], // soft 18  A+7
  [S, S, S, S, D, D, S, S, S, S], // soft 19  A+8
  [S, S, S, S, S, D, S, S, S, S], // soft 20  A+9
];

const MEDIUM_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [H, H, H, H, P, P, P, P, H, H],
   3: [H, H, H, H, P, P, P, P, H, H],
   4: [H, H, H, H, P, P, D, H, H, H],
   5: [H, H, H, D, D, D, D, D, H, H], // treat as hard 10 (no split)
   6: [H, H, H, P, P, P, P, P, H, H],
   7: [H, H, S, P, P, P, P, P, H, H],
   8: [P, S, P, P, P, P, P, P, P, H],
   9: [S, S, S, P, P, P, P, P, P, P],
  10: [S, S, S, S, S, P, S, S, S, S],
  11: [P, P, P, P, P, P, P, P, P, H], // A,A  (file uses "11s" for aces)
};

// ═══════════════════════════════════════════════════════════════════════════════
//  HIGH HOLE CARD  (hole card rank 10–A / gold tier)
// ═══════════════════════════════════════════════════════════════════════════════

const HIGH_HARD = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, D, D, D, H, H, H, H, H], //  8
  [H, D, D, D, D, H, H, H, H, H], //  9
  [D, D, D, D, D, H, H, H, H, H], // 10
  [D, D, D, D, D, H, H, H, H, H], // 11
  [H, S, S, S, S, H, H, H, H, H], // 12
  [S, S, S, S, S, H, H, H, H, H], // 13
  [S, S, S, S, S, H, H, H, H, H], // 14
  [S, S, S, S, S, H, H, H, H, H], // 15
  [S, S, S, S, S, H, H, H, H, H], // 16
  [S, S, S, S, S, S, H, H, H, S], // 17
  [S, S, S, S, S, S, S, H, H, S], // 18
  [S, S, S, S, S, S, S, S, H, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

const HIGH_SOFT = [
//   2  3  4  5  6  7  8  9  T  A
  [H, D, D, D, D, H, H, H, H, H], // soft 13  A+2
  [H, D, D, D, D, H, H, H, H, H], // soft 14  A+3
  [H, D, D, D, D, H, H, H, H, H], // soft 15  A+4
  [H, D, D, D, D, H, H, H, H, H], // soft 16  A+5
  [H, D, D, D, D, H, H, H, H, H], // soft 17  A+6
  [S, D, D, D, D, S, H, H, H, H], // soft 18  A+7
  [S, D, D, D, D, S, S, S, H, S], // soft 19  A+8
  [S, S, S, D, D, S, S, S, S, S], // soft 20  A+9
];

const HIGH_PAIRS = {
//       2  3  4  5  6  7  8  9  T  A
   2: [H, P, P, P, P, P, H, H, H, H],
   3: [H, P, P, P, P, P, H, H, H, H],
   4: [H, P, P, P, P, H, H, H, H, H],
   5: [D, D, D, D, D, H, H, H, H, H], // treat as hard 10 (no split)
   6: [H, P, P, P, P, P, H, H, H, H],
   7: [S, P, P, P, P, P, H, H, H, H],
   8: [P, P, P, P, P, P, P, H, H, H],
   9: [S, P, P, P, P, S, P, P, H, S],
  10: [S, S, S, S, P, S, S, S, S, S],
  11: [P, P, P, P, P, H, H, H, H, P], // A,A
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
    if (raw === D) return canDouble ? 'double' : H;
    return raw;
  }
}

module.exports = { DownUnderStrategyAdvisor };
