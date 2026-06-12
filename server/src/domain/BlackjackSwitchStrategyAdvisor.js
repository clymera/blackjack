const { IStrategyAdvisor } = require('./IStrategyAdvisor');
const { Hand } = require('./Hand');

const H = 'hit', S = 'stand', D = 'double', P = 'split', DS = 'ds';

// Maps dealer up-card rank to column index 0–9
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// ── Play strategy tables (source: switch-strategy.txt) ─────────────────────

// Hard totals rows 0–17 → player totals 4–21
//      2  3  4  5  6  7  8  9  T  A
const HARD = [
  [H, H, H, H, H, H, H, H, H, H], //  4 (5-8 all H)
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, H, H, H, H, H, H, H], //  8
  [H, H, H, H, D, H, H, H, H, H], //  9  H 2-5, D 6, H 7-A
  [D, D, D, D, D, D, D, H, H, H], // 10  D 2-8, H 9-A
  [D, D, D, D, D, D, D, D, H, H], // 11  D 2-9, H 10-A
  [H, H, H, S, S, H, H, H, H, H], // 12  H 2-4, S 5-6, H 7-A
  [H, S, S, S, S, H, H, H, H, H], // 13  H 2, S 3-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 14  S 2-6, H 7-A
  [S, S, S, S, S, H, H, H, H, H], // 15
  [S, S, S, S, S, H, H, H, H, H], // 16
  [S, S, S, S, S, S, S, S, S, S], // 17  S 2-A
  [S, S, S, S, S, S, S, S, S, S], // 18
  [S, S, S, S, S, S, S, S, S, S], // 19
  [S, S, S, S, S, S, S, S, S, S], // 20
  [S, S, S, S, S, S, S, S, S, S], // 21
];

// Soft totals rows 0–7 → soft 13–20
//      2   3   4   5   6   7   8   9   T   A
const SOFT = [
  [H,  H,  H,  H,  H,  H,  H,  H,  H,  H ], // soft 13  H 2-A
  [H,  H,  H,  H,  H,  H,  H,  H,  H,  H ], // soft 14  H 2-A
  [H,  H,  H,  H,  H,  H,  H,  H,  H,  H ], // soft 15  H 2-A
  [H,  H,  H,  H,  D,  H,  H,  H,  H,  H ], // soft 16  H 2-5, D 6, H 7-A
  [H,  H,  H,  D,  D,  H,  H,  H,  H,  H ], // soft 17  H 2-4, D 5-6, H 7-A
  [S,  S,  S,  DS, DS, S,  S,  H,  H,  H ], // soft 18  S 2-4, DS 5-6, S 7-8, H 9-A
  [S,  S,  S,  S,  S,  S,  S,  S,  S,  S ], // soft 19  S 2-A
  [S,  S,  S,  S,  S,  S,  S,  S,  S,  S ], // soft 20  S 2-A
];

// Pairs rows 0–9 → pairs 2–A
//      2  3  4  5  6  7  8  9  T  A
const PAIRS = [
  [H, H, H, P, P, P, H, H, H, H], // 2s  H 2-4, P 5-7, H 8-A
  [H, H, H, P, P, P, H, H, H, H], // 3s  H 2-4, P 5-7, H 8-A
  [H, H, H, H, H, H, H, H, H, H], // 4s  H 2-A
  [D, D, D, D, D, D, D, H, H, H], // 5s  D 2-8, H 9-A
  [H, H, P, P, P, H, H, H, H, H], // 6s  H 2-3, P 4-6, H 7-A
  [S, P, P, P, P, P, H, H, H, H], // 7s  S 2, P 3-7, H 8-A
  [P, P, P, P, P, P, P, P, H, H], // 8s  P 2-9, H 10-A
  [S, S, P, P, P, S, P, P, S, S], // 9s  S 2-3, P 4-6, S 7, P 8-9, S 10-A
  [S, S, S, S, S, S, S, S, S, S], // 10s S 2-A
  [P, P, P, P, P, P, P, P, P, P], // As  P 2-A
];

// PAIR_IDX maps a pair's rank to the PAIRS row
const PAIR_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// ── Advanced Switch Strategy value tables ─────────────────────────────────
// Value = how strong this 2-card hand is post-switch (0=weak … 3=great)
// Source: switch-strategy.txt "ADVANCED SWITCH STRATEGY" section

// 20 or soft 20: 2-6→2, 7→3, 8→3, 9→3, 10-A→2
const SV_20 = [2, 2, 2, 2, 2,  3, 3, 3,  2, 2];
// 19 or soft 19: 2-6→1, 7→3, 8→3, 9→2, 10-A→1
const SV_19 = [1, 1, 1, 1, 1,  3, 3, 2,  1, 1];
// 18 or soft 18: 2-6→1, 7→2, 8→2, 9→1, 10-A→1
const SV_18 = [1, 1, 1, 1, 1,  2, 2, 1,  1, 1];
// pair aces: 2-A→2
const SV_PA = [2, 2, 2, 2, 2,  2, 2, 2,  2, 2];
// pair 9s: 2-7→1, 8→2, 9-A→1
const SV_P9 = [1, 1, 1, 1, 1, 1,  2,  1, 1, 1];
// pair 8s: 2-4→0, 5-6→1, 7→2, 8→1, 9-A→0
const SV_P8 = [0, 0, 0,  1, 1,  2,  1,  0, 0, 0];
// pair 7s: 2-4→0, 5-6→1, 7-A→0
const SV_P7 = [0, 0, 0,  1, 1,  0, 0, 0, 0, 0];
// pair 6s: 2-3→0, 4-6→1, 7-A→0
const SV_P6 = [0, 0,  1, 1, 1,  0, 0, 0, 0, 0];
// pair 3s: 2-A→1
const SV_P3 = [1, 1, 1, 1, 1,  1, 1, 1,  1, 1];
// pair 2s: 2-A→1
const SV_P2 = [1, 1, 1, 1, 1,  1, 1, 1,  1, 1];

class BlackjackSwitchStrategyAdvisor extends IStrategyAdvisor {
  // Returns raw table entry (may be DS) — used internally.
  _getRaw(playerHand, di) {
    if (di === undefined) return S;
    const cards = playerHand.getCards();
    const score = playerHand.getScore();

    if (cards.length === 2 && cards[0].rank === cards[1].rank) {
      const row = PAIR_IDX[cards[0].rank];
      if (row !== undefined) return PAIRS[row][di];
    }

    if (playerHand.isSoft()) {
      if (score >= 13 && score <= 20) return SOFT[score - 13][di];
      return S;
    }

    if (score <= 4) return HARD[0][di];
    if (score >= 21) return HARD[17][di];
    return HARD[score - 4][di];
  }

  getRecommendation(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const raw = this._getRaw(playerHand, di);
    // DS (double or stand) is treated as double at the recommendation level;
    // getActionLabel handles the 3+-card degradation to Stand.
    return raw === DS ? D : raw;
  }

  getActionLabel(playerHand, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    const raw = this._getRaw(playerHand, di);
    if (raw === DS) {
      // Double or Stand — can only double on 2-card hands
      return playerHand.getCards().length === 2 ? 'Double (or Stand)' : 'Stand';
    }
    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double (or Hit)', split: 'Split' };
    return labels[raw] ?? 'Stand';
  }

  // ── Switch recommendation ───────────────────────────────────────────────

  // Returns the switch strategy value (0–3) for a 2-card hand vs the given dealer column.
  _getSwitchValue(hand, di) {
    const cards = hand.getCards();
    const score = hand.getScore();
    const isSoft = hand.isSoft();
    const isPair = cards.length === 2 && cards[0].rank === cards[1].rank;

    // Pairs with specific value rules
    if (isPair) {
      const r = cards[0].rank;
      if (r === 'A')                               return SV_PA[di];
      if (r === '9')                               return SV_P9[di];
      if (r === '8')                               return SV_P8[di];
      if (r === '7')                               return SV_P7[di];
      if (r === '6')                               return SV_P6[di];
      if (r === '3')                               return SV_P3[di];
      if (r === '2')                               return SV_P2[di];
      // 4s, 5s, 10s: fall through to score-based lookup below
    }

    // Soft 13–17: value 1 for all upcards
    if (isSoft && score >= 13 && score <= 17) return 1;

    // Score-based lookups (shared for hard and soft 18+)
    if (score >= 21) return 3;
    if (score === 20) return SV_20[di];
    if (score === 19) return SV_19[di];
    if (score === 18) return SV_18[di];
    if (score >= 12)  return 0;  // hard 12–17
    if (score >= 10)  return 2;  // 10 or 11
    return 1;                    // 4–9
  }

  _handFromCards(c0, c1) {
    const h = new Hand();
    h.addCard(c0);
    h.addCard(c1);
    return h;
  }

  _handDesc(hand) {
    const score = hand.getScore();
    const cards = hand.getCards();
    if (cards.length === 2 && cards[0].rank === cards[1].rank) return `pair ${cards[0].rank}s`;
    return hand.isSoft() ? `soft ${score}` : String(score);
  }

  // Computes whether the player should switch second cards between hand0 and hand1.
  // Returns { action: 'switch'|'keep'|null, reasoning: string }.
  getSwitchRecommendation(hand0, hand1, dealerUpCard) {
    const di = DEALER_IDX[dealerUpCard.rank];
    if (di === undefined) return { action: null, reasoning: 'No dealer card available.' };

    const v0 = this._getSwitchValue(hand0, di);
    const v1 = this._getSwitchValue(hand1, di);
    const keepSum = v0 + v1;

    const h0cards = hand0.getCards();
    const h1cards = hand1.getCards();
    const swHand0 = this._handFromCards(h0cards[0], h1cards[1]);
    const swHand1 = this._handFromCards(h1cards[0], h0cards[1]);
    const sv0 = this._getSwitchValue(swHand0, di);
    const sv1 = this._getSwitchValue(swHand1, di);
    const switchSum = sv0 + sv1;

    let action, verdict;
    if (keepSum > switchSum) {
      action = 'keep';
      verdict = 'Keep cards.';
    } else if (switchSum > keepSum) {
      action = 'switch';
      verdict = 'Switch cards.';
    } else {
      action = null;
      verdict = 'No preference — totals are equal.';
    }

    const d0 = this._handDesc(hand0);
    const d1 = this._handDesc(hand1);
    const sd0 = this._handDesc(swHand0);
    const sd1 = this._handDesc(swHand1);
    const reasoning =
      `Keep: ${d0}(${v0}) + ${d1}(${v1}) = ${keepSum}. ` +
      `Switch: ${sd0}(${sv0}) + ${sd1}(${sv1}) = ${switchSum}. ` +
      verdict;

    return { action, reasoning };
  }
}

module.exports = { BlackjackSwitchStrategyAdvisor };
