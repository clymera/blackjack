const ws = require('ws');
const { Player } = require('./domain/Player');
const { Dealer } = require('./domain/Dealer');
const { GameRound, RoundPhase } = require('./domain/GameRound');
const { GameRuleSet } = require('./domain/GameRuleSet');

class WebSocketServer {
  constructor({ httpServer, shoe, sessionManager }) {
    this._shoe = shoe;
    this._sessionManager = sessionManager;
    this._wss = new ws.WebSocketServer({ server: httpServer });
    this._wss.on('connection', (socket) => this._onConnection(socket));
  }

  _onConnection(socket) {
    socket.on('message', (data) => this._onMessage(socket, data));
    socket.on('close', () => this._sessionManager.remove(socket));
  }

  _onMessage(socket, data) {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch (_e) {
      return this._sendError(socket, 'Invalid JSON.');
    }

    if (!msg.type || !msg.event) {
      return this._sendError(socket, 'Message must have type and event fields.');
    }

    if (msg.type !== 'ACTION') {
      return this._sendError(socket, `Invalid message type: "${msg.type}". Expected "ACTION".`);
    }

    const payload = msg.payload || {};

    switch (msg.event) {
    case 'JOIN':
      return this._handleJoin(socket, payload);
    case 'HIT':
      return this._handleHit(socket);
    case 'STAND':
      return this._handleStand(socket);
    default:
      return this._sendError(socket, `Unknown event: "${msg.event}".`);
    }
  }

  _handleJoin(socket, { name }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      return this._sendError(socket, 'JOIN requires a non-empty name.');
    }

    const player = new Player(name.trim());
    const dealer = new Dealer();
    const ruleSet = new GameRuleSet({
      numDecks: this._shoe.numDecks(),
      reshuffleThreshold: this._shoe.reshuffleThreshold(),
    });
    const round = new GameRound({ shoe: this._shoe, player, dealer, ruleSet });

    this._sessionManager.add(socket, { player, dealer, round });

    this._send(socket, 'JOINED', {
      name: player.name,
      shoeInfo: this._shoeInfo(),
    });
  }

  _handleHit(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.PLAYING) {
      return this._sendError(socket, 'No active round.');
    }
    session.round.playerHit();
    this._send(socket, 'GAME_STATE', this._gameState(session));
  }

  _handleStand(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.PLAYING) {
      return this._sendError(socket, 'No active round.');
    }
    session.round.playerStand();
    this._send(socket, 'GAME_STATE', this._gameState(session));
  }

  _gameState({ player, dealer, round }) {
    return {
      player: {
        name: player.name,
        cards: player.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
        score: player.hand.getScore(),
        status: player.status,
      },
      dealer: {
        cards: dealer.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
        score: dealer.hand.getScore(),
      },
      phase: round.phase,
      outcome: round.outcome,
      shoeInfo: this._shoeInfo(),
    };
  }

  _shoeInfo() {
    return {
      totalCards: this._shoe.totalCards(),
      cardsRemaining: this._shoe.cardsRemaining(),
      numDecks: this._shoe.numDecks(),
      reshuffleThreshold: this._shoe.reshuffleThreshold(),
    };
  }

  _send(socket, event, payload) {
    if (socket.readyState === ws.WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'EVENT', event, payload }));
    }
  }

  _sendError(socket, message) {
    this._send(socket, 'ERROR', { message });
  }
}

module.exports = { WebSocketServer };
