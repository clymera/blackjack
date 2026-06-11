const { BasicStrategyAdvisor } = require('../domain/BasicStrategyAdvisor');
const { Hand } = require('../domain/Hand');
const { Card } = require('../domain/Card');

const advisor = new BasicStrategyAdvisor();

function hand(...pairs) {
  const h = new Hand();
  for (const [rank, suit = 'hearts'] of pairs) h.addCard(new Card(suit, rank));
  return h;
}

function up(rank) { return new Card('spades', rank); }

describe('BasicStrategyAdvisor — hard totals', () => {
  test('hard 8 vs any: hit', () => {
    expect(advisor.getRecommendation(hand(['5'], ['3']), up('7'))).toBe('hit');
    expect(advisor.getRecommendation(hand(['5'], ['3']), up('A'))).toBe('hit');
  });

  test('hard 9 vs 2: hit', () => {
    expect(advisor.getRecommendation(hand(['5'], ['4']), up('2'))).toBe('hit');
  });

  test('hard 9 vs 3: double', () => {
    expect(advisor.getRecommendation(hand(['5'], ['4']), up('3'))).toBe('double');
  });

  test('hard 9 vs 6: double', () => {
    expect(advisor.getRecommendation(hand(['5'], ['4']), up('6'))).toBe('double');
  });

  test('hard 9 vs 7: hit', () => {
    expect(advisor.getRecommendation(hand(['5'], ['4']), up('7'))).toBe('hit');
  });

  test('hard 10 vs 9: double', () => {
    expect(advisor.getRecommendation(hand(['6'], ['4']), up('9'))).toBe('double');
  });

  test('hard 10 vs 10: hit', () => {
    expect(advisor.getRecommendation(hand(['6'], ['4']), up('10'))).toBe('hit');
  });

  test('hard 10 vs A: hit', () => {
    expect(advisor.getRecommendation(hand(['6'], ['4']), up('A'))).toBe('hit');
  });

  test('hard 11 vs 10: double', () => {
    expect(advisor.getRecommendation(hand(['7'], ['4']), up('10'))).toBe('double');
  });

  test('hard 11 vs A: double (dealer hits soft 17)', () => {
    expect(advisor.getRecommendation(hand(['7'], ['4']), up('A'))).toBe('double');
  });

  test('hard 12 vs 2: hit', () => {
    expect(advisor.getRecommendation(hand(['7'], ['5']), up('2'))).toBe('hit');
  });

  test('hard 12 vs 4: stand', () => {
    expect(advisor.getRecommendation(hand(['7'], ['5']), up('4'))).toBe('stand');
  });

  test('hard 12 vs 7: hit', () => {
    expect(advisor.getRecommendation(hand(['7'], ['5']), up('7'))).toBe('hit');
  });

  test('hard 13 vs 2: stand', () => {
    expect(advisor.getRecommendation(hand(['8'], ['5']), up('2'))).toBe('stand');
  });

  test('hard 13 vs 7: hit', () => {
    expect(advisor.getRecommendation(hand(['8'], ['5']), up('7'))).toBe('hit');
  });

  test('hard 16 vs 6: stand', () => {
    expect(advisor.getRecommendation(hand(['9'], ['7']), up('6'))).toBe('stand');
  });

  test('hard 16 vs 7: hit', () => {
    expect(advisor.getRecommendation(hand(['9'], ['7']), up('7'))).toBe('hit');
  });

  test('hard 16 vs 10: hit', () => {
    expect(advisor.getRecommendation(hand(['9'], ['7']), up('10'))).toBe('hit');
  });

  test('hard 17 vs A: stand', () => {
    expect(advisor.getRecommendation(hand(['10'], ['7']), up('A'))).toBe('stand');
  });

  test('hard 20 vs any: stand', () => {
    expect(advisor.getRecommendation(hand(['K'], ['10']), up('5'))).toBe('stand');
    expect(advisor.getRecommendation(hand(['K'], ['10']), up('A'))).toBe('stand');
  });
});

describe('BasicStrategyAdvisor — soft totals', () => {
  test('soft 13 (A+2) vs 4: hit', () => {
    expect(advisor.getRecommendation(hand(['A'], ['2']), up('4'))).toBe('hit');
  });

  test('soft 13 (A+2) vs 5: double', () => {
    expect(advisor.getRecommendation(hand(['A'], ['2']), up('5'))).toBe('double');
  });

  test('soft 15 (A+4) vs 4: double', () => {
    expect(advisor.getRecommendation(hand(['A'], ['4']), up('4'))).toBe('double');
  });

  test('soft 17 (A+6) vs 2: hit', () => {
    expect(advisor.getRecommendation(hand(['A'], ['6']), up('2'))).toBe('hit');
  });

  test('soft 17 (A+6) vs 3: double', () => {
    expect(advisor.getRecommendation(hand(['A'], ['6']), up('3'))).toBe('double');
  });

  test('soft 17 (A+6) vs 7: hit', () => {
    expect(advisor.getRecommendation(hand(['A'], ['6']), up('7'))).toBe('hit');
  });

  // Soft 18 (A+7): DS on 2-6 means double on 2-card hand, stand on 3+ cards
  test('soft 18 (A+7) vs 2: double on 2-card hand (DS)', () => {
    expect(advisor.getRecommendation(hand(['A'], ['7']), up('2'))).toBe('double');
  });

  test('soft 18 (A+7) vs 4: double on 2-card hand (DS)', () => {
    expect(advisor.getRecommendation(hand(['A'], ['7']), up('4'))).toBe('double');
  });

  test('soft 18 (A+7) vs 6: double on 2-card hand (DS)', () => {
    expect(advisor.getRecommendation(hand(['A'], ['7']), up('6'))).toBe('double');
  });

  test('soft 18 (A+7) vs 7: stand', () => {
    expect(advisor.getRecommendation(hand(['A'], ['7']), up('7'))).toBe('stand');
  });

  test('soft 18 (A+7) vs 9: hit', () => {
    expect(advisor.getRecommendation(hand(['A'], ['7']), up('9'))).toBe('hit');
  });

  // Soft 19 (A+8): DS on 6 only
  test('soft 19 (A+8) vs 6: double on 2-card hand (DS)', () => {
    expect(advisor.getRecommendation(hand(['A'], ['8']), up('6'))).toBe('double');
  });

  test('soft 19 (A+8) vs 5: stand', () => {
    expect(advisor.getRecommendation(hand(['A'], ['8']), up('5'))).toBe('stand');
  });

  test('soft 19 (A+8) vs 9: stand', () => {
    expect(advisor.getRecommendation(hand(['A'], ['8']), up('9'))).toBe('stand');
  });

  test('soft 20 (A+9) vs any: stand', () => {
    expect(advisor.getRecommendation(hand(['A'], ['9']), up('5'))).toBe('stand');
    expect(advisor.getRecommendation(hand(['A'], ['9']), up('A'))).toBe('stand');
  });
});

describe('BasicStrategyAdvisor — pairs', () => {
  test('pair of Aces: split always', () => {
    expect(advisor.getRecommendation(hand(['A'], ['A', 'diamonds']), up('5'))).toBe('split');
    expect(advisor.getRecommendation(hand(['A'], ['A', 'diamonds']), up('A'))).toBe('split');
  });

  test('pair of 8s: split always', () => {
    expect(advisor.getRecommendation(hand(['8'], ['8', 'diamonds']), up('10'))).toBe('split');
    expect(advisor.getRecommendation(hand(['8'], ['8', 'diamonds']), up('A'))).toBe('split');
  });

  test('pair of 9s vs 7: stand', () => {
    expect(advisor.getRecommendation(hand(['9'], ['9', 'diamonds']), up('7'))).toBe('stand');
  });

  test('pair of 9s vs 6: split', () => {
    expect(advisor.getRecommendation(hand(['9'], ['9', 'diamonds']), up('6'))).toBe('split');
  });

  test('pair of 10s: stand (never split)', () => {
    expect(advisor.getRecommendation(hand(['10'], ['10', 'diamonds']), up('5'))).toBe('stand');
    expect(advisor.getRecommendation(hand(['K'], ['Q', 'diamonds']), up('6'))).toBe('stand');
  });

  test('pair of 5s: double (never split 5s — treat as hard 10)', () => {
    expect(advisor.getRecommendation(hand(['5'], ['5', 'diamonds']), up('6'))).toBe('double');
  });
});

describe('BasicStrategyAdvisor — multi-card double degradation', () => {
  test('hard 11 (2 cards) vs 6: double', () => {
    expect(advisor.getRecommendation(hand(['7'], ['4']), up('6'))).toBe('double');
  });

  test('hard 11 (3 cards) vs 6: hit (D degrades to hit on 3+ cards)', () => {
    // 4+3+4=11 — same total, but after a hit, double is not valid
    expect(advisor.getRecommendation(hand(['4'], ['3'], ['4']), up('6'))).toBe('hit');
  });

  test('hard 11 (3 cards) vs A: hit (D degrades to hit on 3+ cards)', () => {
    expect(advisor.getRecommendation(hand(['4'], ['3'], ['4']), up('A'))).toBe('hit');
  });

  test('hard 9 (3 cards) vs 5: hit (would be double on 2 cards)', () => {
    // 3+3+3=9 — three cards, no double
    expect(advisor.getRecommendation(hand(['3'], ['3'], ['3']), up('5'))).toBe('hit');
  });

  test('soft 17 (A+2+4, 3 cards) vs 3: hit (D degrades to hit on 3+ cards)', () => {
    // A+2+4 = soft 17 (A as 11: 11+2+4=17) — three cards
    expect(advisor.getRecommendation(hand(['A'], ['2'], ['4']), up('3'))).toBe('hit');
  });

  // DS ("double if allowed, otherwise stand") degrades to stand on 3+ cards
  test('soft 18 (A+7, 3 cards) vs 2: stand (DS degrades to stand on 3+ cards)', () => {
    // A+7+0 — simulate 3-card soft 18 with A+3+4
    expect(advisor.getRecommendation(hand(['A'], ['3'], ['4']), up('2'))).toBe('stand');
  });

  test('soft 18 (A+7, 3 cards) vs 6: stand (DS degrades to stand on 3+ cards)', () => {
    expect(advisor.getRecommendation(hand(['A'], ['3'], ['4']), up('6'))).toBe('stand');
  });

  test('soft 19 (A+8, 3 cards) vs 6: stand (DS degrades to stand on 3+ cards)', () => {
    // A+4+4 = soft 19
    expect(advisor.getRecommendation(hand(['A'], ['4'], ['4']), up('6'))).toBe('stand');
  });
});

describe('BasicStrategyAdvisor — consistency', () => {
  test('returns the same result for identical inputs', () => {
    const playerHand = hand(['A'], ['7']);
    const dealerCard = up('6');
    const r1 = advisor.getRecommendation(playerHand, dealerCard);
    const r2 = advisor.getRecommendation(playerHand, dealerCard);
    expect(r1).toBe(r2);
  });
});

describe('BasicStrategyAdvisor — getActionLabel (D vs DS tip text)', () => {
  test('D entry returns "Double (or Hit)"', () => {
    // Hard 11 vs 6 is D in the table
    expect(advisor.getActionLabel(hand(['7'], ['4']), up('6'))).toBe('Double (or Hit)');
  });

  test('DS entry returns "Double (or Stand)"', () => {
    // Soft 18 vs 2 is DS
    expect(advisor.getActionLabel(hand(['A'], ['7']), up('2'))).toBe('Double (or Stand)');
    // Soft 18 vs 6 is DS
    expect(advisor.getActionLabel(hand(['A'], ['7']), up('6'))).toBe('Double (or Stand)');
    // Soft 19 vs 6 is DS
    expect(advisor.getActionLabel(hand(['A'], ['8']), up('6'))).toBe('Double (or Stand)');
  });

  test('Stand entry returns "Stand"', () => {
    expect(advisor.getActionLabel(hand(['A'], ['7']), up('7'))).toBe('Stand');
    expect(advisor.getActionLabel(hand(['K'], ['10']), up('5'))).toBe('Stand');
  });

  test('Hit entry returns "Hit"', () => {
    expect(advisor.getActionLabel(hand(['A'], ['7']), up('9'))).toBe('Hit');
    expect(advisor.getActionLabel(hand(['5'], ['3']), up('7'))).toBe('Hit');
  });

  test('Split entry returns "Split"', () => {
    expect(advisor.getActionLabel(hand(['A'], ['A', 'diamonds']), up('5'))).toBe('Split');
    expect(advisor.getActionLabel(hand(['8'], ['8', 'diamonds']), up('A'))).toBe('Split');
  });

  test('label is independent of card count for D — still "Double (or Hit)" on 3-card hand', () => {
    // getActionLabel reflects the table entry, not the canDouble fallback
    expect(advisor.getActionLabel(hand(['4'], ['3'], ['4']), up('6'))).toBe('Double (or Hit)');
  });

  test('label is independent of card count for DS — still "Double (or Stand)" on 3-card hand', () => {
    expect(advisor.getActionLabel(hand(['A'], ['3'], ['4']), up('2'))).toBe('Double (or Stand)');
  });
});
