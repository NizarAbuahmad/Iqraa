// The app loads appHelp's anchored rules with `import()` (see `loadAppHelp`);
// the sync matchers under test need them present, so load them first.
const { loadAppHelp } = await import('../services/appHelp.ts');
await loadAppHelp();
