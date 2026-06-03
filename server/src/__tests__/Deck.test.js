const { Deck } = require('../domain/Deck');

describe('Deck', () => {
  test('produces exactly 52 cards', () => {
    const deck = new Deck();
    expect(deck.getCards()).toHaveLength(52);
  });

  test('all 52 cards are unique suit+rank combinations', () => {
    const deck = new Deck();
    const keys = deck.getCards().map(c => `${c.suit}-${c.rank}`);
    const unique = new Set(keys);
    expect(unique.size).toBe(52);
  });

  test('contains 4 suits × 13 ranks', () => {
    const deck = new Deck();
    const cards = deck.getCards();
    const suits = new Set(cards.map(c => c.suit));
    const ranks = new Set(cards.map(c => c.rank));
    expect(suits.size).toBe(4);
    expect(ranks.size).toBe(13);
  });

  test('getCards() returns a copy, not the internal array', () => {
    const deck = new Deck();
    const cards = deck.getCards();
    cards.pop();
    expect(deck.getCards()).toHaveLength(52);
  });
});
