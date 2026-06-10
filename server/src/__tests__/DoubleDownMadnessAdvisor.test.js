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

  test('non-10-point, non-Ace single card falls through to hard table', () => {
    // Single 8 vs dealer 5 → double (D vs 5-7 per hard 8 row)
    expect(advisor.getRecommendation(hand(['♠','8']), card('5'))).toBe('double');
    // Single 8 vs dealer 4 → hit (below D threshold for hard 8)
    expect(advisor.getRecommendation(hand(['♠','8']), card('4'))).toBe('hit');
  });
});

// ── HARD TOTAL TABLE ──────────────────────────────────────────────────────────

describe('DoubleDownMadnessAdvisor — hard totals', () => {
  describe('hard 2 — D vs 6-7', () => {
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','2']), card('6'))).toBe('double'));
    test('double vs 7', () => expect(advisor.getRecommendation(hand(['♠','2']), card('7'))).toBe('double'));
    test('hit vs 5',   () => expect(advisor.getRecommendation(hand(['♠','2']), card('5'))).toBe('hit'));
    test('hit vs 8',   () => expect(advisor.getRecommendation(hand(['♠','2']), card('8'))).toBe('hit'));
  });

  describe('hard 3 — D vs 6 only', () => {
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','3']), card('6'))).toBe('double'));
    test('hit vs 5',   () => expect(advisor.getRecommendation(hand(['♠','3']), card('5'))).toBe('hit'));
    test('hit vs 7',   () => expect(advisor.getRecommendation(hand(['♠','3']), card('7'))).toBe('hit'));
  });

  describe('hard 4-7 — all H', () => {
    for (const total of [4, 5, 6, 7]) {
      const pair = String(Math.floor(total / 2));
      const rest = String(total - Math.floor(total / 2));
      test(`hard ${total} hit vs 6`, () => {
        expect(advisor.getRecommendation(hand(['♠', pair], ['♥', rest]), card('6'))).toBe('hit');
      });
    }
  });

  describe('hard 8 — D vs 5-7', () => {
    test('double vs 5', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('5'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('6'))).toBe('double'));
    test('double vs 7', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('7'))).toBe('double'));
    test('hit vs 4',   () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('4'))).toBe('hit'));
    test('hit vs 8',   () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('8'))).toBe('hit'));
    test('hit vs Ace', () => expect(advisor.getRecommendation(hand(['♠','3'],['♥','5']), card('A'))).toBe('hit'));
  });

  describe('hard 9 — D vs 3-8', () => {
    test('double vs 3', () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('3'))).toBe('double'));
    test('double vs 8', () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('8'))).toBe('double'));
    test('hit vs 2',   () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('2'))).toBe('hit'));
    test('hit vs 9',   () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('9'))).toBe('hit'));
    test('hit vs Ace', () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','5']), card('A'))).toBe('hit'));
  });

  describe('hard 10 — D vs 2-9', () => {
    test('double vs 2',  () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('2'))).toBe('double'));
    test('double vs 9',  () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('9'))).toBe('double'));
    test('hit vs 10',    () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('10'))).toBe('hit'));
    test('hit vs Ace',   () => expect(advisor.getRecommendation(hand(['♠','4'],['♥','6']), card('A'))).toBe('hit'));
  });

  describe('hard 11 — D vs all', () => {
    test('double vs 2',   () => expect(advisor.getRecommendation(hand(['♠','5'],['♥','6']), card('2'))).toBe('double'));
    test('double vs Ace', () => expect(advisor.getRecommendation(hand(['♠','5'],['♥','6']), card('A'))).toBe('double'));
  });

  describe('hard 12 — S vs 5-6 only', () => {
    test('stand vs 5',  () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('5'))).toBe('stand'));
    test('stand vs 6',  () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('6'))).toBe('stand'));
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('2'))).toBe('hit'));
    test('hit vs 4',    () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('4'))).toBe('hit'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('7'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','5']), card('A'))).toBe('hit'));
  });

  describe('hard 13 — S vs 3-6, H elsewhere', () => {
    test('stand vs 3', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','6']), card('3'))).toBe('stand'));
    test('stand vs 6', () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','6']), card('6'))).toBe('stand'));
    test('hit vs 2',   () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','6']), card('2'))).toBe('hit'));
    test('hit vs 7',   () => expect(advisor.getRecommendation(hand(['♠','7'],['♥','6']), card('7'))).toBe('hit'));
  });

  describe('hard 14-16 — S vs 2-6, H vs 7-A', () => {
    for (const total of [14, 15, 16]) {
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

  describe('hard 17-21 — always stand', () => {
    for (const [c1, c2] of [['9','8'],['10','7'],['10','9'],['10','J'],['10','Q']]) {
      test(`hard ${c1}+${c2} stand vs 7`, () => {
        expect(advisor.getRecommendation(hand(['♠',c1],['♥',c2]), card('7'))).toBe('stand');
      });
    }
  });
});

// ── SOFT TOTAL TABLE ──────────────────────────────────────────────────────────

describe('DoubleDownMadnessAdvisor — soft totals', () => {
  describe('soft 12 (A+A) — D vs 3-8, H vs 2 and 9-A', () => {
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','A']), card('2'))).toBe('hit'));
    test('double vs 3', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','A']), card('3'))).toBe('double'));
    test('double vs 8', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','A']), card('8'))).toBe('double'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','A']), card('9'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','A']), card('A'))).toBe('hit'));
  });

  describe('soft 13 (A+2) — D vs 4-8, H elsewhere', () => {
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('2'))).toBe('hit'));
    test('hit vs 3',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('3'))).toBe('hit'));
    test('double vs 4', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('4'))).toBe('double'));
    test('double vs 8', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('8'))).toBe('double'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('9'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','2']), card('A'))).toBe('hit'));
  });

  describe('soft 14 (A+3) — D vs 5-7, H elsewhere', () => {
    test('hit vs 4',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('4'))).toBe('hit'));
    test('double vs 5', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('5'))).toBe('double'));
    test('double vs 7', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('7'))).toBe('double'));
    test('hit vs 8',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('8'))).toBe('hit'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','3']), card('9'))).toBe('hit'));
  });

  describe('soft 15 (A+4) — D vs 6 only, H elsewhere', () => {
    test('hit vs 5',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('5'))).toBe('hit'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('6'))).toBe('double'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('7'))).toBe('hit'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','4']), card('9'))).toBe('hit'));
  });

  describe('soft 16 (A+5) — D vs 6 only, H elsewhere', () => {
    test('hit vs 5',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('5'))).toBe('hit'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('6'))).toBe('double'));
    test('hit vs 7',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('7'))).toBe('hit'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','5']), card('9'))).toBe('hit'));
  });

  describe('soft 17 (A+6) — H vs 2-5, D vs 6-7, H vs 8-A', () => {
    test('hit vs 2',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('2'))).toBe('hit'));
    test('hit vs 5',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('5'))).toBe('hit'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('6'))).toBe('double'));
    test('double vs 7', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('7'))).toBe('double'));
    test('hit vs 8',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('8'))).toBe('hit'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('9'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','6']), card('A'))).toBe('hit'));
  });

  describe('soft 18 (A+7) — S vs 2-4, D vs 5-6, S vs 7-8, H vs 9-A', () => {
    test('stand vs 2',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('2'))).toBe('stand'));
    test('stand vs 4',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('4'))).toBe('stand'));
    test('double vs 5', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('5'))).toBe('double'));
    test('double vs 6', () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('6'))).toBe('double'));
    test('stand vs 7',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('7'))).toBe('stand'));
    test('stand vs 8',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('8'))).toBe('stand'));
    test('hit vs 9',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('9'))).toBe('hit'));
    test('hit vs K',    () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('K'))).toBe('hit'));
    test('hit vs Ace',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','7']), card('A'))).toBe('hit'));
  });

  describe('soft 19+ (A+8 and above) — always stand', () => {
    test('stand vs 5 (A+8)',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('5'))).toBe('stand'));
    test('stand vs 2 (A+8)',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('2'))).toBe('stand'));
    test('stand vs Ace (A+8)',() => expect(advisor.getRecommendation(hand(['♠','A'],['♥','8']), card('A'))).toBe('stand'));
    test('stand vs 5 (A+9)',  () => expect(advisor.getRecommendation(hand(['♠','A'],['♥','9']), card('5'))).toBe('stand'));
  });
});

// ── Multi-card hands ──────────────────────────────────────────────────────────

describe('DoubleDownMadnessAdvisor — multi-card hands use tables', () => {
  test('3-card hard 11 doubles vs 5', () => {
    expect(advisor.getRecommendation(hand(['♠','4'],['♥','3'],['♦','4']), card('5'))).toBe('double');
  });

  test('3-card hard 16 stands vs 6', () => {
    expect(advisor.getRecommendation(hand(['♠','7'],['♥','5'],['♦','4']), card('6'))).toBe('stand');
  });

  test('3-card hard 16 hits vs 7', () => {
    expect(advisor.getRecommendation(hand(['♠','7'],['♥','5'],['♦','4']), card('7'))).toBe('hit');
  });

  test('3-card soft 18 (3+4+A) vs dealer K → hit', () => {
    // This was the reported bug: was returning 'stand', should return 'hit'
    expect(advisor.getRecommendation(hand(['♠','3'],['♥','4'],['♦','A']), card('K'))).toBe('hit');
  });

  test('3-card soft 18 vs dealer 5 → double', () => {
    expect(advisor.getRecommendation(hand(['♠','3'],['♥','4'],['♦','A']), card('5'))).toBe('double');
  });
});
