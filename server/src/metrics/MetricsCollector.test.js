const { MetricsCollector } = require('./MetricsCollector');

function makeMockStore() {
  return {
    recordRound: jest.fn(),
    upsertPlayerStats: jest.fn(),
    recordServerEvent: jest.fn(),
    getRoundsSince: jest.fn().mockReturnValue([]),
    getPlayerStats: jest.fn(),
    getAllPlayerStats: jest.fn().mockReturnValue([]),
    getAggregates: jest.fn().mockReturnValue({
      totalRoundsAllTime: 0,
      totalRoundsToday: 0,
      variantBreakdown: {},
    }),
  };
}

function makeMockClient(readyState = 1) {
  return { readyState, send: jest.fn() };
}

function makeMockWss(clients = []) {
  return { clients: new Set(clients) };
}

describe('MetricsCollector', () => {
  let store;
  let wss;
  let collector;

  beforeEach(() => {
    store = makeMockStore();
    wss = makeMockWss();
    collector = new MetricsCollector(store, wss);
  });

  describe('setWss()', () => {
    test('replaces the wss used for broadcasting and health snapshots', () => {
      const laterWss = makeMockWss([makeMockClient(), makeMockClient()]);
      collector.setWss(laterWss);
      expect(collector.getHealthSnapshot().activeConnections).toBe(2);
    });
  });

  describe('onServerStart()', () => {
    test('records a "restart" server event', () => {
      collector.onServerStart();
      expect(store.recordServerEvent).toHaveBeenCalledWith(
        'restart',
        expect.objectContaining({ at: expect.any(String) })
      );
    });
  });

  describe('onRoundCompleted()', () => {
    test('calls metricsStore.recordRound() with correct data', () => {
      collector.onRoundCompleted({
        variant: 'standard',
        playerCount: 2,
        durationSecs: 45,
        outcomes: ['win', 'loss'],
      });

      expect(store.recordRound).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: 'standard',
          playerCount: 2,
          durationSecs: 45,
          outcomeCounts: { win: 1, loss: 1, push: 0 },
          completedAt: expect.any(String),
        })
      );
    });

    test('calls broadcastMetricsUpdate()', () => {
      const spy = jest.spyOn(collector, 'broadcastMetricsUpdate');
      collector.onRoundCompleted({
        variant: 'standard',
        playerCount: 1,
        durationSecs: 20,
        outcomes: ['push'],
      });
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('onPlayerConnected() / onPlayerDisconnected()', () => {
    test('onPlayerConnected() x3 updates peak to 3', () => {
      collector.onPlayerConnected('Alice');
      collector.onPlayerConnected('Bob');
      collector.onPlayerConnected('Carol');

      const metrics = collector.getFullMetrics();
      expect(metrics.activity.currentActivePlayers).toBe(3);
      expect(metrics.activity.peakConcurrentPlayers).toBe(3);
    });

    test('connecting 3 then disconnecting 1 leaves active at 2, peak at 3', () => {
      collector.onPlayerConnected('Alice');
      collector.onPlayerConnected('Bob');
      collector.onPlayerConnected('Carol');
      collector.onPlayerDisconnected('Bob');

      const metrics = collector.getFullMetrics();
      expect(metrics.activity.currentActivePlayers).toBe(2);
      expect(metrics.activity.peakConcurrentPlayers).toBe(3);
    });

    test('records a "peak_players" event only when a new peak is reached', () => {
      collector.onPlayerConnected('Alice');
      collector.onPlayerConnected('Bob');
      collector.onPlayerDisconnected('Bob');
      collector.onPlayerConnected('Carol');

      const peakEvents = store.recordServerEvent.mock.calls.filter(
        ([type]) => type === 'peak_players'
      );
      expect(peakEvents).toHaveLength(2);
    });

    test('active player count never drops below zero', () => {
      collector.onPlayerDisconnected('Ghost');
      expect(collector.getFullMetrics().activity.currentActivePlayers).toBe(0);
    });
  });

  describe('onPlayerHandCompleted()', () => {
    test('calls metricsStore.upsertPlayerStats() with correct data', () => {
      collector.onPlayerHandCompleted('Alice', {
        outcome: 'win',
        wasBlackjack: true,
        decisions: [{ correct: true }, { correct: false }, { correct: true }],
        variant: 'standard',
      });

      expect(store.upsertPlayerStats).toHaveBeenCalledWith('Alice', expect.objectContaining({
        totalHands: 1,
        wins: 1,
        losses: 0,
        pushes: 0,
        blackjacks: 1,
        correctDecisions: 2,
        totalDecisions: 3,
        favoriteVariant: 'standard',
        lastSeenAt: expect.any(String),
      }));
    });

    test('tracks the most-played variant as the favorite across calls', () => {
      collector.onPlayerHandCompleted('Alice', { outcome: 'win', wasBlackjack: false, decisions: [], variant: 'standard' });
      collector.onPlayerHandCompleted('Alice', { outcome: 'loss', wasBlackjack: false, decisions: [], variant: 'down-under' });
      collector.onPlayerHandCompleted('Alice', { outcome: 'win', wasBlackjack: false, decisions: [], variant: 'down-under' });

      const lastCall = store.upsertPlayerStats.mock.calls.at(-1);
      expect(lastCall[1].favoriteVariant).toBe('down-under');
    });
  });

  describe('getHealthSnapshot()', () => {
    test('returns uptime > 0 and memory values > 0 after onServerStart()', () => {
      const realNow = Date.now;
      let now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);

      collector.onServerStart();
      now += 5000;

      const health = collector.getHealthSnapshot();
      expect(health.uptime).toBeCloseTo(5, 5);
      expect(health.memoryUsedMB).toBeGreaterThan(0);
      expect(health.memoryTotalMB).toBeGreaterThan(0);
      expect(health.lastRestartAt).toEqual(expect.any(String));

      Date.now = realNow;
    });

    test('reports activeConnections from wss.clients.size', () => {
      wss.clients = new Set([makeMockClient(), makeMockClient(), makeMockClient()]);
      expect(collector.getHealthSnapshot().activeConnections).toBe(3);
    });

    test('returns uptime 0 and null lastRestartAt before onServerStart()', () => {
      const health = collector.getHealthSnapshot();
      expect(health.uptime).toBe(0);
      expect(health.lastRestartAt).toBeNull();
    });
  });

  describe('getFullMetrics()', () => {
    test('merges health, aggregates, and player stats correctly', () => {
      store.getAggregates.mockReturnValue({
        totalRoundsAllTime: 10,
        totalRoundsToday: 4,
        variantBreakdown: { standard: 10 },
      });
      store.getAllPlayerStats.mockReturnValue([
        {
          player_name: 'Alice',
          total_hands: 10,
          wins: 5,
          losses: 4,
          pushes: 1,
          blackjacks: 2,
          correct_decisions: 8,
          total_decisions: 10,
          favorite_variant: 'standard',
          last_seen_at: '2026-07-09T10:00:00.000Z',
        },
      ]);
      collector.onServerStart();

      const metrics = collector.getFullMetrics();

      expect(metrics.health).toEqual(expect.objectContaining({ environment: expect.any(String) }));
      expect(metrics.activity).toEqual(expect.objectContaining({
        totalRoundsAllTime: 10,
        totalRoundsToday: 4,
        variantBreakdown: { standard: 10 },
      }));
      expect(metrics.players).toEqual([
        expect.objectContaining({
          name: 'Alice',
          totalHands: 10,
          winRate: 50,
          blackjacksHit: 2,
          mostCommonOutcome: 'win',
          strategyAccuracy: 80,
          favoriteVariant: 'standard',
        }),
      ]);
    });

    test('handsPerHour sums player_count from rounds in the current hour bucket', () => {
      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);
      store.getRoundsSince.mockReturnValue([
        { player_count: 2, completed_at: new Date(now - 10 * 60 * 1000).toISOString() }, // 10 min ago
        { player_count: 3, completed_at: new Date(now - 30 * 60 * 1000).toISOString() }, // 30 min ago
      ]);

      expect(collector.getFullMetrics().activity.handsPerHour).toBe(5);
      Date.now.mockRestore();
    });

    test('averageRoundDuration is 0 with no rounds recorded', () => {
      expect(collector.getFullMetrics().activity.averageRoundDuration).toBe(0);
    });
  });

  describe('hourlyRoundCounts', () => {
    test('buckets rounds into 12 hourly slots, oldest first', () => {
      const now = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockReturnValue(now);
      store.getRoundsSince.mockReturnValue([
        { player_count: 4, completed_at: new Date(now - 11 * 60 * 60 * 1000).toISOString() }, // ~11h ago
        { player_count: 2, completed_at: new Date(now - 5 * 60 * 1000).toISOString() },       // current hour
      ]);

      const { hourlyRoundCounts } = collector.getFullMetrics().activity;
      expect(hourlyRoundCounts).toHaveLength(12);
      expect(hourlyRoundCounts[0]).toBe(4);
      expect(hourlyRoundCounts[11]).toBe(2);
      expect(hourlyRoundCounts.slice(1, 11).every((n) => n === 0)).toBe(true);
      Date.now.mockRestore();
    });

    test('returns all zeros when there are no recent rounds', () => {
      store.getRoundsSince.mockReturnValue([]);
      expect(collector.getFullMetrics().activity.hourlyRoundCounts).toEqual(new Array(12).fill(0));
    });
  });

  describe('broadcastMetricsUpdate()', () => {
    test('sends METRICS_UPDATE to all open wss clients', () => {
      const openClient = makeMockClient(1);
      const closedClient = makeMockClient(3);
      wss.clients = new Set([openClient, closedClient]);

      collector.broadcastMetricsUpdate();

      expect(openClient.send).toHaveBeenCalledTimes(1);
      expect(closedClient.send).not.toHaveBeenCalled();

      const [rawMsg] = openClient.send.mock.calls[0];
      const msg = JSON.parse(rawMsg);
      expect(msg.type).toBe('EVENT');
      expect(msg.event).toBe('METRICS_UPDATE');
      expect(msg.payload).toEqual(expect.objectContaining({ health: expect.any(Object) }));
    });

    test('does nothing when no wss is configured', () => {
      const noWssCollector = new MetricsCollector(store, null);
      expect(() => noWssCollector.broadcastMetricsUpdate()).not.toThrow();
    });
  });
});
