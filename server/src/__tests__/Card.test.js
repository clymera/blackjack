const { Card, SUITS, RANKS } = require('../domain/Card');

describe('Card', () => {
  test('number cards 2-10 return their numeric value', () => {
    for (let n = 2; n <= 10; n++) {
      const card = new Card('hearts', String(n));
      expect(card.getValue()).toBe(n);
    }
  });

  test('J returns 10', () => {
    expect(new Card('spades', 'J').getValue()).toBe(10);
  });

  test('Q returns 10', () => {
    expect(new Card('diamonds', 'Q').getValue()).toBe(10);
  });

  test('K returns 10', () => {
    expect(new Card('clubs', 'K').getValue()).toBe(10);
  });

  test('A returns 11', () => {
    expect(new Card('hearts', 'A').getValue()).toBe(11);
  });

  test('toString returns rank and suit', () => {
    const card = new Card('hearts', 'A');
    expect(card.toString()).toBe('A of hearts');
  });

  test('SUITS contains 4 suits', () => {
    expect(SUITS).toHaveLength(4);
    expect(SUITS).toContain('hearts');
    expect(SUITS).toContain('diamonds');
    expect(SUITS).toContain('clubs');
    expect(SUITS).toContain('spades');
  });

  test('RANKS contains 13 ranks', () => {
    expect(RANKS).toHaveLength(13);
    expect(RANKS).toContain('A');
    expect(RANKS).toContain('K');
    expect(RANKS).toContain('2');
  });
});
