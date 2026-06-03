const { Hand } = require('../domain/Hand');
const { Card } = require('../domain/Card');

function card(rank, suit = 'hearts') {
  return new Card(suit, rank);
}

describe('Hand score calculation', () => {
  test('hard total: K + 5 = 15', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('5'));
    expect(hand.getScore()).toBe(15);
  });

  test('hard total: K + J = 20', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('J'));
    expect(hand.getScore()).toBe(20);
  });

  test('soft total: A + 5 = 16', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('5'));
    expect(hand.getScore()).toBe(16);
  });

  test('soft total: A + A = 12 (one ace reduces to 1)', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('A'));
    expect(hand.getScore()).toBe(12);
  });

  test('ace reduces from 11 to 1 when bust would occur: A + 5 + 8 = 14', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('5'));
    hand.addCard(card('8'));
    expect(hand.getScore()).toBe(14);
  });

  test('multiple aces reduce as needed: A + A + 9 = 21', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('A'));
    hand.addCard(card('9'));
    expect(hand.getScore()).toBe(21);
  });

  test('blackjack: A + K = 21', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('K'));
    expect(hand.getScore()).toBe(21);
  });
});

describe('Hand.isBust()', () => {
  test('bust: K + J + 5 = 25', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('J'));
    hand.addCard(card('5'));
    expect(hand.isBust()).toBe(true);
  });

  test('not bust: K + J = 20', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('J'));
    expect(hand.isBust()).toBe(false);
  });

  test('not bust: score exactly 21', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('A'));
    expect(hand.isBust()).toBe(false);
  });
});

describe('Hand.isBlackjack()', () => {
  test('A + K is blackjack', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('K'));
    expect(hand.isBlackjack()).toBe(true);
  });

  test('A + 10 is blackjack', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('10'));
    expect(hand.isBlackjack()).toBe(true);
  });

  test('A + K + ... is not blackjack with more than 2 cards', () => {
    const hand = new Hand();
    hand.addCard(card('7'));
    hand.addCard(card('7'));
    hand.addCard(card('7'));
    expect(hand.isBlackjack()).toBe(false);
    expect(hand.getScore()).toBe(21);
  });

  test('K + Q (20) is not blackjack', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('Q'));
    expect(hand.isBlackjack()).toBe(false);
  });
});

describe('Hand.isSoft()', () => {
  test('A + 5 is soft', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('5'));
    expect(hand.isSoft()).toBe(true);
  });

  test('A + A is soft (one ace still counts as 11)', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('A'));
    expect(hand.isSoft()).toBe(true);
  });

  test('A + 5 + 8 is not soft (ace reduced to 1)', () => {
    const hand = new Hand();
    hand.addCard(card('A'));
    hand.addCard(card('5'));
    hand.addCard(card('8'));
    expect(hand.isSoft()).toBe(false);
  });

  test('K + Q is not soft (no aces)', () => {
    const hand = new Hand();
    hand.addCard(card('K'));
    hand.addCard(card('Q'));
    expect(hand.isSoft()).toBe(false);
  });
});
