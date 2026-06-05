const { GameRound, RoundPhase } = require('../domain/GameRound');
const { Player } = require('../domain/Player');
const { Dealer } = require('../domain/Dealer');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Card } = require('../domain/Card');

function card(rank, suit = 'hearts') {
  return new Card(suit, rank);
}

function makeStackedShoe(cards) {
  const _cards = [...cards].reverse();
  const returned = [];
  return {
    deal() { return _cards.pop(); },
    returnCards(c) { returned.push(...c); },
    cardsRemaining() { return _cards.length; },
    get returned() { return returned; },
  };
}

function makeRound(cards) {
  const shoe = makeStackedShoe(cards);
  const player = new Player('Alice');
  const ruleSet = new GameRuleSet();
  const dealer = new Dealer(ruleSet);
  const round = new GameRound({ shoe, player, dealer, ruleSet });
  return { round, shoe, player, dealer };
}

describe('GameRound — full round simulation', () => {
  test('player wins by score (K+8=18 vs dealer 9+7=16→hits→9+7+... wait)', () => {
    // Player: K, 8 = 18; Dealer: 9, 7 = 16 → dealer hits, gets A = 17 → stand
    // Deal order: P1, D1, P2, D2, then dealer hits: DA
    const { round, player, dealer } = makeRound([
      card('K'), card('9'), card('8'), card('7'), card('A'),
    ]);
    round.start();
    expect(round.phase).toBe(RoundPhase.PLAYING);
    expect(player.hand.getScore()).toBe(18);
    expect(dealer.hand.getScore()).toBe(16);

    round.playerStand();
    expect(round.phase).toBe(RoundPhase.ENDED);
    // Dealer: 9+7=16 → hits, gets A → 9+7+11=27 > 21, reduces: 9+7+1=17 → stand
    expect(dealer.hand.getScore()).toBe(17);
    expect(round.outcome).toBe('win'); // 18 > 17
  });

  test('player busts: round ends immediately with "lose"', () => {
    // Player: K, J = 20 → hits → 7 = 27 (bust)
    const { round, player } = makeRound([
      card('K'), card('2'), card('J'), card('3'), card('7'),
    ]);
    round.start();
    round.playerHit();
    expect(player.hand.isBust()).toBe(true);
    expect(round.outcome).toBe('lose');
    expect(round.phase).toBe(RoundPhase.ENDED);
  });

  test('dealer busts: player wins', () => {
    // Player: 9, 8 = 17 (stands); Dealer: 6, 7 = 13 → hits → K = 23 (bust)
    const { round } = makeRound([
      card('9'), card('6'), card('8'), card('7'), card('K'),
    ]);
    round.start();
    round.playerStand();
    expect(round.outcome).toBe('win');
  });

  test('push: equal scores', () => {
    // Player: K, 7 = 17; Dealer: 9, 8 = 17 → no hit needed
    const { round } = makeRound([
      card('K'), card('9'), card('7'), card('8'),
    ]);
    round.start();
    round.playerStand();
    expect(round.outcome).toBe('push');
  });

  test('player loses when dealer has higher score', () => {
    // Player: 8, 7 = 15 → stands; Dealer: K, 8 = 18 → stands
    const { round } = makeRound([
      card('8'), card('K'), card('7'), card('8'),
    ]);
    round.start();
    round.playerStand();
    expect(round.outcome).toBe('lose');
  });

  test('player can hit before standing', () => {
    // Player: 5, 6 = 11 → hits → 7 = 18; Dealer: K, 8 = 18 → push
    const { round, player } = makeRound([
      card('5'), card('K'), card('6'), card('8'), card('7'),
    ]);
    round.start();
    expect(player.hand.getScore()).toBe(11);
    round.playerHit();
    expect(player.hand.getScore()).toBe(18);
    round.playerStand();
    expect(round.outcome).toBe('push');
  });
});

describe('GameRound — blackjack', () => {
  test('player blackjack: outcome is "blackjack"', () => {
    // Player: A, K = blackjack; Dealer: 9, 8 (no BJ)
    const { round, player } = makeRound([
      card('A'), card('9'), card('K'), card('8'),
    ]);
    round.start();
    expect(player.hand.isBlackjack()).toBe(true);
    expect(round.outcome).toBe('blackjack');
    expect(round.phase).toBe(RoundPhase.ENDED);
  });

  test('both blackjack: outcome is "push"', () => {
    const { round } = makeRound([
      card('A'), card('A'), card('K'), card('K'),
    ]);
    round.start();
    expect(round.outcome).toBe('push');
    expect(round.phase).toBe(RoundPhase.ENDED);
  });

  test('dealer blackjack only: outcome is "lose"', () => {
    // Player: K, 9 = 19; Dealer: A, K = blackjack
    const { round } = makeRound([
      card('K'), card('A'), card('9'), card('K'),
    ]);
    round.start();
    expect(round.outcome).toBe('lose');
    expect(round.phase).toBe(RoundPhase.ENDED);
  });
});

describe('GameRound — cards returned to shoe', () => {
  test('all cards returned to shoe after player busts', () => {
    const { round, shoe } = makeRound([
      card('K'), card('2'), card('J'), card('3'), card('7'),
    ]);
    round.start();
    round.playerHit();
    expect(shoe.returned.length).toBe(5); // 4 initial + 1 hit
  });

  test('all cards returned to shoe after playerStand()', () => {
    // Player: K, 8; Dealer: 9, 8 — dealer stands at 17, no extra cards
    const { round, shoe } = makeRound([
      card('K'), card('9'), card('8'), card('8'),
    ]);
    round.start();
    round.playerStand();
    expect(shoe.returned.length).toBe(4);
  });

  test('dealer hit cards included in return', () => {
    // Dealer: 6, 7 = 13 → hits → 5 = 18; Player: 9, 9 = 18
    const { round, shoe } = makeRound([
      card('9'), card('6'), card('9'), card('7'), card('5'),
    ]);
    round.start();
    round.playerStand();
    expect(shoe.returned.length).toBe(5); // 4 initial + 1 dealer hit
  });

  test('cards returned after blackjack', () => {
    const { round, shoe } = makeRound([
      card('A'), card('9'), card('K'), card('8'),
    ]);
    round.start();
    expect(shoe.returned.length).toBe(4);
  });
});

describe('GameRound — error states', () => {
  test('throws if start() called twice', () => {
    const { round } = makeRound([
      card('K'), card('9'), card('8'), card('7'), card('A'),
    ]);
    round.start();
    expect(() => round.start()).toThrow('Round already started');
  });

  test('throws if playerHit() called after bust', () => {
    const { round } = makeRound([
      card('K'), card('2'), card('J'), card('3'), card('7'), card('5'),
    ]);
    round.start();
    round.playerHit(); // busts
    expect(() => round.playerHit()).toThrow('Not in playing phase');
  });
});
