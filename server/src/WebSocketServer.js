const ws = require('ws');
const { Player, PlayerStatus } = require('./domain/Player');
const { Hand } = require('./domain/Hand');
const { Card } = require('./domain/Card');
const { TablePhase } = require('./domain/Table');
const { BasicStrategyAdvisor } = require('./domain/BasicStrategyAdvisor');
const { BettingService } = require('./domain/BettingService');
const { registry } = require('./domain/VariantRegistry');

const VALID_BUY_AMOUNTS = [100, 500, 1000];
const BUY_CHIPS_VALID_PHASES = [TablePhase.WAITING, TablePhase.BETTING, TablePhase.ROUND_RESULT];
const HEARTBEAT_INTERVAL = 30000;
const MAX_CHAT_HISTORY = 20;
const MAX_CHAT_MESSAGE_LENGTH = 200;

class WebSocketServer {
  constructor({ httpServer, tableManager }) {
    this._tm = tableManager;
    this._advisor = new BasicStrategyAdvisor();
    this._betting = new BettingService();
    this._chatHistory = [];
    this._wss = new ws.WebSocketServer({ server: httpServer });
    this._wss.on('connection', (socket) => this._onConnection(socket));

    // Ping every client periodically; terminate any that stop responding.
    // .unref() prevents the interval from keeping the process alive when all
    // other handles (e.g. the HTTP server) have closed — important for tests.
    setInterval(() => {
      this._wss.clients.forEach((client) => {
        if (!client.isAlive) return client.terminate();
        client.isAlive = false;
        client.ping();
      });
    }, HEARTBEAT_INTERVAL).unref();
  }

  _onConnection(socket) {
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('message', (data) => this._onMessage(socket, data));
    socket.on('close', () => this._onDisconnect(socket));
  }

  _onMessage(socket, data) {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch (_e) {
      return this._tm.sendError(socket, 'Invalid JSON.');
    }

    if (!msg.type || !msg.event) {
      return this._tm.sendError(socket, 'Message must have type and event fields.');
    }
    if (msg.type !== 'ACTION') {
      return this._tm.sendError(socket, `Invalid message type: "${msg.type}". Expected "ACTION".`);
    }

    const payload = msg.payload || {};

    switch (msg.event) {
    case 'JOIN':               return this._handleJoin(socket, payload);
    case 'HIT':                return this._handleHit(socket);
    case 'STAND':              return this._handleStand(socket);
    case 'DOUBLE_DOWN':        return this._handleDoubleDown(socket);
    case 'SPLIT':              return this._handleSplit(socket);
    case 'NEW_ROUND':          return this._handleNewRound(socket);
    case 'BUY_CHIPS':          return this._handleBuyChips(socket, payload);
    case 'PLACE_BET':          return this._handlePlaceBet(socket, payload);
    case 'SIT_OUT':            return this._handleSitOut(socket);
    case 'HINT_REQUEST':       return this._handleHintRequest(socket);
    case 'SWITCH_CARDS':        return this._handleSwitchCards(socket);
    case 'KEEP_CARDS':          return this._handleKeepCards(socket);
    case 'SWITCH_HINT_REQUEST': return this._handleSwitchHintRequest(socket);
    case 'CHAT':                return this._handleChat(socket, payload);
    case 'LEAVE':               return this._handleLeave(socket);
    default:
      return this._tm.sendError(socket, `Unknown event: "${msg.event}".`);
    }
  }

  _onDisconnect(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat !== null) {
      const wasFull = this._tm.table.isFull();
      this._tm.table.removePlayer(seat);
      this._tm.removeConnection(socket);
      this._tm.broadcast('PLAYER_LEFT', { seat });
      const table = this._tm.table;
      const phase = table.phase;

      if (table.getOccupiedSeats().length === 0 && phase !== TablePhase.WAITING) {
        table.resetToWaiting();
        this._chatHistory = [];
      } else if (phase === TablePhase.PLAYING) {
        this._broadcastGameState();
      } else if (phase === TablePhase.BETTING) {
        this._broadcastGameState();
        if (this._allBetsPlaced()) this._startRound();
      }

      // Push TABLE_STATUS to lobby clients when the table empties (so a
      // departed player waiting in the lobby sees the table is now free) or
      // when the table drops below max capacity (so lobby clients that were
      // blocked know they can now join).
      if (table.getOccupiedSeats().length === 0 || wasFull) {
        this._broadcastTableStatus();
      }
    }
  }

  _handleLeave(socket) {
    this._onDisconnect(socket);
    this._tm.send(socket, 'LEFT', {});
  }

  // ── handlers ─────────────────────────────────────────────────────────────────

  _handleJoin(socket, { name, variant }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      return this._tm.sendError(socket, 'JOIN requires a non-empty name.');
    }

    const table = this._tm.table;

    if (table.isFull()) {
      return this._tm.send(socket, 'TABLE_FULL', { message: 'Table is full.' });
    }

    // First joiner may request a variant while the table is still empty.
    const wasEmpty = table.getOccupiedSeats().length === 0;
    if (variant && table.phase === TablePhase.WAITING && wasEmpty) {
      const v = registry.get(variant);
      if (v) table.setVariant(v);
    }

    const player = new Player(name.trim());
    const seat = table.addPlayer(player);
    if (seat === null) {
      return this._tm.send(socket, 'TABLE_FULL', { message: 'Table is full.' });
    }

    this._tm.addConnection(socket, seat);

    this._tm.send(socket, 'JOINED', {
      seat,
      name: player.name,
      players: this._serializePlayers(),
      shoeInfo: this._shoeInfo(),
      chatHistory: [...this._chatHistory],
    });

    this._tm.broadcastExcept(socket, 'PLAYER_JOINED', { seat, name: player.name });
    // Notify lobby clients when the table first becomes occupied (so they see the
    // chosen variant and updated count) or when it hits capacity (so they know
    // they can no longer join).
    if (wasEmpty || table.isFull()) this._broadcastTableStatus();

    if (table.phase === TablePhase.WAITING) {
      table.startBetting();
      this._broadcastGameState();
    } else if (table.phase === TablePhase.BETTING) {
      this._tm.send(socket, 'GAME_STATE', this._buildGameState());
    } else {
      // PLAYING or ROUND_RESULT — new player spectates current round, joins next
      if (table.phase === TablePhase.PLAYING) {
        // Mark as sitting out so they're excluded from the active turn order
        const p = table.getPlayer(seat);
        p.sittingOut = true;
        p.status = PlayerStatus.STANDING;
      }
      this._tm.send(socket, 'GAME_STATE', this._buildGameState());
    }
  }

  _handleHit(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');

    table.playerHit(seat);

    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _handleStand(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');

    table.playerStand(seat);

    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _handleDoubleDown(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');
    if (!table.canDoubleDown(seat)) {
      return this._tm.sendError(socket, 'Double down not available.');
    }
    if (!table.canAffordDouble(seat)) {
      return this._tm.sendError(socket, 'Insufficient chips to double down.');
    }

    const player = table.getPlayer(seat);
    if (table.isFreeDouble(seat)) {
      this._betting.freeDoubleDown(player);
    } else {
      this._betting.doubleDown(player);
    }

    table.playerDoubleDown(seat);

    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _handleSplit(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');
    if (!table.canSplit(seat)) {
      return this._tm.sendError(socket, 'Split not available.');
    }
    if (!table.canAffordSplit(seat)) {
      return this._tm.sendError(socket, 'Insufficient chips to split.');
    }

    const player = table.getPlayer(seat);
    try {
      if (table.isFreeSplit(seat)) {
        this._betting.placeFreeSplitBet(player);
      } else {
        this._betting.placeSplitBet(player);
      }
    } catch (err) {
      return this._tm.sendError(socket, err.message);
    }

    table.playerSplit(seat);
    this._broadcastGameState();
  }

  _handleNewRound(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.ROUND_RESULT) {
      return this._tm.sendError(socket, 'Round is still in progress.');
    }

    table.newRound();
    table.startBetting();
    this._broadcastGameState();
  }

  _handleBuyChips(socket, { amount }) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (!BUY_CHIPS_VALID_PHASES.includes(table.phase)) {
      return this._tm.send(socket, 'PHASE_ERROR', {
        message: 'BUY_CHIPS is not valid during active play.',
        currentPhase: table.phase,
      });
    }

    if (!VALID_BUY_AMOUNTS.includes(amount)) {
      return this._tm.sendError(socket, `Invalid chip amount. Choose from: ${VALID_BUY_AMOUNTS.join(', ')}.`);
    }

    const player = table.getPlayer(seat);
    this._betting.buyChips(player, amount);
    this._broadcastGameState();
  }

  _handlePlaceBet(socket, { amount }) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.BETTING) {
      return this._tm.send(socket, 'PHASE_ERROR', {
        message: 'PLACE_BET is only valid during the betting phase.',
        currentPhase: table.phase,
      });
    }

    const player = table.getPlayer(seat);
    try {
      this._betting.placeBet(player, amount);
    } catch (err) {
      return this._tm.sendError(socket, err.message);
    }

    // Blackjack Switch requires a second equal bet on the player's second hand.
    if (table.variant.requiresSwitchPhase()) {
      try {
        this._betting.placeSwitchSecondBet(player, amount);
      } catch (err) {
        // Roll back the first bet.
        player.chipBalance += amount;
        player.bets[0] = 0;
        return this._tm.sendError(socket, `Blackjack Switch requires chips for two equal bets (${amount * 2} total). ${err.message}`);
      }
    }

    if (this._allBetsPlaced()) {
      this._startRound();
    } else {
      this._broadcastGameState();
    }
  }

  _handleSitOut(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.BETTING) {
      return this._tm.send(socket, 'PHASE_ERROR', {
        message: 'SIT_OUT is only valid during the betting phase.',
        currentPhase: table.phase,
      });
    }

    const remainingActive = table.getOccupiedSeats().filter(s => {
      const p = table.getPlayer(s);
      return s !== seat && !p.sittingOut;
    });
    if (remainingActive.length === 0) {
      return this._tm.sendError(socket, 'At least one player must bet. Cannot sit out.');
    }

    table.getPlayer(seat).sittingOut = true;

    if (this._allBetsPlaced()) {
      this._startRound();
    } else {
      this._broadcastGameState();
    }
  }

  _handleHintRequest(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');

    const player = table.getPlayer(seat);
    const dealerUpCard = table.dealer.hand.getCards()[0];
    if (!dealerUpCard) return this._tm.sendError(socket, 'Dealer has no visible card.');

    const advisor = this._tm.table.variant.getAdvisor(this._tm.table.holeCardTier) || this._advisor;
    const isFreeHand = (player.freeBetAmounts?.[player._activeHandIdx] ?? 0) > 0;
    const action = advisor.getRecommendation(player.hand, dealerUpCard, isFreeHand);
    const reasoning = this._buildReasoning(player.hand, dealerUpCard, advisor, isFreeHand);
    this._tm.send(socket, 'HINT_RESPONSE', { action, reasoning });
  }

  _handleSwitchCards(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) {
      return this._tm.sendError(socket, 'SWITCH_CARDS is only valid during the playing phase.');
    }
    if (!table.canSwitch(seat)) {
      if (table.getSwitchDecisions()[seat] === true) {
        return this._tm.sendError(socket, 'Already decided for this round.');
      }
      return this._tm.sendError(socket, 'Not your turn.');
    }
    table.playerSwitch(seat);
    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _handleKeepCards(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) {
      return this._tm.sendError(socket, 'KEEP_CARDS is only valid during the playing phase.');
    }
    if (!table.canSwitch(seat)) {
      if (table.getSwitchDecisions()[seat] === true) {
        return this._tm.sendError(socket, 'Already decided for this round.');
      }
      return this._tm.sendError(socket, 'Not your turn.');
    }
    table.playerKeepCards(seat);
    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _handleSwitchHintRequest(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
    // Switch hint is available to any player during PLAYING as long as they haven't
    // yet made their switch/keep decision. No active-seat restriction.
    if (table.phase !== TablePhase.PLAYING) {
      return this._tm.sendError(socket, 'Switch hint only available during the playing phase.');
    }
    if (!table.variant.requiresSwitchPhase()) {
      return this._tm.sendError(socket, 'Switch not available in this variant.');
    }
    if (table.getSwitchDecisions()[seat] === true) {
      return this._tm.sendError(socket, 'Already decided for this round.');
    }
    const player = table.getPlayer(seat);
    if (!player || player.hands.length < 2) {
      return this._tm.sendError(socket, 'Player does not have two hands.');
    }
    const dealerUpCard = table.dealer.hand.getCards()[0];
    if (!dealerUpCard) {
      return this._tm.send(socket, 'HINT_RESPONSE', { action: null, reasoning: 'No dealer card visible.', label: 'Switch Hint' });
    }
    const advisor = table.variant.getAdvisor(table.holeCardTier);
    if (!advisor || typeof advisor.getSwitchRecommendation !== 'function') {
      return this._tm.send(socket, 'HINT_RESPONSE', { action: null, reasoning: 'Switch strategy not available.', label: 'Switch Hint' });
    }
    const { action, reasoning } = advisor.getSwitchRecommendation(player.hands[0], player.hands[1], dealerUpCard);
    this._tm.send(socket, 'HINT_RESPONSE', { action, reasoning, label: 'Switch Hint' });
  }

  _handleChat(socket, { message }) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    if (!message || typeof message !== 'string' || !message.trim()) {
      return this._tm.sendError(socket, 'Chat message cannot be empty.');
    }

    const text = message.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
    const player = this._tm.table.getPlayer(seat);
    const entry = { seat, name: player.name, message: text, timestamp: Date.now() };

    this._chatHistory.push(entry);
    if (this._chatHistory.length > MAX_CHAT_HISTORY) this._chatHistory.shift();

    this._tm.broadcast('CHAT_MESSAGE', entry);
  }

  // ── round lifecycle ───────────────────────────────────────────────────────────

  _startRound() {
    const table = this._tm.table;

    if (table.needsReshuffle()) {
      table.reshuffle();
      this._tm.broadcast('SHOE_RESHUFFLED', { cardsRemaining: table._shoe.totalCards() });
    }

    table.startRound();

    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();
    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) this._broadcastRoundResult();
  }

  _settleRound() {
    // Snapshot the round result (including bets) BEFORE settling, because
    // settleHand zeros each player.bets[i] after applying the payout.
    // After settlement, patch in the final post-payout chip balances.
    this._pendingRoundResult = this._buildRoundResult();

    const table = this._tm.table;
    for (const seat of table.getOccupiedSeats()) {
      const player = table.getPlayer(seat);
      const outcomes = table.getOutcomes(seat);
      if (!outcomes) continue;
      outcomes.forEach((outcome, i) => this._betting.settleHand(player, outcome, i));
    }

    // Patch post-settlement chip balances into the snapshot.
    this._pendingRoundResult.outcomes.forEach(o => {
      const player = table.getPlayer(o.seat);
      if (player) o.chipBalance = player.chipBalance;
    });
  }

  _allBetsPlaced() {
    const table = this._tm.table;
    const seats = table.getOccupiedSeats();
    if (seats.length === 0) return false;
    const hasBet = seats.some(s => table.getPlayer(s).currentBet > 0);
    const allReady = seats.every(s => {
      const p = table.getPlayer(s);
      return p.currentBet > 0 || p.sittingOut;
    });
    return hasBet && allReady;
  }

  // ── serialization & broadcast ─────────────────────────────────────────────────

  _buildTableStatus() {
    const table = this._tm.table;
    return {
      variant: table.variant.name,
      variantDescription: table.variant.description,
      availableVariants: registry.list(),
      playerCount: table.getOccupiedSeats().length,
      maxPlayers: table.maxSeats,
      phase: table.phase,
    };
  }

  // Sends TABLE_STATUS to every WebSocket client that does not currently hold
  // a seat (lobby clients and the player who just left). Seated players are
  // excluded because the event is only meaningful to the lobby UI.
  _broadcastTableStatus() {
    const msg = JSON.stringify({ type: 'EVENT', event: 'TABLE_STATUS', payload: this._buildTableStatus() });
    this._wss.clients.forEach(client => {
      if (client.readyState === ws.OPEN && this._tm.getSeat(client) === null) {
        client.send(msg);
      }
    });
  }

  _broadcastGameState() {
    this._tm.broadcast('GAME_STATE', this._buildGameState());
  }

  _broadcastRoundResult() {
    this._tm.broadcast('ROUND_RESULT', this._pendingRoundResult);
    this._pendingRoundResult = null;
  }

  _buildGameState() {
    const table = this._tm.table;
    // Only reveal dealer hole card at round end; hide during PLAYING and SWITCHING.
    const revealHoleCard = table.phase === TablePhase.ROUND_RESULT;
    const dealerCards = table.dealer.hand.getCards();

    return {
      phase: table.phase,
      activeSeat: table.activeSeat,
      canDoubleDown: table.canDoubleDown(table.activeSeat),
      canAffordDouble: table.canAffordDouble(table.activeSeat),
      isFreeDouble: table.isFreeDouble(table.activeSeat),
      canSplit: table.canSplit(table.activeSeat),
      canAffordSplit: table.canAffordSplit(table.activeSeat),
      isFreeSplit: table.isFreeSplit(table.activeSeat),
      switchDecisions: table.phase === TablePhase.PLAYING && table.variant.requiresSwitchPhase()
        ? table.getSwitchDecisions() : null,
      variant: table.variant.name,
      availableVariants: registry.list(),
      players: this._serializePlayers(),
      dealer: {
        cards: dealerCards.map((c, i) =>
          !revealHoleCard && i === 1 ? { hidden: true } : { suit: c.suit, rank: c.rank }
        ),
        score: revealHoleCard
          ? table.dealer.hand.getScore()
          : (dealerCards[0] ? dealerCards[0].getValue() : 0),
        holeCardTier: table.holeCardTier,
      },
      shoeInfo: this._shoeInfo(),
    };
  }

  _buildRoundResult() {
    const table = this._tm.table;
    const outcomes = table.getOccupiedSeats()
      .filter(seat => !table.getPlayer(seat).sittingOut)
      .map(seat => {
        const player = table.getPlayer(seat);
        const seatOutcomes = table.getOutcomes(seat) || [];

        const advisor = table.variant.getAdvisor(table.holeCardTier) || this._advisor;
        const actionLog = table.getActionLog(seat).map(entry => {
          let recommendation = null;
          if (entry.dealerUpCard) {
            const h = new Hand();
            entry.playerCards.forEach(c => h.addCard(new Card(c.suit, c.rank)));
            recommendation = advisor.getRecommendation(
              h, new Card(entry.dealerUpCard.suit, entry.dealerUpCard.rank)
            );
          }
          return { action: entry.action, recommendation };
        });

        // Per-hand results (for split hands, length > 1)
        const handResults = player.hands.map((hand, i) => ({
          outcome: seatOutcomes[i],
          playerScore: hand.getScore(),
          playerHand: hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
          bet: player.bets[i],
          freeBetAmount: player.freeBetAmounts ? (player.freeBetAmounts[i] || 0) : 0,
        }));

        // Switch decision recap (Blackjack Switch only)
        let switchAction = null;
        const switchLog = table.getSwitchLog(seat);
        if (switchLog && typeof advisor.getSwitchRecommendation === 'function' && switchLog.dealerUpCard) {
          const h0 = new Hand();
          switchLog.hand0Cards.forEach(c => h0.addCard(new Card(c.suit, c.rank)));
          const h1 = new Hand();
          switchLog.hand1Cards.forEach(c => h1.addCard(new Card(c.suit, c.rank)));
          const dealerCard = new Card(switchLog.dealerUpCard.suit, switchLog.dealerUpCard.rank);
          const { action: recommendation, reasoning } = advisor.getSwitchRecommendation(h0, h1, dealerCard);
          switchAction = { action: switchLog.action, recommendation, reasoning };
        }

        return {
          seat,
          name: player.name,
          // Primary outcome / hand for backwards compat
          outcome: seatOutcomes[0],
          playerScore: player.hands[0].getScore(),
          playerHand: player.hands[0].getCards().map(c => ({ suit: c.suit, rank: c.rank })),
          actionLog,
          switchAction,
          chipBalance: player.chipBalance,
          handResults,
        };
      });

    return {
      outcomes,
      dealerScore: table.dealer.hand.getScore(),
      dealerHand: table.dealer.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
    };
  }

  _serializePlayers() {
    const table = this._tm.table;
    return table.getOccupiedSeats().map(seat => {
      const player = table.getPlayer(seat);
      const hands = player.hands.map((h, i) => ({
        cards: h.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
        score: h.getScore(),
        bet: player.bets[i],
        freeBetAmount: player.freeBetAmounts ? (player.freeBetAmounts[i] || 0) : 0,
        status: player.handStatuses[i],
      }));
      return {
        seat,
        name: player.name,
        // Top-level cards/score/currentBet refer to the primary hand (backwards compat).
        cards: hands[0].cards,
        score: hands[0].score,
        currentBet: player.bets[0],
        status: player.status,
        chipBalance: player.chipBalance,
        totalBought: player.totalBought,
        sittingOut: player.sittingOut,
        activeHandIndex: player._activeHandIdx,
        hands,
      };
    });
  }

  _shoeInfo() {
    const shoe = this._tm.table._shoe;
    return {
      totalCards: shoe.totalCards(),
      cardsRemaining: shoe.cardsRemaining(),
      numDecks: shoe.numDecks(),
      reshuffleThreshold: shoe.reshuffleThreshold(),
      runningCount: shoe.runningCount(),
      trueCount: shoe.trueCount(),
    };
  }

  _buildReasoning(playerHand, dealerUpCard, advisor, isFreeHand = false) {
    const score = playerHand.getScore();
    const soft = playerHand.isSoft();
    const cards = playerHand.getCards();
    const isPair = cards.length === 2 && cards[0].getValue() === cards[1].getValue();
    const handDesc = isPair
      ? `pair of ${cards[0].rank}s`
      : `${soft ? 'soft' : 'hard'} ${score}`;
    const label = advisor.getActionLabel(playerHand, dealerUpCard, isFreeHand);
    return `${label} — ${handDesc} vs dealer ${dealerUpCard.rank}`;
  }

  get clients() { return this._wss?.clients; }
}

module.exports = { WebSocketServer };
