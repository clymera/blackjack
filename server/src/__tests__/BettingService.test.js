const { Player } = require('../domain/Player');
const { BettingService } = require('../domain/BettingService');

function makePlayer(chips = 0) {
  const p = new Player('Test');
  p.chipBalance = chips;
  return p;
}

describe('BettingService — buyChips', () => {
  const svc = new BettingService();

  test('adds chips to player balance', () => {
    const player = makePlayer(100);
    svc.buyChips(player, 500);
    expect(player.chipBalance).toBe(600);
  });

  test('accumulates totalBought across multiple purchases', () => {
    const player = makePlayer(0);
    svc.buyChips(player, 500);
    svc.buyChips(player, 1000);
    expect(player.totalBought).toBe(1500);
  });

  test('totalBought is independent of chip balance changes', () => {
    const player = makePlayer(0);
    svc.buyChips(player, 500);
    player.chipBalance -= 200; // simulate losing chips
    svc.buyChips(player, 100);
    expect(player.totalBought).toBe(600);
    expect(player.chipBalance).toBe(400);
  });

  test('throws if amount is 0', () => {
    expect(() => svc.buyChips(makePlayer(), 0)).toThrow();
  });

  test('throws if amount is negative', () => {
    expect(() => svc.buyChips(makePlayer(), -100)).toThrow();
  });
});

describe('BettingService — placeBet', () => {
  const svc = new BettingService();

  test('deducts bet from balance and sets currentBet', () => {
    const player = makePlayer(200);
    svc.placeBet(player, 50);
    expect(player.chipBalance).toBe(150);
    expect(player.currentBet).toBe(50);
  });

  test('rejects bet of 0', () => {
    expect(() => svc.placeBet(makePlayer(100), 0)).toThrow('Bet must be greater than 0');
  });

  test('rejects bet greater than balance', () => {
    expect(() => svc.placeBet(makePlayer(50), 100)).toThrow('Insufficient chips');
  });

  test('rejects bet when balance is 0', () => {
    expect(() => svc.placeBet(makePlayer(0), 10)).toThrow('Insufficient chips');
  });
});

describe('BettingService — settleBet', () => {
  const svc = new BettingService();

  function betAndGet(chips, betAmount) {
    const player = makePlayer(chips);
    svc.placeBet(player, betAmount);
    return player;
  }

  test('win: returns 1:1 payout', () => {
    const player = betAndGet(200, 50);  // balance: 150, currentBet: 50
    svc.settleBet(player, 'win');
    expect(player.chipBalance).toBe(250); // 150 + 50*2
    expect(player.currentBet).toBe(0);
  });

  test('push: returns bet with no profit', () => {
    const player = betAndGet(200, 50);  // balance: 150, currentBet: 50
    svc.settleBet(player, 'push');
    expect(player.chipBalance).toBe(200); // 150 + 50
    expect(player.currentBet).toBe(0);
  });

  test('lose: no payout (chips already deducted on bet)', () => {
    const player = betAndGet(200, 50);  // balance: 150, currentBet: 50
    svc.settleBet(player, 'lose');
    expect(player.chipBalance).toBe(150); // no change
    expect(player.currentBet).toBe(0);
  });

  test('blackjack: 3:2 payout', () => {
    const player = betAndGet(200, 100); // balance: 100, currentBet: 100
    svc.settleBet(player, 'blackjack');
    // 100 + floor(100 * 2.5) = 100 + 250 = 350
    expect(player.chipBalance).toBe(350);
    expect(player.currentBet).toBe(0);
  });

  test('blackjack: odd bet floors to nearest chip', () => {
    const player = betAndGet(500, 10); // balance: 490, currentBet: 10
    svc.settleBet(player, 'blackjack');
    // 490 + floor(10 * 2.5) = 490 + 25 = 515
    expect(player.chipBalance).toBe(515);
  });

  test('clears currentBet after settlement for all outcomes', () => {
    for (const outcome of ['win', 'push', 'lose', 'blackjack']) {
      const player = betAndGet(500, 50);
      svc.settleBet(player, outcome);
      expect(player.currentBet).toBe(0);
    }
  });

  test('throws for unknown outcome', () => {
    const player = betAndGet(200, 50);
    expect(() => svc.settleBet(player, 'unknown')).toThrow('Unknown outcome');
  });
});
