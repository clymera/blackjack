const { Hand } = require('./Hand');
const { Dealer } = require('./Dealer');
const { PlayerStatus } = require('./Player');
const { StandardVariant } = require('./StandardVariant');

const MAX_SPLIT_HANDS = 4;

const TablePhase = {
  WAITING: 'WAITING',
  BETTING: 'BETTING',
  PLAYING: 'PLAYING',
  ROUND_RESULT: 'ROUND_RESULT',
};

class Table {
  constructor({ shoe, ruleSet, maxSeats = 6, variant }) {
    this._variant = variant || new StandardVariant();
    this._shoe = shoe;
    this._baseRuleSet = ruleSet; // kept so setVariant can re-apply modifyRuleSet cleanly
    this._ruleSet = this._variant.modifyRuleSet(ruleSet);
    this._maxSeats = maxSeats;
    this._seats = new Array(maxSeats).fill(null); // index 0 → seat 1
    this._dealer = new Dealer(this._ruleSet);
    this._phase = TablePhase.WAITING;
    this._activeSeat = null;
    this._holeCardTier = null; // "small"|"medium"|"high"|null — set after peek, no BJ
    this._actionLogs = {};  // seat → [{action, playerCards, dealerUpCard}]
    this._outcomes = {};    // seat → outcome[] (one per hand)
    this._switchDecided = {};  // seat → true when player decided switch/keep (Blackjack Switch)
    this._switchHappened = {}; // seat → boolean: true if player switched cards
    this._switchLog = {};   // seat → {action, hand0Cards, hand1Cards, dealerUpCard}
    this._zapDecided = {};  // seat → true when player decided zap/decline (Zappit)
    this._zapHappened = {}; // seat → boolean: true if player zapped their hand
    this._zapLog = {};      // seat → {action, cards, dealerUpCard}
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
    this._holeCardTier = null;
    this._actionLogs = {};
    this._outcomes = {};
    this._switchDecided = {};
    this._switchHappened = {};
    this._switchLog = {};
    this._zapDecided = {};
    this._zapHappened = {};
    this._zapLog = {};

    const handCount = this._variant.getInitialHandCount();
    for (const seat of this.getOccupiedSeats()) {
      const player = this._seats[seat - 1];
      const savedBets = handCount > 1 ? [...player.bets] : null;
      player.reset();
      this._actionLogs[seat] = [];
      // Multi-hand variants (e.g. Blackjack Switch): restore extra hands and their bets.
      // Bets were set during BETTING phase but player.reset() only preserves bets[0].
      if (handCount > 1 && !player.sittingOut) {
        for (let h = 1; h < handCount; h++) {
          player.hands.push(new Hand());
          player.handStatuses.push(PlayerStatus.PLAYING);
          player.bets[h] = savedBets?.[h] ?? 0;
          player.freeBetAmounts[h] = 0;
        }
      }
    }

    // Sitting-out players are reset but not dealt in — exclude from turn order.
    for (const seat of this.getOccupiedSeats()) {
      if (this._seats[seat - 1].sittingOut) {
        this._seats[seat - 1].status = PlayerStatus.STANDING;
      }
    }

    // Deal initial cards. For multi-hand players, deal one card to each hand per round.
    // Dealer always gets two (one face-up, one hole card).
    for (const seat of activeSeats) {
      for (const hand of this._seats[seat - 1].hands) hand.addCard(this._shoe.deal());
    }
    this._dealer.receiveCard(this._shoe.deal());
    if (this._variant.getInitialPlayerCards() >= 2) {
      for (const seat of activeSeats) {
        for (const hand of this._seats[seat - 1].hands) hand.addCard(this._shoe.deal());
      }
    }
    this._dealer.receiveCard(this._shoe.deal()); // hole card

    // Pre-mark player blackjacks (all hands) before the dealer peek so outcomes
    // are correct if the dealer also has blackjack.
    for (const seat of activeSeats) {
      const player = this._seats[seat - 1];
      player.hands.forEach((hand, i) => {
        if (hand.isBlackjack()) player.handStatuses[i] = PlayerStatus.BLACKJACK;
      });
    }

    // Always reveal hole card tier — variants that don't support it return null (no-op).
    const holeCard = this._dealer.hand.getCards()[1];
    if (holeCard) this._holeCardTier = this._variant.getHoleCardTier(holeCard);

    // Zappit: players decide zap/decline on every eligible hand before the
    // dealer peek runs. Reported as PLAYING (same trick as the switch phase)
    // so the client's existing turn/inactivity handling applies unchanged.
    if (this._variant.requiresZapPhase()) {
      this._phase = TablePhase.PLAYING;
      this._activeSeat = activeSeats[0] ?? null;
      this._advanceZapDecision();
      return;
    }

    this._peekThenEnterPlaying();
  }

  // Peek for blackjack when the variant requires it (default: Ace or 10-value
  // upcard), then enter normal play. Called directly from startRound() for
  // variants without a zap phase, or once every zap decision is made.
  _peekThenEnterPlaying() {
    const activeSeats = this.getOccupiedSeats().filter(s => !this._seats[s - 1].sittingOut);
    const dealerUpCard = this._dealer.hand.getCards()[0];
    if (dealerUpCard && this._variant.shouldPeek(dealerUpCard)) {
      if (this._dealer.hand.isBlackjack()) {
        this._activeSeat = null;
        this._phase = TablePhase.ROUND_RESULT;
        this._computeOutcomes();
        this._returnCards();
        return;
      }
    }

    this._enterPlaying(activeSeats);
  }

  playerHit(seat) {
    this._assertTurn(seat);
    this._logAction(seat, 'hit');
    const player = this._seats[seat - 1];
    player.receiveCard(this._shoe.deal());
    if (player.hand.isBust()) {
      player.handStatuses[player._activeHandIdx] = PlayerStatus.BUST;
      this._advanceHand();
    }
  }

  playerStand(seat) {
    this._assertTurn(seat);
    this._logAction(seat, 'stand');
    const player = this._seats[seat - 1];
    player.handStatuses[player._activeHandIdx] = PlayerStatus.STANDING;
    this._advanceHand();
  }

  playerDoubleDown(seat) {
    this._assertTurn(seat);
    const player = this._seats[seat - 1];
    const handIdx = player._activeHandIdx;
    const hand = player.hands[handIdx];
    if (!this._variant.canDoubleDown(hand)) {
      throw new Error('Double down not available');
    }
    // Check BEFORE dealing — standsAfterDouble inspects the pre-card hand state.
    const standAfter = this._variant.standsAfterDouble(hand);
    this._logAction(seat, 'doubleDown');
    player.receiveCard(this._shoe.deal());
    const newHand = player.hands[handIdx];
    if (newHand.isBust()) {
      player.handStatuses[handIdx] = PlayerStatus.BUST;
      this._advanceHand();
    } else if (newHand.isBlackjack()) {
      // A double that produces a 2-card natural 21 is a blackjack regardless of variant.
      player.handStatuses[handIdx] = PlayerStatus.BLACKJACK;
      this._advanceHand();
    } else if (standAfter) {
      player.handStatuses[handIdx] = PlayerStatus.STANDING;
      this._advanceHand();
    }
    // else: variant allows continued play (DDM re-double) — hand stays PLAYING
  }

  playerSplit(seat) {
    this._assertTurn(seat);
    const player = this._seats[seat - 1];
    const handIdx = player._activeHandIdx;
    const hand = player.hands[handIdx];
    if (!this._variant.canSplit(hand)) throw new Error('Split not available for this variant');
    const cards = hand.getCards();
    if (cards.length !== 2) throw new Error('Split requires exactly two cards');
    if (cards[0].rank !== cards[1].rank) throw new Error('Split requires a matching pair');
    if (player.hands.length >= MAX_SPLIT_HANDS) throw new Error(`Cannot exceed ${MAX_SPLIT_HANDS} hands`);

    // Log BEFORE modification so the snapshot captures the original pair
    this._logAction(seat, 'split');

    const firstCard = new Hand();
    firstCard.addCard(cards[0]);
    const secondCard = new Hand();
    secondCard.addCard(cards[1]);

    // Determine if this split is a free split before modifying the hand arrays.
    const isFree = this._variant.isFreeSplit(hand);
    const originalBet = player.bets[handIdx];

    // Replace active hand; insert the new hand right after it (preserves play order)
    player.hands[handIdx] = firstCard;
    player.hands.splice(handIdx + 1, 0, secondCard);
    player.handStatuses.splice(handIdx + 1, 0, PlayerStatus.PLAYING);
    player.bets.splice(handIdx + 1, 0, originalBet);
    // Free split: new hand's entire bet is a free-bet token (no chips deducted).
    // Real split: new hand has no free-bet component.
    player.freeBetAmounts.splice(handIdx + 1, 0, isFree ? originalBet : 0);

    // Deal second card to the active hand only. Subsequent hands receive their
    // second card when play advances to them — standard casino procedure.
    player.hands[handIdx].addCard(this._shoe.deal());
    // Some variants (e.g. Down Under split aces) require immediate auto-stand
    // after receiving one card. Advance past this hand if so.
    if (this._variant.autoStandAfterSplitCard(player.hands[handIdx])) {
      player.handStatuses[handIdx] = PlayerStatus.STANDING;
      this._advanceHand();
    }
    // _activeHandIdx stays at handIdx — play current hand first (unless advanced above)
  }

  // ── switch phase ─────────────────────────────────────────────────────────────

  // Returns true if this seat can currently make a switch/keep decision.
  canSwitch(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    const player = this._seats[seat - 1];
    if (!player || player.sittingOut) return false;
    return this._variant.requiresSwitchPhase() && this._switchDecided[seat] !== true;
  }

  // Swap the second card dealt to each of the player's two hands.
  playerSwitch(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
    if (!this._variant.requiresSwitchPhase()) throw new Error('Switch not available in this variant');
    if (this._switchDecided[seat] === true) throw new Error('Already decided');

    const player = this._seats[seat - 1];
    if (!player) throw new Error('No player at seat');

    const h0 = player.hands[0].getCards();
    const h1 = player.hands[1].getCards();
    const dealerCards = this._dealer.hand.getCards();
    this._switchLog[seat] = {
      action: 'switch',
      hand0Cards: h0.map(c => ({ suit: c.suit, rank: c.rank })),
      hand1Cards: h1.map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards[0] ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank } : null,
    };
    const newHand0 = new Hand();
    newHand0.addCard(h0[0]);
    newHand0.addCard(h1[1]);
    const newHand1 = new Hand();
    newHand1.addCard(h1[0]);
    newHand1.addCard(h0[1]);
    player.hands[0] = newHand0;
    player.hands[1] = newHand1;

    // Reset statuses so _skipAutoPassingSeats re-evaluates after the swap.
    player.handStatuses[0] = PlayerStatus.PLAYING;
    player.handStatuses[1] = PlayerStatus.PLAYING;

    this._switchHappened[seat] = true;
    this._switchDecided[seat] = true;
    // Re-evaluate auto-passing hands now that cards may have changed.
    this._skipAutoPassingSeats();
  }

  // Keep second cards as dealt (no swap).
  playerKeepCards(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
    if (!this._variant.requiresSwitchPhase()) throw new Error('Switch not available in this variant');
    if (this._switchDecided[seat] === true) throw new Error('Already decided');

    const player = this._seats[seat - 1];
    if (!player) throw new Error('No player at seat');

    const h0 = player.hands[0].getCards();
    const h1 = player.hands[1].getCards();
    const dealerCards = this._dealer.hand.getCards();
    this._switchLog[seat] = {
      action: 'keep',
      hand0Cards: h0.map(c => ({ suit: c.suit, rank: c.rank })),
      hand1Cards: h1.map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards[0] ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank } : null,
    };

    this._switchHappened[seat] = false;
    this._switchDecided[seat] = true;
    // Re-evaluate auto-passing hands (pre-marked BJ statuses apply now that decision is made).
    this._skipAutoPassingSeats();
  }

  getSwitchDecisions() {
    return { ...this._switchDecided };
  }

  getSwitchLog(seat) {
    return this._switchLog[seat] ?? null;
  }

  // ── zap phase (Zappit) ───────────────────────────────────────────────────────

  // Returns true if this seat can currently make a zap/decline decision.
  canZap(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    if (this._zapDecided[seat] === true) return false;
    const player = this._seats[seat - 1];
    if (!player || player.sittingOut) return false;
    return this._variant.canZap(player.hand);
  }

  // Replace the seat's two dealt cards with two fresh cards from the shoe.
  playerZap(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
    if (!this._variant.requiresZapPhase()) throw new Error('Zap not available in this variant');
    if (this._zapDecided[seat] === true) throw new Error('Already decided');
    const player = this._seats[seat - 1];
    if (!player) throw new Error('No player at seat');
    if (!this._variant.canZap(player.hand)) throw new Error('Hand not eligible to zap');

    const oldCards = player.hand.getCards();
    const dealerCards = this._dealer.hand.getCards();
    this._zapLog[seat] = {
      action: 'zap',
      cards: oldCards.map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards[0] ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank } : null,
    };
    this._shoe.returnCards(oldCards);

    const newHand = new Hand();
    newHand.addCard(this._shoe.deal());
    newHand.addCard(this._shoe.deal());
    player.hands[0] = newHand;
    if (newHand.isBlackjack()) player.handStatuses[0] = PlayerStatus.BLACKJACK;

    this._zapHappened[seat] = true;
    this._zapDecided[seat] = true;
    this._advanceZapDecision();
  }

  // Keep the seat's dealt cards as-is (decline the zap).
  playerDeclineZap(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
    if (!this._variant.requiresZapPhase()) throw new Error('Zap not available in this variant');
    if (this._zapDecided[seat] === true) throw new Error('Already decided');
    const player = this._seats[seat - 1];
    if (!player) throw new Error('No player at seat');

    const cards = player.hand.getCards();
    const dealerCards = this._dealer.hand.getCards();
    this._zapLog[seat] = {
      action: 'decline',
      cards: cards.map(c => ({ suit: c.suit, rank: c.rank })),
      dealerUpCard: dealerCards[0] ? { suit: dealerCards[0].suit, rank: dealerCards[0].rank } : null,
    };

    this._zapHappened[seat] = false;
    this._zapDecided[seat] = true;
    this._advanceZapDecision();
  }

  getZapDecisions() {
    return { ...this._zapDecided };
  }

  // Returns true if this seat's zap decision resulted in a redraw.
  didZap(seat) {
    return this._zapHappened[seat] === true;
  }

  getZapLog(seat) {
    return this._zapLog[seat] ?? null;
  }

  // Advances through occupied, active (non-sitting-out) seats, stopping on the
  // next one that still needs a zap/decline decision. Auto-decides (no zap)
  // for any seat whose hand isn't eligible. Once every seat has decided,
  // proceeds to the dealer peek and normal play.
  _advanceZapDecision() {
    while (this._activeSeat !== null) {
      const seat = this._activeSeat;
      const player = this._seats[seat - 1];
      if (!player || player.sittingOut || this._zapDecided[seat] === true) {
        this._moveZapSeatPointer();
        continue;
      }
      if (!this._variant.canZap(player.hand)) {
        this._zapDecided[seat] = true;
        this._zapHappened[seat] = false;
        this._moveZapSeatPointer();
        continue;
      }
      return; // this seat must decide
    }
    this._peekThenEnterPlaying();
  }

  // Moves _activeSeat to the next occupied, non-sitting-out seat (or null).
  // Pure pointer advance — callers loop via _advanceZapDecision().
  _moveZapSeatPointer() {
    const occupied = this.getOccupiedSeats().filter(s => !this._seats[s - 1].sittingOut);
    const idx = occupied.indexOf(this._activeSeat);
    const next = occupied[idx + 1];
    this._activeSeat = next !== undefined ? next : null;
  }

  newRound() {
    if (this._phase !== TablePhase.ROUND_RESULT) throw new Error('Round not finished');
    this._phase = TablePhase.WAITING;
    this._activeSeat = null;
    this._holeCardTier = null;
    this._outcomes = {};
    this._actionLogs = {};
    this._switchDecided = {};
    this._switchHappened = {};
    this._switchLog = {};
    this._zapDecided = {};
    this._zapHappened = {};
    this._zapLog = {};
    for (const seat of this.getOccupiedSeats()) {
      this._seats[seat - 1].sittingOut = false;
    }
  }

  // Reset to WAITING from any phase when all players have left.
  // Reshuffles the shoe so the next session starts with a fresh count.
  resetToWaiting() {
    this._phase = TablePhase.WAITING;
    this._activeSeat = null;
    this._holeCardTier = null;
    this._outcomes = {};
    this._actionLogs = {};
    this._switchDecided = {};
    this._switchHappened = {};
    this._switchLog = {};
    this._zapDecided = {};
    this._zapHappened = {};
    this._zapLog = {};
    this._shoe.shuffle();
  }

  // ── availability flags ───────────────────────────────────────────────────────

  canDoubleDown(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    const player = this._seats[seat - 1];
    if (!player) return false;
    const hand = player.hands[player._activeHandIdx];
    return this._variant.canDoubleDown(hand);
  }

  canAffordDouble(seat) {
    if (!this.canDoubleDown(seat)) return false;
    // Free doubles cost no chips
    if (this.isFreeDouble(seat)) return true;
    const player = this._seats[seat - 1];
    return player.chipBalance >= player.bets[player._activeHandIdx];
  }

  // Returns true when the current double action would be a free double (no chip cost).
  isFreeDouble(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    const player = this._seats[seat - 1];
    if (!player) return false;
    const hand = player.hands[player._activeHandIdx];
    return this._variant.isFreeDouble(hand);
  }

  canSplit(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    const player = this._seats[seat - 1];
    if (!player) return false;
    if (player.hands.length >= MAX_SPLIT_HANDS) return false;
    const hand = player.hands[player._activeHandIdx];
    if (!this._variant.canSplit(hand)) return false;
    const cards = hand.getCards();
    if (cards.length !== 2) return false;
    if (cards[0].rank !== cards[1].rank) return false;
    return true;
  }

  canAffordSplit(seat) {
    if (!this.canSplit(seat)) return false;
    // Free splits cost no chips
    if (this.isFreeSplit(seat)) return true;
    const player = this._seats[seat - 1];
    return player.chipBalance >= player.bets[player._activeHandIdx];
  }

  // Returns true when the current split action would be a free split (no chip cost).
  isFreeSplit(seat) {
    if (this._phase !== TablePhase.PLAYING) return false;
    if (seat !== this._activeSeat) return false;
    const player = this._seats[seat - 1];
    if (!player) return false;
    const hand = player.hands[player._activeHandIdx];
    return this._variant.isFreeSplit(hand);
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
  get variant() { return this._variant; }
  get holeCardTier() { return this._holeCardTier; }

  // Swap the active variant. Only allowed when table is WAITING with no seated players.
  setVariant(variant) {
    if (this._phase !== TablePhase.WAITING) throw new Error('Cannot change variant while game is in progress');
    if (this.getOccupiedSeats().length > 0) throw new Error('Cannot change variant with players seated');
    this._variant = variant;
    this._ruleSet = variant.modifyRuleSet(this._baseRuleSet);
    this._dealer = new Dealer(this._ruleSet);
  }

  // Returns the first hand's outcome for backwards compat.
  getOutcome(seat) {
    const outcomes = this._outcomes[seat];
    return outcomes ? outcomes[0] : null;
  }

  // Returns all outcomes (one per hand) for a seat.
  getOutcomes(seat) {
    return this._outcomes[seat] || null;
  }

  getActionLog(seat) {
    return [...(this._actionLogs[seat] || [])];
  }

  // ── internal helpers ─────────────────────────────────────────────────────────

  _assertTurn(seat) {
    if (this._phase !== TablePhase.PLAYING) throw new Error('Not in playing phase');
    if (seat !== this._activeSeat) throw new Error('Not this player\'s turn');
    if (this._variant.requiresSwitchPhase() && this._switchDecided[seat] !== true) {
      throw new Error('Must decide to switch or keep cards first');
    }
    if (this._variant.requiresZapPhase() && this._zapDecided[seat] !== true) {
      throw new Error('Must decide to zap or decline first');
    }
  }

  _enterPlaying(activeSeats) {
    this._phase = TablePhase.PLAYING;
    this._activeSeat = activeSeats[0];
    this._skipAutoPassingSeats();
  }

  _skipAutoPassingSeats() {
    // Advance past any hand that doesn't need player action.
    // Uses _advanceHand() (not _advanceTurn()) so multi-hand players (Blackjack Switch)
    // only skip the completed hand, not the entire player.
    while (this._activeSeat !== null) {
      const seat = this._activeSeat;
      // Stop if switch/keep decision is still pending for this player — they must
      // decide first before any auto-skip logic applies.
      if (this._variant.requiresSwitchPhase() && this._switchDecided[seat] !== true) break;
      const player = this._seats[seat - 1];
      if (!player) { this._advanceTurn(); break; }
      const handIdx = player._activeHandIdx;
      const handStatus = player.handStatuses[handIdx];
      // Hand needs player action: still PLAYING and not a natural blackjack.
      if (handStatus === PlayerStatus.PLAYING && !player.hand.isBlackjack()) break;
      // Auto-mark new blackjack if status not yet set (e.g. the hand was reset
      // during playerSwitch and re-evaluated here).
      if (player.hand.isBlackjack() && handStatus === PlayerStatus.PLAYING) {
        player.handStatuses[handIdx] = PlayerStatus.BLACKJACK;
      }
      // Advance within this player's hands first; only leaves the seat when all done.
      this._advanceHand();
    }
  }

  // Advance within the current player's hands; only move seat when all hands done.
  _advanceHand() {
    const seat = this._activeSeat;
    const player = this._seats[seat - 1];
    const nextHandIdx = player._activeHandIdx + 1;

    if (nextHandIdx < player.hands.length &&
        player.handStatuses[nextHandIdx] === PlayerStatus.PLAYING) {
      player._activeHandIdx = nextHandIdx;
      const nextHand = player.hands[nextHandIdx];
      // Deal the deferred second card if this hand only has one card (split hand)
      if (nextHand.getCards().length === 1) {
        nextHand.addCard(this._shoe.deal());
        // Auto-stand if variant requires it (e.g. split aces in Down Under).
        if (this._variant.autoStandAfterSplitCard(nextHand)) {
          player.handStatuses[nextHandIdx] = PlayerStatus.STANDING;
          this._advanceHand();
          return;
        }
      }
      // Auto-skip BJ hands when the variant requests it (e.g. switched-to-BJ in
      // Blackjack Switch). Default: false, so standard split BJ is not auto-skipped.
      if (this._variant.autoPassBJHand(nextHand)) {
        player.handStatuses[nextHandIdx] = PlayerStatus.BLACKJACK;
        this._advanceHand();
        return;
      }
    } else {
      this._advanceTurn();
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
      const nextPlayer = this._seats[next - 1];
      // Don't auto-skip if the next player still needs to decide switch/keep.
      const switchPending = this._variant.requiresSwitchPhase() && this._switchDecided[next] !== true;
      if (!switchPending && nextPlayer && nextPlayer.hand.isBlackjack()) {
        nextPlayer.handStatuses[nextPlayer._activeHandIdx] = PlayerStatus.BLACKJACK;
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
    const dealerBust = this._dealer.hand.isBust();
    const dealerUpCard = this._dealer.hand.getCards()[0];

    for (const seat of this.getOccupiedSeats()) {
      const player = this._seats[seat - 1];
      if (player.sittingOut) continue;
      const switchHappened = this._switchHappened[seat] ?? false;
      const zapHappened = this._zapHappened[seat] ?? false;

      this._outcomes[seat] = player.hands.map((hand, i) =>
        this._variant.computeOutcome({
          handStatus: player.handStatuses[i],
          playerScore: hand.getScore(),
          dealerScore,
          dealerBJ,
          dealerBust,
          switchHappened,
          zapHappened,
          dealerUpCard,
        })
      );
    }
  }

  _returnCards() {
    const cards = [...this._dealer.hand.getCards()];
    for (const seat of this.getOccupiedSeats()) {
      const player = this._seats[seat - 1];
      for (const hand of player.hands) {
        cards.push(...hand.getCards());
      }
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
