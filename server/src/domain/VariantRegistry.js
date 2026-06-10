const { StandardVariant } = require('./StandardVariant');
const { DoubleDownMadnessVariant } = require('./DoubleDownMadnessVariant');

class VariantRegistry {
  constructor() {
    this._variants = new Map([
      ['standard',            new StandardVariant()],
      ['double-down-madness', new DoubleDownMadnessVariant()],
    ]);
  }

  // Returns the IGameVariant for the given name, or null if not found.
  get(name) {
    return this._variants.get(name) ?? null;
  }

  // Returns all registered variant names.
  list() {
    return [...this._variants.keys()];
  }
}

// Shared singleton used throughout the server.
const registry = new VariantRegistry();

module.exports = { VariantRegistry, registry };
