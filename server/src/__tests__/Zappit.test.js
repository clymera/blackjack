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

  test.each([
    ['A', '4', 'soft 15'],
    ['A', '5', 'soft 16'],
    ['A', '6', 'soft 17'],
    ['A', '7', 'soft 18'],
  ])('%s + %s NOT eligible — soft totals never qualify, only hard (%s)', (r1, r2) => {
    expect(v.canZap(makeHand(r1, r2))).toBe(false);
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

// ── ZappitStrategyAdvisor — hard totals (from zappit_strategy.txt) ──────────

describe('ZappitStrategyAdvisor — hard totals', () => {
  const adv = new ZappitStrategyAdvisor();

  test.each([
    ['4','5','6','double','hard 9 vs 6 (D)'],
    ['4','5','5','hit',   'hard 9 vs 5'],
    ['4','5','2','hit',   'hard 9 vs 2'],
    ['4','6','8','double','hard 10 vs 8 (D)'],
    ['4','6','9','hit',   'hard 10 vs 9'],
    ['5','6','9','double','hard 11 vs 9 (D)'],
    ['5','6','10','hit',  'hard 11 vs 10'],
    ['7','5','5','stand', 'hard 12 vs 5'],
    ['7','5','6','stand', 'hard 12 vs 6'],
    ['7','5','4','hit',   'hard 12 vs 4'],
    ['7','5','7','hit',   'hard 12 vs 7'],
    ['7','6','2','hit',   'hard 13 vs 2'],
    ['7','6','3','stand', 'hard 13 vs 3'],
    ['7','6','6','stand', 'hard 13 vs 6'],
    ['7','6','7','hit',   'hard 13 vs 7'],
    ['8','6','6','stand', 'hard 14 vs 6'],
    ['8','6','7','hit',   'hard 14 vs 7'],
    ['9','6','6','stand', 'hard 15 vs 6'],
    ['9','6','7','hit',   'hard 15 vs 7'],
    ['9','7','6','stand', 'hard 16 vs 6'],
    ['9','7','7','hit',   'hard 16 vs 7'],
    ['9','8','2','stand', 'hard 17 vs 2'],
    ['9','8','A','stand', 'hard 17 vs A'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });

  test('hard 21 (3 cards, no ace) vs A → stand', () => {
    expect(adv.getRecommendation(makeHand('9', '6', '6'), c('A'))).toBe('stand');
  });
});

describe('ZappitStrategyAdvisor — soft totals', () => {
  const adv = new ZappitStrategyAdvisor();

  test.each([
    ['A','2','6','hit',   'soft 13 vs 6'],
    ['A','3','6','hit',   'soft 14 vs 6'],
    ['A','4','6','hit',   'soft 15 vs 6'],
    ['A','5','6','double','soft 16 vs 6 (D)'],
    ['A','5','5','hit',   'soft 16 vs 5'],
    ['A','5','7','hit',   'soft 16 vs 7'],
    ['A','6','5','double','soft 17 vs 5 (D)'],
    ['A','6','6','double','soft 17 vs 6 (D)'],
    ['A','6','4','hit',   'soft 17 vs 4'],
    ['A','6','7','hit',   'soft 17 vs 7'],
    ['A','7','2','stand', 'soft 18 vs 2'],
    ['A','7','4','stand', 'soft 18 vs 4'],
    ['A','7','5','double','soft 18 vs 5 (DS)'],
    ['A','7','6','double','soft 18 vs 6 (DS)'],
    ['A','7','7','stand', 'soft 18 vs 7'],
    ['A','7','8','stand', 'soft 18 vs 8'],
    ['A','7','9','hit',   'soft 18 vs 9'],
    ['A','7','10','hit',  'soft 18 vs 10'],
    ['A','7','A','hit',   'soft 18 vs A'],
    ['A','8','2','stand', 'soft 19 vs 2'],
    ['A','8','A','stand', 'soft 19 vs A'],
    ['A','9','6','stand', 'soft 20 vs 6'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });

  test('DS degrades to stand (not hit) on a 3-card hand', () => {
    const h = makeHand('A', '2', '5'); // A+2+5 = soft 18, 3 cards
    expect(adv.getRecommendation(h, c('6'))).toBe('stand');
  });
});

describe('ZappitStrategyAdvisor — pairs', () => {
  const adv = new ZappitStrategyAdvisor();

  test.each([
    ['2','2','2','hit',   '2s vs 2'],
    ['2','2','5','split', '2s vs 5'],
    ['2','2','7','split', '2s vs 7'],
    ['2','2','8','hit',   '2s vs 8'],
    ['3','3','5','split', '3s vs 5'],
    ['4','4','5','hit',   '4s vs 5 — never split'],
    ['4','4','6','hit',   '4s vs 6 — never split'],
    ['5','5','8','double','5s vs 8 — never split, play as hard 10'],
    ['5','5','9','hit',   '5s vs 9'],
    ['6','6','2','hit',   '6s vs 2'],
    ['6','6','4','split', '6s vs 4'],
    ['6','6','6','split', '6s vs 6'],
    ['6','6','7','hit',   '6s vs 7'],
    ['7','7','2','stand', '7s vs 2'],
    ['7','7','3','split', '7s vs 3'],
    ['7','7','7','split', '7s vs 7'],
    ['7','7','8','hit',   '7s vs 8'],
    ['8','8','2','split', '8s vs 2'],
    ['8','8','8','split', '8s vs 8'],
    ['8','8','9','hit',   '8s vs 9 (no zap requested)'],
    ['9','9','2','stand', '9s vs 2'],
    ['9','9','4','split', '9s vs 4'],
    ['9','9','7','stand', '9s vs 7'],
    ['9','9','8','split', '9s vs 8'],
    ['9','9','9','split', '9s vs 9 (no zap requested)'],
    ['9','9','10','stand','9s vs 10'],
    ['9','9','A','stand', '9s vs A'],
    ['10','10','6','stand','10s vs 6 — never split'],
    ['A','A','7','split', 'Aces vs 7 — always split'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('ZappitStrategyAdvisor — double degrades to hit on 3+ card hands', () => {
  const adv = new ZappitStrategyAdvisor();

  test('hard 9 with 3 cards degrades double to hit', () => {
    const h = makeHand('4', '3', '2'); // hard 9, 3 cards
    expect(adv.getRecommendation(h, c('6'))).toBe('hit');
  });

  test('2-card hard 9 still recommends double', () => {
    expect(adv.getRecommendation(makeHand('4', '5'), c('6'))).toBe('double');
  });
});

describe('ZappitStrategyAdvisor — getActionLabel', () => {
  const adv = new ZappitStrategyAdvisor();

  test('returns string labels for all outcomes', () => {
    expect(adv.getActionLabel(makeHand('9', '8'), c('2'))).toBe('Stand');
    expect(adv.getActionLabel(makeHand('4', '5'), c('6'))).toBe('Double (or Hit)');
    expect(adv.getActionLabel(makeHand('A', '7'), c('5'))).toBe('Double (or Stand)');
    expect(adv.getActionLabel(makeHand('8', '8'), c('2'))).toBe('Split');
    expect(adv.getActionLabel(makeHand('9', '7'), c('7'))).toBe('Hit');
  });
});

// ── ZappitStrategyAdvisor — zap preference (canZap) ──────────────────────────

describe('ZappitStrategyAdvisor — zap preference when canZap=true', () => {
  const adv = new ZappitStrategyAdvisor();

  test.each([
    ['9','6','2', 'hard 15 vs 2'],
    ['9','6','A', 'hard 15 vs A'],
    ['9','7','6', 'hard 16 vs 6 (base would say stand)'],
    ['9','7','7', 'hard 16 vs 7 (base would say hit)'],
    ['9','8','A', 'hard 17 vs A'],
    ['9','8','2', 'hard 17 vs 2 (base would say stand)'],
    ['K','8','9', 'hard 18 vs 9'],
    ['K','8','10','hard 18 vs 10'],
    ['K','8','A', 'hard 18 vs A'],
    ['8','8','2', 'pair 8s vs 2'],
    ['8','8','8', 'pair 8s vs 8'],
    ['8','8','9', 'pair 8s vs 9 (base would say hit)'],
    ['9','9','9', 'pair 9s vs 9'],
    ['9','9','10','pair 9s vs 10'],
    ['9','9','A', 'pair 9s vs A'],
  ])('%s+%s vs dealer %s → zap (%s)', (r1, r2, dUp) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp), true)).toBe('zap');
  });

  test.each([
    ['K','8','2', 'hard 18 vs 2 — does not prefer zap even though eligible'],
    ['K','8','8', 'hard 18 vs 8 — does not prefer zap'],
    ['8','8','6', 'pair 8s vs 6 — prefers split over zap'],
    ['8','8','7', 'pair 8s vs 7 — prefers split over zap'],
    ['9','9','2', 'pair 9s vs 2 — prefers stand over zap'],
    ['9','9','7', 'pair 9s vs 7 — prefers stand over zap'],
  ])('%s+%s vs dealer %s NOT zap (%s)', (r1, r2, dUp) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp), true)).not.toBe('zap');
  });

  test('soft totals never prefer zapping, even if canZap=true is passed defensively', () => {
    // A+5 = soft 16. The variant no longer offers zap on soft hands at all, but
    // the advisor still defends against a stray canZap=true for one.
    expect(adv.getRecommendation(makeHand('A', '5'), c('6'), true)).toBe('double');
  });

  test('a 3-card hand is never offered zap, even at a zappable score', () => {
    const h = makeHand('9', '4', '3'); // hard 16, 3 cards
    expect(adv.getRecommendation(h, c('7'), true)).toBe('hit');
  });

  test('canZap=false never returns zap, even on a preferred cell', () => {
    expect(adv.getRecommendation(makeHand('9', '7'), c('6'), false)).toBe('stand');
    expect(adv.getRecommendation(makeHand('9', '6'), c('A'), false)).toBe('hit');
    expect(adv.getRecommendation(makeHand('8', '8'), c('2'), false)).toBe('split');
  });

  test('getActionLabel returns "Zap" when canZap=true and the chart prefers it', () => {
    expect(adv.getActionLabel(makeHand('9', '7'), c('6'), true)).toBe('Zap');
  });

  test('getActionLabel falls back to the normal label when canZap=false', () => {
    expect(adv.getActionLabel(makeHand('9', '7'), c('6'), false)).toBe('Stand');
  });

  test.each([
    ['K', '8', '2', 'Decline Zap, then Stand', 'hard 18 vs 2 (chart prefers standing)'],
    ['K', '8', '8', 'Decline Zap, then Stand', 'hard 18 vs 8 (chart prefers standing)'],
    ['8', '8', '6', 'Decline Zap, then Split', 'pair 8s vs 6 (chart prefers split over zap)'],
    ['8', '8', '7', 'Decline Zap, then Split', 'pair 8s vs 7 (chart prefers split over zap)'],
    ['9', '9', '2', 'Decline Zap, then Stand', 'pair 9s vs 2 (chart prefers stand over zap)'],
  ])('%s+%s vs dealer %s, canZap=true, not preferred → "%s" (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getActionLabel(makeHand(r1, r2), c(dUp), true)).toBe(expected);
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
    expect(log.cards.map(c1 => c1.rank)).toEqual(['9', '7']);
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

describe('Table.getZapLog', () => {
  test('returns null before any zap decision', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    expect(table.getZapLog(seat)).toBeNull();
  });

  test('logs action=zap with the original (pre-zap) hand cards', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9'), c('K'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    table.playerZap(seat);

    const log = table.getZapLog(seat);
    expect(log.action).toBe('zap');
    expect(log.cards.map(c1 => c1.rank)).toEqual(['9', '7']);
    expect(log.dealerUpCard.rank).toBe('6');
  });

  test('logs action=decline with the (unchanged) hand cards', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    table.playerDeclineZap(seat);

    const log = table.getZapLog(seat);
    expect(log.action).toBe('decline');
    expect(log.cards.map(c1 => c1.rank)).toEqual(['9', '7']);
    expect(log.dealerUpCard.rank).toBe('6');
  });

  test('remains null for an ineligible hand (auto-decided, no explicit decision logged)', () => {
    const shoe = makeShoe([c('10'), c('6'), c('9'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    expect(table.getZapLog(seat)).toBeNull();
  });

  test('zap log is cleared on newRound', () => {
    const shoe = makeShoe([c('9'), c('6'), c('7'), c('9')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table);
    table.playerDeclineZap(seat);
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    table.newRound();
    expect(table.getZapLog(seat)).toBeNull();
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
