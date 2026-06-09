class ServerConfig {
  // argv: process.argv-style array; env: process.env-style object.
  // CLI args take precedence over env vars; env vars over built-in defaults.
  static parse(argv = process.argv, env = process.env) {
    const args = argv.slice(2);
    const config = {
      numDecks: parseInt(env.DECKS, 10) || 6,
      reshuffleThreshold: parseFloat(env.RESHUFFLE_THRESHOLD) || 0.75,
      port: parseInt(env.PORT, 10) || 8080,
    };

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--decks' && i + 1 < args.length) {
        const val = parseInt(args[++i], 10);
        if (isNaN(val) || val < 1 || val > 8) {
          throw new Error('Invalid --decks value: must be an integer between 1 and 8.');
        }
        config.numDecks = val;
      } else if (args[i] === '--reshuffle-threshold' && i + 1 < args.length) {
        const val = parseFloat(args[++i]);
        if (isNaN(val) || val < 0.5 || val > 0.95) {
          throw new Error('Invalid --reshuffle-threshold value: must be between 0.5 and 0.95.');
        }
        config.reshuffleThreshold = val;
      } else if (args[i] === '--port' && i + 1 < args.length) {
        config.port = parseInt(args[++i], 10);
      }
    }

    return Object.freeze(config);
  }
}

module.exports = { ServerConfig };
