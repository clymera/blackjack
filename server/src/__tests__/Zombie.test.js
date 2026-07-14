const { Card } = require('../domain/Card');
const { Hand } = require('../domain/Hand');
const { Player, PlayerStatus } = require('../domain/Player');
const { ZombieVariant } = require('../domain/ZombieVariant');
const { ZombieStrategyAdvisor } = require('../domain/ZombieStrategyAdvisor');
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
  return new Table({ shoe, ruleSet, variant: new ZombieVariant() });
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

// ── ZombieVariant identity ───────────────────────────────────────────────────

describe('ZombieVariant — identity', () => {
  const v = new ZombieVariant();

  test('name is "zombie"', () => { expect(v.name).toBe('zombie'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });
  test('registered in registry', () => { expect(registry.get('zombie')).toBeInstanceOf(ZombieVariant); });
});

// ── IGameVariant defaults ────────────────────────────────────────────────────

describe('IGameVariant — boxed-bust default', () => {
  const base = new IGameVariant();
  test('isBoxedBust() defaults to false', () => { expect(base.isBoxedBust(c('9'))).toBe(false); });
});

// ── isBoxedBust ──────────────────────────────────────────────────────────────

describe('ZombieVariant.isBoxedBust()', () => {
  const v = new ZombieVariant();

  test.each([
    ['7', true], ['8', true], ['9', true], ['10', true],
    ['J', true], ['Q', true], ['K', true], ['A', true],
  ])('dealer up %s → boxed-eligible (%s)', (rank, expected) => {
    expect(v.isBoxedBust(c(rank))).toBe(expected);
  });

  test.each([
    ['2', false], ['3', false], ['4', false], ['5', false], ['6', false],
  ])('dealer up %s → NOT boxed-eligible (%s)', (rank, expected) => {
    expect(v.isBoxedBust(c(rank))).toBe(expected);
  });

  test('null/undefined dealer up-card is never boxed-eligible', () => {
    expect(v.isBoxedBust(null)).toBe(false);
    expect(v.isBoxedBust(undefined)).toBe(false);
  });
});

// ── Double / split rules ─────────────────────────────────────────────────────

describe('ZombieVariant — double and split rules', () => {
  const v = new ZombieVariant();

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

describe('ZombieVariant.computeOutcome()', () => {
  const v = new ZombieVariant();

  test('boxed bust (dealer up 8) wins when dealer busts 23+', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 24, dealerBJ: false, dealerBust: true, dealerUpCard: c('8'),
    })).toBe('win');
  });

  test('boxed bust (dealer up 8) loses when dealer busts with exactly 22', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 22, dealerBJ: false, dealerBust: true, dealerUpCard: c('8'),
    })).toBe('lose');
  });

  test('boxed bust (dealer up 8) loses when dealer does not bust', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('8'),
    })).toBe('lose');
  });

  test('non-boxed bust (dealer up 5) always loses, even if dealer busts', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 24, dealerBJ: false, dealerBust: true, dealerUpCard: c('5'),
    })).toBe('lose');
  });

  test('non-boxed bust (dealer up 6) loses regardless of dealer outcome', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('6'),
    })).toBe('lose');
  });

  test('boxed bust with no dealerUpCard provided never wins (defensive)', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BUST, playerScore: 24, dealerScore: 24, dealerBJ: false, dealerBust: true, dealerUpCard: null,
    })).toBe('lose');
  });

  test('natural blackjack pays 3:2 (dealer no blackjack)', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('9'),
    })).toBe('blackjack');
  });

  test('blackjack pushes against dealer blackjack', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 21, dealerBJ: true, dealerBust: false, dealerUpCard: c('A'),
    })).toBe('push');
  });

  test('blackjack is exempt from push-22 — still wins when dealer busts at 22', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.BLACKJACK, playerScore: 21, dealerScore: 22, dealerBJ: false, dealerBust: true, dealerUpCard: c('9'),
    })).toBe('blackjack');
  });

  test('dealer blackjack beats a standing (non-BJ) hand', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 20, dealerScore: 21, dealerBJ: true, dealerBust: false, dealerUpCard: c('A'),
    })).toBe('lose');
  });

  test('dealer busts at exactly 22 — standing hand pushes', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 22, dealerBJ: false, dealerBust: true, dealerUpCard: c('9'),
    })).toBe('push');
  });

  test('dealer busts above 22 — standing hand wins normally', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 24, dealerBJ: false, dealerBust: true, dealerUpCard: c('9'),
    })).toBe('win');
  });

  test('otherwise compare scores', () => {
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 19, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('6'),
    })).toBe('win');
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 17, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('6'),
    })).toBe('lose');
    expect(v.computeOutcome({
      handStatus: PlayerStatus.STANDING, playerScore: 18, dealerScore: 18, dealerBJ: false, dealerBust: false, dealerUpCard: c('6'),
    })).toBe('push');
  });
});

// ── ZombieStrategyAdvisor — hard totals ──────────────────────────────────────

describe('ZombieStrategyAdvisor — hard totals', () => {
  const adv = new ZombieStrategyAdvisor();

  test.each([
    ['4','5','6','double','hard 9 vs 6 (D)'],
    ['4','5','2','hit',   'hard 9 vs 2'],
    ['4','6','6','double','hard 10 vs 6 (D)'],
    ['4','6','7','hit',   'hard 10 vs 7 — differs from standard BS'],
    ['5','6','7','double','hard 11 vs 7 (D) — differs from standard BS'],
    ['5','6','8','hit',   'hard 11 vs 8'],
    ['7','5','5','stand', 'hard 12 vs 5'],
    ['7','5','4','hit',   'hard 12 vs 4'],
    ['7','6','3','stand', 'hard 13 vs 3'],
    ['7','6','2','hit',   'hard 13 vs 2'],
    ['8','6','6','stand', 'hard 14 vs 6'],
    ['9','6','6','stand', 'hard 15 vs 6'],
    ['9','7','6','stand', 'hard 16 vs 6'],
    ['9','8','7','stand', 'hard 17 vs 7 — differs from standard BS'],
    ['9','8','8','hit',   'hard 17 vs 8 — differs from standard BS'],
    ['9','8','A','hit',   'hard 17 vs A'],
    ['K','8','A','stand', 'hard 18 vs A'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('ZombieStrategyAdvisor — soft totals', () => {
  const adv = new ZombieStrategyAdvisor();

  test.each([
    ['A','2','6','hit',   'soft 13 vs 6'],
    ['A','5','6','double','soft 16 vs 6 (D)'],
    ['A','5','7','hit',   'soft 16 vs 7'],
    ['A','6','5','double','soft 17 vs 5 (D)'],
    ['A','6','4','hit',   'soft 17 vs 4'],
    ['A','7','4','stand', 'soft 18 vs 4'],
    ['A','7','5','double','soft 18 vs 5 (DS)'],
    ['A','7','7','stand', 'soft 18 vs 7'],
    ['A','7','8','hit',   'soft 18 vs 8 — differs from standard BS'],
    ['A','8','2','stand', 'soft 19 vs 2'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('ZombieStrategyAdvisor — pairs', () => {
  const adv = new ZombieStrategyAdvisor();

  test.each([
    ['2','2','4','hit',   '2s vs 4'],
    ['2','2','5','split', '2s vs 5'],
    ['2','2','8','split', '2s vs 8 — differs from standard BS'],
    ['2','2','9','hit',   '2s vs 9'],
    ['4','4','5','hit',   '4s vs 5 — never split'],
    ['5','5','6','double','5s vs 6 — never split, play as hard 10'],
    ['5','5','7','hit',   '5s vs 7'],
    ['6','6','7','split', '6s vs 7 — differs from standard BS'],
    ['6','6','8','hit',   '6s vs 8'],
    ['7','7','2','stand', '7s vs 2'],
    ['7','7','8','split', '7s vs 8 — differs from standard BS'],
    ['7','7','9','hit',   '7s vs 9'],
    ['8','8','9','split', '8s vs 9 — differs from standard BS'],
    ['8','8','10','hit',  '8s vs 10'],
    ['9','9','3','stand', '9s vs 3'],
    ['9','9','4','split', '9s vs 4'],
    ['9','9','7','split', '9s vs 7 — differs from standard BS (always split 4-A)'],
    ['9','9','A','split', '9s vs A — differs from standard BS'],
    ['10','10','6','stand','10s vs 6 — never split'],
    ['A','A','7','split', 'Aces vs 7 — always split'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('ZombieStrategyAdvisor — double degrades to hit on 3+ card hands', () => {
  const adv = new ZombieStrategyAdvisor();

  test('hard 9 with 3 cards degrades double to hit', () => {
    expect(adv.getRecommendation(makeHand('4', '3', '2'), c('6'))).toBe('hit');
  });

  test('2-card hard 9 still recommends double', () => {
    expect(adv.getRecommendation(makeHand('4', '5'), c('6'))).toBe('double');
  });

  test('DS degrades to stand (not hit) on a 3-card hand', () => {
    const h = makeHand('A', '2', '5'); // A+2+5 = soft 18, 3 cards
    expect(adv.getRecommendation(h, c('6'))).toBe('stand');
  });
});

describe('ZombieStrategyAdvisor — getActionLabel', () => {
  const adv = new ZombieStrategyAdvisor();

  test('returns string labels for all outcomes', () => {
    expect(adv.getActionLabel(makeHand('9', '8'), c('2'))).toBe('Stand');
    expect(adv.getActionLabel(makeHand('4', '5'), c('6'))).toBe('Double (or Hit)');
    expect(adv.getActionLabel(makeHand('A', '7'), c('5'))).toBe('Double (or Stand)');
    expect(adv.getActionLabel(makeHand('8', '8'), c('2'))).toBe('Split');
    expect(adv.getActionLabel(makeHand('9', '7'), c('9'))).toBe('Hit');
  });
});

// ── Table: split aces one card each ──────────────────────────────────────────

describe('Full round — split aces receive one card each, no re-split', () => {
  test('splitting aces auto-stands each hand after its single card', () => {
    // Player: A+A (soft 12). Dealer up 6, hole 9 (no peek). Dealer stands at 15... needs a hit.
    const shoe = makeShoe([c('A'), c('6'), c('A'), c('9'), c('5'), c('K'), c('2')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    expect(table.phase).toBe('PLAYING');
    expect(table.canSplit(seat)).toBe(true);

    table.playerSplit(seat);

    expect(p.hands[0].getCards().map(c1 => c1.rank)).toEqual(['A', '5']);
    expect(p.handStatuses[0]).toBe('standing');
    expect(p.hands[1].getCards().map(c1 => c1.rank)).toEqual(['A', 'K']);
    expect(p.handStatuses[1]).toBe('standing');
    expect(table.phase).toBe('ROUND_RESULT');
  });
});

describe('Full round — double after split allowed (non-ace)', () => {
  test('a split hand (non-ace) can be doubled', () => {
    const shoe = makeShoe([c('4'), c('6'), c('4'), c('9'), c('5'), c('3'), c('6')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    table.playerSplit(seat);
    expect(table.canDoubleDown(seat)).toBe(true);
    table.playerDoubleDown(seat);
    expect(p.hands[0].getCards().map(c1 => c1.rank)).toEqual(['4', '5', '3']);
  });
});

// ── Full round: boxed bust mechanics ─────────────────────────────────────────

describe('Full round — boxed bust wins when dealer subsequently busts 23+', () => {
  test('player busts vs dealer up 8, dealer busts to 24 → boxed win', () => {
    // Player: 10+6=16, dealer up 8, hole 6 (14). Player hits into a bust (26).
    // Dealer then hits to 24 and busts.
    const shoe = makeShoe([c('10'), c('8'), c('6'), c('6'), c('10'), c('10')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table);

    table.playerHit(seat);
    expect(p.handStatuses[0]).toBe('bust');
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(24);
    expect(table.getOutcomes(seat)).toEqual(['win']);

    betting.settleHand(p, 'win', 0);
    expect(p.chipBalance).toBe(450 + 100); // 450 remaining + bet(50) returned + won(50)
  });
});

describe('Full round — boxed bust loses when dealer busts with exactly 22', () => {
  test('player busts vs dealer up 9, dealer busts to exactly 22 → boxed lose', () => {
    const shoe = makeShoe([c('10'), c('9'), c('6'), c('5'), c('10'), c('8')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table);

    table.playerHit(seat);
    expect(p.handStatuses[0]).toBe('bust');
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(22);
    expect(table.getOutcomes(seat)).toEqual(['lose']);

    betting.settleHand(p, 'lose', 0);
    expect(p.chipBalance).toBe(450); // no change, bet already gone
  });
});

describe('Full round — boxed bust loses when dealer does not bust at all', () => {
  test('player busts vs dealer up 8, dealer stands at 17 → boxed lose', () => {
    const shoe = makeShoe([c('10'), c('8'), c('6'), c('9'), c('10')]);
    const table = makeTable(shoe);
    const { seat, player: p } = startWithBet(table);

    table.playerHit(seat);
    expect(p.handStatuses[0]).toBe('bust');
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(17);
    expect(table.dealer.hand.isBust()).toBe(false);
    expect(table.getOutcomes(seat)).toEqual(['lose']);
  });
});

describe('Full round — a bust vs a weak dealer up-card is never boxed', () => {
  test('player busts vs dealer up 5, dealer busts to 24 anyway → still loses', () => {
    const shoe = makeShoe([c('10'), c('5'), c('6'), c('9'), c('10'), c('10')]);
    const table = makeTable(shoe);
    const { seat, player: p } = startWithBet(table);

    table.playerHit(seat);
    expect(p.handStatuses[0]).toBe('bust');
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(24);
    expect(table.dealer.hand.isBust()).toBe(true);
    expect(table.getOutcomes(seat)).toEqual(['lose']); // dealer up 5 — no zombie chance
  });
});

describe('Full round — boxing applies after doubling down', () => {
  test('double-down bust vs dealer up 9, dealer busts to 24 → boxed win', () => {
    const shoe = makeShoe([c('10'), c('9'), c('6'), c('5'), c('10'), c('10')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table);

    expect(table.canDoubleDown(seat)).toBe(true);
    betting.doubleDown(p);
    table.playerDoubleDown(seat);

    expect(p.handStatuses[0]).toBe('bust');
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.getOutcomes(seat)).toEqual(['win']);
  });
});

describe('Full round — push-22 for a standing (non-bust) hand', () => {
  test('standing 18 pushes when dealer busts with exactly 22', () => {
    const shoe = makeShoe([c('K'), c('6'), c('8'), c('9'), c('7')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table);

    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(22);
    expect(table.getOutcomes(seat)).toEqual(['push']);

    betting.settleHand(p, 'push', 0);
    expect(p.chipBalance).toBe(500); // bet returned, no win
  });
});

describe('Full round — split with one hand boxed-bust-loss and the other push-22', () => {
  test('mixed outcomes resolve independently per hand', () => {
    // Player pair 8+8 vs dealer up 8 (boxed-eligible). Split: hand0 busts via
    // a hit; hand1 stands at 18. Dealer draws to exactly 22.
    const shoe = makeShoe([
      c('8'), c('8'), c('8'), c('6'), // P-c1, dealerUp, P-c2, dealerHole (dealer 8+6=14)
      c('6'),  // hand0's 2nd card: [8,6]=14
      c('10'), // hit hand0: [8,6,10]=24 bust
      c('10'), // hand1's 2nd card: [8,10]=18
      c('8'),  // dealer draws: 14+8=22, bust
    ]);
    const table = makeTable(shoe);
    const { seat, player: p } = startWithBet(table);

    table.playerSplit(seat);
    expect(p.hands[0].getCards().map(c1 => c1.rank)).toEqual(['8', '6']);
    table.playerHit(seat); // hand0 busts
    expect(p.handStatuses[0]).toBe('bust');

    expect(p.hands[1].getCards().map(c1 => c1.rank)).toEqual(['8', '10']);
    table.playerStand(seat); // hand1 stands at 18

    expect(table.phase).toBe('ROUND_RESULT');
    expect(table.dealer.hand.getScore()).toBe(22);
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('lose'); // boxed bust loses at dealer 22
    expect(outcomes[1]).toBe('push'); // standing 18 pushes at dealer 22
  });
});
