const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Player, PlayerStatus } = require('../domain/Player');
const { Table, TablePhase } = require('../domain/Table');

function c(rank, suit = 'hearts') { return new Card(suit, rank); }

function makeShoe(cards) {
  const pile = [...cards].reverse();
  const discard = [];
  return {
    deal() { return pile.pop(); },
    returnCards(returned) { discard.push(...returned); },
    needsReshuffle() { return false; },
    cardsRemaining() { return pile.length; },
    discardCount() { return discard.length; },
    totalCards() { return cards.length; },
    numDecks() { return 1; },
    reshuffleThreshold() { return 0.75; },
    shuffle() {},
  };
}

// P1: K+8=18, Dealer: 7+9=16→hits→K(bust) — P1 wins
function singlePlayerShoe() {
  return makeShoe([c('K'), c('7'), c('8'), c('9'), c('K', 'diamonds')]);
}

// 2-player: P1=K+5=15, P2=7+9=16, Dealer=8+4=12→K(bust)
function twoPlayerShoe() {
  return makeShoe([
    c('K'), c('7'), c('8'),
    c('5'), c('9'), c('4'),
    c('K', 'diamonds'),
  ]);
}

// 3-player: P1=K+8=18, P2=7+9=16, P3=J+6=16, Dealer=5+4=9→K=19
function threePlayerShoe() {
  return makeShoe([
    c('K'), c('7'), c('J'), c('5'),
    c('8'), c('9'), c('6'), c('4'),
    c('K', 'diamonds'),
  ]);
}

// ── seat management ───────────────────────────────────────────────────────────

describe('Table — seat management', () => {
  test('enforces max 6 players; rejects 7th join', () => {
    const ruleSet = new GameRuleSet();
    const shoe = makeShoe(new Array(50).fill(null).map((_, i) => c((i % 10 + 2).toString())));
    const table = new Table({ shoe, ruleSet, maxSeats: 6 });

    for (let i = 1; i <= 6; i++) {
      const seat = table.addPlayer(new Player(`P${i}`));
      expect(seat).toBe(i);
    }
    expect(table.isFull()).toBe(true);
    expect(table.addPlayer(new Player('P7'))).toBeNull();
  });

  test('getPlayer returns correct player for seat', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    const alice = new Player('Alice');
    const seat = table.addPlayer(alice);
    expect(table.getPlayer(seat)).toBe(alice);
  });

  test('getPlayer returns null for vacant seat', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    expect(table.getPlayer(1)).toBeNull();
    expect(table.getPlayer(99)).toBeNull();
  });

  test('getOccupiedSeats reflects added players', () => {
    const table = new Table({ shoe: twoPlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    expect(table.getOccupiedSeats()).toEqual([1, 2]);
  });

  test('removePlayer during WAITING removes seat', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('Alice'));
    table.removePlayer(1);
    expect(table.getPlayer(1)).toBeNull();
    expect(table.getOccupiedSeats()).toHaveLength(0);
  });
});

// ── turn order ────────────────────────────────────────────────────────────────

describe('Table — turn order', () => {
  test('seats activate in order 1→2→3', () => {
    const table = new Table({ shoe: threePlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.addPlayer(new Player('C'));
    table.startRound();

    expect(table.activeSeat).toBe(1);
    table.playerStand(1);
    expect(table.activeSeat).toBe(2);
    table.playerStand(2);
    expect(table.activeSeat).toBe(3);
    table.playerStand(3);
    expect(table.activeSeat).toBeNull();
    expect(table.phase).toBe(TablePhase.ROUND_RESULT);
  });

  test('outcomes are set for all players at end of round', () => {
    const table = new Table({ shoe: threePlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.addPlayer(new Player('C'));
    table.startRound();

    table.playerStand(1);
    table.playerStand(2);
    table.playerStand(3);

    for (const seat of [1, 2, 3]) {
      expect(['win', 'lose', 'push', 'blackjack']).toContain(table.getOutcome(seat));
    }
  });

  test('bust during player turn advances to next player', () => {
    // P1: K+J=20→hit→K(bust), P2: 7+9=16, Dealer: 8+4=12→hits
    const shoe = makeShoe([
      c('K'), c('7'), c('8'),
      c('J'), c('9'), c('4'),
      c('K', 'diamonds'), // P1 hit
      c('K', 'clubs'),    // dealer hit
    ]);
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.startRound();

    expect(table.activeSeat).toBe(1);
    table.playerHit(1); // P1 busts
    expect(table.getPlayer(1).status).toBe(PlayerStatus.BUST);
    expect(table.activeSeat).toBe(2); // advances to P2
  });
});

// ── PLAYER_LEFT mid-round ─────────────────────────────────────────────────────

describe('Table — PLAYER_LEFT mid-round', () => {
  test('removing the active player advances the turn gracefully', () => {
    const table = new Table({ shoe: twoPlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.startRound();

    expect(table.activeSeat).toBe(1);
    table.removePlayer(1);

    // Turn must have advanced — P1 seat is gone
    expect(table.getPlayer(1)).toBeNull();
    // Table should not be in WAITING (round continues or ended)
    expect(table.phase).not.toBe(TablePhase.WAITING);
  });

  test('removing the active player when they are the only player ends the round', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.startRound();

    expect(table.activeSeat).toBe(1);
    table.removePlayer(1); // only player leaves mid-round
    expect(table.phase).toBe(TablePhase.ROUND_RESULT);
  });

  test('removing a non-active player mid-round keeps turn at active seat', () => {
    const table = new Table({ shoe: twoPlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.startRound();

    expect(table.activeSeat).toBe(1);
    table.removePlayer(2); // remove the WAITING player
    expect(table.getPlayer(2)).toBeNull();
    expect(table.activeSeat).toBe(1); // P1 still active
  });
});

// ── reshuffle delegation ──────────────────────────────────────────────────────

describe('Table — shoe delegation', () => {
  test('cards dealt reduce after startRound with 2 players', () => {
    const shoe = makeShoe([
      c('K'), c('7'), c('8'),
      c('5'), c('9'), c('4'),
      c('K', 'diamonds'),
    ]);
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    const before = shoe.cardsRemaining();
    table.startRound(); // 2*2 + 2 dealer = 6 cards
    expect(shoe.cardsRemaining()).toBe(before - 6);
  });

  test('needsReshuffle delegates to shoe', () => {
    let shouldReshuffle = false;
    const shoe = { ...makeShoe([c('K'), c('7'), c('8'), c('9')]), needsReshuffle() { return shouldReshuffle; } };
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    expect(table.needsReshuffle()).toBe(false);
    shouldReshuffle = true;
    expect(table.needsReshuffle()).toBe(true);
  });

  test('cards returned to shoe after round ends', () => {
    const shoe = singlePlayerShoe();
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.startRound();
    expect(shoe.discardCount()).toBe(0);
    table.playerStand(1); // ends round, returns cards
    expect(shoe.discardCount()).toBeGreaterThan(0);
  });
});

// ── phase guard ───────────────────────────────────────────────────────────────

describe('Table — phase guards', () => {
  test('startRound throws if not in WAITING phase', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.startRound();
    expect(() => table.startRound()).toThrow();
  });

  test('playerHit throws if not active seat', () => {
    const table = new Table({ shoe: twoPlayerShoe(), ruleSet: new GameRuleSet() });
    table.addPlayer(new Player('A'));
    table.addPlayer(new Player('B'));
    table.startRound();
    expect(table.activeSeat).toBe(1);
    expect(() => table.playerHit(2)).toThrow();
  });

  test('newRound throws if not in ROUND_RESULT phase', () => {
    const table = new Table({ shoe: singlePlayerShoe(), ruleSet: new GameRuleSet() });
    expect(() => table.newRound()).toThrow();
  });
});

describe('Table — resetToWaiting reshuffles shoe', () => {
  test('resetToWaiting calls shuffle() on the shoe', () => {
    let shuffleCalled = false;
    const shoe = {
      ...makeShoe([c('K'), c('7'), c('8'), c('9'), c('K', 'diamonds')]),
      shuffle() { shuffleCalled = true; },
    };
    const table = new Table({ shoe, ruleSet: new GameRuleSet() });
    // Force a non-WAITING phase so resetToWaiting is meaningful
    table.addPlayer(new Player('P1'));
    table.startBetting();

    table.resetToWaiting();

    expect(shuffleCalled).toBe(true);
  });

  test('resetToWaiting resets Hi-Lo running count via shoe reshuffle', () => {
    const { Shoe } = require('../domain/Shoe');
    const realShoe = new Shoe(1);
    const table = new Table({ shoe: realShoe, ruleSet: new GameRuleSet() });

    // Deal a few cards to accumulate a non-zero running count
    realShoe.deal();
    realShoe.deal();
    realShoe.deal();

    table.resetToWaiting();

    expect(realShoe.runningCount()).toBe(0);
    expect(realShoe.trueCount()).toBe(0);
  });
});
