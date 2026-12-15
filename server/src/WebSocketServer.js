const crypto = require('crypto');
const ws = require('ws');
const { Player, PlayerStatus } = require('./domain/Player');
const { Hand } = require('./domain/Hand');
const { Card } = require('./domain/Card');
const { TablePhase } = require('./domain/Table');
const { BasicStrategyAdvisor } = require('./domain/BasicStrategyAdvisor');
const { BettingService } = require('./domain/BettingService');
const { registry } = require('./domain/VariantRegistry');

// Keep in sync with the maxLength of the name input in client/src/components/LobbyScreen.jsx.
const MAX_NAME_LENGTH = 20;

// Largest incoming WebSocket message accepted (ws defaults to 100 MB). Oversized
// messages make ws close the connection with code 1009.
const MAX_PAYLOAD_BYTES = 16 * 1024;

// Returns a Down Under Blackjack context note for the hint reasoning.
// Describes the known hole card tier and the resulting dealer total range.
// Returns '' for all other variants (holeCardTier is null).
function _downUnderHoleCardNote(holeCardTier, dealerUpCard) {
  const TIER_CARDS  = { small: '2–5', medium: '6–9', high: '10–A' };
  const TIER_VALUES = { small: [2, 5], medium: [6, 9], high: [10, 11] };
  if (!TIER_CARDS[holeCardTier]) return '';

  const upVal = dealerUpCard.getValue(); // 2-9, face cards = 10, Ace = 11
  let [minHole, maxHole] = TIER_VALUES[holeCardTier];
  let cardsLabel = TIER_CARDS[holeCardTier];

  // After peek with no blackjack, exclude the hole card value that would have
  // completed a blackjack with the dealer's up-card.
  if (holeCardTier === 'high') {
    if (upVal === 11) { minHole = maxHole = 11; cardsLabel = 'A'; }    // Ace up: hole must be A, not 10-value
    else if (upVal === 10) { maxHole = 10; cardsLabel = '10–K'; }      // 10 up: hole can't be A
  }

  let totalMin = upVal + minHole;
  let totalMax = upVal + maxHole;
  // If a soft total exceeds 21, revalue the Ace from 11 to 1.
  if (totalMin > 21) totalMin -= 10;
  if (totalMax > 21) totalMax -= 10;

  const totalStr = totalMin === totalMax ? `${totalMin}` : `${totalMin}–${totalMax}`;
  return `; hole card ${cardsLabel}, dealer total ${totalStr}`;
}

const VALID_BUY_AMOUNTS = [100, 500, 1000];
const BUY_CHIPS_VALID_PHASES = [TablePhase.WAITING, TablePhase.BETTING, TablePhase.ROUND_RESULT];
const HEARTBEAT_INTERVAL = 30000;
const MAX_CHAT_HISTORY = 20;
const MAX_CHAT_MESSAGE_LENGTH = 200;
const DEFAULT_INACTIVITY_TIMEOUT_MS = 30 * 1000;
const DEFAULT_SEAT_HOLD_MS = 10 * 60 * 1000;
const DEFAULT_IDLE_HOLD_MS = 5 * 60 * 1000;

class WebSocketServer {
  constructor({ httpServer, tableManager, metricsCollector = null, inactivityTimeoutMs = DEFAULT_INACTIVITY_TIMEOUT_MS, seatHoldMs = DEFAULT_SEAT_HOLD_MS, idleHoldMs = DEFAULT_IDLE_HOLD_MS }) {
    this._tm = tableManager;
    this._metrics = metricsCollector;
    this._advisor = new BasicStrategyAdvisor();
    this._betting = new BettingService();
    this._chatHistory = [];
    this._roundStartedAt = null;
    this._INACTIVITY_TIMEOUT_MS = inactivityTimeoutMs;
    this._SEAT_HOLD_MS = seatHoldMs;
    this._IDLE_HOLD_MS = idleHoldMs;

    // Session tokens: token → { seat, name }
    this._sessionTokens = new Map();
    this._tokenBySeat = new Map();

    // Inactivity timers: seat → Timeout (betting timers, one per player)
    this._inactivityTimers = new Map();
    // Turn timer (one at a time for active player during PLAYING)
    this._turnTimer = null;
    this._turnDeadline = null;   // UTC ms when active player's turn auto-acts
    this._bettingDeadline = null; // UTC ms when betting phase auto-acts

    // Seats whose socket disconnected but whose seat is held
    this._disconnectedSeats = new Set();
    // Seat hold timers: seat → Timeout (10 min, for disconnected players)
    this._seatHoldTimers = new Map();
    // Idle hold timers: seat → Timeout (5 min, for connected-but-inactive players)
    this._idleHoldTimers = new Map();
    // Idle hold deadlines: seat → UTC ms when the idle hold expires (sent to clients)
    this._idleHoldDeadlines = new Map();

    this._wss = new ws.WebSocketServer({ server: httpServer, maxPayload: MAX_PAYLOAD_BYTES });
    this._metrics?.setWss(this._wss);
    this._wss.on('connection', (socket) => this._onConnection(socket));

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
    // ws emits 'error' for protocol violations such as an oversized message
    // (code 1009) and then closes the connection itself. Without a listener
    // Node rethrows it as an uncaught exception and kills the whole server.
    socket.on('error', () => {});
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

    // An uncaught exception here would otherwise crash the whole process —
    // taking down every table/player, not just the one who triggered it (as
    // happened when a domain-layer invariant was violated by a message-timing
    // edge case). Contain it to an ERROR reply for the offending socket.
    try {
      switch (msg.event) {
      case 'PING':               return this._tm.send(socket, 'PONG', {});
      case 'JOIN':               return this._handleJoin(socket, payload);
      case 'REJOIN':             return this._handleRejoin(socket, payload);
      case 'BACK':               return this._handleBack(socket);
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
      case 'ZAP':                 return this._handleZap(socket);
      case 'DECLINE_ZAP':         return this._handleDeclineZap(socket);
      case 'CHAT':                return this._handleChat(socket, payload);
      case 'LEAVE':               return this._handleLeave(socket);
      default:
        return this._tm.sendError(socket, `Unknown event: "${msg.event}".`);
      }
    } catch (err) {
      console.error(`Error handling "${msg.event}":`, err);
      return this._tm.sendError(socket, 'Something went wrong processing that action.');
    }
  }

  // ── connection lifecycle ──────────────────────────────────────────────────────

  _onDisconnect(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat !== null) {
      const player = this._tm.table.getPlayer(seat);
      this._metrics?.onPlayerDisconnected(player?.name);
      this._holdSeatOnDisconnect(socket, seat);
    }
  }

  _holdSeatOnDisconnect(socket, seat) {
    const table = this._tm.table;
    const otherSeats = table.getOccupiedSeats().filter(s => s !== seat);

    if (otherSeats.length === 0) {
      // Sole player: remove immediately, reset table (existing behaviour)
      this._removePlayerExplicitly(socket);
      return;
    }

    const player = table.getPlayer(seat);
    const name = player ? player.name : 'Unknown';

    // Detach socket but keep the player in the table (seat held for reconnection)
    this._tm.removeConnection(socket);
    this._disconnectedSeats.add(seat);

    // In BETTING: immediately sit them out so they don't block the round from starting
    if (table.phase === TablePhase.BETTING && player && !player.sittingOut) {
      player.sittingOut = true;
    }

    // Notify remaining players (no immediate GAME_STATE in PLAYING — inactivity timer handles that)
    this._tm.broadcast('PLAYER_DISCONNECTED', { seat, name });

    // Start inactivity timer (same 30s window as idle timeout)
    this._startInactivityTimer(seat);
    // Hold the seat for up to 10 minutes
    this._startSeatHoldTimer(seat);

    // Game-flow side-effects by phase
    if (table.phase === TablePhase.BETTING) {
      if (this._allBetsPlaced()) {
        this._startRound();
      } else {
        this._broadcastGameState();
      }
    }
    // PLAYING: no immediate game state change; inactivity timer fires in 30s
    // ROUND_RESULT: no action needed
  }

  _handleLeave(socket) {
    this._removePlayerExplicitly(socket);
    this._tm.send(socket, 'LEFT', {});
  }

  // Fully removes a player (explicit leave or seat hold expiry). Opposite of _holdSeatOnDisconnect.
  _removePlayerExplicitly(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return;
    this._cleanupSeat(seat, socket);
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

    const wasEmpty = table.getOccupiedSeats().length === 0;
    if (variant && table.phase === TablePhase.WAITING && wasEmpty) {
      const v = registry.get(variant);
      if (v) table.setVariant(v);
    }

    const player = new Player(name.trim().slice(0, MAX_NAME_LENGTH).trim());
    const seat = table.addPlayer(player);
    if (seat === null) {
      return this._tm.send(socket, 'TABLE_FULL', { message: 'Table is full.' });
    }

    this._tm.addConnection(socket, seat);
    this._metrics?.onPlayerConnected(player.name);

    // Issue a session token for reconnection
    const token = this._generateToken();
    this._sessionTokens.set(token, { seat, name: player.name });
    this._tokenBySeat.set(seat, token);

    this._tm.send(socket, 'JOINED', {
      seat,
      name: player.name,
      token,
      players: this._serializePlayers(),
      shoeInfo: this._shoeInfo(),
      chatHistory: [...this._chatHistory],
    });

    this._tm.broadcastExcept(socket, 'PLAYER_JOINED', { seat, name: player.name });
    if (wasEmpty || table.isFull()) this._broadcastTableStatus();

    if (table.phase === TablePhase.WAITING) {
      table.startBetting();
      this._startBettingTimers();
      this._broadcastGameState();
    } else if (table.phase === TablePhase.BETTING) {
      this._tm.send(socket, 'GAME_STATE', this._buildGameState());
      // Start this player's betting timer using remaining time
      this._startBettingTimerForSeat(seat);
    } else {
      // PLAYING or ROUND_RESULT — new player spectates, joins next round
      if (table.phase === TablePhase.PLAYING) {
        const p = table.getPlayer(seat);
        p.sittingOut = true;
        p.status = PlayerStatus.STANDING;
      }
      this._tm.send(socket, 'GAME_STATE', this._buildGameState());
    }
  }

  _handleRejoin(socket, { token }) {
    if (!token || typeof token !== 'string') {
      return this._tm.sendError(socket, 'REJOIN requires a token.');
    }

    const session = this._sessionTokens.get(token);
    if (!session) {
      return this._tm.send(socket, 'SESSION_EXPIRED', {});
    }

    const { seat, name } = session;
    const table = this._tm.table;
    const player = table.getPlayer(seat);

    if (!player) {
      this._sessionTokens.delete(token);
      this._tokenBySeat.delete(seat);
      return this._tm.send(socket, 'SESSION_EXPIRED', {});
    }

    // Cancel seat hold timer — they're back
    this._clearSeatHoldTimer(seat);
    this._disconnectedSeats.delete(seat);
    // Cancel idle hold timer if they were inactive-but-connected
    this._clearIdleHoldTimer(seat);

    // Cancel inactivity timer if still pending (they reconnected before it fired)
    this._clearInactivityTimer(seat);

    // Re-attach socket to seat
    this._tm.addConnection(socket, seat);

    // Issue a fresh token
    this._sessionTokens.delete(token);
    const newToken = this._generateToken();
    this._sessionTokens.set(newToken, { seat, name });
    this._tokenBySeat.set(seat, newToken);

    this._tm.send(socket, 'RECONNECTED', {
      seat,
      name,
      token: newToken,
      gameState: this._buildGameState(),
      chatHistory: [...this._chatHistory],
    });

    this._tm.broadcastExcept(socket, 'PLAYER_RECONNECTED', { seat, name });

    // If player is inactive and in BETTING, restart their betting timer
    if (player.isInactive && table.phase === TablePhase.BETTING) {
      this._startBettingTimerForSeat(seat);
    }
  }

  _handleBack(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    const player = table.getPlayer(seat);
    if (!player || !player.isInactive) return;

    player.isInactive = false;
    this._clearIdleHoldTimer(seat);

    // During BETTING: clear sittingOut immediately so they can bet this round.
    // Both branches get a fresh full window, not the remaining time until the
    // shared ROUND_RESULT/BETTING deadline — that deadline is what just put
    // them here, so it's already past by the time they click back.
    if (table.phase === TablePhase.BETTING) {
      player.sittingOut = false;
      this._armFreshInactivityTimer(seat);
    } else if (table.phase === TablePhase.ROUND_RESULT) {
      // Give them a fresh window to click New Round
      this._armFreshInactivityTimer(seat);
    }
    // During PLAYING: sittingOut cleared by next newRound()

    this._broadcastGameState();
    this._tm.broadcast('PLAYER_BACK', { seat, name: player.name });
  }

  _handleHit(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');

    this._clearTurnTimer();
    table.playerHit(seat);
    this._afterPlayingAction();
  }

  _handleStand(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) return this._tm.sendError(socket, 'No active round.');
    if (table.activeSeat !== seat) return this._tm.sendError(socket, 'Not your turn.');

    this._clearTurnTimer();
    table.playerStand(seat);
    this._afterPlayingAction();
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

    this._clearTurnTimer();
    table.playerDoubleDown(seat);
    this._afterPlayingAction();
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

    this._clearTurnTimer();
    table.playerSplit(seat);
    this._afterPlayingAction();
  }

  _handleNewRound(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');

    const table = this._tm.table;
    if (table.phase !== TablePhase.ROUND_RESULT) {
      return this._tm.sendError(socket, 'Round is still in progress.');
    }

    this._clearTurnTimer();
    table.newRound();

    // Re-apply sittingOut for disconnected or inactive players
    // (newRound unconditionally clears it, but they're not ready to play)
    for (const s of table.getOccupiedSeats()) {
      const p = table.getPlayer(s);
      if (p && (p.isInactive || this._disconnectedSeats.has(s))) {
        p.sittingOut = true;
      }
    }

    table.startBetting();
    this._startBettingTimers();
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

    // Buying chips counts as activity — give them a fresh ROUND_RESULT window
    if (table.phase === TablePhase.ROUND_RESULT && !player.isInactive) {
      this._armFreshInactivityTimer(seat);
    }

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

    if (!Number.isInteger(amount) || amount <= 0) {
      return this._tm.sendError(socket, 'Bet must be a positive whole number.');
    }

    const player = table.getPlayer(seat);
    try {
      this._betting.placeBet(player, amount);
    } catch (err) {
      return this._tm.sendError(socket, err.message);
    }

    if (table.variant.requiresSwitchPhase()) {
      try {
        this._betting.placeSwitchSecondBet(player, amount);
      } catch (err) {
        player.chipBalance += amount;
        player.bets[0] = 0;
        return this._tm.sendError(socket, `Blackjack Switch requires chips for two equal bets (${amount * 2} total). ${err.message}`);
      }
    }

    // Player acted — cancel their betting inactivity timer. A successful bet
    // proves they're active even if their own inactivity timeout landed the
    // same tick as this (in-flight) message and already marked them sitting
    // out — clear that so they aren't left sitting out despite having bet.
    this._clearInactivityTimer(seat);
    if (player.sittingOut || player.isInactive) {
      player.sittingOut = false;
      player.isInactive = false;
      this._clearIdleHoldTimer(seat);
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

    // Player voluntarily sat out — cancel their timer
    this._clearInactivityTimer(seat);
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
    // Third advisor argument is interpreted per-variant: FreeBetStrategyAdvisor
    // reads it as isFreeHand, ZappitStrategyAdvisor as canZap. Each is always
    // false for the other's variant, so combining them is safe.
    const advisorContext = isFreeHand || table.canZap(seat);
    const action = advisor.getRecommendation(player.hand, dealerUpCard, advisorContext);
    const reasoning = this._buildReasoning(player.hand, dealerUpCard, advisor, advisorContext, table.holeCardTier);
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
    this._clearTurnTimer();
    table.playerSwitch(seat);
    this._afterPlayingAction();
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
    this._clearTurnTimer();
    table.playerKeepCards(seat);
    this._afterPlayingAction();
  }

  _handleZap(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) {
      return this._tm.sendError(socket, 'ZAP is only valid during the playing phase.');
    }
    if (!table.canZap(seat)) {
      if (table.getZapDecisions()[seat] === true) {
        return this._tm.sendError(socket, 'Already decided for this round.');
      }
      return this._tm.sendError(socket, 'Not your turn.');
    }
    this._clearTurnTimer();
    table.playerZap(seat);
    this._afterPlayingAction();
  }

  _handleDeclineZap(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
    if (table.phase !== TablePhase.PLAYING) {
      return this._tm.sendError(socket, 'DECLINE_ZAP is only valid during the playing phase.');
    }
    if (!table.canZap(seat)) {
      if (table.getZapDecisions()[seat] === true) {
        return this._tm.sendError(socket, 'Already decided for this round.');
      }
      return this._tm.sendError(socket, 'Not your turn.');
    }
    this._clearTurnTimer();
    table.playerDeclineZap(seat);
    this._afterPlayingAction();
  }

  _handleSwitchHintRequest(socket) {
    const seat = this._tm.getSeat(socket);
    if (seat === null) return this._tm.sendError(socket, 'Not in a game. Send JOIN first.');
    const table = this._tm.table;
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
    this._clearAllBettingTimers();
    this._roundStartedAt = Date.now();

    const table = this._tm.table;

    if (table.needsReshuffle()) {
      table.reshuffle();
      this._tm.broadcast('SHOE_RESHUFFLED', { cardsRemaining: table._shoe.totalCards() });
    }

    table.startRound();

    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();

    // Set turn timer BEFORE broadcasting so clients receive the deadline in the first GAME_STATE
    if (table.phase === TablePhase.PLAYING && table.activeSeat !== null) {
      this._startTurnTimer(table.activeSeat);
    }

    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) {
      this._broadcastRoundResult();
      this._startBettingTimers(); // per-player inactivity timers during ROUND_RESULT
    }
  }

  _settleRound() {
    this._pendingRoundResult = this._buildRoundResult();

    const table = this._tm.table;
    for (const seat of table.getOccupiedSeats()) {
      const player = table.getPlayer(seat);
      const outcomes = table.getOutcomes(seat);
      if (!outcomes) continue;
      outcomes.forEach((outcome, i) => this._betting.settleHand(player, outcome, i));
    }

    this._pendingRoundResult.outcomes.forEach(o => {
      const player = table.getPlayer(o.seat);
      if (player) o.chipBalance = player.chipBalance;
    });

    this._recordRoundMetrics(table);
  }

  // Translates domain outcome vocabulary ('win'/'lose'/'push'/'blackjack') to the
  // metrics vocabulary ('win'/'loss'/'push') — a natural blackjack still counts as a win.
  _toMetricsOutcome(domainOutcome) {
    if (domainOutcome === 'blackjack') return 'win';
    if (domainOutcome === 'lose') return 'loss';
    return domainOutcome;
  }

  // Mirrors client/src/components/FeedbackPanel.jsx's verdict() so a decision that
  // falls back to "hit" because the player couldn't afford to double/split still
  // counts as correct rather than penalizing strategyAccuracy.
  _isCorrectDecision(action, recommendation) {
    const normalized = action === 'doubleDown' ? 'double' : action;
    if (normalized === recommendation) return true;
    if (recommendation === 'double' && normalized === 'hit') return true;
    if (recommendation === 'split' && normalized === 'hit') return true;
    return false;
  }

  _recordRoundMetrics(table) {
    if (!this._metrics) return;

    const seatResults = this._pendingRoundResult.outcomes;
    const durationSecs = this._roundStartedAt
      ? Math.max(0, Math.round((Date.now() - this._roundStartedAt) / 1000))
      : 0;

    this._metrics.onRoundCompleted({
      variant: table.variant.name,
      playerCount: seatResults.length,
      durationSecs,
      outcomes: seatResults.map(o => this._toMetricsOutcome(o.outcome)),
    });

    for (const seatResult of seatResults) {
      const player = table.getPlayer(seatResult.seat);
      if (!player) continue;

      const decisions = seatResult.actionLog
        .filter(entry => entry.recommendation)
        .map(entry => ({ correct: this._isCorrectDecision(entry.action, entry.recommendation) }));

      seatResult.handResults.forEach((handResult, i) => {
        this._metrics.onPlayerHandCompleted(player.name, {
          outcome: this._toMetricsOutcome(handResult.outcome),
          wasBlackjack: player.hands[i] ? player.hands[i].isBlackjack() : false,
          decisions: i === 0 ? decisions : [],
          variant: table.variant.name,
        });
      });
    }
  }

  // Called after any player action during PLAYING: broadcasts state, starts next turn timer.
  _afterPlayingAction() {
    const table = this._tm.table;
    if (table.phase === TablePhase.ROUND_RESULT) this._settleRound();

    // Set/clear turn timer BEFORE broadcasting so the deadline arrives in the same GAME_STATE
    if (table.phase === TablePhase.PLAYING && table.activeSeat !== null) {
      this._startTurnTimer(table.activeSeat);
    } else {
      this._clearTurnTimer();
    }

    this._broadcastGameState();
    if (table.phase === TablePhase.ROUND_RESULT) {
      this._broadcastRoundResult();
      this._startBettingTimers(); // per-player inactivity timers during ROUND_RESULT
    }
  }

  _allBetsPlaced() {
    const table = this._tm.table;
    const seats = table.getOccupiedSeats();
    if (seats.length === 0) return false;
    // A bet from a sitting-out seat doesn't count — Table.startRound() only
    // deals to non-sitting-out seats, and throws if none remain. A seat can
    // end up sitting-out with a stale bet already registered (e.g. an
    // inactivity timeout landing the same tick as an in-flight PLACE_BET), so
    // this must agree with startRound()'s own active-seat definition.
    const activeSeats = seats.filter(s => !table.getPlayer(s).sittingOut);
    if (activeSeats.length === 0) return false;
    const hasBet = activeSeats.some(s => table.getPlayer(s).currentBet > 0);
    const allReady = seats.every(s => {
      const p = table.getPlayer(s);
      return p.currentBet > 0 || p.sittingOut;
    });
    return hasBet && allReady;
  }

  // ── inactivity & seat hold ────────────────────────────────────────────────────

  _generateToken() {
    return crypto.randomBytes(16).toString('hex');
  }

  _startBettingTimers() {
    this._clearAllBettingTimers();
    this._bettingDeadline = Date.now() + this._INACTIVITY_TIMEOUT_MS;
    const table = this._tm.table;
    for (const seat of table.getOccupiedSeats()) {
      const player = table.getPlayer(seat);
      if (player && !player.sittingOut) {
        this._startBettingTimerForSeat(seat);
      }
    }
  }

  _startBettingTimerForSeat(seat) {
    this._clearInactivityTimer(seat);
    const remaining = Math.max(1000, (this._bettingDeadline || Date.now() + this._INACTIVITY_TIMEOUT_MS) - Date.now());
    const t = setTimeout(() => this._onInactivityTimeout(seat), remaining);
    if (t.unref) t.unref();
    this._inactivityTimers.set(seat, t);
  }

  // Gives a seat a full fresh inactivity window from right now, rather than
  // the remaining time until a shared deadline (which may already be past).
  _armFreshInactivityTimer(seat) {
    this._clearInactivityTimer(seat);
    const t = setTimeout(() => this._onInactivityTimeout(seat), this._INACTIVITY_TIMEOUT_MS);
    if (t.unref) t.unref();
    this._inactivityTimers.set(seat, t);
  }

  _clearInactivityTimer(seat) {
    if (this._inactivityTimers.has(seat)) {
      clearTimeout(this._inactivityTimers.get(seat));
      this._inactivityTimers.delete(seat);
    }
  }

  _clearAllBettingTimers() {
    for (const t of this._inactivityTimers.values()) clearTimeout(t);
    this._inactivityTimers.clear();
    this._bettingDeadline = null;
  }

  _startTurnTimer(seat) {
    this._clearTurnTimer();
    this._turnDeadline = Date.now() + this._INACTIVITY_TIMEOUT_MS;
    this._turnTimer = setTimeout(() => this._onInactivityTimeout(seat), this._INACTIVITY_TIMEOUT_MS);
    if (this._turnTimer.unref) this._turnTimer.unref();
  }

  _clearTurnTimer() {
    if (this._turnTimer) {
      clearTimeout(this._turnTimer);
      this._turnTimer = null;
    }
    this._turnDeadline = null;
  }

  _startInactivityTimer(seat) {
    // Used when a player disconnects mid-game — same 30s window
    this._clearInactivityTimer(seat);
    const t = setTimeout(() => this._onInactivityTimeout(seat), this._INACTIVITY_TIMEOUT_MS);
    if (t.unref) t.unref();
    this._inactivityTimers.set(seat, t);
  }

  _startSeatHoldTimer(seat) {
    this._clearSeatHoldTimer(seat);
    const t = setTimeout(() => this._expireSeatHold(seat), this._SEAT_HOLD_MS);
    if (t.unref) t.unref();
    this._seatHoldTimers.set(seat, t);
  }

  _clearSeatHoldTimer(seat) {
    if (this._seatHoldTimers.has(seat)) {
      clearTimeout(this._seatHoldTimers.get(seat));
      this._seatHoldTimers.delete(seat);
    }
  }

  _expireSeatHold(seat) {
    this._seatHoldTimers.delete(seat);
    this._disconnectedSeats.delete(seat);
    // Player never came back — remove them as if they left
    this._cleanupSeat(seat, null);
  }

  _startIdleHoldTimer(seat) {
    this._clearIdleHoldTimer(seat);
    const deadline = Date.now() + this._IDLE_HOLD_MS;
    this._idleHoldDeadlines.set(seat, deadline);
    const t = setTimeout(() => this._expireIdleHold(seat), this._IDLE_HOLD_MS);
    if (t.unref) t.unref();
    this._idleHoldTimers.set(seat, t);
  }

  _clearIdleHoldTimer(seat) {
    if (this._idleHoldTimers.has(seat)) {
      clearTimeout(this._idleHoldTimers.get(seat));
      this._idleHoldTimers.delete(seat);
    }
    this._idleHoldDeadlines.delete(seat);
  }

  _expireIdleHold(seat) {
    this._idleHoldTimers.delete(seat);
    // Player didn't return — remove them and send LEFT to their (still-connected) socket
    const socket = this._tm.getSocket(seat);
    this._cleanupSeat(seat, socket);
    if (socket) this._tm.send(socket, 'LEFT', {});
  }

  _cleanupSeat(seat, socket) {
    // Cancel all pending timers for this seat
    this._clearInactivityTimer(seat);
    this._clearSeatHoldTimer(seat);
    this._clearIdleHoldTimer(seat);

    // Remove token
    const token = this._tokenBySeat.get(seat);
    if (token) {
      this._sessionTokens.delete(token);
      this._tokenBySeat.delete(seat);
    }

    const table = this._tm.table;
    const wasFull = table.isFull();

    table.removePlayer(seat);
    if (socket) this._tm.removeConnection(socket);
    this._disconnectedSeats.delete(seat);

    this._tm.broadcast('PLAYER_LEFT', { seat });

    const phase = table.phase;

    if (table.getOccupiedSeats().length === 0 && phase !== TablePhase.WAITING) {
      table.resetToWaiting();
      this._chatHistory = [];
      this._clearTurnTimer();
      this._clearAllBettingTimers();
    } else if (phase === TablePhase.PLAYING) {
      // If the removed seat was active, _advanceTurn already ran inside removePlayer
      this._clearTurnTimer();
      this._broadcastGameState();
      if (table.phase === TablePhase.ROUND_RESULT) {
        this._settleRound();
        this._broadcastRoundResult();
      } else if (table.activeSeat !== null) {
        this._startTurnTimer(table.activeSeat);
      }
    } else if (phase === TablePhase.BETTING) {
      this._broadcastGameState();
      if (this._allBetsPlaced()) this._startRound();
    }

    if (table.getOccupiedSeats().length === 0 || wasFull) {
      this._broadcastTableStatus();
    }

    this._checkAndRemoveSoleInactivePlayers();
  }

  _onInactivityTimeout(seat) {
    this._inactivityTimers.delete(seat);

    const table = this._tm.table;
    const player = table.getPlayer(seat);
    if (!player) return;

    const name = player.name;
    const phase = table.phase;

    player.isInactive = true;

    // Start the idle hold timer now so idleHoldDeadline is populated before
    // _broadcastGameState runs below (clients see the deadline in the same
    // GAME_STATE that shows them as inactive).
    if (!this._disconnectedSeats.has(seat) && !this._idleHoldTimers.has(seat)) {
      this._startIdleHoldTimer(seat);
    }

    this._tm.broadcast('PLAYER_INACTIVE', { seat, name, phase });

    if (phase === TablePhase.BETTING) {
      if (!player.sittingOut) {
        player.sittingOut = true;
        if (this._allBetsPlaced()) {
          this._startRound();
        } else {
          this._broadcastGameState();
        }
      }
    } else if (phase === TablePhase.PLAYING) {
      if (table.activeSeat === seat) {
        // It's their turn — auto-act
        this._clearTurnTimer();
        this._autoActForInactive(seat, table);
        this._afterPlayingAction();
      } else {
        // Not their turn — mark so _advanceTurn skips them
        player.sittingOut = true;
        player.status = PlayerStatus.STANDING;
        this._broadcastGameState();
      }
    } else if (phase === TablePhase.ROUND_RESULT) {
      player.sittingOut = true;
      this._broadcastGameState();
    }

    this._checkAndRemoveSoleInactivePlayers();
  }

  _autoActForInactive(seat, table) {
    // For Switch: auto-keep first if still pending
    if (table.variant.requiresSwitchPhase() && table.canSwitch(seat)) {
      table.playerKeepCards(seat);
    }
    // For Zappit: auto-decline the zap if still pending
    if (table.variant.requiresZapPhase() && table.canZap(seat)) {
      table.playerDeclineZap(seat);
    }
    // Auto-stand through all hands for this seat
    while (table.phase === TablePhase.PLAYING && table.activeSeat === seat) {
      table.playerStand(seat);
    }
  }

  _checkAndRemoveSoleInactivePlayers() {
    const table = this._tm.table;
    const seats = table.getOccupiedSeats();

    // Start an idle hold timer for every inactive connected player who doesn't
    // already have one. Disconnected players are excluded — they use the separate
    // _seatHoldTimers path (_startSeatHoldTimer / _expireSeatHold).
    for (const s of seats) {
      const p = table.getPlayer(s);
      if (p && p.isInactive && !this._disconnectedSeats.has(s) && !this._idleHoldTimers.has(s)) {
        this._startIdleHoldTimer(s);
      }
    }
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
      zapDecisions: table.phase === TablePhase.PLAYING && table.variant.requiresZapPhase()
        ? table.getZapDecisions() : null,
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
      turnDeadline: this._turnDeadline,
      bettingDeadline: this._bettingDeadline,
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
        const dealerUpCard = table.dealer.hand.getCards()[0];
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

        const handResults = player.hands.map((hand, i) => ({
          outcome: seatOutcomes[i],
          playerScore: hand.getScore(),
          playerHand: hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
          bet: player.bets[i],
          freeBetAmount: player.freeBetAmounts ? (player.freeBetAmounts[i] || 0) : 0,
          boxed: player.handStatuses[i] === PlayerStatus.BUST && table.variant.isBoxedBust(dealerUpCard),
        }));

        let switchAction = null;
        const switchLog = table.getSwitchLog(seat);
        if (switchLog && typeof advisor.getSwitchRecommendation === 'function' && switchLog.dealerUpCard) {
          const h0 = new Hand();
          switchLog.hand0Cards.forEach(c => h0.addCard(new Card(c.suit, c.rank)));
          const h1 = new Hand();
          switchLog.hand1Cards.forEach(c => h1.addCard(new Card(c.suit, c.rank)));
          const dealerCard = new Card(switchLog.dealerUpCard.suit, switchLog.dealerUpCard.rank);
          const { action, reasoning } = advisor.getSwitchRecommendation(h0, h1, dealerCard);
          switchAction = { action: switchLog.action, recommendation: action, reasoning };
        }

        let zapAction = null;
        const zapLog = table.getZapLog(seat);
        if (zapLog && zapLog.dealerUpCard) {
          const h = new Hand();
          zapLog.cards.forEach(c => h.addCard(new Card(c.suit, c.rank)));
          const dealerCard = new Card(zapLog.dealerUpCard.suit, zapLog.dealerUpCard.rank);
          // canZap=true so the recommendation reflects the zap-aware chart entry
          // for this hand, exactly as it was when the decision was live.
          const rec = advisor.getRecommendation(h, dealerCard, true);
          const recommendation = rec === 'zap' ? 'zap' : 'decline';
          const reasoning = this._buildReasoning(h, dealerCard, advisor, true, table.holeCardTier);
          zapAction = { action: zapLog.action, recommendation, reasoning };
        }

        return {
          seat,
          name: player.name,
          outcome: seatOutcomes[0],
          playerScore: player.hands[0].getScore(),
          playerHand: player.hands[0].getCards().map(c => ({ suit: c.suit, rank: c.rank })),
          actionLog,
          switchAction,
          zapAction,
          zapped: table.didZap(seat),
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
    const dealerUpCard = table.dealer.hand.getCards()[0];
    return table.getOccupiedSeats().map(seat => {
      const player = table.getPlayer(seat);
      const hands = player.hands.map((h, i) => ({
        cards: h.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
        score: h.getScore(),
        bet: player.bets[i],
        freeBetAmount: player.freeBetAmounts ? (player.freeBetAmounts[i] || 0) : 0,
        status: player.handStatuses[i],
        boxed: player.handStatuses[i] === PlayerStatus.BUST && table.variant.isBoxedBust(dealerUpCard),
      }));
      return {
        seat,
        name: player.name,
        cards: hands[0].cards,
        score: hands[0].score,
        currentBet: player.bets[0],
        status: player.status,
        chipBalance: player.chipBalance,
        totalBought: player.totalBought,
        sittingOut: player.sittingOut,
        isInactive: player.isInactive,
        idleHoldDeadline: this._idleHoldDeadlines.get(seat) ?? null,
        activeHandIndex: player._activeHandIdx,
        zapped: table.didZap(seat),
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

  _buildReasoning(playerHand, dealerUpCard, advisor, advisorContext = false, holeCardTier = null) {
    const score = playerHand.getScore();
    const soft = playerHand.isSoft();
    const cards = playerHand.getCards();
    const isPair = cards.length === 2 && cards[0].getValue() === cards[1].getValue();
    const handDesc = isPair
      ? `pair of ${cards[0].rank}s`
      : `${soft ? 'soft' : 'hard'} ${score}`;
    const label = advisor.getActionLabel(playerHand, dealerUpCard, advisorContext);
    const downUnderNote = _downUnderHoleCardNote(holeCardTier, dealerUpCard);
    return `${label} — ${handDesc} vs dealer ${dealerUpCard.rank}${downUnderNote}`;
  }

  get clients() { return this._wss?.clients; }
}

module.exports = { WebSocketServer, MAX_NAME_LENGTH, MAX_PAYLOAD_BYTES };
