const { IStrategyAdvisor } = require('./IStrategyAdvisor');

// Sourced from zappit_strategy.txt.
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
  [H, H, H, H, D, H, H, H, H, H], //  9
  [D, D, D, D, D, D, D, H, H, H], // 10
  [D, D, D, D, D, D, D, D, H, H], // 11
  [H, H, H, S, S, H, H, H, H, H], // 12
  [H, S, S, S, S, H, H, H, H, H], // 13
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
//    2   3   4   5   6   7  8  9  T  A
  [ H,  H,  H,  H,  H,  H, H, H, H, H], // soft 13  A+2
  [ H,  H,  H,  H,  H,  H, H, H, H, H], // soft 14  A+3
  [ H,  H,  H,  H,  H,  H, H, H, H, H], // soft 15  A+4
  [ H,  H,  H,  H,  D,  H, H, H, H, H], // soft 16  A+5
  [ H,  H,  H,  D,  D,  H, H, H, H, H], // soft 17  A+6
  [ S,  S,  S, DS, DS,  S, S, H, H, H], // soft 18  A+7
  [ S,  S,  S,  S,  S,  S, S, S, S, S], // soft 19  A+8
  [ S,  S,  S,  S,  S,  S, S, S, S, S], // soft 20  A+9
];

// Pairs [cardValue][dealerIdx]  (card values 2–11, where 11 = Ace)
const PAIRS = {
//        2  3  4  5  6  7  8  9  T  A
  2:  [H, H, H, P, P, P, H, H, H, H],
  3:  [H, H, H, P, P, P, H, H, H, H],
  4:  [H, H, H, H, H, H, H, H, H, H],
  5:  [D, D, D, D, D, D, D, H, H, H], // never split 5s; play as hard 10
  6:  [H, H, P, P, P, H, H, H, H, H],
  7:  [S, P, P, P, P, P, H, H, H, H],
  8:  [P, P, P, P, P, P, P, H, H, H],
  9:  [S, S, P, P, P, S, P, P, S, S],
  10: [S, S, S, S, S, S, S, S, S, S], // never split 10s
  11: [P, P, P, P, P, P, P, P, P, P], // Aces — always split
};

// Zap preference — only hard totals 15-18 and pairs of 8s/9s ever prefer a
// zap. Every other hand simply falls through to the tables above. When a
// zap isn't actually available (canZap=false, or the cell isn't listed
// below), the recommendation is whatever HARD/SOFT/PAIRS already gives —
// which is exactly the documented fallback for every Z/ZP/ZS entry in
// zappit_strategy.txt.
const ZAP_HARD_PREFERRED = {
  15: [true, true, true, true, true, true, true, true, true, true],
  16: [true, true, true, true, true, true, true, true, true, true],
  17: [true, true, true, true, true, true, true, true, true, true],
  18: [false, false, false, false, false, false, false, true, true, true],
};

const ZAP_PAIRS_PREFERRED = {
  8: [true, true, true, true, false, false, true, true, true, true],
  9: [false, false, false, false, false, false, false, true, true, true],
};

// Raw label text for each table entry, used by getActionLabel().
const RAW_LABELS = {
  [H]:  'Hit',
  [S]:  'Stand',
  [D]:  'Double (or Hit)',
  [DS]: 'Double (or Stand)',
  [P]:  'Split',
};

class ZappitStrategyAdvisor extends IStrategyAdvisor {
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

  // Returns true if the strategy chart prefers zapping this hand against this
  // dealer up-card. Only meaningful when the hand is still eligible to zap
  // (exactly two cards, score 15-18) — the caller is responsible for passing
  // canZap based on whether a zap decision is actually live right now.
  _prefersZap(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const cards = playerHand.getCards();
    if (cards.length !== 2) return false;

    if (cards[0].getValue() === cards[1].getValue()) {
      const table = ZAP_PAIRS_PREFERRED[cards[0].getValue()];
      return table ? table[di] : false;
    }

    if (playerHand.isSoft()) return false; // chart gives no soft-total zap guidance
    const table = ZAP_HARD_PREFERRED[playerHand.getScore()];
    return table ? table[di] : false;
  }

  // canZap: whether a zap decision is currently available for this hand
  // (i.e. the pre-peek zap phase is live for this seat). Defaults to false
  // so callers that don't know about zapping (e.g. post-decision play
  // review) get plain hit/stand/double/split behavior.
  getRecommendation(playerHand, dealerUpCard, canZap = false) {
    if (canZap && this._prefersZap(playerHand, dealerUpCard)) return 'zap';

    const raw = this._rawLookup(playerHand, dealerUpCard);
    // Double down is only valid on the initial 2-card hand; degrade to hit/stand otherwise.
    const canDouble = playerHand.getCards().length === 2;
    if (raw === D)  return canDouble ? 'double' : H;
    if (raw === DS) return canDouble ? 'double' : S;
    return raw;
  }

  // Returns a human-readable label that exposes the D vs DS fallback distinction
  // and the zap preference when a zap decision is currently live. When a zap
  // decision is live but not preferred, the label spells out "Decline Zap,
  // then <action>" rather than just "<action>" — the player can't actually
  // hit/stand/double/split yet, they have to decline the zap first, and
  // showing just the follow-up action reads as though that step doesn't exist.
  getActionLabel(playerHand, dealerUpCard, canZap = false) {
    const rawLabel = RAW_LABELS[this._rawLookup(playerHand, dealerUpCard)] ?? 'Hit';
    if (!canZap) return rawLabel;
    if (this._prefersZap(playerHand, dealerUpCard)) return 'Zap';
    return `Decline Zap, then ${rawLabel}`;
  }
}

module.exports = { ZappitStrategyAdvisor };
