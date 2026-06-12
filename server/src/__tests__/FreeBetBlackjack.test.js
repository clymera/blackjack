const { Card } = require('../domain/Card');
const { Hand } = require('../domain/Hand');
const { Player, PlayerStatus } = require('../domain/Player');
const { FreeBetVariant } = require('../domain/FreeBetVariant');
const { FreeBetStrategyAdvisor } = require('../domain/FreeBetStrategyAdvisor');
const { registry } = require('../domain/VariantRegistry');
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
  return new Table({ shoe, ruleSet, variant: new FreeBetVariant() });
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

// ── FreeBetVariant identity ──────────────────────────────────────────────────

describe('FreeBetVariant — identity', () => {
  const v = new FreeBetVariant();

  test('name is "free-bet"', () => { expect(v.name).toBe('free-bet'); });
  test('description is a non-empty string', () => { expect(v.description.length).toBeGreaterThan(0); });
  test('registered in registry', () => { expect(registry.get('free-bet')).toBeInstanceOf(FreeBetVariant); });
});

// ── isFreeDouble ─────────────────────────────────────────────────────────────

describe('FreeBetVariant.isFreeDouble()', () => {
  const v = new FreeBetVariant();

  test.each([
    ['4','5',true,'hard 9'],
    ['5','5',true,'hard 10'],
    ['6','5',true,'hard 11'],
    ['3','6',true,'hard 9'],
    ['5','6',true,'hard 11'],
  ])('%s + %s → free double (%s)', (r1, r2, expected, _desc) => {
    expect(v.isFreeDouble(makeHand(r1, r2))).toBe(expected);
  });

  test.each([
    ['3','4','hard 7 — not 9/10/11'],
    ['4','4','hard 8 — not 9/10/11'],
    ['6','6','hard 12 — not 9/10/11'],
    ['7','5','hard 12'],
  ])('%s + %s NOT free double (%s)', (r1, r2, _desc) => {
    expect(v.isFreeDouble(makeHand(r1, r2))).toBe(false);
  });

  test('soft 11 (A+10) is NOT a free double — soft totals excluded', () => {
    expect(v.isFreeDouble(makeHand('A', '10'))).toBe(false);
  });

  test('three-card hard 11 is NOT a free double — only two-card hands', () => {
    expect(v.isFreeDouble(makeHand('3', '4', '4'))).toBe(false);
  });

  test('hard 9 regular double still returns canDoubleDown true', () => {
    expect(v.canDoubleDown(makeHand('4', '5'))).toBe(true);
  });

  test('hard 8 regular double is available (canDoubleDown) but not free', () => {
    const hand = makeHand('4', '4');
    expect(v.canDoubleDown(hand)).toBe(true);
    expect(v.isFreeDouble(hand)).toBe(false);
  });
});

// ── isFreeSplit ──────────────────────────────────────────────────────────────

describe('FreeBetVariant.isFreeSplit()', () => {
  const v = new FreeBetVariant();

  test.each([
    ['A','A',true,'aces'],
    ['2','2',true,'2s'],
    ['3','3',true,'3s'],
    ['5','5',true,'5s'],
    ['9','9',true,'9s'],
  ])('%s + %s → free split (%s)', (r1, r2, expected, _desc) => {
    expect(v.isFreeSplit(makeHand(r1, r2))).toBe(expected);
  });

  test.each([
    ['10','10','10-value pair — no free split'],
    ['J','J','J-value pair — no free split'],
    ['Q','Q','Q-value pair — no free split'],
    ['K','K','K-value pair — no free split'],
  ])('%s + %s NOT free split (%s)', (r1, r2, _desc) => {
    expect(v.isFreeSplit(makeHand(r1, r2))).toBe(false);
  });

  test('mixed 10-value pair (J + Q) is NOT free split', () => {
    // Different ranks — not a valid split at all, but test the isFreeSplit check
    const h = new Hand();
    h.addCard(c('J'));
    h.addCard(c('Q'));
    expect(v.isFreeSplit(h)).toBe(false);
  });

  test('10-value pairs can still be split (canSplit returns true)', () => {
    expect(v.canSplit(makeHand('10', '10'))).toBe(true);
    expect(v.isFreeSplit(makeHand('10', '10'))).toBe(false);
  });
});

// ── Dealer push on 22 ────────────────────────────────────────────────────────

describe('FreeBetVariant.computeOutcome() — dealer 22 push', () => {
  const v = new FreeBetVariant();
  const base = { dealerBJ: false, dealerBust: true, dealerScore: 22 };

  test('player standing with 18 pushes when dealer busts with 22', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.STANDING, playerScore: 18 })).toBe('push');
  });

  test('player blackjack pushes when dealer busts with 22', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BLACKJACK, playerScore: 21 })).toBe('push');
  });

  test('player bust still loses even when dealer busts with 22', () => {
    expect(v.computeOutcome({ ...base, handStatus: PlayerStatus.BUST, playerScore: 23 })).toBe('lose');
  });

  test('normal dealer bust (non-22) yields win for standing player', () => {
    expect(v.computeOutcome({ dealerBJ: false, dealerBust: true, dealerScore: 25, handStatus: PlayerStatus.STANDING, playerScore: 18 })).toBe('win');
  });

  test('normal dealer bust (non-22) yields blackjack payout for BJ hand', () => {
    expect(v.computeOutcome({ dealerBJ: false, dealerBust: true, dealerScore: 25, handStatus: PlayerStatus.BLACKJACK, playerScore: 21 })).toBe('blackjack');
  });

  test('dealer BJ vs player BJ → push', () => {
    expect(v.computeOutcome({ dealerBJ: true, dealerBust: false, dealerScore: 21, handStatus: PlayerStatus.BLACKJACK, playerScore: 21 })).toBe('push');
  });

  test('dealer BJ vs player standing → lose', () => {
    expect(v.computeOutcome({ dealerBJ: true, dealerBust: false, dealerScore: 21, handStatus: PlayerStatus.STANDING, playerScore: 18 })).toBe('lose');
  });
});

// ── BettingService free double settlement ────────────────────────────────────

describe('BettingService.freeDoubleDown()', () => {
  test('doubles the displayed bet without deducting chips', () => {
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    betting.placeBet(p, 50);
    // chipBalance is now 450, bet is 50
    betting.freeDoubleDown(p);
    expect(p.bets[0]).toBe(100);
    expect(p.chipBalance).toBe(450); // no chip deduction
    expect(p.freeBetAmounts[0]).toBe(50); // free portion = original bet
  });

  test('stacking free doubles accumulates freeBetAmount', () => {
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    betting.placeBet(p, 50);
    betting.freeDoubleDown(p);
    // bets[0]=100, freeBetAmounts[0]=50
    betting.freeDoubleDown(p); // second free double on a 100-chip displayed bet
    expect(p.bets[0]).toBe(200);
    expect(p.freeBetAmounts[0]).toBe(150); // 50 + 100
    expect(p.chipBalance).toBe(450);
  });
});

describe('BettingService.settleHand() — free bet settlement', () => {
  test('win with free double: returns realBet + totalBet', () => {
    // realBet=50, freeBet=50, totalBet=100
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450; // after placing $50 real bet
    p.bets[0] = 100;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'win', 0);
    // realBet=50, totalBet=100
    // payout = 50 + 100 = 150
    expect(p.chipBalance).toBe(600); // 450 + 150
  });

  test('push with free double: returns realBet only', () => {
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 100;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'push', 0);
    expect(p.chipBalance).toBe(500); // 450 + 50 (realBet only)
  });

  test('lose with free double: no chips returned', () => {
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 100;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'lose', 0);
    expect(p.chipBalance).toBe(450); // no change
  });

  test('win free split hand (realBet=0): returns freeBet as winnings', () => {
    // realBet=0, freeBet=50, totalBet=50
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 50;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'win', 0);
    // payout = 0 + 50 = 50
    expect(p.chipBalance).toBe(500); // 450 + 50
  });

  test('push free split hand (realBet=0): nothing returned', () => {
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 50;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'push', 0);
    expect(p.chipBalance).toBe(450); // 0 returned
  });

  test('standard win (no free bet): unchanged from original behavior', () => {
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 50;
    p.freeBetAmounts[0] = 0;
    betting.settleHand(p, 'win', 0);
    expect(p.chipBalance).toBe(550); // 450 + 100
  });

  test('blackjack with free double: realBet + floor(totalBet * 1.5)', () => {
    const betting = new BettingService();
    const p = new Player('P');
    p.chipBalance = 450;
    p.bets[0] = 100;
    p.freeBetAmounts[0] = 50;
    betting.settleHand(p, 'blackjack', 0);
    // realBet=50, totalBet=100; payout = 50 + floor(150) = 200
    expect(p.chipBalance).toBe(650); // 450 + 200
  });
});

// ── Table: isFreeDouble and isFreeSplit flags ────────────────────────────────

describe('Table.isFreeDouble()', () => {
  test('true for active player with hard 9 two-card hand', () => {
    // P1: 4+5=9, dealer: K upcard, 2 hole
    const shoe = makeShoe([c('4'), c('K'), c('5'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table, 500, 50);
    expect(table.isFreeDouble(seat)).toBe(true);
  });

  test('false for active player with hard 8 (not 9/10/11)', () => {
    const shoe = makeShoe([c('4'), c('K'), c('4'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table, 500, 50);
    expect(table.isFreeDouble(seat)).toBe(false);
  });

  test('false when not in PLAYING phase', () => {
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const table = new Table({ shoe: makeShoe([]), ruleSet, variant: new FreeBetVariant() });
    expect(table.isFreeDouble(1)).toBe(false);
  });
});

describe('Table.isFreeSplit()', () => {
  test('true for active player with non-10 pair (e.g., 8+8)', () => {
    const shoe = makeShoe([c('8'), c('K'), c('8'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table, 500, 50);
    expect(table.isFreeSplit(seat)).toBe(true);
  });

  test('false for 10-value pair (J+J)', () => {
    const shoe = makeShoe([c('J'), c('K'), c('J'), c('2')]);
    const table = makeTable(shoe);
    const { seat } = startWithBet(table, 500, 50);
    expect(table.isFreeSplit(seat)).toBe(false);
  });
});

// ── Table: canAffordDouble always true for free doubles ──────────────────────

describe('Table.canAffordDouble() with free doubles', () => {
  test('canAffordDouble true even with 0 chips for a free double hand', () => {
    // hard 9 hand qualifies for free double
    const shoe = makeShoe([c('4'), c('K'), c('5'), c('2'), c('3')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('Broke');
    betting.buyChips(p, 50);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    // chipBalance is now 0
    table.startRound();
    expect(p.chipBalance).toBe(0);
    expect(table.isFreeDouble(seat)).toBe(true);
    expect(table.canAffordDouble(seat)).toBe(true);
  });
});

// ── Table: canAffordSplit always true for free splits ────────────────────────

describe('Table.canAffordSplit() with free splits', () => {
  test('canAffordSplit true even with 0 chips for a free split hand', () => {
    // 8+8 qualifies for free split
    const shoe = makeShoe([c('8'), c('K'), c('8'), c('2'), c('5'), c('3')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('Broke');
    betting.buyChips(p, 50);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    expect(p.chipBalance).toBe(0);
    expect(table.isFreeSplit(seat)).toBe(true);
    expect(table.canAffordSplit(seat)).toBe(true);
  });
});

// ── Full round: free double mechanics ────────────────────────────────────────

describe('Free double full round', () => {
  test('player wins free double: gains 2x original bet net', () => {
    // Player: 4+5=9, then doubles to get a face card → 19
    // Dealer: K upcard, 2 hole = 12, then draws 6 = 18 → player wins
    const shoe = makeShoe([c('4'), c('K'), c('5'), c('2'), c('K'), c('6')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    // Player: 4+5=9, dealer shows K
    expect(table.isFreeDouble(seat)).toBe(true);
    // Free double: no chips, freeBetAmounts[0] = 50, bets[0] = 100
    betting.freeDoubleDown(p);
    table.playerDoubleDown(seat);
    // Player gets a King → 19. Hand is over.
    expect(table.phase).toBe('ROUND_RESULT');
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('win');
    // Settle: realBet=50, totalBet=100 → chipBalance += 50+100=150
    betting.settleHand(p, outcomes[0], 0);
    expect(p.chipBalance).toBe(450 + 150); // 450 remaining after bet + 150 payout
  });

  test('player loses free double: only loses original bet', () => {
    // Player: 4+5=9, doubles to get a 2 → 11
    // Dealer: K upcard, 8 hole = 18 → dealer wins
    const shoe = makeShoe([c('4'), c('K'), c('5'), c('8'), c('2')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    betting.freeDoubleDown(p);
    table.playerDoubleDown(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('lose');
    betting.settleHand(p, outcomes[0], 0);
    // Only real bet ($50) lost; chipBalance stays at 450
    expect(p.chipBalance).toBe(450);
  });

  test('player pushes free double: only original bet returned', () => {
    // Player: 4+5=9, doubles to get a 9 → 18
    // Dealer: K upcard, 8 hole = 18 → push
    const shoe = makeShoe([c('4'), c('K'), c('5'), c('8'), c('9')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    betting.freeDoubleDown(p);
    table.playerDoubleDown(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('push');
    betting.settleHand(p, outcomes[0], 0);
    // Only real bet ($50) returned; chipBalance = 450 + 50 = 500
    expect(p.chipBalance).toBe(500);
  });
});

// ── Full round: free split mechanics ─────────────────────────────────────────

describe('Free split full round', () => {
  test('free split creates hand with freeBetAmounts set correctly', () => {
    // Player: 8+8 pair, dealer: K+2
    const shoe = makeShoe([c('8'), c('K'), c('8'), c('2'), c('3'), c('5'), c('6'), c('7')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    expect(table.isFreeSplit(seat)).toBe(true);
    // Execute free split — no chip deduction
    betting.placeFreeSplitBet(p);
    table.playerSplit(seat);

    expect(p.hands.length).toBe(2);
    expect(p.bets[0]).toBe(50);
    expect(p.bets[1]).toBe(50);
    expect(p.freeBetAmounts[0]).toBe(0);  // original hand: real money
    expect(p.freeBetAmounts[1]).toBe(50); // split hand: free bet token
    expect(p.chipBalance).toBe(450);      // no chip deducted for the free split
  });

  test('10-value pair split deducts chips (not free)', () => {
    const shoe = makeShoe([c('J'), c('K'), c('J'), c('2'), c('3'), c('5'), c('6'), c('7')]);
    const table = makeTable(shoe);
    const betting = new BettingService();
    const p = new Player('P');
    betting.buyChips(p, 500);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();

    expect(table.isFreeSplit(seat)).toBe(false);
    betting.placeSplitBet(p); // real chip deduction
    table.playerSplit(seat);

    expect(p.freeBetAmounts[1]).toBe(0); // NOT a free bet
    expect(p.chipBalance).toBe(400); // 500 - 50 bet - 50 split = 400
  });
});

// ── Dealer 22 push in full round ─────────────────────────────────────────────

describe('Dealer 22 push rule', () => {
  test('player with 18 pushes when dealer busts with exactly 22', () => {
    // Player: K+8=18 stands. Dealer: 5+7=12 then hits 10=22 (bust)
    const shoe = makeShoe([c('K'), c('5'), c('8'), c('7'), c('10')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table, 500, 50);
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('push');
    betting.settleHand(p, outcomes[0], 0);
    expect(p.chipBalance).toBe(500); // push: get back original bet
  });

  test('dealer busting with 24 still gives player a win (non-22 bust)', () => {
    // Player: K+8=18 stands. Dealer: 4+9=13 then hits 3=16 then hits 8=24
    const shoe = makeShoe([c('K'), c('4'), c('8'), c('9'), c('3'), c('8')]);
    const table = makeTable(shoe);
    const { seat, player: p, betting } = startWithBet(table, 500, 50);
    table.playerStand(seat);
    expect(table.phase).toBe('ROUND_RESULT');
    const outcomes = table.getOutcomes(seat);
    expect(outcomes[0]).toBe('win');
    betting.settleHand(p, outcomes[0], 0);
    expect(p.chipBalance).toBe(550); // win: 500 - 50 + 100 = 550
  });
});

// ── FreeBetStrategyAdvisor — populated strategy tables ───────────────────────

describe('FreeBetStrategyAdvisor — real hand hard totals', () => {
  const adv = new FreeBetStrategyAdvisor();

  test.each([
    ['3','5','7','hit',  'hard 8 vs 7'],
    ['4','5','7','double','hard 9 vs 7 (FD)'],
    ['5','5','2','double','hard 10 via pair → pairs table FD vs 2'],
    ['5','6','2','double','hard 11 vs 2 (FD)'],
    ['7','5','5','stand', 'hard 12 vs 5'],
    ['7','5','4','hit',   'hard 12 vs 4'],
    ['7','5','7','hit',   'hard 12 vs 7'],
    ['7','6','2','hit',   'hard 13 vs 2'],
    ['7','6','3','stand', 'hard 13 vs 3'],
    ['8','6','2','stand', 'hard 14 vs 2'],
    ['8','6','7','hit',   'hard 14 vs 7'],
    ['9','7','6','stand', 'hard 16 vs 6'],
    ['9','7','7','hit',   'hard 16 vs 7'],
    ['9','8','A','stand', 'hard 17 vs A'],
    ['9','8','7','stand', 'hard 17 vs 7 (real hand stands)'],
    ['K','8','2','stand', 'hard 18 vs 2'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('FreeBetStrategyAdvisor — real hand soft totals', () => {
  const adv = new FreeBetStrategyAdvisor();

  test.each([
    ['A','2','6','hit',   'soft 13 vs 6'],
    ['A','5','6','double','soft 16 vs 6 (D)'],
    ['A','5','7','hit',   'soft 16 vs 7'],
    ['A','6','5','double','soft 17 vs 5 (D)'],
    ['A','6','4','hit',   'soft 17 vs 4'],
    ['A','7','5','double','soft 18 vs 5 (D)'],
    ['A','7','2','stand', 'soft 18 vs 2'],
    ['A','7','9','hit',   'soft 18 vs 9'],
    ['A','8','5','stand', 'soft 19 vs 5'],
    ['A','9','6','stand', 'soft 20 vs 6'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
  });
});

describe('FreeBetStrategyAdvisor — free hand hard totals', () => {
  const adv = new FreeBetStrategyAdvisor();

  test.each([
    ['3','5','7','hit',   'hard 8 vs 7 (same as real)'],
    ['4','5','7','double','hard 9 vs 7 (FD, same as real)'],
    ['8','6','2','hit',   'hard 14 vs 2 — free hand hits (real hand stands)'],
    ['8','6','3','stand', 'hard 14 vs 3 — free hand stands'],
    ['9','7','6','stand', 'hard 16 vs 6'],
    ['9','7','7','hit',   'hard 16 vs 7'],
    ['9','8','2','stand', 'hard 17 vs 2'],
    ['9','8','7','hit',   'hard 17 vs 7 (free hand hits — unusual)'],
    ['9','8','9','hit',   'hard 17 vs 9 (free hand hits)'],
    ['9','8','10','stand','hard 17 vs 10 (free hand stands)'],
    ['9','8','A','hit',   'hard 17 vs A (free hand hits)'],
    ['K','8','A','stand', 'hard 18 vs A'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp), true)).toBe(expected);
  });
});

describe('FreeBetStrategyAdvisor — free hand soft totals', () => {
  const adv = new FreeBetStrategyAdvisor();

  test.each([
    ['A','7','2','hit',   'soft 18 vs 2'],
    ['A','7','3','hit',   'soft 18 vs 3'],
    ['A','7','4','double','soft 18 vs 4 (D)'],
    ['A','7','6','double','soft 18 vs 6 (D)'],
    ['A','7','7','stand', 'soft 18 vs 7'],
    ['A','7','8','hit',   'soft 18 vs 8'],
    ['A','8','2','stand', 'soft 19 vs 2'],
    ['A','8','5','double','soft 19 vs 5 (D)'],
    ['A','8','6','double','soft 19 vs 6 (D)'],
    ['A','8','7','stand', 'soft 19 vs 7'],
    ['A','9','5','stand', 'soft 20 vs 5'],
    ['A','9','6','double','soft 20 vs 6 (D)'],
    ['A','9','7','stand', 'soft 20 vs 7'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp), true)).toBe(expected);
  });
});

describe('FreeBetStrategyAdvisor — pairs (both hand types)', () => {
  const adv = new FreeBetStrategyAdvisor();

  test.each([
    ['2','2','7','split', '2s → FP'],
    ['4','4','7','split', '4s → FP'],
    ['5','5','7','double','5s → FD (hard 10)'],
    ['5','5','A','double','5s vs A → FD'],
    ['8','8','7','split', '8s → FP'],
    ['9','9','7','split', '9s → FP'],
    ['10','10','7','stand','10s → S (no free split)'],
    ['J','J','7','stand', 'Js → S (no free split)'],
    ['A','A','7','split', 'As → FP'],
  ])('%s+%s vs dealer %s → %s (%s)', (r1, r2, dUp, expected) => {
    // Same result for real and free hands — pairs table is shared
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp))).toBe(expected);
    expect(adv.getRecommendation(makeHand(r1, r2), c(dUp), true)).toBe(expected);
  });
});

describe('FreeBetStrategyAdvisor — double degrades to hit on 3+ card hands', () => {
  const adv = new FreeBetStrategyAdvisor();

  test('hard 9 with 3 cards degrades double to hit (real hand)', () => {
    const h = makeHand('4', '3', '2'); // 4+3+2 = hard 9, 3 cards
    expect(adv.getRecommendation(h, c('7'))).toBe('hit');
  });

  test('hard 11 with 3 cards degrades double to hit (free hand)', () => {
    const h = makeHand('5', '4', '2'); // 5+4+2 = hard 11, 3 cards
    expect(adv.getRecommendation(h, c('7'), true)).toBe('hit');
  });

  test('soft 16 double with 3 cards degrades to hit (real hand)', () => {
    const h = makeHand('A', '2', '3'); // A+2+3 = soft 16, 3 cards
    expect(adv.getRecommendation(h, c('6'))).toBe('hit');
  });

  test('2-card hard 9 still recommends double', () => {
    expect(adv.getRecommendation(makeHand('4', '5'), c('7'))).toBe('double');
  });
});

describe('FreeBetStrategyAdvisor — getActionLabel', () => {
  const adv = new FreeBetStrategyAdvisor();

  test('returns string labels for all outcomes', () => {
    expect(adv.getActionLabel(makeHand('K', '8'), c('7'))).toBe('Stand');
    expect(adv.getActionLabel(makeHand('4', '5'), c('7'))).toBe('Double');
    expect(adv.getActionLabel(makeHand('8', '8'), c('7'))).toBe('Split');
    expect(adv.getActionLabel(makeHand('5', '3'), c('7'))).toBe('Hit');
  });
});

// ── Player.freeBetAmounts reset ───────────────────────────────────────────────

describe('Player.freeBetAmounts reset', () => {
  test('freeBetAmounts reset to [0] on player.reset()', () => {
    const p = new Player('P');
    p.freeBetAmounts = [50, 50];
    p.bets = [100, 100];
    p.reset();
    expect(p.freeBetAmounts).toEqual([0]);
    expect(p.bets).toEqual([100]); // primary bet preserved
  });
});
