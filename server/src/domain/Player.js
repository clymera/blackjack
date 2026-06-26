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
    this.hands = [new Hand()];
    this.handStatuses = [PlayerStatus.PLAYING];
    this.bets = [0];
    this.freeBetAmounts = [0]; // parallel to bets[]; tracks free-bet-token portion of each hand's bet
    this._activeHandIdx = 0;
    this.chipBalance = 0;
    this.totalBought = 0;
    this.sittingOut = false;
    this.isInactive = false;
  }

  // Returns the currently active hand — game logic that needs to operate on a
  // specific hand should use player.hands[idx] directly.
  get hand() { return this.hands[this._activeHandIdx]; }

  // Overall status: PLAYING while any hand still needs action.
  get status() {
    if (this.handStatuses.some(s => s === PlayerStatus.PLAYING)) return PlayerStatus.PLAYING;
    if (this.handStatuses.every(s => s === PlayerStatus.BUST))      return PlayerStatus.BUST;
    if (this.handStatuses.every(s => s === PlayerStatus.BLACKJACK)) return PlayerStatus.BLACKJACK;
    return PlayerStatus.STANDING;
  }

  // Setting status forces all hand statuses (used for sit-out, disconnect, etc.)
  set status(v) {
    this.handStatuses = this.hands.map(() => v);
  }

  // Primary-hand bet, for backwards compat with betting/serialization code.
  get currentBet() { return this.bets[0]; }
  set currentBet(v) { this.bets[0] = v; }

  get activeHandIdx() { return this._activeHandIdx; }

  receiveCard(card) {
    this.hands[this._activeHandIdx].addCard(card);
  }

  reset() {
    this.hands = [new Hand()];
    this.handStatuses = [PlayerStatus.PLAYING];
    this.bets = [this.bets[0]]; // preserve primary bet from BETTING phase; split bets cleared
    this.freeBetAmounts = [0];
    this._activeHandIdx = 0;
  }
}

module.exports = { Player, PlayerStatus };
