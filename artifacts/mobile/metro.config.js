const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// `knowledge-base/` is not a workspace package, so Expo's default config does
// not watch it — but the app imports the curriculum's figure index (JSON) and
// the figure PNGs from there. Metro refuses to resolve anything outside
// projectRoot + watchFolders, so without this line every one of those imports
// fails the bundle with "None of these files exist".
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../../knowledge-base'),
];

config.resolver = config.resolver ?? {};
// Exclude ephemeral openai tmp directories that Metro tries to watch
// but disappear after pnpm install
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : config.resolver.blockList
      ? [config.resolver.blockList]
      : []),
  /node_modules\/.*_tmp_\d+\/.*/,
  /node_modules\/openai_tmp.*/,
];

// The web export keeps non-ASCII text as UTF-8. Metro's minifier defaults to
// `ascii_only: true`, which writes every Arabic letter as a six-byte `\u06xx`
// escape instead of its two UTF-8 bytes: 1.8 million of them made about 7 MiB
// of the 21.99 MiB web entry bundle (2026-12-06), against Cloudflare Pages'
// 25 MiB per-file ceiling (`scripts/check-web-bundle-size.mjs`). The page
// declares `<meta charset="utf-8">`, so a browser decodes it the same. Web
// export only: native bundles stay exactly as they were. `expo export
// --platform web` (build:web) is how the web bundle is built.
const platformFlag = process.argv.findIndex(a => a === '--platform' || a === '-p');
if (platformFlag !== -1 && process.argv[platformFlag + 1] === 'web') {
  config.transformer = {
    ...config.transformer,
    minifierConfig: {
      ...config.transformer?.minifierConfig,
      output: { ...config.transformer?.minifierConfig?.output, ascii_only: false },
    },
  };
}

module.exports = config;
