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
  }

  receiveCard(card) {
    this.hand.addCard(card);
  }

  reset() {
    this.hand = new Hand();
    this.status = PlayerStatus.PLAYING;
  }
}

module.exports = { Player, PlayerStatus };
