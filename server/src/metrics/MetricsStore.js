const Database = require('better-sqlite3');

class MetricsStore {
  constructor(dbPath) {
    this._db = new Database(dbPath);
    this._db.pragma('journal_mode = WAL');
  }

  initialize() {
    this._db.exec(`
      CREATE TABLE IF NOT EXISTS rounds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        completed_at TEXT NOT NULL,
        variant TEXT NOT NULL,
        player_count INTEGER NOT NULL,
        duration_secs INTEGER NOT NULL,
        outcome_counts TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS player_stats (
        player_name TEXT PRIMARY KEY,
        total_hands INTEGER DEFAULT 0,
        wins INTEGER DEFAULT 0,
        losses INTEGER DEFAULT 0,
        pushes INTEGER DEFAULT 0,
        blackjacks INTEGER DEFAULT 0,
        correct_decisions INTEGER DEFAULT 0,
        total_decisions INTEGER DEFAULT 0,
        favorite_variant TEXT,
        last_seen_at TEXT
      );

      CREATE TABLE IF NOT EXISTS server_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        value TEXT,
        recorded_at TEXT NOT NULL
      );
    `);

    return this;
  }

  close() {
    this._db.close();
  }

  recordRound({ completedAt, variant, playerCount, durationSecs, outcomeCounts }) {
    this._db
      .prepare(
        `INSERT INTO rounds (completed_at, variant, player_count, duration_secs, outcome_counts)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(completedAt, variant, playerCount, durationSecs, JSON.stringify(outcomeCounts));
  }

  upsertPlayerStats(name, statsData) {
    const existing = this.getPlayerStats(name);

    const merged = {
      total_hands: (existing?.total_hands || 0) + (statsData.totalHands || 0),
      wins: (existing?.wins || 0) + (statsData.wins || 0),
      losses: (existing?.losses || 0) + (statsData.losses || 0),
      pushes: (existing?.pushes || 0) + (statsData.pushes || 0),
      blackjacks: (existing?.blackjacks || 0) + (statsData.blackjacks || 0),
      correct_decisions: (existing?.correct_decisions || 0) + (statsData.correctDecisions || 0),
      total_decisions: (existing?.total_decisions || 0) + (statsData.totalDecisions || 0),
      favorite_variant: statsData.favoriteVariant ?? existing?.favorite_variant ?? null,
      last_seen_at: statsData.lastSeenAt ?? existing?.last_seen_at ?? null,
    };

    this._db
      .prepare(
        `INSERT INTO player_stats
           (player_name, total_hands, wins, losses, pushes, blackjacks,
            correct_decisions, total_decisions, favorite_variant, last_seen_at)
         VALUES (@player_name, @total_hands, @wins, @losses, @pushes, @blackjacks,
                 @correct_decisions, @total_decisions, @favorite_variant, @last_seen_at)
         ON CONFLICT(player_name) DO UPDATE SET
           total_hands = excluded.total_hands,
           wins = excluded.wins,
           losses = excluded.losses,
           pushes = excluded.pushes,
           blackjacks = excluded.blackjacks,
           correct_decisions = excluded.correct_decisions,
           total_decisions = excluded.total_decisions,
           favorite_variant = excluded.favorite_variant,
           last_seen_at = excluded.last_seen_at`
      )
      .run({ player_name: name, ...merged });
  }

  recordServerEvent(type, value) {
    this._db
      .prepare(`INSERT INTO server_events (event_type, value, recorded_at) VALUES (?, ?, ?)`)
      .run(type, JSON.stringify(value ?? null), new Date().toISOString());
  }

  getRoundsSince(isoTimestamp) {
    return this._db
      .prepare(`SELECT * FROM rounds WHERE completed_at >= ? ORDER BY completed_at ASC`)
      .all(isoTimestamp)
      .map((row) => ({ ...row, outcome_counts: JSON.parse(row.outcome_counts) }));
  }

  getPlayerStats(name) {
    return this._db.prepare(`SELECT * FROM player_stats WHERE player_name = ?`).get(name);
  }

  getAllPlayerStats() {
    return this._db.prepare(`SELECT * FROM player_stats`).all();
  }

  getAggregates() {
    const totalRoundsAllTime = this._db
      .prepare(`SELECT COUNT(*) AS count FROM rounds`)
      .get().count;

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const totalRoundsToday = this._db
      .prepare(`SELECT COUNT(*) AS count FROM rounds WHERE completed_at >= ?`)
      .get(todayStart.toISOString()).count;

    const variantRows = this._db
      .prepare(`SELECT variant, COUNT(*) AS count FROM rounds GROUP BY variant`)
      .all();
    const variantBreakdown = {};
    for (const row of variantRows) {
      variantBreakdown[row.variant] = row.count;
    }

    return { totalRoundsAllTime, totalRoundsToday, variantBreakdown };
  }
}

module.exports = { MetricsStore };
