class ServerConfig {
  static parse(argv = process.argv) {
    const args = argv.slice(2);
    const config = {
      numDecks: 6,
      reshuffleThreshold: 0.75,
      port: 8080,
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
