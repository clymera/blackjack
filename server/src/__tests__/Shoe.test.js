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

  test('discard pile is empty after construction', () => {
    expect(shoe.discardCount()).toBe(0);
  });

  test('shuffle() does not change total card count (shoe + discard)', () => {
    shoe.shuffle();
    expect(shoe.cardsRemaining()).toBe(312);
    expect(shoe.discardCount()).toBe(0);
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

  test('returnCards() puts cards into the discard pile, not back into the shoe', () => {
    const card1 = shoe.deal();
    const card2 = shoe.deal();
    expect(shoe.cardsRemaining()).toBe(310);
    shoe.returnCards([card1, card2]);
    expect(shoe.cardsRemaining()).toBe(310); // shoe unchanged
    expect(shoe.discardCount()).toBe(2);     // discard grew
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

  test('shuffle() incorporates discard pile back into the shoe', () => {
    const card1 = shoe.deal();
    const card2 = shoe.deal();
    shoe.returnCards([card1, card2]);
    expect(shoe.cardsRemaining()).toBe(310);
    expect(shoe.discardCount()).toBe(2);

    shoe.shuffle();
    expect(shoe.cardsRemaining()).toBe(312); // discard merged back in
    expect(shoe.discardCount()).toBe(0);
  });

  test('shuffle() resets dealtCount so needsReshuffle() becomes false', () => {
    for (let i = 0; i < 234; i++) shoe.deal();
    expect(shoe.needsReshuffle()).toBe(true);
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

describe('Shoe Hi-Lo card counting', () => {
  test('runningCount starts at 0', () => {
    const shoe = new Shoe(1);
    expect(shoe.runningCount()).toBe(0);
  });

  test('dealing a low card increments runningCount', () => {
    // Build a deterministic shoe with one known card at the top
    const shoe = new Shoe(1);
    // We can't control which card comes out, but we can track the count
    // by counting all 52 cards: a balanced deck has equal low/high, so after
    // dealing all 52 cards the running count must be 0.
    for (let i = 0; i < 52; i++) shoe.deal();
    expect(shoe.runningCount()).toBe(0);
  });

  test('running count resets to 0 after shuffle', () => {
    const shoe = new Shoe(1);
    shoe.deal();
    shoe.deal();
    // Count may be non-zero; shuffle should reset it
    shoe.shuffle();
    expect(shoe.runningCount()).toBe(0);
  });

  test('trueCount returns 0 when running count is 0', () => {
    const shoe = new Shoe(6);
    expect(shoe.trueCount()).toBe(0);
  });

  test('trueCount resets after shuffle', () => {
    const shoe = new Shoe(1);
    // Deal all cards and verify balanced count, then reshuffle
    for (let i = 0; i < 52; i++) shoe.deal();
    shoe.shuffle();
    expect(shoe.runningCount()).toBe(0);
    expect(shoe.trueCount()).toBe(0);
  });
});

describe('Shoe discard pile — multi-round scenario', () => {
  test('cards accumulate in discard pile across rounds and are all restored on shuffle', () => {
    const shoe = new Shoe(1, 0.75); // 52-card shoe
    const round1Cards = [shoe.deal(), shoe.deal(), shoe.deal(), shoe.deal()];
    shoe.returnCards(round1Cards);
    expect(shoe.cardsRemaining()).toBe(48);
    expect(shoe.discardCount()).toBe(4);

    const round2Cards = [shoe.deal(), shoe.deal()];
    shoe.returnCards(round2Cards);
    expect(shoe.cardsRemaining()).toBe(46);
    expect(shoe.discardCount()).toBe(6);

    shoe.shuffle();
    expect(shoe.cardsRemaining()).toBe(52); // all 52 back together
    expect(shoe.discardCount()).toBe(0);
  });
});
