class BettingService {
  buyChips(player, amount) {
    if (amount <= 0) throw new Error('Amount must be positive');
    player.chipBalance += amount;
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
  }

  placeSplitBet(player) {
    const betAmount = player.bets[player.activeHandIdx];
    if (betAmount > player.chipBalance) throw new Error('Insufficient chips to split');
    player.chipBalance -= betAmount;
    // The new hand's bet slot is appended here; Table.playerSplit will also push
    // its own entry — so we push only the chip deduction; Table syncs the array.
    player.bets.push(betAmount);
  }

  // Settle a specific hand's bet (used for split hands).
  settleHand(player, outcome, handIndex) {
    const bet = player.bets[handIndex];
    switch (outcome) {
      case 'win':
        player.chipBalance += bet * 2;
        break;
      case 'blackjack':
        player.chipBalance += Math.floor(bet * 2.5);
        break;
      case 'push':
        player.chipBalance += bet;
        break;
      case 'lose':
        break;
      default:
        throw new Error(`Unknown outcome: ${outcome}`);
    }
    player.bets[handIndex] = 0;
  }

  // Backwards-compatible: settles the primary (first) hand.
  settleBet(player, outcome) {
    this.settleHand(player, outcome, 0);
  }
}

module.exports = { BettingService };
