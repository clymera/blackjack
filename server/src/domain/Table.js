const { Dealer } = require('./Dealer');
const { PlayerStatus } = require('./Player');

const TablePhase = {
  WAITING: 'WAITING',
  BETTING: 'BETTING',
  PLAYING: 'PLAYING',
  ROUND_RESULT: 'ROUND_RESULT',
};

class Table {
  constructor({ shoe, ruleSet, maxSeats = 6 }) {
    this._shoe = shoe;
    this._ruleSet = ruleSet;
    this._maxSeats = maxSeats;
    this._seats = new Array(maxSeats).fill(null); // index 0 → seat 1
    this._dealer = new Dealer(ruleSet);
    this._phase = TablePhase.WAITING;
    this._activeSeat = null;
    this._actionLogs = {};  // seat → [{action, playerCards, dealerUpCard}]
    this._outcomes = {};    // seat → outcome string
  }

  // ── seat management ─────────────────────────────────────────────────────────

  addPlayer(player) {
    const idx = this._seats.findIndex(s => s === null);
    if (idx === -1) return null;
    const seat = idx + 1;
    this._seats[idx] = player;
    return seat;
  }

  removePlayer(seat) {
    const player = this._seats[seat - 1];
    if (!player) return;

    if (this._phase === TablePhase.PLAYING) {
      if (player.status === PlayerStatus.PLAYING) {
        player.status = PlayerStatus.STANDING;
      }
      const wasActive = this._activeSeat === seat;
      this._seats[seat - 1] = null;
      if (wasActive) this._advanceTurn();
    } else {
      this._seats[seat - 1] = null;
    }
  }

  isFull() {
    return this._seats.every(s => s !== null);
  }

  getPlayer(seat) {
    return this._seats[seat - 1] || null;
  }

  getOccupiedSeats() {
    return this._seats
      .map((p, i) => (p !== null ? i + 1 : null))
      .filter(s => s !== null);
  }

  // ── round flow ───────────────────────────────────────────────────────────────

  startBetting() {
    if (this._phase !== TablePhase.WAITING) throw new Error('Not in WAITING phase');
    if (this.getOccupiedSeats().length === 0) throw new Error('No players at table');
    this._phase = TablePhase.BETTING;
  }

  startRound() {
    if (this._phase !== TablePhase.WAITING && this._phase !== TablePhase.BETTING)
      throw new Error('Round already in progress');
    if (this.getOccupiedSeats().length === 0) throw new Error('No players at table');

    const activeSeats = this.getOccupiedSeats().filter(s => !this._seats[s - 1].sittingOut);
    if (activeSeats.length === 0) throw new Error('No active players — all are sitting out');

    this._dealer.reset();
    this._actionLogs = {};
    this._outcomes = {};

    for (const seat of this.getOccupiedSeats()) {
      this._seats[seat - 1].reset();
      this._actionLogs[seat] = [];
    }

    // Sitting-out players are reset but not dealt in — mark them as standing so they're
    // excluded from the turn order without needing a separate status value.
    for (const seat of this.getOccupiedSeats()) {
      if (this._seats[seat - 1].sittingOut) {
        this._seats[seat - 1].status = PlayerStatus.STANDING;
      }
    }

    // Standard deal: each active player card-1, dealer card-1, each active player card-2, dealer card-2
    for (const seat of activeSeats) {
      this._seats[seat - 1].receiveCard(this._shoe.deal());
    }
    this._dealer.receiveCard(this._shoe.deal());
    for (const seat of activeSeats) {
      this._seats[seat - 1].receiveCard(this._shoe.deal());
    }
    this._dealer.receiveCard(this._shoe.deal());

    this._phase = TablePhase.PLAYING;
    this._activeSeat = activeSeats[0];
    this._skipAutoPassingSeats();
  }

  playerHit(seat) {
    this._assertTurn(seat);
    this._logAction(seat, 'hit');
    const player = this._seats[seat - 1];
    player.receiveCard(this._shoe.deal());
    if (player.hand.isBust()) {
      player.status = PlayerStatus.BUST;
      this._advanceTurn();
    }
  }

  playerStand(seat) {
    this._assertTurn(seat);
    this._logAction(seat, 'stand');
    this._seats[seat - 1].status = PlayerStatus.STANDING;
    this._advanceTurn();
  }

  newRound() {
    if (this._phase !== TablePhase.ROUND_RESULT) throw new Error('Round not finished');
    this._phase = TablePhase.WAITING;
    this._activeSeat = null;
    this._outcomes = {};
    this._actionLogs = {};
    for (const seat of this.getOccupiedSeats()) {
      this._seats[seat - 1].sittingOut = false;
    }
  }

  // ── shoe delegation ──────────────────────────────────────────────────────────

  needsReshuffle() {
    return this._shoe.needsReshuffle();
  }

  reshuffle() {
    this._shoe.shuffle();
  }

  // ── accessors ────────────────────────────────────────────────────────────────

  get phase() { return this._phase; }
  get activeSeat() { return this._activeSeat; }
  get dealer() { return this._dealer; }
  get maxSeats() { return this._maxSeats; }

  getOutcome(seat) {
    return this._outcomes[seat] || null;
  }

  getActionLog(seat) {
    return [...(this._actionLogs[seat] || [])];
  }

  // ── internal helpers ─────────────────────────────────────────────────────────

  _assertTurn(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
  }

  _skipAutoPassingSeats() {
    // Advance past any player who has an immediate blackjack
    while (this._activeSeat !== null) {
      const player = this._seats[this._activeSeat - 1];
      if (!player || player.hand.isBlackjack()) {
        if (player) player.status = PlayerStatus.BLACKJACK;
        this._advanceTurn();
      } else {
        break;
      }
    }
  }

  _advanceTurn() {
    const occupied = this.getOccupiedSeats();
    const currentIdx = occupied.indexOf(this._activeSeat);
    const next = occupied.slice(currentIdx + 1).find(s => {
      const p = this._seats[s - 1];
      return p && p.status === PlayerStatus.PLAYING;
    });

    if (next !== undefined) {
      this._activeSeat = next;
      // Check if new active player has blackjack
      const nextPlayer = this._seats[next - 1];
      if (nextPlayer && nextPlayer.hand.isBlackjack()) {
        nextPlayer.status = PlayerStatus.BLACKJACK;
        this._advanceTurn();
      }
    } else {
      this._activeSeat = null;
      this._runDealerTurn();
      this._computeOutcomes();
      this._returnCards();
      this._phase = TablePhase.ROUND_RESULT;
    }
  }

  _runDealerTurn() {
    while (this._dealer.shouldHit()) {
      const card = this._shoe.deal();
      if (!card) break;
      this._dealer.receiveCard(card);
    }
  }

  _computeOutcomes() {
    const dealerScore = this._dealer.hand.getScore();
    const dealerBJ = this._dealer.hand.isBlackjack();

    for (const seat of this.getOccupiedSeats()) {
      const player = this._seats[seat - 1];
      if (player.sittingOut) continue;
      let outcome;

      if (player.status === PlayerStatus.BLACKJACK) {
        outcome = dealerBJ ? 'push' : 'blackjack';
      } else if (player.status === PlayerStatus.BUST || dealerBJ) {
        outcome = 'lose';
      } else if (this._dealer.hand.isBust()) {
        outcome = 'win';
      } else {
        const ps = player.hand.getScore();
        outcome = ps > dealerScore ? 'win' : ps < dealerScore ? 'lose' : 'push';
      }

      this._outcomes[seat] = outcome;
    }
  }

  _returnCards() {
    const cards = [...this._dealer.hand.getCards()];
    for (const seat of this.getOccupiedSeats()) {
      cards.push(...this._seats[seat - 1].hand.getCards());
    }
    this._shoe.returnCards(cards);
  }

  _logAction(seat, action) {
    const player = this._seats[seat - 1];
    const dealerCards = this._dealer.hand.getCards();
    this._actionLogs[seat].push({
      action,
      playerCards: player.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards[0]
        ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank }
        : null,
    });
  }
}

module.exports = { Table, TablePhase };
