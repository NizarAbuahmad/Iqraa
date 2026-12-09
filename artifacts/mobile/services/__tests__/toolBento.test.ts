// Create's tools grid, bold direction (2026-12-09): six colour-blocked tiles in a bento, every other tool in
// the list under them. The spec is docs/superpowers/specs/2026-12-09-bold-direction-design.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BENTO, BENTO_GAP, BENTO_ROW, BENTO_TALL, splitBento } from '../toolBento.ts';
import { ALL_TOOLS, HOMEWORK_TOOL, TAB_TOOLS } from '../toolCatalog.ts';
import { CONCEPTS } from '../../constants/icons.ts';
import { contrast } from '../readableColor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the bento is the spec\'s: quiz tall, worksheet and lesson plan, slides across, activity and homework', () => {
  assert.deepEqual(BENTO.map(b => `${b.id}:${b.slot}`), [
    'quiz:tall', 'worksheet:tile', 'lesson-plan:tile', 'slides:wide', 'activity:tile', 'homework:tile',
  ]);
  assert.equal(BENTO_TALL, BENTO_ROW * 2 + BENTO_GAP, 'the tall tile is exactly two rows and the gap between them');
});

test('the six tiles wear the spec\'s colours, and white reads on each at 4.5:1', () => {
  const spec: Record<string, string> = {
    quiz: '#2455B8', 'lesson-plan': '#127D32', slides: '#6A3FB5', activity: '#B02A64', homework: '#0E6E8C',
  };
  const { bento } = splitBento(TAB_TOOLS, [HOMEWORK_TOOL]);
  assert.equal(bento.length, 6);
  for (const { tool } of bento) {
    if (spec[tool.id]) assert.equal(tool.color, spec[tool.id], tool.id);
    assert.ok(contrast('#FFFFFF', tool.color) >= 4.5, `${tool.id}: white on ${tool.color}`);
    assert.equal(tool.color, CONCEPTS[tool.id as keyof typeof CONCEPTS].color, `${tool.id} reads its concept`);
  }
  // The worksheet orange: the spec's #B3470B sits within ΔE 3 of the amber that means "now" (iconSystem.test.ts), so it is #C2410C.
  assert.equal(CONCEPTS.worksheet.color, '#C2410C');
});

test('no tool is dropped: the bento and the list together hold every tab tool, and homework is the one the catalog parks', () => {
  const { bento, rest } = splitBento(TAB_TOOLS, [HOMEWORK_TOOL]);
  const shown = new Set([...bento.map(b => b.tool.id), ...rest.map(t => t.id)]);
  for (const t of TAB_TOOLS) assert.ok(shown.has(t.id), `${t.id} vanished from Create`);
  assert.ok(!ALL_TOOLS.some(t => t.id === 'homework'), 'homework stays parked from the menus');
  assert.ok(shown.has('homework'));
  assert.deepEqual(rest.map(t => t.id), ['whiteboard', 'classroom', 'game', 'games', 'parent-msg']);
});

test('a bento tool the catalog lacks is skipped, not invented', () => {
  const { bento } = splitBento(TAB_TOOLS.filter(t => t.id !== 'slides'));
  assert.ok(!bento.some(b => b.tool.id === 'slides'));
});

test('ToolsGrid lays the tiles out from the config and keeps launching through toolLaunchParams, the tour target and the badges', () => {
  const grid = read('components', 'tools', 'ToolsGrid.tsx');
  assert.match(grid, /splitBento\(TAB_TOOLS, includeHomework \? \[HOMEWORK_TOOL\] : \[\]\)/);
  assert.match(grid, /toolLaunchParams\(/);
  assert.match(grid, /toolBadgeKey\(tool, newTools\)/);
  assert.match(grid, /<ToolTile\b/);
  // The `create-tools` tour target stays in the two Create layouts.
  for (const file of [['components', 'today', 'PhoneToday.tsx'], ['app', '(tabs)', 'index.tsx']]) {
    assert.match(read(...file), /<TourTarget id="create-tools"/, file.join('/'));
  }
});

test('ToolTile is a PressableScale in a solid fill with white text and a translucent white glyph tile', () => {
  const tile = read('components', 'ui', 'ToolTile.tsx');
  assert.match(tile, /<PressableScale\b/);
  assert.match(tile, /backgroundColor: color/, 'the fill is the concept colour, solid');
  assert.match(tile, /rgba\(255,255,255,0\.2\)/);
  assert.match(tile, /borderRadius: 28/);
  assert.match(tile, /minHeight: 44/);
  assert.match(tile, /accessibilityLabel=/);
  assert.doesNotMatch(tile, /useColors\(|colors\./, 'the fill and text are the same in light and dark, so nothing reads the palette');
  assert.doesNotMatch(tile, /LinearGradient/, 'every fill is solid (the spec has no gradients)');
});

test('the homework tile is on Create only: both Create layouts pass includeHomework, the Tools route does not', () => {
  assert.match(read('components', 'tools', 'ToolsGrid.tsx'), /includeHomework = false/, 'off unless a caller asks');
  for (const file of [['components', 'today', 'PhoneToday.tsx'], ['app', '(tabs)', 'index.tsx']]) {
    assert.match(read(...file), /<ToolsGrid\b[^>]*source="create"[^>]*\bincludeHomework\b/, file.join('/'));
  }
  assert.doesNotMatch(read('app', '(tabs)', 'ai-tools.tsx'), /includeHomework/, '/ai-tools must not show the homework tile');
  assert.match(read('services', 'homeAiTools.ts'), /id: 'homework'[^}]*enabled: false/, 'homeAiTools keeps homework disabled');
});

test('on desktop the capped bento sits at the reading edge, not packed left in the LTR-pinned document', () => {
  assert.match(read('components', 'tools', 'ToolsGrid.tsx'), /alignSelf: isRTL \? 'flex-end' : 'flex-start'/);
});
