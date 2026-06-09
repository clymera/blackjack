module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
  plugins: [
    // Vite replaces import.meta.env at build time; Jest uses Babel which doesn't
    // understand import.meta. This plugin stubs it with { env: {} } so tests run.
    function ({ types: t }) {
      return {
        visitor: {
          MetaProperty(path) {
            if (
              path.node.meta.name === 'import' &&
              path.node.property.name === 'meta'
            ) {
              path.replaceWith(
                t.objectExpression([
                  t.objectProperty(
                    t.identifier('env'),
                    t.objectExpression([]),
                  ),
                ]),
              );
            }
          },
        },
      };
    },
  ],
};
