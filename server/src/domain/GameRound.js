const { PlayerStatus } = require('./Player');

const RoundPhase = {
  READY: 'READY',
  PLAYING: 'PLAYING',
  ENDED: 'ENDED',
};

class GameRound {
  constructor({ shoe, player, dealer, ruleSet }) {
    this._shoe = shoe;
    this._player = player;
    this._dealer = dealer;
    this._ruleSet = ruleSet;
    this._outcome = null;
    this._phase = RoundPhase.READY;
    this._dealtCards = [];
    this._actionLog = [];
  }

  start() {
    if (this._phase !== RoundPhase.READY) throw new Error('Round already started');

    this._dealTo(this._player);
    this._dealTo(this._dealer);
    this._dealTo(this._player);
    this._dealTo(this._dealer);

    this._phase = RoundPhase.PLAYING;

    const playerBJ = this._player.hand.isBlackjack();
    const dealerBJ = this._dealer.hand.isBlackjack();

    if (playerBJ || dealerBJ) {
      if (playerBJ) this._player.status = PlayerStatus.BLACKJACK;
      if (playerBJ && dealerBJ) {
        this._outcome = 'push';
      } else if (playerBJ) {
        this._outcome = 'blackjack';
      } else {
        this._outcome = 'lose';
      }
      this._endRound();
    }

    return this;
  }

  playerHit() {
    if (this._phase !== RoundPhase.PLAYING) throw new Error('Not in playing phase');
    if (this._player.status !== PlayerStatus.PLAYING) throw new Error('Player is not active');

    this._logAction('hit');
    this._dealTo(this._player);

    if (this._player.hand.isBust()) {
      this._player.status = PlayerStatus.BUST;
      this._outcome = 'lose';
      this._endRound();
    }

    return this;
  }

  playerStand() {
    if (this._phase !== RoundPhase.PLAYING) throw new Error('Not in playing phase');

    this._logAction('stand');
    this._player.status = PlayerStatus.STANDING;
    this._runDealerTurn();
    this._determineOutcome();
    this._endRound();

    return this;
  }

  _dealTo(recipient) {
    const card = this._shoe.deal();
    this._dealtCards.push(card);
    recipient.receiveCard(card);
  }

  _runDealerTurn() {
    while (this._dealer.shouldHit()) {
      this._dealTo(this._dealer);
    }
  }

  _determineOutcome() {
    const playerScore = this._player.hand.getScore();
    const dealerScore = this._dealer.hand.getScore();

    if (this._dealer.hand.isBust()) {
      this._outcome = 'win';
    } else if (playerScore > dealerScore) {
      this._outcome = 'win';
    } else if (playerScore < dealerScore) {
      this._outcome = 'lose';
    } else {
      this._outcome = 'push';
    }
  }

  _endRound() {
    this._phase = RoundPhase.ENDED;
    this._shoe.returnCards(this._dealtCards);
    this._dealtCards = [];
  }

  _logAction(action) {
    const dealerCards = this._dealer.hand.getCards();
    this._actionLog.push({
      action,
      playerCards: this._player.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards.length > 0
        ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank }
        : null,
    });
  }

  getActionLog() {
    return [...this._actionLog];
  }

  get outcome() {
    return this._outcome;
  }

  get phase() {
    return this._phase;
  }
}

module.exports = { GameRound, RoundPhase };
