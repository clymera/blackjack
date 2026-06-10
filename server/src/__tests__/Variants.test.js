const { Hand } = require('../domain/Hand');
const { Card } = require('../domain/Card');
const { IGameVariant } = require('../domain/IGameVariant');
const { StandardVariant } = require('../domain/StandardVariant');
const { DoubleDownMadnessVariant } = require('../domain/DoubleDownMadnessVariant');
const { VariantRegistry, registry } = require('../domain/VariantRegistry');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { Player } = require('../domain/Player');
const { BettingService } = require('../domain/BettingService');

function makeHand(...ranks) {
  const h = new Hand();
  ranks.forEach(r => h.addCard(new Card('♠', r)));
  return h;
}

function makeTable(variantName) {
  const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
  const shoe = new Shoe(1, 0.75);
  shoe.shuffle();
  const variant = registry.get(variantName);
  return new Table({ shoe, ruleSet, variant });
}

// ── IGameVariant base class ──────────────────────────────────────────────────

describe('IGameVariant — base class', () => {
  test('name getter throws when not overridden', () => {
    const v = new IGameVariant();
    expect(() => v.name).toThrow();
  });

  test('description getter throws when not overridden', () => {
    const v = new IGameVariant();
    expect(() => v.description).toThrow();
  });

  test('modifyRuleSet returns the base rule set unchanged', () => {
    const v = new IGameVariant();
    const rs = { numDecks: 6 };
    expect(v.modifyRuleSet(rs)).toBe(rs);
  });

  test('canDoubleDown true for 2-card hand (standard default)', () => {
    const v = new IGameVariant();
    expect(v.canDoubleDown(makeHand('5', '6'))).toBe(true);
  });

  test('canDoubleDown false for 3-card hand (standard default)', () => {
    const v = new IGameVariant();
    expect(v.canDoubleDown(makeHand('5', '3', '2'))).toBe(false);
  });

  test('getSpecialActions returns empty array', () => {
    const v = new IGameVariant();
    expect(v.getSpecialActions(null, null)).toEqual([]);
  });

  test('getAdvisor returns null', () => {
    const v = new IGameVariant();
    expect(v.getAdvisor()).toBeNull();
  });
});

// ── StandardVariant ──────────────────────────────────────────────────────────

describe('StandardVariant', () => {
  const v = new StandardVariant();

  test('name is "standard"', () => {
    expect(v.name).toBe('standard');
  });

  test('description is non-empty string', () => {
    expect(typeof v.description).toBe('string');
    expect(v.description.length).toBeGreaterThan(0);
  });

  test('canDoubleDown true on 2-card hand', () => {
    expect(v.canDoubleDown(makeHand('8', '3'))).toBe(true);
  });

  test('canDoubleDown false on 3-card hand (no regression)', () => {
    expect(v.canDoubleDown(makeHand('5', '3', '2'))).toBe(false);
  });

  test('canDoubleDown false on 1-card hand', () => {
    expect(v.canDoubleDown(makeHand('A'))).toBe(false);
  });
});

// ── DoubleDownMadnessVariant ─────────────────────────────────────────────────

describe('DoubleDownMadnessVariant', () => {
  const v = new DoubleDownMadnessVariant();

  test('name is "double-down-madness"', () => {
    expect(v.name).toBe('double-down-madness');
  });

  test('description is non-empty string', () => {
    expect(typeof v.description).toBe('string');
    expect(v.description.length).toBeGreaterThan(0);
  });

  test('canDoubleDown true on 2-card hand', () => {
    expect(v.canDoubleDown(makeHand('5', '6'))).toBe(true);
  });

  test('canDoubleDown true on 3-card hand', () => {
    expect(v.canDoubleDown(makeHand('2', '3', '4'))).toBe(true);
  });

  test('canDoubleDown true on 4-card hand', () => {
    expect(v.canDoubleDown(makeHand('2', '2', '2', '3'))).toBe(true);
  });

  test('canDoubleDown false on 1-card hand', () => {
    expect(v.canDoubleDown(makeHand('A'))).toBe(false);
  });
});

// ── VariantRegistry ──────────────────────────────────────────────────────────

describe('VariantRegistry', () => {
  test('get("standard") returns a StandardVariant', () => {
    const v = registry.get('standard');
    expect(v).toBeInstanceOf(StandardVariant);
  });

  test('get("double-down-madness") returns a DoubleDownMadnessVariant', () => {
    const v = registry.get('double-down-madness');
    expect(v).toBeInstanceOf(DoubleDownMadnessVariant);
  });

  test('get returns null for an unknown variant name', () => {
    expect(registry.get('unknown-variant')).toBeNull();
  });

  test('list() includes all registered variant names', () => {
    const names = registry.list();
    expect(names).toContain('standard');
    expect(names).toContain('double-down-madness');
  });

  test('each VariantRegistry instance is independent', () => {
    const r1 = new VariantRegistry();
    const r2 = new VariantRegistry();
    expect(r1.get('standard')).not.toBe(r2.get('standard'));
  });
});

// ── Table integration ────────────────────────────────────────────────────────

describe('Table — canDoubleDown with StandardVariant (no regression)', () => {
  function setupTwoCardTurn(table, chipBalance = 500) {
    const betting = new BettingService();
    const p = new Player('Test');
    betting.buyChips(p, chipBalance);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    return { seat, player: p };
  }

  test('canDoubleDown true on 2-card initial hand', () => {
    const table = makeTable('standard');
    const { seat } = setupTwoCardTurn(table);
    if (table.phase === 'ROUND_RESULT') return; // dealer BJ, skip
    expect(table.canDoubleDown(seat)).toBe(true);
  });

  test('canDoubleDown false after a hit (3 cards)', () => {
    const table = makeTable('standard');
    const { seat, player } = setupTwoCardTurn(table);
    if (table.phase === 'ROUND_RESULT') return;
    // Force a non-bust card onto the hand without going through table.playerHit
    // so we can test canDoubleDown in isolation
    const h = player.hands[player._activeHandIdx];
    h.addCard(new Card('♠', '2'));
    expect(table.canDoubleDown(seat)).toBe(false);
  });
});

describe('Table — canDoubleDown with DoubleDownMadnessVariant', () => {
  function setupTwoCardTurn(table, chipBalance = 500) {
    const betting = new BettingService();
    const p = new Player('Test');
    betting.buyChips(p, chipBalance);
    const seat = table.addPlayer(p);
    table.startBetting();
    betting.placeBet(p, 50);
    table.startRound();
    return { seat, player: p };
  }

  test('canDoubleDown true on 2-card hand', () => {
    const table = makeTable('double-down-madness');
    const { seat } = setupTwoCardTurn(table);
    if (table.phase === 'ROUND_RESULT') return;
    expect(table.canDoubleDown(seat)).toBe(true);
  });

  test('canDoubleDown true on 3-card hand', () => {
    const table = makeTable('double-down-madness');
    const { seat, player } = setupTwoCardTurn(table);
    if (table.phase === 'ROUND_RESULT') return;
    const h = player.hands[player._activeHandIdx];
    h.addCard(new Card('♠', '2'));
    expect(table.canDoubleDown(seat)).toBe(true);
  });

  test('table.variant.name reports the active variant', () => {
    const table = makeTable('double-down-madness');
    expect(table.variant.name).toBe('double-down-madness');
  });
});
