class BettingService {
  buyChips(player, amount) {
    if (amount <= 0) throw new Error('Amount must be positive');
    player.chipBalance += amount;
    player.totalBought += amount;
  }

  placeBet(player, amount) {
    if (amount <= 0) throw new Error('Bet must be greater than 0');
    if (amount > player.chipBalance) throw new Error('Insufficient chips');
    player.chipBalance -= amount;
    player.bets[0] = amount;
  }

  doubleDown(player) {
    const handIdx = player.activeHandIdx;
    const betAmount = player.bets[handIdx];
    if (betAmount > player.chipBalance) throw new Error('Insufficient chips to double down');
    player.chipBalance -= betAmount;
    player.bets[handIdx] *= 2;
    // freeBetAmounts unchanged — real double adds no free-bet portion
  }

  // Free double: no chip deduction; matched with a free-bet token equal to current bet.
  freeDoubleDown(player) {
    const handIdx = player.activeHandIdx;
    const betAmount = player.bets[handIdx];
    player.freeBetAmounts[handIdx] = (player.freeBetAmounts[handIdx] || 0) + betAmount;
    player.bets[handIdx] *= 2;
  }

  // Blackjack Switch: place a second equal bet on bets[1] (called after placeBet).
  placeSwitchSecondBet(player, amount) {
    if (amount > player.chipBalance) throw new Error('Insufficient chips for second hand');
    player.chipBalance -= amount;
    if (player.bets.length < 2) player.bets.push(amount);
    else player.bets[1] = amount;
    if (player.freeBetAmounts.length < 2) player.freeBetAmounts.push(0);
    else player.freeBetAmounts[1] = 0;
  }

  placeSplitBet(player) {
    const betAmount = player.bets[player.activeHandIdx];
    if (betAmount > player.chipBalance) throw new Error('Insufficient chips to split');
    player.chipBalance -= betAmount;
    // Table.playerSplit manages the bets array structure via splice
  }

  // Free split: no chip deduction; the new split hand's bet is a free-bet token.
  // Table.playerSplit manages the bets/freeBetAmounts array structure via splice.
  placeFreeSplitBet(_player) {
    // No chip deduction — free-bet token covers the split hand's bet.
    // freeBetAmounts for the new hand is set by Table.playerSplit after the splice.
  }

  // Settle a specific hand's bet, accounting for any free-bet token portion.
  // Win payout = realBet (returned) + totalBet (winnings on full bet).
  // Push payout = realBet only (free-bet token taken by house).
  // Lose payout = 0 (real chips already deducted; free-bet token taken by house).
  settleHand(player, outcome, handIndex) {
    const totalBet = player.bets[handIndex];
    const freeBet = player.freeBetAmounts ? (player.freeBetAmounts[handIndex] || 0) : 0;
    const realBet = totalBet - freeBet;

    switch (outcome) {
      case 'win':
        // Player gets back real chips + winnings on full (real + free) bet
        player.chipBalance += realBet + totalBet;
        break;
      case 'blackjack':
        player.chipBalance += realBet + Math.floor(totalBet * 1.5);
        break;
      case 'push':
        // Only real chips returned; free-bet token taken by house
        player.chipBalance += realBet;
        break;
      case 'lose':
        break;
      default:
        throw new Error(`Unknown outcome: ${outcome}`);
    }
    player.bets[handIndex] = 0;
    if (player.freeBetAmounts) player.freeBetAmounts[handIndex] = 0;
  }

  // Backwards-compatible: settles the primary (first) hand.
  settleBet(player, outcome) {
    this.settleHand(player, outcome, 0);
  }
}

module.exports = { BettingService };
