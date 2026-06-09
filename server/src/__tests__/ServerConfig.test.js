const { ServerConfig } = require('../ServerConfig');

describe('ServerConfig.parse()', () => {
  test('returns correct defaults when no args passed', () => {
    const config = ServerConfig.parse(['node', 'server.js']);
    expect(config.numDecks).toBe(6);
    expect(config.reshuffleThreshold).toBe(0.75);
    expect(config.port).toBe(8080);
  });

  test('parses --decks 4 correctly', () => {
    const config = ServerConfig.parse(['node', 'server.js', '--decks', '4']);
    expect(config.numDecks).toBe(4);
  });

  test('parses --reshuffle-threshold 0.6 correctly', () => {
    const config = ServerConfig.parse(['node', 'server.js', '--reshuffle-threshold', '0.6']);
    expect(config.reshuffleThreshold).toBeCloseTo(0.6);
  });

  test('parses --decks and --reshuffle-threshold together', () => {
    const config = ServerConfig.parse([
      'node', 'server.js', '--decks', '2', '--reshuffle-threshold', '0.8',
    ]);
    expect(config.numDecks).toBe(2);
    expect(config.reshuffleThreshold).toBeCloseTo(0.8);
  });

  test('rejects --decks 0 with a validation error', () => {
    expect(() =>
      ServerConfig.parse(['node', 'server.js', '--decks', '0'])
    ).toThrow();
  });

  test('rejects --decks 9 (above maximum of 8)', () => {
    expect(() =>
      ServerConfig.parse(['node', 'server.js', '--decks', '9'])
    ).toThrow();
  });

  test('rejects --decks 1 is accepted (minimum)', () => {
    const config = ServerConfig.parse(['node', 'server.js', '--decks', '1']);
    expect(config.numDecks).toBe(1);
  });

  test('rejects --decks 8 is accepted (maximum)', () => {
    const config = ServerConfig.parse(['node', 'server.js', '--decks', '8']);
    expect(config.numDecks).toBe(8);
  });

  test('rejects --reshuffle-threshold 0.4 (below minimum 0.5)', () => {
    expect(() =>
      ServerConfig.parse(['node', 'server.js', '--reshuffle-threshold', '0.4'])
    ).toThrow();
  });

  test('rejects --reshuffle-threshold 0.96 (above maximum 0.95)', () => {
    expect(() =>
      ServerConfig.parse(['node', 'server.js', '--reshuffle-threshold', '0.96'])
    ).toThrow();
  });

  test('config object is frozen', () => {
    const config = ServerConfig.parse(['node', 'server.js']);
    expect(Object.isFrozen(config)).toBe(true);
  });
});

describe('ServerConfig.parse() — environment variable fallbacks', () => {
  test('DECKS env var sets numDecks', () => {
    const config = ServerConfig.parse(['node', 'server.js'], { DECKS: '4' });
    expect(config.numDecks).toBe(4);
  });

  test('RESHUFFLE_THRESHOLD env var sets reshuffleThreshold', () => {
    const config = ServerConfig.parse(['node', 'server.js'], { RESHUFFLE_THRESHOLD: '0.6' });
    expect(config.reshuffleThreshold).toBeCloseTo(0.6);
  });

  test('PORT env var sets port', () => {
    const config = ServerConfig.parse(['node', 'server.js'], { PORT: '10000' });
    expect(config.port).toBe(10000);
  });

  test('CLI --decks overrides DECKS env var', () => {
    const config = ServerConfig.parse(['node', 'server.js', '--decks', '2'], { DECKS: '4' });
    expect(config.numDecks).toBe(2);
  });

  test('CLI --reshuffle-threshold overrides RESHUFFLE_THRESHOLD env var', () => {
    const config = ServerConfig.parse(
      ['node', 'server.js', '--reshuffle-threshold', '0.8'],
      { RESHUFFLE_THRESHOLD: '0.6' },
    );
    expect(config.reshuffleThreshold).toBeCloseTo(0.8);
  });

  test('CLI --port overrides PORT env var', () => {
    const config = ServerConfig.parse(
      ['node', 'server.js', '--port', '9999'],
      { PORT: '10000' },
    );
    expect(config.port).toBe(9999);
  });

  test('missing env vars fall back to built-in defaults', () => {
    const config = ServerConfig.parse(['node', 'server.js'], {});
    expect(config.numDecks).toBe(6);
    expect(config.reshuffleThreshold).toBeCloseTo(0.75);
    expect(config.port).toBe(8080);
  });
});
