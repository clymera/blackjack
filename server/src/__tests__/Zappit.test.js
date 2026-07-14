const { Card } = require('../domain/Card');
const { Hand } = require('../domain/Hand');
const { Player, PlayerStatus } = require('../domain/Player');
const { ZappitVariant } = require('../domain/ZappitVariant');
const { ZappitStrategyAdvisor } = require('../domain/ZappitStrategyAdvisor');
const { registry } = require('../domain/VariantRegistry');
const { Table } = require('../domain/Table');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { BettingService } = require('../domain/BettingService');
const { IGameVariant } = require('../domain/IGameVariant');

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
  return new Table({ shoe, ruleSet, variant: new ZappitVariant() });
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

// ── ZappitVariant identity ───────────────────────────────────────────────────

describe('ZappitVariant — identity', () => {
  const v = new ZappitVariant();

  test('name is "zappit"', () => { expect(v.name).toBe('zappit'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });
  test('registered in registry', () => { expect(registry.get('zappit')).toBeInstanceOf(ZappitVariant); });
});

// ── IGameVariant defaults ────────────────────────────────────────────────────

describe('IGameVariant — zap defaults', () => {
  const base = new IGameVariant();

  test('requiresZapPhase() defaults to false', () => { expect(base.requiresZapPhase()).toBe(false); });
  test('canZap() defaults to false', () => { expect(base.canZap(makeHand('9', '7'))).toBe(false); });
});

// ── canZap eligibility ───────────────────────────────────────────────────────

describe('ZappitVariant.canZap()', () => {
  const v = new ZappitVariant();

  test.each([
    ['9', '6', true, 'hard 15'],
    ['9', '7', true, 'hard 16'],
    ['9', '8', true, 'hard 17'],
    ['K', '8', true, 'hard 18'],
    ['8', '8', true, 'pair 16'],
  ])('%s + %s → eligible (%s)', (r1, r2, expected) => {
    expect(v.canZap(makeHand(r1, r2))).toBe(expected);
  });

  test.each([
    ['9', '5', 'hard 14 — below range'],
    ['K', '9', 'hard 19 — above range'],
    ['K', 'A', 'blackjack — above range'],
  ])('%s + %s NOT eligible (%s)', (r1, r2) => {
    expect(v.canZap(makeHand(r1, r2))).toBe(false);
  });

  test('three-card 16 is NOT eligible — must be exactly two cards', () => {
    expect(v.canZap(makeHand('9', '4', '3'))).toBe(false);
  });

  test('soft 16 (A+5) is eligible — score-based, not hard/soft specific', () => {
    expect(v.canZap(makeHand('A', '5'))).toBe(true);
  });
});

// ── Double after split / split aces ──────────────────────────────────────────

describe('ZappitVariant — double and split rules', () => {
  const v = new ZappitVariant();

  test('double allowed on any two-card hand (including post-split)', () => {
    expect(v.canDoubleDown(makeHand('4', '5'))).toBe(true);
  });

  test('double not allowed on three-card hand', () => {
    expect(v.canDoubleDown(makeHand('4', '5', '2'))).toBe(false);
  });

  test('autoStandAfterSplitCard true for a split-ace hand with its second card', () => {
    expect(v.autoStandAfterSplitCard(makeHand('A', '7'))).toBe(true);
  });

  test('autoStandAfterSplitCard false for a non-ace split hand', () => {
    expect(v.autoStandAfterSplitCard(makeHand('8', '7'))).toBe(false);
  });

  test('modifyRuleSet keeps dealerHitsSoft17 true (default)', () => {
    const rules = new GameRuleSet();
    expect(v.modifyRuleSet(rules).dealerHitsSoft17).toBe(true);
  });
});

// ── computeOutcome ───────────────────────────────────────────────────────────

describe('ZappitVariant.computeOutcome()', () => {
  const v = new ZappitVariant();

  test('bust always loses, even if dealer also busts at 22', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 22, dealerBJ: false, dealerBust: true, zapHappened: false,
    })).toBe('lose');
  });

  test('natural blackjack pays 3:2 (dealer no blackjack)', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 18, dealerBJ: false, dealerBust: false, zapHappened: false,
    })).toBe('blackjack');
  });

  test('natural blackjack pushes against dealer blackjack', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 21, dealerBJ: true, dealerBust: false, zapHappened: false,
    })).toBe('push');
  });

  test('zapped blackjack always wins — beats a dealer blackjack', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 21, dealerBJ: true, dealerBust: false, zapHappened: true,
    })).toBe('win');
  });

  test('zapped blackjack always wins — unaffected by dealer bust to 22', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 22, dealerBJ: false, dealerBust: true, zapHappened: true,
    })).toBe('win');
  });

  test('dealer blackjack beats a standing (non-BJ) hand', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 20, dealerScore: 21, dealerBJ: true, dealerBust: false, zapHappened: false,
    })).toBe('lose');
  });

  test('dealer busts at exactly 22 — standing hand pushes', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 22, dealerBJ: false, dealerBust: true, zapHappened: false,
    })).toBe('push');
  });

  test('dealer busts at exactly 22 — zapped non-blackjack hand also pushes', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 22, dealerBJ: false, dealerBust: true, zapHappened: true,
    })).toBe('push');
  });

  test('dealer busts above 22 — standing hand wins normally', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 24, dealerBJ: false, dealerBust: true, zapHappened: false,
    })).toBe('win');
  });

  test('otherwise compare scores', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 19, dealerScore: 18, dealerBJ: false, dealerBust: false, zapHappened: false,
    })).toBe('win');
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 17, dealerScore: 18, dealerBJ: false, dealerBust: false, zapHappened: false,
    })).toBe('lose');
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 18, dealerBJ: false, dealerBust: false, zapHappened: false,
    })).toBe('push');
  });
});

// ── ZappitStrategyAdvisor — placeholder, always stand ────────────────────────

describe('ZappitStrategyAdvisor — placeholder (all stand)', () => {
  const adv = new ZappitStrategyAdvisor();

  test.each([
    ['5', '3', '7', 'hard 8'],
    ['9', '7', '6', 'hard 16'],
    ['K', '8', '2', 'hard 18'],
    ['A', '5', '6', 'soft 16'],
    ['8', '8', '7', 'pair 8s'],
    ['A', 'A', '5', 'pair aces'],
  ])('%s + %s vs dealer %s → stand (%s)', (r1, r2, dUp) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe('stand');
  });

  test('getActionLabel returns "Stand"', () => {
    expect(adv.getActionLabel(makeHand('9', '7'), c('6'))).toBe('Stand');
  });
});

// ── Table: zap decision phase ────────────────────────────────────────────────

describe('Table — zap decision phase', () => {
  test('ineligible hand is auto-decided with no player action required', () => {
    // Player: 10+9=19 (not eligible), dealer up 6, hole 9
    const shoe = makeShoe([c('10'), c('6'), c('9'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    expect(table.phase).toBe('PLAYING');
    expect(table.activeSeat).toBe(seat);
    expect(table.getZapDecisions()).toEqual({ [seat]: true });
    expect(table.didZap(seat)).toBe(false);
    expect(table.canZap(seat)).toBe(false);
  });

  test('eligible hand blocks hit/stand until a zap decision is made', () => {
    // Player: 9+7=16 (eligible), dealer up 6, hole 9
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    expect(table.canZap(seat)).toBe(true);
    expect(() => table.playerHit(seat)).toThrow('Must decide to zap or decline first');
    expect(() => table.playerStand(seat)).toThrow('Must decide to zap or decline first');
  });

  test('declining the zap keeps the original cards and proceeds to normal play', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat, player } = startWithBet(table);

    table.playerDeclineZap(seat);

    expect(table.didZap(seat)).toBe(false);
    expect(player.hands[0].getCards().map(c1 => c1.rank)).toEqual(['9', '7']);
    expect(table.phase).toBe('PLAYING');
    expect(table.canZap(seat)).toBe(false); // already decided
    expect(table.getZapDecisions()).toEqual({ [seat]: true });
  });

  test('zapping replaces both cards with two fresh cards from the shoe', () => {
    // Player original: 9+7=16. Zaps into K+2=12.
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9'), c('K'), c('2')]);
    const table = makeTable(shoe);
    const { seat, player } = startWithBet(table);

    table.playerZap(seat);

    expect(table.didZap(seat)).toBe(true);
    expect(player.hands[0].getCards().map(c1 => c1.rank)).toEqual(['K', '2']);
    const log = table.getZapLog(seat);
    expect(log.oldCards.map(c1 => c1.rank)).toEqual(['9', '7']);
  });

  test('cannot zap twice, and cannot zap after declining', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9'), c('K'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    table.playerZap(seat);
    expect(() => table.playerZap(seat)).toThrow();

    const shoe2 = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table2 = makeTable(shoe2);
    const { seat: seat2 } = startWithBet(table2);
    table2.playerDeclineZap(seat2);
    expect(() => table2.playerZap(seat2)).toThrow();
    expect(() => table2.playerDeclineZap(seat2)).toThrow();
  });

  test('cannot zap an ineligible hand even before any decision is recorded', () => {
    const shoe = makeShoe([c('10'), c('6'), c('9'), c('9')]);
    const table = makeTable(shoe);
    // Ineligible hand is auto-decided synchronously inside startRound(), so by
    // the time control returns, seat is no longer the pending zap decision.
    const { seat } = startWithBet(table);
    expect(() => table.playerZap(seat)).toThrow();
  });

  test('multiple seats: eligible seat decides first, ineligible seat is auto-skipped, turn order restored for play', () => {
    const p1 = new Player('P1');
    const p2 = new Player('P2');
    const betting = new BettingService();
    betting.buyChips(p1, 500);
    betting.buyChips(p2, 500);

    // Deal order: P1c1, P2c1, dealerUp, P1c2, P2c2, dealerHole
    // P1: 9+7=16 (eligible). P2: 10+10=20 (not eligible). Dealer: 6+9=15 (no peek).
    const shoe = makeShoe([c('9'), c('10'), c('6'), c('7'), c('10'), c('9')]);
    const table = makeTable(shoe);
    const seat1 = table.addPlayer(p1);
    const seat2 = table.addPlayer(p2);
    table.startBetting();
    betting.placeBet(p1, 50);
    betting.placeBet(p2, 50);
    table.startRound();

    expect(table.activeSeat).toBe(seat1);
    expect(table.canZap(seat1)).toBe(true);
    expect(table.canZap(seat2)).toBe(false);

    table.playerDeclineZap(seat1);

    // Both seats have now decided; normal play resumes from seat 1.
    expect(table.getZapDecisions()).toEqual({ [seat1]: true, [seat2]: true });
    expect(table.didZap(seat2)).toBe(false);
    expect(table.phase).toBe('PLAYING');
    expect(table.activeSeat).toBe(seat1);
    expect(table.canZap(seat1)).toBe(false);
  });
});

// ── Full round: zapped blackjack beats everything ────────────────────────────

describe('Full round — blackjack after zap is an immediate winner', () => {
  test('zapped blackjack wins even against a dealer natural blackjack', () => {
    // Player: 9+7=16 (eligible). Dealer up A, hole 10 → dealer natural blackjack.
    // Player zaps into K+A = blackjack.
    const shoe = makeShoe([c('9'), c('A'), c('7'), c('10'), c('K'), c('A')]);
    const table = makeTable(shoe);
    const { seat, player } = startWithBet(table);

    expect(table.canZap(seat)).toBe(true);
    table.playerZap(seat);

    expect(player.hands[0].isBlackjack()).toBe(true);
    expect(table.phase).toBe('ROUND_RESULT'); // dealer peek ended the round
    expect(table.getOutcomes(seat)).toEqual(['win']);
  });

  test('non-zapped (natural) blackjack still pushes against dealer blackjack', () => {
    // Player: K+A = natural blackjack dealt immediately (not zap-eligible, score 21).
    const shoe = makeShoe([c('K'), c('A'), c('A'), c('10')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcomes(seat)).toEqual(['push']);
  });

  test('zapped blackjack wins even when dealer draws to exactly 22', () => {
    // Player: 9+7=16 (eligible). Dealer up 6 (no peek trigger), hole 7 → dealer 13.
    // Player zaps into K+A = blackjack. Dealer then hits to 22 and busts.
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('7'), c('K'), c('A'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    table.playerZap(seat);

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(22);
    expect(table.getOutcomes(seat)).toEqual(['win']);
  });

  test('a zapped hand that is NOT a blackjack still pushes when dealer draws to 22', () => {
    // Player: 9+7=16 (eligible). Dealer up 6, hole 7 → dealer 13.
    // Player zaps into 10+8=18 (not blackjack), stands. Dealer hits to 22 and busts.
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('7'), c('10'), c('8'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);

    table.playerZap(seat);
    expect(table.phase).toBe('PLAYING'); // 18 is not blackjack — normal play continues
    table.playerStand(seat);

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(22);
    expect(table.getOutcomes(seat)).toEqual(['push']);
  });
});

// ── Full round: split aces one card each, no re-split ────────────────────────

describe('Full round — split aces receive one card each, no re-split', () => {
  test('splitting aces auto-stands each hand after its single card', () => {
    // Player: A+A (not zap-eligible — score 12). Dealer up 6, hole 9 (no peek).
    const shoe = makeShoe([c('A'), c('6'), c('A'), c('9'), c('5'), c('K'), c('8')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    // Not eligible to zap (soft 12) — auto-decided, straight into play.
    expect(table.phase).toBe('PLAYING');
    expect(table.canSplit(seat)).toBe(true);

    table.playerSplit(seat);

    // First split-ace hand: A + 5, auto-standing.
    expect(p.hands[0].getCards().map(c1 => c1.rank)).toEqual(['A', '5']);
    expect(p.handStatuses[0]).toBe('standing');
    // Second split-ace hand: A + K, auto-standing, no re-split offered.
    expect(p.hands[1].getCards().map(c1 => c1.rank)).toEqual(['A', 'K']);
    expect(p.handStatuses[1]).toBe('standing');
    expect(table.phase).toBe('ROUND_RESULT');
  });
});

// ── Full round: double after split allowed ───────────────────────────────────

describe('Full round — double after split allowed', () => {
  test('a split hand (non-ace) can be doubled', () => {
    // Player: 8+8 (not zap-eligible — score 16 IS eligible actually, use a
    // non-eligible pair instead to isolate the split/double behavior: 9+9=18
    // would be eligible, so use 4+4=8 instead, which is outside 15-18).
    const shoe = makeShoe([c('4'), c('6'), c('4'), c('9'), c('5'), c('3'), c('6')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    expect(table.phase).toBe('PLAYING'); // not zap-eligible (hard 8)
    table.playerSplit(seat);
    // First split hand: 4 + 5 = hard 9, two cards — double allowed.
    expect(table.canDoubleDown(seat)).toBe(true);
    table.playerDoubleDown(seat);
    expect(p.hands[0].getCards().map(c1 => c1.rank)).toEqual(['4', '5', '3']);
  });
});
