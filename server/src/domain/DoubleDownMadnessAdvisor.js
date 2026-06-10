// DoubleDownMadnessAdvisor — optimal strategy for the Double Down Madness variant.
//
// Source: Wizard of Odds (wizardofodds.com/games/blackjack/double-down-madness/)
// Strategy sections: FIRST CARD RULES, HARD TOTALS, SOFT TOTALS.
// Blackjack pays 3:2 (equivalent to Version 2 on source — no ace-vs-ace exception).
//
// Decision order (per implementation notes in the strategy guide):
//   1. One card + 10-point → double
//   2. One card + Ace      → double
//   3. Soft hand (Ace = 11): soft total table (totals 13–20)
//   4. Hard hand:           hard total table  (totals 4–21)

const { IStrategyAdvisor } = require('./IStrategyAdvisor');

const H = 'hit', S = 'stand', D = 'double';

// Maps dealer up-card rank to column index 0–9 (same mapping as BasicStrategyAdvisor)
const DEALER_IDX = {
  '2':0, '3':1, '4':2, '5':3, '6':4,
  '7':5, '8':6, '9':7, '10':8, 'J':8, 'Q':8, 'K':8, 'A':9,
};

// Hard total table — player total (row 0 = 4) vs dealer up card (col 0 = 2).
// Key differences from standard basic strategy:
//   Hard 8:  D vs 5-6  (standard: H; DDM allows hitting after doubling)
//   Hard 9:  D vs 2-6  (standard: D vs 3-6; extended one column left)
//   Hard 11: D vs Ace  (standard: H vs A; DDM can hit after so Ace is no longer a deterrent)
//   Hard 12: S vs 2-6  (standard: S vs 4-6; dealer-22-push makes standing vs 2-3 correct)
const HARD_DDM = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, H, H, H, H, H, H, H, H], //  4
  [H, H, H, H, H, H, H, H, H, H], //  5
  [H, H, H, H, H, H, H, H, H, H], //  6
  [H, H, H, H, H, H, H, H, H, H], //  7
  [H, H, H, D, D, H, H, H, H, H], //  8  ← D vs 5-6
  [D, D, D, D, D, H, H, H, H, H], //  9  ← D vs 2-6 (extends standard's 3-6)
  [D, D, D, D, D, D, D, D, H, H], // 10
  [D, D, D, D, D, D, D, D, D, D], // 11  ← D vs A added
  [S, S, S, S, S, H, H, H, H, H], // 12  ← S vs 2-6 (extends standard's 4-6)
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

// Soft total table — soft total (row 0 = soft 13 / A+2) vs dealer up card.
// Key differences from standard:
//   Soft 13-14: D vs 4-6  (standard: D vs 5-6; more aggressive doubling in DDM)
//   Soft 15-16: D vs 3-6  (standard: D vs 4-6)
//   Soft 17:    D vs 2-6  (standard: D vs 3-6; push-22 makes standing vs 2 a wash → double)
//   Soft 18:    S vs 9/T/A (standard: H vs 9/T/A; dealer-22-push makes standing correct)
//   Soft 19:    D vs 6    (standard: S; aggressive DDM doubling on a strong hand)
const SOFT_DDM = [
//   2  3  4  5  6  7  8  9  T  A
  [H, H, D, D, D, H, H, H, H, H], // soft 13  A+2
  [H, H, D, D, D, H, H, H, H, H], // soft 14  A+3
  [H, D, D, D, D, H, H, H, H, H], // soft 15  A+4
  [H, D, D, D, D, H, H, H, H, H], // soft 16  A+5
  [D, D, D, D, D, H, H, H, H, H], // soft 17  A+6  ← D vs 2 added
  [S, D, D, D, D, S, S, S, S, S], // soft 18  A+7  ← S vs 9/T/A (was H)
  [S, S, S, S, D, S, S, S, S, S], // soft 19  A+8  ← D vs 6 added
  [S, S, S, S, S, S, S, S, S, S], // soft 20  A+9
];

class DoubleDownMadnessAdvisor extends IStrategyAdvisor {
  getRecommendation(playerHand, dealerUpCard) {
    const cards = playerHand.getCards();
    const di = DEALER_IDX[dealerUpCard.rank];

    // FIRST CARD RULES (single-card hand — before any doubles or hits)
    if (cards.length === 1) {
      // Rule 1: 10-point card (10, J, Q, K) → always double
      if (cards[0].getValue() === 10) return D;
      // Rule 2: Ace → always double (3:2 payout, no version-1 ace-vs-ace exception)
      if (cards[0].rank === 'A') return D;
    }

    const score = playerHand.getScore();

    // Soft total (Ace counted as 11)
    if (playerHand.isSoft() && score >= 13 && score <= 20) {
      return SOFT_DDM[score - 13][di];
    }

    // Hard total (no Ace, or Ace forced to 1)
    if (score >= 4 && score <= 21) {
      return HARD_DDM[score - 4][di];
    }

    return H;
  }
}

module.exports = { DoubleDownMadnessAdvisor };
