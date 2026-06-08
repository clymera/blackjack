class BettingService {
  buyChips(player, amount) {
    if (amount <= 0) throw new Error('Amount must be positive');
    player.chipBalance += amount;
  }

  placeBet(player, amount) {
    if (amount <= 0) throw new Error('Bet must be greater than 0');
    if (amount > player.chipBalance) throw new Error('Insufficient chips');
    player.chipBalance -= amount;
    player.currentBet = amount;
  }

  settleBet(player, outcome) {
    switch (outcome) {
      case 'win':
        player.chipBalance += player.currentBet * 2;
        break;
      case 'blackjack':
        player.chipBalance += Math.floor(player.currentBet * 2.5);
        break;
      case 'push':
        player.chipBalance += player.currentBet;
        break;
      case 'lose':
        break;
      default:
        throw new Error(`Unknown outcome: ${outcome}`);
    }
    player.currentBet = 0;
  }
}

module.exports = { BettingService };
