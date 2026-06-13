const { HiLoCounter, HI_LO_VALUES } = require('../domain/HiLoCounter');
const { Card } = require('../domain/Card');

function card(rank) {
  return new Card('spades', rank);
}

describe('HI_LO_VALUES', () => {
  test('low cards (2-6) have value +1', () => {
    ['2', '3', '4', '5', '6'].forEach(r => expect(HI_LO_VALUES[r]).toBe(1));
  });

  test('neutral cards (7-9) have value 0', () => {
    ['7', '8', '9'].forEach(r => expect(HI_LO_VALUES[r]).toBe(0));
  });

  test('high cards (10,J,Q,K,A) have value -1', () => {
    ['10', 'J', 'Q', 'K', 'A'].forEach(r => expect(HI_LO_VALUES[r]).toBe(-1));
  });
});

describe('HiLoCounter.hiLoValue', () => {
  test('returns correct value for each rank', () => {
    expect(HiLoCounter.hiLoValue('5')).toBe(1);
    expect(HiLoCounter.hiLoValue('8')).toBe(0);
    expect(HiLoCounter.hiLoValue('A')).toBe(-1);
  });

  test('returns 0 for unknown rank', () => {
    expect(HiLoCounter.hiLoValue('X')).toBe(0);
  });
});

describe('HiLoCounter', () => {
  let counter;

  beforeEach(() => {
    counter = new HiLoCounter();
  });

  test('starts at running count 0', () => {
    expect(counter.runningCount).toBe(0);
  });

  test('counting a low card increments running count by 1', () => {
    counter.countCard(card('2'));
    expect(counter.runningCount).toBe(1);
    counter.countCard(card('6'));
    expect(counter.runningCount).toBe(2);
  });

  test('counting a neutral card does not change running count', () => {
    counter.countCard(card('7'));
    counter.countCard(card('8'));
    counter.countCard(card('9'));
    expect(counter.runningCount).toBe(0);
  });

  test('counting a high card decrements running count by 1', () => {
    counter.countCard(card('10'));
    expect(counter.runningCount).toBe(-1);
    counter.countCard(card('A'));
    expect(counter.runningCount).toBe(-2);
    counter.countCard(card('K'));
    expect(counter.runningCount).toBe(-3);
  });

  test('mixed cards accumulate correctly', () => {
    counter.countCard(card('2')); // +1 → 1
    counter.countCard(card('5')); // +1 → 2
    counter.countCard(card('A')); // -1 → 1
    counter.countCard(card('J')); // -1 → 0
    counter.countCard(card('3')); // +1 → 1
    expect(counter.runningCount).toBe(1);
  });

  test('reset() sets running count back to 0', () => {
    counter.countCard(card('2'));
    counter.countCard(card('3'));
    expect(counter.runningCount).toBe(2);
    counter.reset();
    expect(counter.runningCount).toBe(0);
  });

  describe('trueCount', () => {
    test('example 1: running count 10, 5 decks remaining → true count 2', () => {
      for (let i = 0; i < 10; i++) counter.countCard(card('2')); // RC = 10
      expect(counter.trueCount(5)).toBe(2);
    });

    test('example 2: running count -7, 2 decks remaining → true count -3', () => {
      for (let i = 0; i < 7; i++) counter.countCard(card('A')); // RC = -7
      expect(counter.trueCount(2)).toBe(-3);
    });

    test('positive running count with 1 deck remaining', () => {
      for (let i = 0; i < 5; i++) counter.countCard(card('4')); // RC = 5
      expect(counter.trueCount(1)).toBe(5);
    });

    test('truncates toward zero (not floor) for negative values', () => {
      for (let i = 0; i < 3; i++) counter.countCard(card('K')); // RC = -3
      // -3 / 2 = -1.5 → trunc toward zero → -1
      expect(counter.trueCount(2)).toBe(-1);
    });

    test('returns 0 when decks remaining is 0', () => {
      counter.countCard(card('2'));
      expect(counter.trueCount(0)).toBe(0);
    });

    test('returns 0 when running count is 0', () => {
      expect(counter.trueCount(3)).toBe(0);
    });
  });
});
