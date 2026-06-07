const ws = require('ws');
const { Player } = require('./domain/Player');
const { Dealer } = require('./domain/Dealer');
const { Hand } = require('./domain/Hand');
const { Card } = require('./domain/Card');
const { GameRound, RoundPhase } = require('./domain/GameRound');
const { BasicStrategyAdvisor } = require('./domain/BasicStrategyAdvisor');

class WebSocketServer {
  constructor({ httpServer, shoe, ruleSet, sessionManager }) {
    this._shoe = shoe;
    this._ruleSet = ruleSet;
    this._sessionManager = sessionManager;
    this._advisor = new BasicStrategyAdvisor();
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
    case 'JOIN':      return this._handleJoin(socket, payload);
    case 'HIT':       return this._handleHit(socket);
    case 'STAND':     return this._handleStand(socket);
    case 'NEW_ROUND':     return this._handleNewRound(socket);
    case 'HINT_REQUEST':  return this._handleHintRequest(socket);
    default:
      return this._sendError(socket, `Unknown event: "${msg.event}".`);
    }
  }

  _handleJoin(socket, { name }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      return this._sendError(socket, 'JOIN requires a non-empty name.');
    }

    const player = new Player(name.trim());
    const dealer = new Dealer(this._ruleSet);
    const round = this._createRound(player, dealer);
    const session = { player, dealer, round };

    this._sessionManager.add(socket, session);

    round.start();

    this._send(socket, 'JOINED', { name: player.name, shoeInfo: this._shoeInfo() });
    this._sendStateOrResult(socket, session);
  }

  _handleHit(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.PLAYING) {
      return this._sendError(socket, 'No active round.');
    }

    session.round.playerHit();
    this._send(socket, 'GAME_STATE', this._gameState(session));
    if (session.round.phase === RoundPhase.ENDED) {
      this._sendRoundResult(socket, session);
    }
  }

  _handleStand(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.PLAYING) {
      return this._sendError(socket, 'No active round.');
    }

    session.round.playerStand();
    this._send(socket, 'GAME_STATE', this._gameState(session));
    this._sendRoundResult(socket, session);
  }

  _handleNewRound(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.ENDED) {
      return this._sendError(socket, 'Current round is still in progress.');
    }

    session.player.reset();
    session.dealer.reset();
    session.round = this._createRound(session.player, session.dealer);

    if (this._shoe.needsReshuffle()) {
      this._shoe.shuffle();
      this._send(socket, 'SHOE_RESHUFFLED', { cardsRemaining: this._shoe.totalCards() });
    }

    session.round.start();
    this._sendStateOrResult(socket, session);
  }

  _handleHintRequest(socket) {
    const session = this._sessionManager.get(socket);
    if (!session) return this._sendError(socket, 'Not in a game. Send JOIN first.');
    if (session.round.phase !== RoundPhase.PLAYING) {
      return this._sendError(socket, 'No active round.');
    }

    const { player, dealer } = session;
    const dealerUpCard = dealer.hand.getCards()[0];
    if (!dealerUpCard) return this._sendError(socket, 'Dealer has no visible card.');

    const action = this._advisor.getRecommendation(player.hand, dealerUpCard);
    const reasoning = this._buildReasoning(player.hand, dealerUpCard, action);

    this._send(socket, 'HINT_RESPONSE', { action, reasoning });
  }

  _buildReasoning(playerHand, dealerUpCard, action) {
    const score = playerHand.getScore();
    const soft = playerHand.isSoft();
    const cards = playerHand.getCards();
    const isPair = cards.length === 2 && cards[0].getValue() === cards[1].getValue();

    const handDesc = isPair
      ? `pair of ${cards[0].rank}s`
      : `${soft ? 'soft' : 'hard'} ${score}`;

    const labels = { hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split' };
    return `${labels[action]} — ${handDesc} vs dealer ${dealerUpCard.rank}`;
  }

  _sendStateOrResult(socket, session) {
    this._send(socket, 'GAME_STATE', this._gameState(session));
    if (session.round.phase === RoundPhase.ENDED) {
      this._sendRoundResult(socket, session);
    }
  }

  _sendRoundResult(socket, { player, dealer, round }) {
    const actionLog = round.getActionLog().map(entry => {
      let recommendation = null;
      if (entry.dealerUpCard) {
        const h = new Hand();
        entry.playerCards.forEach(c => h.addCard(new Card(c.suit, c.rank)));
        recommendation = this._advisor.getRecommendation(h, new Card(entry.dealerUpCard.suit, entry.dealerUpCard.rank));
      }
      return { action: entry.action, recommendation };
    });

    this._send(socket, 'ROUND_RESULT', {
      outcome: round.outcome,
      playerScore: player.hand.getScore(),
      dealerScore: dealer.hand.getScore(),
      playerHand: player.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
      dealerHand: dealer.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
      actionLog,
    });
  }

  _createRound(player, dealer) {
    return new GameRound({ shoe: this._shoe, player, dealer, ruleSet: this._ruleSet });
  }

  _gameState({ player, dealer, round }) {
    const isEnded = round.phase === RoundPhase.ENDED;
    const dealerCards = dealer.hand.getCards();

    return {
      player: {
        name: player.name,
        cards: player.hand.getCards().map(c => ({ suit: c.suit, rank: c.rank })),
        score: player.hand.getScore(),
        status: player.status,
      },
      dealer: {
        cards: dealerCards.map((c, i) =>
          !isEnded && i === 1 ? { hidden: true } : { suit: c.suit, rank: c.rank }
        ),
        score: isEnded
          ? dealer.hand.getScore()
          : (dealerCards[0] ? dealerCards[0].getValue() : 0),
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
