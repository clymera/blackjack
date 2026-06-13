// Hi-Lo count values: 2-6 = +1, 7-9 = 0, 10/face/A = -1
const HI_LO_VALUES = {
  '2': 1, '3': 1, '4': 1, '5': 1, '6': 1,
  '7': 0, '8': 0, '9': 0,
  '10': -1, 'J': -1, 'Q': -1, 'K': -1, 'A': -1,
};

class HiLoCounter {
  constructor() {
    this._runningCount = 0;
  }

  countCard(card) {
    this._runningCount += HI_LO_VALUES[card.rank] ?? 0;
  }

  reset() {
    this._runningCount = 0;
  }

  get runningCount() {
    return this._runningCount;
  }

  // True Count = Running Count / Decks Remaining, truncated toward zero.
  trueCount(decksRemaining) {
    if (decksRemaining <= 0) return 0;
    return Math.trunc(this._runningCount / decksRemaining);
  }

  static hiLoValue(rank) {
    return HI_LO_VALUES[rank] ?? 0;
  }
}

module.exports = { HiLoCounter, HI_LO_VALUES };
