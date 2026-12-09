// The phone tab bar floats (bold direction, 2026-12-09). Spec: docs/superpowers/specs/2026-12-09-bold-direction-design.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLOATING_BAR, floatingBarBottom, floatingBarReserve, floatingBarTop } from '../floatingTabBar.ts';
import { contrast } from '../readableColor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the bar is the spec\'s: 68 high, radius 34, inset 16 from the sides and 18 from the bottom', () => {
  assert.deepEqual(
    [FLOATING_BAR.height, FLOATING_BAR.radius, FLOATING_BAR.side, FLOATING_BAR.bottom],
    [68, 34, 16, 18],
  );
  assert.equal(FLOATING_BAR.fill, '#10201F');
  assert.equal(FLOATING_BAR.active, '#F6F3EC');
  assert.equal(FLOATING_BAR.idle, '#C9D6D3');
  assert.ok(FLOATING_BAR.item + 2 * 8 <= FLOATING_BAR.height, 'the selected pill fits the bar with 8 points above and below');
  assert.ok(FLOATING_BAR.item >= 44, 'a tab stays a 44-point target');
});

test('idle tabs and the selected pill read on their grounds at 4.5:1', () => {
  assert.ok(contrast(FLOATING_BAR.idle, FLOATING_BAR.fill) >= 4.5, `idle on the bar: ${contrast(FLOATING_BAR.idle, FLOATING_BAR.fill).toFixed(2)}`);
  assert.ok(contrast(FLOATING_BAR.activeInk, FLOATING_BAR.active) >= 4.5, 'ink on the selected pill');
});

test('the bar clears a home indicator, and screens reserve room above it', () => {
  assert.equal(floatingBarBottom(0), 18);
  assert.equal(floatingBarBottom(34), 34, 'with a 34-point inset the bar sits on the inset, not under the indicator');
  assert.equal(floatingBarTop(0), 86);
  assert.equal(floatingBarTop(34), 102);
  assert.equal(floatingBarReserve(0), 110);
  assert.ok(floatingBarReserve(34) > floatingBarTop(34), 'the last row ends above the bar');
});

test('the tab layout floats the bar on a phone only, and keeps what the tour, the keyboard and hidden routes need', () => {
  const layout = read('app', '(tabs)', '_layout.tsx');
  assert.match(layout, /FLOATING_BAR\.height/);
  assert.match(layout, /floatingBarBottom\(insets\.bottom\)/);
  assert.match(layout, /tabBarHideOnKeyboard: true/);
  assert.match(layout, /<TourTabButton tabName=\{entry\.name\}/);
  assert.match(layout, /\.\.\.\(isDesktop \? \{ display: 'none' as const \} : \{\}\)/, 'the desktop sidebar replaces the bar');
  assert.match(layout, /\.\.\.HIDDEN/);
  assert.match(layout, /tabIcon\(/);
});

test('every tab screen pads its content by the reserve, not a hand-written 120', () => {
  for (const f of [
    ['components', 'today', 'PhoneToday.tsx'],
    ['app', '(tabs)', 'ai-tools.tsx'],
    ['app', '(tabs)', 'profile.tsx'],
    ['app', '(tabs)', 'notifications.tsx'],
    ['app', 'curriculum', 'resources.tsx'],
  ]) {
    const src = read(...f);
    assert.match(src, /floatingBarReserve\(/, `${f.join('/')} does not reserve room under the floating bar`);
    assert.doesNotMatch(src, /paddingBottom: (asTab \? )?120/, `${f.join('/')} still pads 120`);
  }
  assert.match(read('app', '(tabs)', 'my-classes.tsx'), /floatingBarTop\(/);
});
