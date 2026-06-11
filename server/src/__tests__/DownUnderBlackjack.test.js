const { Card, CardColorTier } = require('../domain/Card');
const { Hand } = require('../domain/Hand');
const { PlayerStatus, Player } = require('../domain/Player');
const { DownUnderVariant } = require('../domain/DownUnderVariant');
const { DownUnderStrategyAdvisor } = require('../domain/DownUnderStrategyAdvisor');
const { VariantRegistry, registry } = require('../domain/VariantRegistry');
const { Table } = require('../domain/Table');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { BettingService } = require('../domain/BettingService');

function c(rank, suit = '♠') { return new Card(suit, rank); }

function makeHand(...ranks) {
  const h = new Hand();
  ranks.forEach(r => h.addCard(c(r)));
  return h;
}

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

function makeTable(shoe) {
  const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
  return new Table({ shoe, ruleSet, variant: new DownUnderVariant() });
}

function startWithBet(table, chipBalance = 500, betAmount = 50) {
  const betting = new BettingService();
  const p = new Player('Test');
  betting.buyChips(p, chipBalance);
  const seat = table.addPlayer(p);
  table.startBetting();
  betting.placeBet(p, betAmount);
  table.startRound();
  return { seat, player: p, betting };
}

// ── CardColorTier ────────────────────────────────────────────────────────────

describe('CardColorTier', () => {
  test.each([['2','blue'],['3','blue'],['4','blue'],['5','blue']])(
    'rank %s → blue', (rank, expected) => {
      expect(CardColorTier.fromRank(rank)).toBe(expected);
    }
  );

  test.each([['6','red'],['7','red'],['8','red'],['9','red']])(
    'rank %s → red', (rank, expected) => {
      expect(CardColorTier.fromRank(rank)).toBe(expected);
    }
  );

  test.each([['10','gold'],['J','gold'],['Q','gold'],['K','gold'],['A','gold']])(
    'rank %s → gold', (rank, expected) => {
      expect(CardColorTier.fromRank(rank)).toBe(expected);
    }
  );

  test('unknown rank returns null', () => {
    expect(CardColorTier.fromRank('X')).toBeNull();
  });
});

describe('Card.getColorTier()', () => {
  test('2 of hearts → blue', () => { expect(c('2', 'hearts').getColorTier()).toBe('blue'); });
  test('9 of spades → red',  () => { expect(c('9', 'spades').getColorTier()).toBe('red'); });
  test('K of clubs → gold',  () => { expect(c('K', 'clubs').getColorTier()).toBe('gold'); });
  test('A → gold',           () => { expect(c('A').getColorTier()).toBe('gold'); });
});

// ── DownUnderVariant ─────────────────────────────────────────────────────────

describe('DownUnderVariant — identity', () => {
  const v = new DownUnderVariant();

  test('name is "down-under"', () => { expect(v.name).toBe('down-under'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });
});

describe('DownUnderVariant.shouldPeek()', () => {
  const v = new DownUnderVariant();

  test.each([['10'],['J'],['Q'],['K']])('peeks on %s upcard', rank => {
    expect(v.shouldPeek(c(rank))).toBe(true);
  });

  test('peeks on Ace upcard', () => { expect(v.shouldPeek(c('A'))).toBe(true); });

  test.each([['2'],['5'],['6'],['9']])('does NOT peek on %s upcard', rank => {
    expect(v.shouldPeek(c(rank))).toBe(false);
  });
});

describe('DownUnderVariant.getHoleCardTier()', () => {
  const v = new DownUnderVariant();

  test.each([['2','small'],['3','small'],['4','small'],['5','small']])(
    'blue card %s → "small"', (rank, tier) => {
      expect(v.getHoleCardTier(c(rank))).toBe(tier);
    }
  );

  test.each([['6','medium'],['7','medium'],['8','medium'],['9','medium']])(
    'red card %s → "medium"', (rank, tier) => {
      expect(v.getHoleCardTier(c(rank))).toBe(tier);
    }
  );

  test.each([['10','high'],['J','high'],['Q','high'],['K','high'],['A','high']])(
    'gold card %s → "high"', (rank, tier) => {
      expect(v.getHoleCardTier(c(rank))).toBe(tier);
    }
  );
});

describe('DownUnderVariant.autoStandAfterSplitCard()', () => {
  const v = new DownUnderVariant();

  test('true for 2-card hand where first card is Ace', () => {
    const h = new Hand();
    h.addCard(c('A'));
    h.addCard(c('5'));
    expect(v.autoStandAfterSplitCard(h)).toBe(true);
  });

  test('false for 2-card hand where first card is not Ace', () => {
    expect(v.autoStandAfterSplitCard(makeHand('8', '8'))).toBe(false);
  });

  test('false for 1-card hand (pre-second-card split state)', () => {
    expect(v.autoStandAfterSplitCard(makeHand('A'))).toBe(false);
  });

  test('false for 3-card hand', () => {
    expect(v.autoStandAfterSplitCard(makeHand('A', '5', '3'))).toBe(false);
  });
});

describe('DownUnderVariant.computeOutcome() — Barona push-22', () => {
  const v = new DownUnderVariant();
  const base = { playerScore: 18, dealerScore: 17, dealerBJ: false, dealerBust: false };

  test('player bust → lose (even if dealer busts)', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BUST })).toBe('lose');
  });

  test('dealer BJ + player standing → lose', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, dealerBJ: true })).toBe('lose');
  });

  test('dealer BJ + player BJ → push', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK, dealerBJ: true })).toBe('push');
  });

  test('dealer busts to exactly 22 + player standing → push (Barona push-22)', () => {
    expect(v.computeOutcome({
      ...base, handStatus: PlayerStatus.STANDING, dealerBust: true, dealerScore: 22,
    })).toBe('push');
  });

  test('dealer busts to exactly 22 + player BJ → blackjack (BJ wins vs 22)', () => {
    expect(v.computeOutcome({
      ...base, handStatus: PlayerStatus.BLACKJACK, dealerBust: true, dealerScore: 22,
    })).toBe('blackjack');
  });

  test('dealer busts to exactly 22 + player bust → lose', () => {
    expect(v.computeOutcome({
      ...base, handStatus: PlayerStatus.BUST, dealerBust: true, dealerScore: 22,
    })).toBe('lose');
  });

  test('dealer busts to 23 (not 22) + player standing → win', () => {
    expect(v.computeOutcome({
      ...base, handStatus: PlayerStatus.STANDING, dealerBust: true, dealerScore: 23,
    })).toBe('win');
  });

  test('dealer busts to 23 + player BJ → blackjack', () => {
    expect(v.computeOutcome({
      ...base, handStatus: PlayerStatus.BLACKJACK, dealerBust: true, dealerScore: 23,
    })).toBe('blackjack');
  });

  test('player BJ, no dealer BJ, no bust → blackjack', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK })).toBe('blackjack');
  });

  test('player score higher → win', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 20, dealerScore: 18 })).toBe('win');
  });

  test('player score lower → lose', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 15, dealerScore: 18 })).toBe('lose');
  });

  test('equal scores → push', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 18 })).toBe('push');
  });
});

describe('DownUnderVariant.getAdvisor()', () => {
  const v = new DownUnderVariant();

  test('returns DownUnderStrategyAdvisor for "small"', () => {
    const adv = v.getAdvisor('small');
    expect(adv).toBeInstanceOf(DownUnderStrategyAdvisor);
    expect(adv.tier).toBe('small');
  });

  test('returns DownUnderStrategyAdvisor for "medium"', () => {
    expect(v.getAdvisor('medium').tier).toBe('medium');
  });

  test('returns DownUnderStrategyAdvisor for "high"', () => {
    expect(v.getAdvisor('high').tier).toBe('high');
  });

  test('returns null for unknown tier', () => {
    expect(v.getAdvisor('unknown')).toBeNull();
  });

  test('returns null for null tier', () => {
    expect(v.getAdvisor(null)).toBeNull();
  });
});

// ── DownUnderStrategyAdvisor ─────────────────────────────────────────────────

describe('DownUnderStrategyAdvisor — construction', () => {
  test('creates successfully for "small"', () => {
    expect(() => new DownUnderStrategyAdvisor('small')).not.toThrow();
  });

  test('creates successfully for "medium"', () => {
    expect(() => new DownUnderStrategyAdvisor('medium')).not.toThrow();
  });

  test('creates successfully for "high"', () => {
    expect(() => new DownUnderStrategyAdvisor('high')).not.toThrow();
  });

  test('throws on unknown tier', () => {
    expect(() => new DownUnderStrategyAdvisor('low')).toThrow(/unknown tier/);
  });

  test('tier getter returns the constructed tier', () => {
    expect(new DownUnderStrategyAdvisor('medium').tier).toBe('medium');
  });
});

describe('DownUnderStrategyAdvisor.getRecommendation() — real strategy tables', () => {
  function softHand(r1, r2) { const h = new Hand(); h.addCard(c(r1)); h.addCard(c(r2)); return h; }

  // ── Small tier ──────────────────────────────────────────────────────────────
  describe('small tier', () => {
    const adv = new DownUnderStrategyAdvisor('small');

    test('hard 12 vs dealer 7 → hit',   () => expect(adv.getRecommendation(makeHand('7','5'), c('7'))).toBe('hit'));
    test('hard 16 vs dealer A → stand', () => expect(adv.getRecommendation(makeHand('10','6'), c('A'))).toBe('stand'));
    test('hard 9 vs dealer T → double', () => expect(adv.getRecommendation(makeHand('5','4'), c('10'))).toBe('double'));
    test('hard 14 vs dealer 2 → stand', () => expect(adv.getRecommendation(makeHand('9','5'), c('2'))).toBe('stand'));
    test('hard 14 vs dealer 3 → hit',   () => expect(adv.getRecommendation(makeHand('9','5'), c('3'))).toBe('hit'));
    test('soft 17 (A+6) vs dealer 2 → hit',  () => expect(adv.getRecommendation(softHand('A','6'), c('2'))).toBe('hit'));
    test('soft 18 (A+7) vs dealer T → double', () => expect(adv.getRecommendation(softHand('A','7'), c('10'))).toBe('double'));
    test('soft 19 (A+8) vs dealer T → double', () => expect(adv.getRecommendation(softHand('A','8'), c('10'))).toBe('double'));
    test('pair of 8s vs dealer 5 → split', () => expect(adv.getRecommendation(makeHand('8','8'), c('5'))).toBe('split'));
    test('pair of 8s vs dealer 7 → stand', () => expect(adv.getRecommendation(makeHand('8','8'), c('7'))).toBe('stand'));
    test('pair of As vs dealer K → split', () => expect(adv.getRecommendation(makeHand('A','A'), c('K'))).toBe('split'));
    test('pair of 9s vs dealer 5 → stand', () => expect(adv.getRecommendation(makeHand('9','9'), c('5'))).toBe('stand'));
    test('pair of 2s vs dealer 3 → split', () => expect(adv.getRecommendation(makeHand('2','2'), c('3'))).toBe('split'));
    test('pair of 2s vs dealer 4 → hit',   () => expect(adv.getRecommendation(makeHand('2','2'), c('4'))).toBe('hit'));
  });

  // ── Medium tier ─────────────────────────────────────────────────────────────
  describe('medium tier', () => {
    const adv = new DownUnderStrategyAdvisor('medium');

    test('hard 12 vs dealer 7 → stand', () => expect(adv.getRecommendation(makeHand('7','5'), c('7'))).toBe('stand'));
    test('hard 12 vs dealer 2 → hit',   () => expect(adv.getRecommendation(makeHand('7','5'), c('2'))).toBe('hit'));
    test('hard 16 vs dealer A → hit',   () => expect(adv.getRecommendation(makeHand('10','6'), c('A'))).toBe('hit'));
    test('hard 17 vs dealer A → hit',   () => expect(adv.getRecommendation(makeHand('10','7'), c('A'))).toBe('hit'));
    test('hard 17 vs dealer T → stand', () => expect(adv.getRecommendation(makeHand('10','7'), c('10'))).toBe('stand'));
    test('soft 17 (A+6) vs dealer 2 → hit',  () => expect(adv.getRecommendation(softHand('A','6'), c('2'))).toBe('hit'));
    test('soft 17 (A+6) vs dealer 6 → double', () => expect(adv.getRecommendation(softHand('A','6'), c('6'))).toBe('double'));
    test('soft 18 (A+7) vs dealer 5 → stand', () => expect(adv.getRecommendation(softHand('A','7'), c('5'))).toBe('stand'));
    test('soft 20 (A+9) vs dealer 7 → double', () => expect(adv.getRecommendation(softHand('A','9'), c('7'))).toBe('double'));
    test('pair of 8s vs dealer 5 → split',  () => expect(adv.getRecommendation(makeHand('8','8'), c('5'))).toBe('split'));
    test('pair of 8s vs dealer 3 → stand',  () => expect(adv.getRecommendation(makeHand('8','8'), c('3'))).toBe('stand'));
    test('pair of As vs dealer K → split',  () => expect(adv.getRecommendation(makeHand('A','A'), c('K'))).toBe('split'));
    test('pair of As vs dealer A → hit',    () => expect(adv.getRecommendation(makeHand('A','A'), c('A'))).toBe('hit'));
    test('pair of 9s vs dealer 2 → stand',  () => expect(adv.getRecommendation(makeHand('9','9'), c('2'))).toBe('stand'));
    test('pair of 9s vs dealer 5 → split',  () => expect(adv.getRecommendation(makeHand('9','9'), c('5'))).toBe('split'));
  });

  // ── High tier ───────────────────────────────────────────────────────────────
  describe('high tier', () => {
    const adv = new DownUnderStrategyAdvisor('high');

    test('hard 12 vs dealer 7 → hit',   () => expect(adv.getRecommendation(makeHand('7','5'), c('7'))).toBe('hit'));
    test('hard 12 vs dealer 3 → stand', () => expect(adv.getRecommendation(makeHand('7','5'), c('3'))).toBe('stand'));
    test('hard 16 vs dealer A → hit',   () => expect(adv.getRecommendation(makeHand('10','6'), c('A'))).toBe('hit'));
    test('hard 17 vs dealer 2 → stand', () => expect(adv.getRecommendation(makeHand('10','7'), c('2'))).toBe('stand'));
    test('hard 17 vs dealer 8 → hit',   () => expect(adv.getRecommendation(makeHand('10','7'), c('8'))).toBe('hit'));
    test('hard 17 vs dealer A → stand', () => expect(adv.getRecommendation(makeHand('10','7'), c('A'))).toBe('stand'));
    test('hard 19 vs dealer T → hit',   () => expect(adv.getRecommendation(makeHand('10','9'), c('10'))).toBe('hit'));
    test('hard 19 vs dealer A → stand', () => expect(adv.getRecommendation(makeHand('10','9'), c('A'))).toBe('stand'));
    test('soft 17 (A+6) vs dealer 2 → hit',   () => expect(adv.getRecommendation(softHand('A','6'), c('2'))).toBe('hit'));
    test('soft 17 (A+6) vs dealer 3 → double', () => expect(adv.getRecommendation(softHand('A','6'), c('3'))).toBe('double'));
    test('soft 18 (A+7) vs dealer 3 → double', () => expect(adv.getRecommendation(softHand('A','7'), c('3'))).toBe('double'));
    test('soft 19 (A+8) vs dealer T → hit',   () => expect(adv.getRecommendation(softHand('A','8'), c('10'))).toBe('hit'));
    test('pair of 8s vs dealer 5 → split',    () => expect(adv.getRecommendation(makeHand('8','8'), c('5'))).toBe('split'));
    test('pair of 8s vs dealer 9 → hit',      () => expect(adv.getRecommendation(makeHand('8','8'), c('9'))).toBe('hit'));
    test('pair of As vs dealer K → hit',      () => expect(adv.getRecommendation(makeHand('A','A'), c('K'))).toBe('hit'));
    test('pair of As vs dealer A → split',    () => expect(adv.getRecommendation(makeHand('A','A'), c('A'))).toBe('split'));
    test('pair of As vs dealer 5 → split',    () => expect(adv.getRecommendation(makeHand('A','A'), c('5'))).toBe('split'));
  });
});

// ── VariantRegistry ──────────────────────────────────────────────────────────

describe('VariantRegistry — down-under', () => {
  test('registry.get("down-under") returns a DownUnderVariant', () => {
    expect(registry.get('down-under')).toBeInstanceOf(DownUnderVariant);
  });

  test('registry.list() includes "down-under"', () => {
    const names = registry.list().map(v => v.name);
    expect(names).toContain('down-under');
  });
});

// ── Table integration — hole card tier reveal ────────────────────────────────

describe('Table.holeCardTier — hole card tier reveal', () => {
  test('null before round starts', () => {
    const shoe = makeShoe([c('8'), c('7'), c('K'), c('9')]);
    const table = makeTable(shoe);
    expect(table.holeCardTier).toBeNull();
  });

  test('"small" even when dealer upcard is non-peeking rank (tier always revealed)', () => {
    // D=7 (no peek for BJ), hole=4 (blue → small). Down Under always reveals tier.
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('4')]);
    const table = makeTable(shoe);
    startWithBet(table);
    expect(table.holeCardTier).toBe('small');
  });

  test('"small" when dealer upcard is 10-value, hole card is blue (2–5)', () => {
    // P=8+9=17, D=K (peek), hole=3 (blue → small)
    const shoe = makeShoe([c('8'), c('K'), c('9'), c('3')]);
    const table = makeTable(shoe);
    startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return; // dealer BJ
    expect(table.holeCardTier).toBe('small');
  });

  test('"medium" when dealer upcard is Ace, hole card is red (6–9)', () => {
    // P=8+9=17, D=A (peek), hole=7 (red → medium), no dealer BJ
    const shoe = makeShoe([c('8'), c('A'), c('9'), c('7')]);
    const table = makeTable(shoe);
    startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return; // dealer BJ if hole=10
    expect(table.holeCardTier).toBe('medium');
  });

  test('"high" when dealer upcard is 10-value, hole card is gold (J)', () => {
    // P=8+9=17, D=Q (peek), hole=J → Q+J=20 (not BJ), J is gold → high
    const shoe = makeShoe([c('8'), c('Q'), c('9'), c('J')]);
    const table = makeTable(shoe);
    startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.holeCardTier).toBe('high');
  });

  test('"high" when dealer has blackjack (tier set before peek short-circuits)', () => {
    // P=8+9=17, D=A (peek), hole=K (gold → high) → dealer BJ; tier still revealed.
    const shoe = makeShoe([c('8'), c('A'), c('9'), c('K')]);
    const table = makeTable(shoe);
    startWithBet(table);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.holeCardTier).toBe('high');
  });

  test('holeCardTier resets to null on newRound() and is set fresh each round', () => {
    const shoe = makeShoe([
      // Round 1: P=8+9=17, D=K(peek), hole=3(blue → small) → player stands, dealer plays
      c('8'), c('K'), c('9'), c('3'), c('5'),
      // Round 2: P=2+3=5, D=7(no peek), hole=4(blue → small) → tier still set
      c('2'), c('7'), c('3'), c('4'),
    ]);
    const table = makeTable(shoe);
    const { seat, player, betting } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.holeCardTier).toBe('small');
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    table.newRound();
    expect(table.holeCardTier).toBeNull(); // cleared on newRound()
    // Re-add player and start betting for round 2
    table.startBetting();
    betting.placeBet(player, 50);
    table.startRound();
    expect(table.holeCardTier).toBe('small'); // hole=4, blue → small
  });
});

// ── Table integration — push-22 (Barona rule) ────────────────────────────────

describe('Table — Down Under push-22 rule', () => {
  test('dealer busts to 22 → standing player pushes', () => {
    // P=8+9=17 (stands), D=6+6(peek=no, rank=6)+10=22(bust)
    // D=6 is red → would reveal medium, but we're testing push-22 rule.
    const shoe = makeShoe([c('8'), c('6'), c('9'), c('6'), c('10')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(seat)).toBe('push');
  });

  test('dealer busts to 23 → standing player wins', () => {
    // P=8+9=17 (stands), D=7+7+9=23(bust)
    const shoe = makeShoe([c('8'), c('7'), c('9'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    table.playerStand(seat);
    expect(table.getOutcome(seat)).toBe('win');
  });

  test('player BJ vs dealer 22 → blackjack (player wins, not push)', () => {
    // P=A+K=BJ, D=6+6(no peek since upcard=6)+10=22
    const shoe = makeShoe([c('A'), c('6'), c('K'), c('6'), c('10')]);
    const table = makeTable(shoe);
    startWithBet(table);
    // Dealer BJ check: dealer upcard=6 → no peek; round proceeds to PLAYING
    // Player has BJ → auto-stands, dealer plays: 6+6+10=22 bust
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('blackjack');
  });

  test('dealer BJ → player BJ pushes', () => {
    // P=A+K=BJ, D=A+K=BJ (peek → BJ → immediate result)
    const shoe = makeShoe([c('A'), c('A'), c('K'), c('K')]);
    const table = makeTable(shoe);
    startWithBet(table);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('push');
  });

  test('dealer BJ → standing player loses', () => {
    // P=8+9=17, D=A+K=BJ
    const shoe = makeShoe([c('8'), c('A'), c('9'), c('K')]);
    const table = makeTable(shoe);
    startWithBet(table);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcome(1)).toBe('lose');
  });
});

// ── Table integration — split aces (one card each, no re-split) ───────────────

describe('Table — Down Under split aces', () => {
  test('splitting aces: each hand receives exactly one additional card and auto-stands', () => {
    // P=A+A (pair), D=7+9=16→needs to hit
    // After split: hand0=A+3, hand1=A+5; both auto-stand
    // Dealer: 7 upcard + 9 hole (16) → hits → gets K → 26 bust
    const shoe = makeShoe([
      c('A'), c('7'),   // player A, dealer upcard 7
      c('A'), c('9'),   // player A, dealer hole 9
      c('3'),           // split hand 0 second card
      c('5'),           // split hand 1 second card
      c('K'),           // dealer hit → bust
    ]);
    const table = makeTable(shoe);
    const { seat, player } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;

    table.playerSplit(seat);
    // Both ace hands should auto-stand → round should proceed to ROUND_RESULT
    expect(table.phase).toBe('ROUND_RESULT');
    expect(player.hands).toHaveLength(2);
    expect(player.hands[0].getCards()).toHaveLength(2);
    expect(player.hands[1].getCards()).toHaveLength(2);
    expect(player.handStatuses[0]).toBe(PlayerStatus.STANDING);
    expect(player.handStatuses[1]).toBe(PlayerStatus.STANDING);
  });

  test('split aces: cannot split again (hand auto-stands, never gets a turn)', () => {
    // After splitting aces, the hands auto-stand. canSplit should return false
    // because the round ends before the player can act on the split hands.
    const shoe = makeShoe([
      c('A'), c('7'),
      c('A'), c('9'),
      c('A'),  // first split hand's second card: A → auto-stand
      c('3'),  // second split hand's second card
      c('5'),  // dealer hit
    ]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;
    table.playerSplit(seat);
    // After split, both ace hands auto-stand → phase moves to ROUND_RESULT
    expect(table.phase).toBe('ROUND_RESULT');
  });

  test('splitting non-aces works normally (no auto-stand)', () => {
    // P=8+8, D=5+9=14→hits, hit=3=17 (stands)
    const shoe = makeShoe([
      c('8'), c('5'),   // player 8, dealer 5
      c('8'), c('9'),   // player 8, dealer hole 9
      c('3'),           // split hand 0 second card
      c('4'),           // split hand 1 second card (dealt when play advances)
      c('3'),           // dealer hit → 5+9+3=17 (stands)
    ]);
    const table = makeTable(shoe);
    const { seat, player } = startWithBet(table);
    if (table.phase === 'ROUND_RESULT') return;

    table.playerSplit(seat);
    // Hand 0 (8+3=11) should be PLAYING — NOT auto-stood
    expect(table.phase).toBe('PLAYING');
    expect(player.hands[0].getCards()).toHaveLength(2);
    expect(player.handStatuses[0]).toBe(PlayerStatus.PLAYING);
  });
});
