import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/bin.ts'],
  outDir: 'dist',
  format: 'esm',
  platform: 'node',
  target: 'node22',
  // The published package has no runtime dependencies: everything (core
  // sources, unified stack, commander, execa, tinyglobby) is bundled.
  // All of them are devDependencies here, so tsdown bundles them by default.
  dts: false,
  minify: false,
  clean: true,
  outExtensions: () => ({ js: '.js' }),
  // package.json already declares bin and no exports map; do not let
  // tsdown rewrite either field.
  exports: false,
});
