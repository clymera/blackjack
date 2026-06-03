const { Shoe } = require('../domain/Shoe');

describe('Shoe (6 decks, default threshold 0.75)', () => {
  let shoe;

  beforeEach(() => {
    shoe = new Shoe(6, 0.75);
  });

  test('contains 312 cards after construction', () => {
    expect(shoe.cardsRemaining()).toBe(312);
    expect(shoe.totalCards()).toBe(312);
  });

  test('shuffle() does not change card count', () => {
    shoe.shuffle();
    expect(shoe.cardsRemaining()).toBe(312);
  });

  test('deal() reduces cardsRemaining by 1', () => {
    shoe.deal();
    expect(shoe.cardsRemaining()).toBe(311);
  });

  test('deal() returns a card', () => {
    const card = shoe.deal();
    expect(card).toBeDefined();
    expect(card.suit).toBeDefined();
    expect(card.rank).toBeDefined();
  });

  test('returnCards() restores count', () => {
    const card1 = shoe.deal();
    const card2 = shoe.deal();
    expect(shoe.cardsRemaining()).toBe(310);
    shoe.returnCards([card1, card2]);
    expect(shoe.cardsRemaining()).toBe(312);
  });

  test('needsReshuffle() is false on a fresh shoe', () => {
    expect(shoe.needsReshuffle()).toBe(false);
  });

  test('needsReshuffle() is false below threshold', () => {
    for (let i = 0; i < 233; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(false);
  });

  test('needsReshuffle() is true at threshold (234 of 312 = 75%)', () => {
    for (let i = 0; i < 234; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(true);
  });

  test('shuffle() resets dealtCount so needsReshuffle() becomes false', () => {
    for (let i = 0; i < 234; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(true);
    shoe.returnCards([]);
    shoe.shuffle();
    expect(shoe.needsReshuffle()).toBe(false);
  });

  test('throws when dealing from empty shoe', () => {
    const tinyShoe = new Shoe(1, 0.75);
    for (let i = 0; i < 52; i++) tinyShoe.deal();
    expect(() => tinyShoe.deal()).toThrow('Shoe is empty');
  });
});

describe('Shoe reshuffle boundary', () => {
  test('needsReshuffle() becomes true at exactly 234 cards dealt from a 6-deck shoe', () => {
    const shoe = new Shoe(6, 0.75);
    for (let i = 0; i < 233; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(false);
    shoe.deal(); // 234th card
    expect(shoe.needsReshuffle()).toBe(true);
  });
});

describe('Shoe with custom config', () => {
  test('1-deck shoe has 52 cards', () => {
    const shoe = new Shoe(1);
    expect(shoe.totalCards()).toBe(52);
    expect(shoe.cardsRemaining()).toBe(52);
  });

  test('4-deck shoe with 0.6 threshold triggers reshuffle at 125 cards', () => {
    const shoe = new Shoe(4, 0.6);
    // 4 * 52 = 208 total; 208 * 0.6 = 124.8; >= triggers at 125
    for (let i = 0; i < 124; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(false);
    shoe.deal();
    expect(shoe.needsReshuffle()).toBe(true);
  });
});
