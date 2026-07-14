const fs = require('fs');
const os = require('os');
const path = require('path');
const { MetricsStore } = require('./MetricsStore');

function tempDbPath() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'metrics-store-')), 'metrics.db');
}

describe('MetricsStore', () => {
  let dbPath;
  let store;

  beforeEach(() => {
    dbPath = tempDbPath();
    store = new MetricsStore(dbPath).initialize();
  });

  afterEach(() => {
    store.close();
    fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
  });

  test('initialize() creates all three tables', () => {
    const tables = store._db
      .prepare('SELECT name FROM sqlite_master WHERE type = \'table\' ORDER BY name')
      .all()
      .map((row) => row.name);

    expect(tables).toEqual(expect.arrayContaining(['rounds', 'player_stats', 'server_events']));
  });

  test('recordRound() inserts a row; getRoundsSince() returns it', () => {
    store.recordRound({
      completedAt: '2026-07-09T10:00:00.000Z',
      variant: 'standard',
      playerCount: 2,
      durationSecs: 45,
      outcomeCounts: { win: 1, loss: 1, push: 0 },
    });

    const rounds = store.getRoundsSince('2026-07-01T00:00:00.000Z');
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({
      variant: 'standard',
      player_count: 2,
      duration_secs: 45,
      outcome_counts: { win: 1, loss: 1, push: 0 },
    });
  });

  test('getRoundsSince() excludes rounds before the given timestamp', () => {
    store.recordRound({
      completedAt: '2026-07-01T00:00:00.000Z',
      variant: 'standard',
      playerCount: 1,
      durationSecs: 30,
      outcomeCounts: { win: 1, loss: 0, push: 0 },
    });

    expect(store.getRoundsSince('2026-07-05T00:00:00.000Z')).toHaveLength(0);
  });

  test('upsertPlayerStats() creates a new row', () => {
    store.upsertPlayerStats('Alice', {
      totalHands: 10,
      wins: 4,
      losses: 5,
      pushes: 1,
      blackjacks: 1,
      correctDecisions: 8,
      totalDecisions: 10,
      favoriteVariant: 'standard',
      lastSeenAt: '2026-07-09T10:00:00.000Z',
    });

    const stats = store.getPlayerStats('Alice');
    expect(stats).toMatchObject({
      player_name: 'Alice',
      total_hands: 10,
      wins: 4,
      losses: 5,
      pushes: 1,
      blackjacks: 1,
      correct_decisions: 8,
      total_decisions: 10,
      favorite_variant: 'standard',
    });
  });

  test('upsertPlayerStats() accumulates totals when called again', () => {
    store.upsertPlayerStats('Alice', {
      totalHands: 10,
      wins: 4,
      losses: 5,
      pushes: 1,
      favoriteVariant: 'standard',
      lastSeenAt: '2026-07-09T10:00:00.000Z',
    });

    store.upsertPlayerStats('Alice', {
      totalHands: 5,
      wins: 3,
      losses: 2,
      pushes: 0,
      favoriteVariant: 'down-under',
      lastSeenAt: '2026-07-09T11:00:00.000Z',
    });

    const stats = store.getPlayerStats('Alice');
    expect(stats.total_hands).toBe(15);
    expect(stats.wins).toBe(7);
    expect(stats.losses).toBe(7);
    expect(stats.favorite_variant).toBe('down-under');
    expect(stats.last_seen_at).toBe('2026-07-09T11:00:00.000Z');

    expect(store.getAllPlayerStats()).toHaveLength(1);
  });

  test('recordServerEvent() inserts a row into server_events', () => {
    store.recordServerEvent('restart', { at: '2026-07-09T10:00:00.000Z' });

    const rows = store._db.prepare('SELECT * FROM server_events').all();
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe('restart');
    expect(JSON.parse(rows[0].value)).toEqual({ at: '2026-07-09T10:00:00.000Z' });
  });

  test('getAggregates() returns correct totals after inserting known rounds', () => {
    const todayIso = new Date().toISOString();
    const yesterdayIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

    store.recordRound({
      completedAt: todayIso,
      variant: 'standard',
      playerCount: 1,
      durationSecs: 30,
      outcomeCounts: { win: 1, loss: 0, push: 0 },
    });
    store.recordRound({
      completedAt: todayIso,
      variant: 'down-under',
      playerCount: 2,
      durationSecs: 40,
      outcomeCounts: { win: 0, loss: 1, push: 0 },
    });
    store.recordRound({
      completedAt: yesterdayIso,
      variant: 'standard',
      playerCount: 1,
      durationSecs: 20,
      outcomeCounts: { win: 0, loss: 0, push: 1 },
    });

    const aggregates = store.getAggregates();
    expect(aggregates.totalRoundsAllTime).toBe(3);
    expect(aggregates.totalRoundsToday).toBe(2);
    expect(aggregates.variantBreakdown).toEqual({ standard: 2, 'down-under': 1 });
  });

  test('database persists between MetricsStore instance restarts (close + reopen)', () => {
    store.recordRound({
      completedAt: '2026-07-09T10:00:00.000Z',
      variant: 'standard',
      playerCount: 1,
      durationSecs: 30,
      outcomeCounts: { win: 1, loss: 0, push: 0 },
    });
    store.upsertPlayerStats('Bob', { totalHands: 3, wins: 1, losses: 2, pushes: 0 });
    store.close();

    const reopened = new MetricsStore(dbPath).initialize();
    expect(reopened.getRoundsSince('2026-07-01T00:00:00.000Z')).toHaveLength(1);
    expect(reopened.getPlayerStats('Bob')).toMatchObject({ total_hands: 3, wins: 1 });

    store = reopened;
  });
});
