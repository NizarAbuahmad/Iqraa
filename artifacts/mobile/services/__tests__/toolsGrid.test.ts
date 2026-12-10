// The tools grid is one grid of lifted, coloured cards on every size, with no section headings
// (dropped on purpose on 2026-09-25). Since the four-tab bar (2026-12-08) it is ONE component,
// `components/tools/ToolsGrid.tsx`: the Tools route and Create both render it, so these
// fail if a copy of the cards comes back, or if the two stop reporting separate analytics sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const route = read('app', '(tabs)', 'ai-tools.tsx');
const src = read('components', 'tools', 'ToolsGrid.tsx');

test('the tools are lifted cards that give when pressed', () => {
  assert.match(src, /<PressableScale\b/, 'ToolCard is not PressableScale');
  assert.match(src, /\buseSurface\(/, 'ToolCard does not take useSurface()');
});

test('phones get the grid card too, not the old row', () => {
  assert.doesNotMatch(src, /grid=\{isDesktop\}/, 'the grid card is still desktop-only');
});

test('no section headings came back', () => {
  assert.doesNotMatch(src, /toolsBeforeClass|toolsDuringClass|toolsAfterClass/, 'the before/during/after headings were dropped on purpose');
  assert.doesNotMatch(route, /toolsBeforeClass|toolsDuringClass|toolsAfterClass/, 'the before/during/after headings were dropped on purpose');
});

test('the grid runs right to left in Arabic on every size, not just phones', () => {
  // The desktop grid was `flexDirection: 'row'` whatever the language, so the
  // first tool sat top-left in Arabic while the phone grid started top-right.
  assert.doesNotMatch(src, /listGrid:\s*\{[^}]*flexDirection/, 'listGrid fixes its own direction; it must follow isRTL');
  assert.match(src, /styles\.list,\s*isDesktop \? styles\.listGrid : styles\.listGridPhone,\s*\{ flexDirection: isRTL \? 'row-reverse' : 'row' \}/,
    'the grid takes its direction from isRTL on both sizes');
});

test('the Tools route renders the shared grid and defines no card of its own', () => {
  assert.match(route, /<ToolsGrid\b[^>]*source="tools_tab"/);
  assert.doesNotMatch(route, /function ToolCard|TAB_TOOLS/);
});

test('the grid reports the source it was given, not a literal', () => {
  assert.match(src, /trackEvent\('tool_opened', \{ toolId: tool\.id, source \}\)/);
  assert.doesNotMatch(src, /trackEvent\([^)]*'tools_tab'/);
});

test('Create renders the grid on both layouts, on the lesson its band shows, and registers the tour target', () => {
  for (const file of [['components', 'today', 'PhoneToday.tsx'], ['app', '(tabs)', 'index.tsx']]) {
    const src = read(...file);
    assert.match(src, /<ToolsGrid\b[^>]*source="create"[^>]*lessonParams=\{toolParams\}/, file.join('/'));
    assert.match(src, /<TourTarget id="create-tools"/, file.join('/'));
    assert.doesNotMatch(src, /source: 'today'/, `${file.join('/')} still reports the old quick-tools source`);
  }
});
