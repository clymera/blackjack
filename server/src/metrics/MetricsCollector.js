const ws = require('ws');
const { version } = require('../../package.json');

const OUTCOMES = ['win', 'loss', 'push'];
const HOURLY_BUCKET_MS = 60 * 60 * 1000;
const HOURLY_BUCKET_COUNT = 12;
const EPOCH_ISO = new Date(0).toISOString();

class MetricsCollector {
  constructor(metricsStore, wss) {
    this._store = metricsStore;
    this._wss = wss;
    this._startedAt = null;
    this._currentActivePlayers = 0;
    this._peakConcurrentPlayers = 0;
    this._playerVariantCounts = new Map();
  }

  setWss(wss) {
    this._wss = wss;
  }

  onServerStart() {
    this._startedAt = new Date(Date.now());
    this._store.recordServerEvent('restart', { at: this._startedAt.toISOString() });
  }

  onPlayerConnected(playerName) {
    this._currentActivePlayers += 1;
    if (this._currentActivePlayers > this._peakConcurrentPlayers) {
      this._peakConcurrentPlayers = this._currentActivePlayers;
      this._store.recordServerEvent('peak_players', {
        count: this._peakConcurrentPlayers,
        playerName,
      });
    }
  }

  onPlayerDisconnected(_playerName) {
    this._currentActivePlayers = Math.max(0, this._currentActivePlayers - 1);
  }

  onRoundCompleted(roundSummary) {
    const { variant, playerCount, durationSecs, outcomes } = roundSummary;
    const outcomeCounts = { win: 0, loss: 0, push: 0 };
    for (const outcome of outcomes) {
      if (OUTCOMES.includes(outcome)) outcomeCounts[outcome] += 1;
    }

    this._store.recordRound({
      completedAt: new Date().toISOString(),
      variant,
      playerCount,
      durationSecs,
      outcomeCounts,
    });

    this.broadcastMetricsUpdate();
  }

  onPlayerHandCompleted(playerName, handSummary) {
    const { outcome, wasBlackjack, decisions = [], variant } = handSummary;

    this._store.upsertPlayerStats(playerName, {
      totalHands: 1,
      wins: outcome === 'win' ? 1 : 0,
      losses: outcome === 'loss' ? 1 : 0,
      pushes: outcome === 'push' ? 1 : 0,
      blackjacks: wasBlackjack ? 1 : 0,
      correctDecisions: decisions.filter((d) => d.correct).length,
      totalDecisions: decisions.length,
      favoriteVariant: this._trackFavoriteVariant(playerName, variant),
      lastSeenAt: new Date().toISOString(),
    });
  }

  getHealthSnapshot() {
    const mem = process.memoryUsage();
    return {
      uptime: this._startedAt ? (Date.now() - this._startedAt.getTime()) / 1000 : 0,
      memoryUsedMB: mem.heapUsed / 1024 / 1024,
      memoryTotalMB: mem.heapTotal / 1024 / 1024,
      activeConnections: this._wss?.clients?.size ?? 0,
      environment: process.env.NODE_ENV || 'development',
      serverVersion: version,
      lastRestartAt: this._startedAt ? this._startedAt.toISOString() : null,
    };
  }

  getFullMetrics() {
    const aggregates = this._store.getAggregates();
    const players = this._store.getAllPlayerStats().map((row) => this._formatPlayer(row));
    const hourlyRoundCounts = this._hourlyRoundCounts();

    return {
      health: this.getHealthSnapshot(),
      activity: {
        totalRoundsAllTime: aggregates.totalRoundsAllTime,
        totalRoundsToday: aggregates.totalRoundsToday,
        handsPerHour: hourlyRoundCounts[HOURLY_BUCKET_COUNT - 1],
        hourlyRoundCounts,
        peakConcurrentPlayers: this._peakConcurrentPlayers,
        currentActivePlayers: this._currentActivePlayers,
        averageRoundDuration: this._averageRoundDuration(),
        variantBreakdown: aggregates.variantBreakdown,
      },
      players,
    };
  }

  broadcastMetricsUpdate() {
    if (!this._wss?.clients) return;

    const payload = this.getFullMetrics();
    const msg = JSON.stringify({ type: 'EVENT', event: 'METRICS_UPDATE', payload });
    for (const client of this._wss.clients) {
      if (client.readyState === ws.WebSocket.OPEN) client.send(msg);
    }
  }

  _trackFavoriteVariant(playerName, variant) {
    if (!this._playerVariantCounts.has(playerName)) {
      this._playerVariantCounts.set(playerName, new Map());
    }
    const counts = this._playerVariantCounts.get(playerName);
    counts.set(variant, (counts.get(variant) || 0) + 1);

    let favorite = variant;
    let highest = 0;
    for (const [candidate, count] of counts) {
      if (count > highest) {
        highest = count;
        favorite = candidate;
      }
    }
    return favorite;
  }

  // Buckets rounds from the last HOURLY_BUCKET_COUNT hours into one hand-count
  // per hour, oldest first. The last entry is the current (most recent) hour —
  // the same window handsPerHour used before this was introduced.
  _hourlyRoundCounts() {
    const now = Date.now();
    const since = new Date(now - HOURLY_BUCKET_COUNT * HOURLY_BUCKET_MS).toISOString();
    const rounds = this._store.getRoundsSince(since);

    const buckets = new Array(HOURLY_BUCKET_COUNT).fill(0);
    for (const round of rounds) {
      const roundTime = new Date(round.completed_at).getTime();
      const bucketsAgo = Math.floor((now - roundTime) / HOURLY_BUCKET_MS);
      const idx = HOURLY_BUCKET_COUNT - 1 - bucketsAgo;
      if (idx >= 0 && idx < HOURLY_BUCKET_COUNT) buckets[idx] += round.player_count;
    }
    return buckets;
  }

  _averageRoundDuration() {
    const rounds = this._store.getRoundsSince(EPOCH_ISO);
    if (rounds.length === 0) return 0;
    const total = rounds.reduce((sum, round) => sum + round.duration_secs, 0);
    return Math.round(total / rounds.length);
  }

  _formatPlayer(row) {
    const decided = row.wins + row.losses + row.pushes;
    const outcomeCounts = { win: row.wins, loss: row.losses, push: row.pushes };
    const mostCommonOutcome = OUTCOMES.reduce((best, outcome) =>
      outcomeCounts[outcome] > outcomeCounts[best] ? outcome : best, 'win');

    return {
      name: row.player_name,
      totalHands: row.total_hands,
      wins: row.wins,
      losses: row.losses,
      pushes: row.pushes,
      winRate: decided > 0 ? (row.wins / decided) * 100 : 0,
      blackjacksHit: row.blackjacks,
      mostCommonOutcome,
      strategyAccuracy: row.total_decisions > 0
        ? (row.correct_decisions / row.total_decisions) * 100
        : 0,
      favoriteVariant: row.favorite_variant,
      lastSeenAt: row.last_seen_at,
    };
  }
}

module.exports = { MetricsCollector };
