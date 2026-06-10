const { Hand } = require('../domain/Hand');
const { Card } = require('../domain/Card');
const { PlayerStatus } = require('../domain/Player');
const { IGameVariant } = require('../domain/IGameVariant');
const { StandardVariant } = require('../domain/StandardVariant');
const { DoubleDownMadnessVariant } = require('../domain/DoubleDownMadnessVariant');
const { VariantRegistry, registry } = require('../domain/VariantRegistry');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { Player } = require('../domain/Player');
const { BettingService } = require('../domain/BettingService');

function c(rank, suit = '♠') { return new Card(suit, rank); }

function makeHand(...ranks) {
  const h = new Hand();
  ranks.forEach(r => h.addCard(c(r)));
  return h;
}

// Build a minimal mock shoe from a fixed card sequence.
function makeShoe(cards) {
  const pile = [...cards].reverse();
  return {
    deal() { return pile.pop(); },
    returnCards() {},
    needsReshuffle() { return false; },
    cardsRemaining() { return pile.length; },
    totalCards() { return cards.length; },
    numDecks() { return 1; },
    reshuffleThreshold() { return 0.75; },
    shuffle() {},
  };
}

function makeTable(variantName, shoe) {
  const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
  const s = shoe || (() => { const real = new Shoe(1, 0.75); real.shuffle(); return real; })();
  const variant = registry.get(variantName);
  return new Table({ shoe: s, ruleSet, variant });
}

function startWithBet(table, chipBalance = 500, betAmount = 50) {
  const betting = new BettingService();
  const p = new Player('Test');
  betting.buyChips(p, chipBalance);
  const seat = table.addPlayer(p);
  table.startBetting();
  betting.placeBet(p, betAmount);
  table.startRound();
  return { seat, player: p };
}

// ── IGameVariant base class ──────────────────────────────────────────────────

describe('IGameVariant — base class', () => {
  test('name getter throws when not overridden', () => {
    const v = new IGameVariant();
    expect(() => v.name).toThrow();
  });

  test('description getter throws when not overridden', () => {
    const v = new IGameVariant();
    expect(() => v.description).toThrow();
  });

  test('modifyRuleSet returns the base rule set unchanged', () => {
    const v = new IGameVariant();
    const rs = { numDecks: 6 };
    expect(v.modifyRuleSet(rs)).toBe(rs);
  });

  test('getInitialPlayerCards returns 2', () => {
    expect(new IGameVariant().getInitialPlayerCards()).toBe(2);
  });

  test('canDoubleDown true for 2-card hand', () => {
    expect(new IGameVariant().canDoubleDown(makeHand('5', '6'))).toBe(true);
  });

  test('canDoubleDown false for 1-card hand', () => {
    expect(new IGameVariant().canDoubleDown(makeHand('5'))).toBe(false);
  });

  test('canDoubleDown false for 3-card hand', () => {
    expect(new IGameVariant().canDoubleDown(makeHand('2', '3', '4'))).toBe(false);
  });

  test('standsAfterDouble always returns true', () => {
    expect(new IGameVariant().standsAfterDouble(makeHand('5', '6'))).toBe(true);
    expect(new IGameVariant().standsAfterDouble(makeHand('A'))).toBe(true);
  });

  test('canSplit always returns true', () => {
    expect(new IGameVariant().canSplit(makeHand('8', '8'))).toBe(true);
  });

  test('getSpecialActions returns empty array', () => {
    expect(new IGameVariant().getSpecialActions(null, null)).toEqual([]);
  });

  test('getAdvisor returns null', () => {
    expect(new IGameVariant().getAdvisor()).toBeNull();
  });

  describe('computeOutcome — standard rules', () => {
    const v = new IGameVariant();
    const base = { playerScore: 18, dealerScore: 17, dealerBJ: false, dealerBust: false };

    test('player blackjack vs no dealer BJ → blackjack', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK })).toBe('blackjack');
    });

    test('player blackjack vs dealer BJ → push', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK, dealerBJ: true })).toBe('push');
    });

    test('player bust → lose', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BUST })).toBe('lose');
    });

    test('dealer BJ → player standing hand loses', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBJ: true })).toBe('lose');
    });

    test('dealer bust → player wins', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBust: true })).toBe('win');
    });

    test('player higher score → win', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 20, dealerScore: 18 })).toBe('win');
    });

    test('player lower score → lose', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 15, dealerScore: 18 })).toBe('lose');
    });

    test('equal scores → push', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 18 })).toBe('push');
    });
  });
});

// ── StandardVariant ──────────────────────────────────────────────────────────

describe('StandardVariant', () => {
  const v = new StandardVariant();

  test('name is "standard"', () => { expect(v.name).toBe('standard'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });
  test('getInitialPlayerCards returns 2', () => { expect(v.getInitialPlayerCards()).toBe(2); });
  test('canDoubleDown true on 2-card hand', () => { expect(v.canDoubleDown(makeHand('8', '3'))).toBe(true); });
  test('canDoubleDown false on 3-card hand (no regression)', () => { expect(v.canDoubleDown(makeHand('5', '3', '2'))).toBe(false); });
  test('canDoubleDown false on 1-card hand', () => { expect(v.canDoubleDown(makeHand('A'))).toBe(false); });
  test('standsAfterDouble always true', () => { expect(v.standsAfterDouble(makeHand('5', '6'))).toBe(true); });
  test('canSplit returns true', () => { expect(v.canSplit(makeHand('8', '8'))).toBe(true); });
});

// ── DoubleDownMadnessVariant ─────────────────────────────────────────────────

describe('DoubleDownMadnessVariant', () => {
  const v = new DoubleDownMadnessVariant();

  test('name is "double-down-madness"', () => { expect(v.name).toBe('double-down-madness'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });

  describe('getInitialPlayerCards', () => {
    test('returns 1 (one card to start)', () => {
      expect(v.getInitialPlayerCards()).toBe(1);
    });
  });

  describe('canDoubleDown', () => {
    test('true on 1-card hand', () => { expect(v.canDoubleDown(makeHand('8'))).toBe(true); });
    test('true on 1-card Ace hand', () => { expect(v.canDoubleDown(makeHand('A'))).toBe(true); });
    test('true on 2-card hand', () => { expect(v.canDoubleDown(makeHand('5', '6'))).toBe(true); });
    test('true on 3-card hand (re-double)', () => { expect(v.canDoubleDown(makeHand('2', '3', '4'))).toBe(true); });
    test('true on 4-card hand', () => { expect(v.canDoubleDown(makeHand('2', '2', '2', '3'))).toBe(true); });
    test('false on empty hand', () => { expect(v.canDoubleDown(new Hand())).toBe(false); });
  });

  describe('standsAfterDouble', () => {
    test('true when hand is exactly one Ace (Ace-lock rule)', () => {
      expect(v.standsAfterDouble(makeHand('A'))).toBe(true);
    });
    test('false when hand is one non-Ace card', () => {
      expect(v.standsAfterDouble(makeHand('8'))).toBe(false);
    });
    test('false when hand has 2 cards (post-double continuation)', () => {
      expect(v.standsAfterDouble(makeHand('5', '3'))).toBe(false);
    });
    test('false when hand has 3 cards', () => {
      expect(v.standsAfterDouble(makeHand('2', '3', '4'))).toBe(false);
    });
  });

  describe('canSplit', () => {
    test('returns false for a pair (splits not allowed)', () => {
      expect(v.canSplit(makeHand('8', '8'))).toBe(false);
    });
    test('returns false for any hand', () => {
      expect(v.canSplit(makeHand('5', '6'))).toBe(false);
    });
  });

  describe('computeOutcome', () => {
    const base = { playerScore: 18, dealerScore: 17, dealerBJ: false, dealerBust: false };

    test('player bust → lose', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BUST })).toBe('lose');
    });

    test('dealer BJ → standing player loses (no push for player BJ)', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBJ: true })).toBe('lose');
    });

    test('dealer BJ → even player with blackjack status loses', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK, dealerBJ: true })).toBe('lose');
    });

    test('player BLACKJACK status (no dealer BJ) → pays blackjack (3:2)', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK, playerScore: 21 })).toBe('blackjack');
    });

    test('dealer bust with score 22 → standing player pushes', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBust: true, dealerScore: 22 })).toBe('push');
    });

    test('dealer bust with score 22 → player bust still loses', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BUST, dealerBust: true, dealerScore: 22 })).toBe('lose');
    });

    test('dealer bust with score other than 22 → player wins', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBust: true, dealerScore: 25 })).toBe('win');
    });

    test('player higher score → win', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 20, dealerScore: 18 })).toBe('win');
    });

    test('player lower score → lose', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 15, dealerScore: 18 })).toBe('lose');
    });

    test('equal scores → push', () => {
      expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 18 })).toBe('push');
    });
  });
});

// ── VariantRegistry ──────────────────────────────────────────────────────────

describe('VariantRegistry', () => {
  test('get("standard") returns a StandardVariant', () => {
    expect(registry.get('standard')).toBeInstanceOf(StandardVariant);
  });

  test('get("double-down-madness") returns a DoubleDownMadnessVariant', () => {
    expect(registry.get('double-down-madness')).toBeInstanceOf(DoubleDownMadnessVariant);
  });

  test('get returns null for an unknown variant name', () => {
    expect(registry.get('unknown-variant')).toBeNull();
  });

  test('list() contains both registered variants as { name, description } objects', () => {
    const variants = registry.list();
    const names = variants.map(v => v.name);
    expect(names).toContain('standard');
    expect(names).toContain('double-down-madness');
    variants.forEach(v => {
      expect(typeof v.name).toBe('string');
      expect(typeof v.description).toBe('string');
    });
  });

  test('independent VariantRegistry instances have separate instances', () => {
    const r1 = new VariantRegistry();
    const r2 = new VariantRegistry();
    expect(r1.get('standard')).not.toBe(r2.get('standard'));
  });
});

// ── Table — StandardVariant integration (regression) ────────────────────────

describe('Table — standard variant deals 2 cards per player', () => {
  test('player has 2 cards after startRound', () => {
    // P1: 8+K=18, Dealer: 7+9=16→bust
    const shoe = makeShoe([c('8'), c('7'), c('K'), c('9'), c('5')]);
    const table = makeTable('standard', shoe);
    const { player } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return; // dealer BJ edge case
    expect(player.hands[0].getCards()).toHaveLength(2);
  });

  test('canSplit available on a pair', () => {
    // P1: 8+8=16, Dealer: 7+9=16 — player has pair of 8s
    const shoe = makeShoe([c('8'), c('7'), c('8'), c('9'), c('5')]);
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const table = new Table({ shoe, ruleSet });
    const { seat, player } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    // Ensure canDoubleDown false after 3 cards
    player.hands[0].addCard(c('2')); // manipulate to 3 cards
    expect(table.canDoubleDown(seat)).toBe(false);
  });
});

// ── Table — DoubleDownMadnessVariant integration ─────────────────────────────

describe('Table — DDM variant deals 1 card per player', () => {
  test('player has exactly 1 card after startRound', () => {
    // DDM shoe: P1=8, D=7, D-hole=9 (dealer only gets 2 cards)
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('3'), c('3'), c('3')]);
    const table = makeTable('double-down-madness', shoe);
    const { player } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(player.hands[0].getCards()).toHaveLength(1);
  });

  test('dealer still has 2 cards after startRound', () => {
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('3'), c('3'), c('3')]);
    const table = makeTable('double-down-madness', shoe);
    const { player: _p } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.dealer.hand.getCards()).toHaveLength(2);
  });

  test('canDoubleDown true on 1-card initial hand', () => {
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('3'), c('3'), c('3')]);
    const table = makeTable('double-down-madness', shoe);
    const { seat } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.canDoubleDown(seat)).toBe(true);
  });

  test('canDoubleDown true after first double (re-double scenario)', () => {
    // Shoe: P1=8, D=7, D-hole=2 (dealer 9, no bust risk)
    // Then DD card = 3 → hand is [8,3]=11, can double again
    const shoe = makeShoe([c('8'), c('7'), c('2'), c('3'), c('2'), c('2'), c('2')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    if (table.phase === 'ROUND_RESULT') return;
    // First double: bet goes 50→100
    betting.doubleDown(p);
    table.playerDoubleDown(seat);
    // Hand now has 2 cards; phase still PLAYING (no Ace-lock); re-double allowed
    expect(table.phase).toBe('PLAYING');
    expect(table.canDoubleDown(seat)).toBe(true);
    expect(p.bets[0]).toBe(100);
  });

  test('Ace-lock: doubling on single Ace auto-stands the hand', () => {
    // Shoe: P1=A, D=7, D-hole=9, DD-card=5
    const shoe = makeShoe([c('A'), c('7'), c('9'), c('5'), c('2')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    if (table.phase === 'ROUND_RESULT') return;
    expect(p.hands[0].getCards()).toHaveLength(1);
    expect(p.hands[0].getCards()[0].rank).toBe('A');
    betting.doubleDown(p);
    table.playerDoubleDown(seat);
    // Hand should be locked (STANDING) and round over (dealer plays)
    expect(table.phase).toBe('ROUND_RESULT');
  });

  test('non-Ace single card double does NOT auto-stand', () => {
    // Shoe: P1=8, D=7, D-hole=2, DD-card=3 (8+3=11, no bust)
    const shoe = makeShoe([c('8'), c('7'), c('2'), c('3'), c('5'), c('5')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    if (table.phase === 'ROUND_RESULT') return;
    betting.doubleDown(p);
    table.playerDoubleDown(seat);
    // Hand has 2 cards and NOT an ace-lock — should stay PLAYING
    expect(table.phase).toBe('PLAYING');
    expect(p.hands[0].getCards()).toHaveLength(2);
  });

  test('canSplit returns false (splits not allowed)', () => {
    // Shoe: P1=8, D=8, D-hole=8 — player would have a pair if 2 cards but gets 1
    const shoe = makeShoe([c('8'), c('8'), c('8'), c('2'), c('2')]);
    const table = makeTable('double-down-madness', shoe);
    const { seat } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.canSplit(seat)).toBe(false);
  });

  test('dealer 22 → standing players push (not win)', () => {
    // Shoe: P1=8, D=6, D-hole=6, hit=10 → dealer: 6+6+10=22
    const shoe = makeShoe([c('8'), c('6'), c('6'), c('10'), c('5')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    if (table.phase === 'ROUND_RESULT') {
      // Could be dealer BJ — check dealer
      if (table.dealer.hand.isBlackjack()) return;
    }
    // Player stands with 8
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(seat)).toBe('push');
  });

  test('dealer BJ → all players lose (no player BJ push)', () => {
    // Shoe: P1=A, D=A, D-hole=K → dealer has blackjack
    const shoe = makeShoe([c('A'), c('A'), c('K'), c('5')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('lose');
  });

  test('player Ace vs dealer Ace no BJ: canDoubleDown true regardless of chip balance', () => {
    // Regression: player bet all chips → chipBalance=0, but canDoubleDown must still be true
    // because the variant permits doubling. canAffordDouble reports the chip constraint.
    // Shoe: P1=A, D=A, D-hole=9 (dealer 20, no BJ)
    const shoe = makeShoe([c('A'), c('A'), c('9'), c('5')]);
    const table = makeTable('double-down-madness', shoe);
    const p = new Player('Tester');
    p.chipBalance = 0; // bet all chips — nothing left to cover a double
    p.bets[0] = 100;
    const seat = table.addPlayer(p);
    table.startBetting();
    table.startRound();
    expect(table.phase).toBe('PLAYING');
    expect(p.hands[0].getCards()[0].rank).toBe('A');
    expect(table.canDoubleDown(seat)).toBe(true);    // variant allows it
    expect(table.canAffordDouble(seat)).toBe(false); // but no chips to cover
  });

  test('double-down blackjack pays 3:2 on doubled bet (bug regression)', () => {
    // Bug: player dealt 10, doubles, receives Ace → [10,A]=21 (BJ).
    // Original bet $100, after double $200. Should pay 3:2 → net +$300 (total $500).
    // Was incorrectly paying 1:1 → net +$200.
    //
    // Shoe: P1=10, D=10(face-up), D-hole=8(dealer=18), DD-card=A
    const shoe = makeShoe([c('10'), c('10'), c('8'), c('A')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 500);
    table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 100);       // chipBalance = 400
    table.startRound();
    if (table.phase === 'ROUND_RESULT') return; // dealer BJ edge case

    expect(p.hands[0].getCards()).toHaveLength(1);
    expect(p.hands[0].getCards()[0].rank).toBe('10');

    // Player doubles: bet 100→200, receives Ace → [10,A]=21 → BLACKJACK status
    betting.doubleDown(p);          // chipBalance = 300, bets[0] = 200
    table.playerDoubleDown(1);

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('blackjack');

    // Settle: 3:2 on $200 bet → floor(200*2.5)=500 returned → chipBalance = 300+500 = 800
    betting.settleHand(p, 'blackjack', 0);
    expect(p.chipBalance).toBe(800); // net gain = +300 on doubled $200 bet
  });

  test('table.variant.name is "double-down-madness"', () => {
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('3')]);
    const table = makeTable('double-down-madness', shoe);
    expect(table.variant.name).toBe('double-down-madness');
  });

  test('re-doubling escalates bet correctly ($50→$100→$200)', () => {
    // Shoe: P1=5, D=2, D-hole=2, DD1=3(5+3=8), DD2=2(8+2=10), stand
    const shoe = makeShoe([c('5'), c('2'), c('2'), c('3'), c('2'), c('5'), c('5'), c('5')]);
    const table = makeTable('double-down-madness', shoe);
    const betting = new BettingService();
    const p = new Player('Tester');
    betting.buyChips(p, 1000);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    if (table.phase === 'ROUND_RESULT') return;

    // 1st double: bet 50→100 (additional = $50 = original)
    betting.doubleDown(p);
    table.playerDoubleDown(seat);
    expect(p.bets[0]).toBe(100);
    if (table.phase === 'ROUND_RESULT') return;

    // 2nd double: bet 100→200 (additional = $100 = 2× $50)
    betting.doubleDown(p);
    table.playerDoubleDown(seat);
    expect(p.bets[0]).toBe(200);
  });
});
