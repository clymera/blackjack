const { IGameVariant } = require('./IGameVariant');

class StandardVariant extends IGameVariant {
  get name() { return 'standard'; }
  get description() { return 'Standard blackjack — double down on initial two cards only.'; }
}

module.exports = { StandardVariant };
