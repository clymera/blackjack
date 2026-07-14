const { StandardVariant } = require('./StandardVariant');
const { DoubleDownMadnessVariant } = require('./DoubleDownMadnessVariant');
const { DownUnderVariant } = require('./DownUnderVariant');
const { FreeBetVariant } = require('./FreeBetVariant');
const { BlackjackSwitchVariant } = require('./BlackjackSwitchVariant');
const { ZappitVariant } = require('./ZappitVariant');
const { ZombieVariant } = require('./ZombieVariant');

class VariantRegistry {
  constructor() {
    this._variants = new Map([
      ['standard',            new StandardVariant()],
      ['double-down-madness', new DoubleDownMadnessVariant()],
      ['down-under',          new DownUnderVariant()],
      ['free-bet',            new FreeBetVariant()],
      ['blackjack-switch',    new BlackjackSwitchVariant()],
      ['zappit',              new ZappitVariant()],
      ['zombie',              new ZombieVariant()],
    ]);
  }

  // Returns the IGameVariant for the given name, or null if not found.
  get(name) {
    return this._variants.get(name) ?? null;
  }

  // Returns all registered variants as { name, description } objects.
  list() {
    return [...this._variants.entries()].map(([name, v]) => ({ name, description: v.description }));
  }
}

// Shared singleton used throughout the server.
const registry = new VariantRegistry();

module.exports = { VariantRegistry, registry };
