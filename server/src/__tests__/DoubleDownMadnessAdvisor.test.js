const { Hand } = require('../domain/Hand');
const { Card } = require('../domain/Card');
const { DoubleDownMadnessAdvisor } = require('../domain/DoubleDownMadnessAdvisor');

const advisor = new DoubleDownMadnessAdvisor();

function hand(...specs) {
  const h = new Hand();
  specs.forEach(([suit, rank]) => h.addCard(new Card(suit, rank)));
  return h;
}

function card(rank, suit = '♠') { return new Card(suit, rank); }

// ── FIRST CARD RULES ─────────────────────────────────────────────────────────
// Strategy guide Rule 1: 10-point first card → always double.
// Strategy guide Rule 2: Ace first card → always double (3:2 payout, no version exceptions).

describe('DoubleDownMadnessAdvisor — first card rules', () => {
  const dealers = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];

  test.each(dealers)('10-point first card vs dealer %s → double', (d) => {
    expect(advisor.getRecommendation(hand(['♠','10']), card(d))).toBe('double');
  });

  test.each(['J','Q','K'])('face card (%s) first card → double', (r) => {
    expect(advisor.getRecommendation(hand(['♠', r]), card('7'))).toBe('double');
  });

  test.each(dealers)('Ace first card vs dealer %s → double', (d) => {
    expect(advisor.getRecommendation(hand(['♠','A']), card(d))).toBe('double');
  });

  test('non-10-point, non-Ace first card falls through to hard table', () => {
    // Single 8: hard 8 vs dealer 5 → double (per hard table)
    expect(advisor.getRecommendation(hand(['♠','8']), card('5'))).toBe('double');
    // Single 8: hard 8 vs dealer 7 → hit (below D threshold)
    expect(advisor.getRecommendation(hand(['♠','8']), card('7'))).toBe('hit');
  });
});

// ── HARD TOTAL TABLE ──────────────────────────────────────────────────────────
// Key rule changes from standard BJ (documented in strategy guide):
//   Hard 8:  D vs 5-6  (standard: H)
//   Hard 9:  D vs 2-6  (standard: D vs 3-6)
//   Hard 11: D vs Ace  (standard: H vs A)
//   Hard 12: S vs 2-6  (standard: S vs 4-6, H vs 2-3)

describe('DoubleDownMadnessAdvisor — hard totals', () => {
  describe('hard 8', () => {
    test('double vs 5', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('5'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('6'))).toBe('double'));
    test('hit vs 4',   () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('4'))).toBe('hit'));
    test('hit vs 7',   () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('7'))).toBe('hit'));
  });

  describe('hard 9', () => {
    test('double vs 2 (DDM extends standard 3-6 left)', () => {
      expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('2'))).toBe('double');
    });
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('6'))).toBe('double'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('7'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('A'))).toBe('hit'));
  });

  describe('hard 10', () => {
    test('double vs 2',  () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('2'))).toBe('double'));
    test('double vs 9',  () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('9'))).toBe('double'));
    test('hit vs 10',    () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('10'))).toBe('hit'));
    test('hit vs Ace',   () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('A'))).toBe('hit'));
  });

  describe('hard 11', () => {
    test('double vs 2',   () => expect(advisor.getRecommendation(hand(['♠','5'],['♥','6']), card('2'))).toBe('double'));
    test('double vs Ace (DDM extends vs standard)', () => {
      expect(advisor.getRecommendation(hand(['♠','5'],['♥','6']), card('A'))).toBe('double');
    });
  });

  describe('hard 12 — stand vs 2-6 (DDM extends standard 4-6)', () => {
    test('stand vs 2', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('2'))).toBe('stand'));
    test('stand vs 3', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('3'))).toBe('stand'));
    test('stand vs 6', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('6'))).toBe('stand'));
    test('hit vs 7',   () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('7'))).toBe('hit'));
    test('hit vs Ace', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('A'))).toBe('hit'));
  });

  describe('hard 13–16 — stand vs 2-6, hit vs 7-A', () => {
    for (const total of [13, 14, 15, 16]) {
      test(`hard ${total} stand vs 2`, () => {
        const h = hand(['♠','7'], ['♥', String(total - 7)]);
        expect(advisor.getRecommendation(h, card('2'))).toBe('stand');
      });
      test(`hard ${total} stand vs 6`, () => {
        const h = hand(['♠','7'], ['♥', String(total - 7)]);
        expect(advisor.getRecommendation(h, card('6'))).toBe('stand');
      });
      test(`hard ${total} hit vs 7`, () => {
        const h = hand(['♠','7'], ['♥', String(total - 7)]);
        expect(advisor.getRecommendation(h, card('7'))).toBe('hit');
      });
    }
  });

  describe('hard 17–21 — always stand', () => {
    for (const [c1, c2] of [['9','8'],['10','7'],['10','9'],['10','J'],['10','Q']]) {
      test(`hard ${c1}+${c2} stand vs 7`, () => {
        expect(advisor.getRecommendation(hand(['♠',c1],['♥',c2]), card('7'))).toBe('stand');
      });
    }
  });
});

// ── SOFT TOTAL TABLE ──────────────────────────────────────────────────────────
// Key rule changes from standard BJ (documented in strategy guide):
//   Soft 13-14: D vs 4-6  (standard: D vs 5-6)
//   Soft 15-16: D vs 3-6  (standard: D vs 4-6)
//   Soft 17:    D vs 2-6  (standard: D vs 3-6)
//   Soft 18:    S vs 9/T/A (standard: H; dealer-22-push makes standing correct)
//   Soft 19:    D vs 6    (standard: S everywhere)

describe('DoubleDownMadnessAdvisor — soft totals', () => {
  describe('soft 13 (A+2) — D vs 4-6, H otherwise', () => {
    test('double vs 4', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('4'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('6'))).toBe('double'));
    test('hit vs 3',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('3'))).toBe('hit'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('7'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('A'))).toBe('hit'));
  });

  describe('soft 14 (A+3) — D vs 4-6, H otherwise', () => {
    test('double vs 4', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('4'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('6'))).toBe('double'));
    test('hit vs 3',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('3'))).toBe('hit'));
  });

  describe('soft 15 (A+4) — D vs 3-6, H otherwise', () => {
    test('double vs 3 (DDM extends standard 4-6)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('3'))).toBe('double');
    });
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('6'))).toBe('double'));
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('2'))).toBe('hit'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('7'))).toBe('hit'));
  });

  describe('soft 16 (A+5) — D vs 3-6, H otherwise', () => {
    test('double vs 3', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('3'))).toBe('double'));
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('2'))).toBe('hit'));
  });

  describe('soft 17 (A+6) — D vs 2-6, H otherwise', () => {
    test('double vs 2 (DDM extends standard 3-6)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('2'))).toBe('double');
    });
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('6'))).toBe('double'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('7'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('A'))).toBe('hit'));
  });

  describe('soft 18 (A+7)', () => {
    test('double vs 3', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('3'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('6'))).toBe('double'));
    test('stand vs 2',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('2'))).toBe('stand'));
    test('stand vs 7',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('7'))).toBe('stand'));
    test('stand vs 9  (DDM; standard: hit)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('9'))).toBe('stand');
    });
    test('stand vs 10 (DDM; standard: hit)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('10'))).toBe('stand');
    });
    test('stand vs Ace (DDM; standard: hit)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('A'))).toBe('stand');
    });
  });

  describe('soft 19 (A+8)', () => {
    test('double vs 6 (aggressive DDM)', () => {
      expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('6'))).toBe('double');
    });
    test('stand vs 2',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('2'))).toBe('stand'));
    test('stand vs 7',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('7'))).toBe('stand'));
    test('stand vs Ace',() => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('A'))).toBe('stand'));
  });

  describe('soft 20 (A+9) — always stand', () => {
    test('stand vs 5',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','9']), card('5'))).toBe('stand'));
    test('stand vs Ace',() => expect(advisor.getRecommendation(hand(['♠','A'],['♥','9']), card('A'))).toBe('stand'));
  });
});

// ── Multi-card hands (no first-card rule applies) ────────────────────────────

describe('DoubleDownMadnessAdvisor — multi-card hands use tables', () => {
  test('3-card hard 11 still doubles vs 5 (DDM allows multi-card DD)', () => {
    // 4+3+4 = 11 hard
    expect(advisor.getRecommendation(hand(['♠','4'],['♥','3'],['♦','4']), card('5'))).toBe('double');
  });

  test('3-card hard 16 stands vs 6', () => {
    expect(advisor.getRecommendation(hand(['♠','7'],['♥','5'],['♦','4']), card('6'))).toBe('stand');
  });

  test('3-card hard 16 hits vs 7', () => {
    expect(advisor.getRecommendation(hand(['♠','7'],['♥','5'],['♦','4']), card('7'))).toBe('hit');
  });
});
