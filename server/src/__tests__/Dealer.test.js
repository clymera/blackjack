const { Dealer } = require('../domain/Dealer');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Card } = require('../domain/Card');

function card(rank, suit = 'hearts') {
  return new Card(suit, rank);
}

describe('Dealer.shouldHit() — standard rules (hit soft 17, stand hard 17+)', () => {
  let dealer;

  beforeEach(() => {
    dealer = new Dealer(new GameRuleSet());
  });

  test('hits on hard 16 (K + 6)', () => {
    dealer.receiveCard(card('K'));
    dealer.receiveCard(card('6'));
    expect(dealer.shouldHit()).toBe(true);
  });

  test('stands on hard 17 (K + 7)', () => {
    dealer.receiveCard(card('K'));
    dealer.receiveCard(card('7'));
    expect(dealer.shouldHit()).toBe(false);
  });

  test('stands on hard 18', () => {
    dealer.receiveCard(card('K'));
    dealer.receiveCard(card('8'));
    expect(dealer.shouldHit()).toBe(false);
  });

  test('hits on soft 16 (A + 5 = 16)', () => {
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('5'));
    expect(dealer.hand.getScore()).toBe(16);
    expect(dealer.hand.isSoft()).toBe(true);
    expect(dealer.shouldHit()).toBe(true);
  });

  test('hits on soft 17 (A + 6 = 17)', () => {
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('6'));
    expect(dealer.hand.getScore()).toBe(17);
    expect(dealer.hand.isSoft()).toBe(true);
    expect(dealer.shouldHit()).toBe(true);
  });

  test('stands on hard 17 after ace reduces (A + 6 + K = hard 17)', () => {
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('6'));
    dealer.receiveCard(card('K'));
    expect(dealer.hand.getScore()).toBe(17);
    expect(dealer.hand.isSoft()).toBe(false);
    expect(dealer.shouldHit()).toBe(false);
  });

  test('hits on soft 14 (A + 3 = 14)', () => {
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('3'));
    expect(dealer.shouldHit()).toBe(true);
  });

  test('stands on 21 (blackjack)', () => {
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('K'));
    expect(dealer.shouldHit()).toBe(false);
  });

  test('reset() clears hand for a new round', () => {
    dealer.receiveCard(card('K'));
    dealer.receiveCard(card('7'));
    dealer.reset();
    expect(dealer.hand.getCards()).toHaveLength(0);
  });
});

describe('Dealer.shouldHit() — stand-on-soft-17 variant', () => {
  test('stands on soft 17 when dealerHitsSoft17 is false', () => {
    const dealer = new Dealer(new GameRuleSet({ dealerHitsSoft17: false }));
    dealer.receiveCard(card('A'));
    dealer.receiveCard(card('6'));
    expect(dealer.hand.getScore()).toBe(17);
    expect(dealer.shouldHit()).toBe(false);
  });
});
