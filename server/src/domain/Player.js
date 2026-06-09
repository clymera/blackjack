const { Hand } = require('./Hand');

const PlayerStatus = {
  PLAYING: 'playing',
  STANDING: 'standing',
  BUST: 'bust',
  BLACKJACK: 'blackjack',
};

class Player {
  constructor(name) {
    this.name = name;
    this.hand = new Hand();
    this.status = PlayerStatus.PLAYING;
    this.chipBalance = 0;
    this.currentBet = 0;
    this.sittingOut = false;
  }

  receiveCard(card) {
    this.hand.addCard(card);
  }

  reset() {
    this.hand = new Hand();
    this.status = PlayerStatus.PLAYING;
    // currentBet preserved through the hand; cleared by BettingService.settleBet()
  }
}

module.exports = { Player, PlayerStatus };
