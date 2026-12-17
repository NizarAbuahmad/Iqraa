import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, readableOn, textOn } from '../readableColor.ts';
import { IQRRA_ROLES } from '../../constants/iqrraTokens.ts';

// palette.card in each scheme: iqrraPalette maps card ← surfaceLow. Hand-copied hexes of the old
// palette (#FFFFFF, #111F36) stood here until 2026-12-06 and kept passing on surfaces nobody saw.
const CARDS = [IQRRA_ROLES.light.surfaceLow, IQRRA_ROLES.dark.surfaceLow];

const STOCK = ['#3B82F6', '#E67E22', '#10B981', '#A855F7', '#F43F5E', '#0EA5E9', '#F59E0B'];

test('every stock category colour becomes AA text on the light and dark cards', () => {
  for (const surface of CARDS) {
    for (const c of STOCK) assert.ok(contrast(readableOn(c, surface), surface) >= 4.5, `${c} on ${surface}`);
  }
});

test('a colour that already passes is left alone', () => {
  assert.equal(readableOn('#006D65', '#FFFFFF'), '#006D65');
});

// colors.ts touches react-native at module scope and this runner has no RN transform, so the pairs are
// rebuilt from the tokens it maps them from: secondary ← secondaryContainer, secondaryForeground ←
// onSecondaryContainer, muted ← surfaceContainer, mutedForeground ← onSurfaceVariant. `live` is the one
// colour colors.ts still types itself (the amber that means "now").
test('the live accent and the disabled-button tints are AA in both schemes', () => {
  const L = IQRRA_ROLES.light, D = IQRRA_ROLES.dark;
  assert.ok(contrast('#FFFFFF', '#B45309') >= 4.5, 'white on live');
  assert.ok(contrast(L.onSecondaryContainer, L.secondaryContainer) >= 4.5, 'disabled primary, light');
  assert.ok(contrast(L.onSurfaceVariant, L.surfaceContainer) >= 4.5, 'disabled other, light');
  assert.ok(contrast(D.onSecondaryContainer, D.secondaryContainer) >= 4.5, 'disabled primary, dark');
  assert.ok(contrast(D.onSurfaceVariant, D.surfaceContainer) >= 4.5, 'disabled other, dark');
});

test('textOn picks the label that reads on a fill', () => {
  assert.equal(textOn('#006D65'), '#FFFFFF');
  assert.equal(textOn('#2DD4BF'), '#0B1B33');
});

import { tintOver } from '../readableColor.ts';

test('tintOver is the opaque colour of a translucent colour over a surface', () => {
  assert.equal(tintOver('#000000', 0, '#FFFFFF'), '#FFFFFF');
  assert.equal(tintOver('#000000', 1, '#FFFFFF'), '#000000');
  assert.equal(tintOver('#000000', 0.5, '#FFFFFF'), '#808080');
  // The accent at 12% over white is a pale accent; over the dark card it is a deeper one.
  assert.equal(tintOver('#C2410C', 0x1f / 255, '#FFFFFF'), '#F8E8E1');
});

test('text judged against the plain surface can fail on its own tint, which is why chips judge against the tint', () => {
  const tint = tintOver('#C2410C', 0x1f / 255, '#FFFFFF');
  assert.ok(contrast('#C2410C', '#FFFFFF') >= 4.5);
  assert.ok(contrast('#C2410C', tint) < 4.5);
  assert.ok(contrast(readableOn('#C2410C', tint), tint) >= 4.5);
});

import { selectedRow, SELECTED_ROW_ALPHA } from '../readableColor.ts';

test('a selected dropdown row is an opaque fill with an ink that reads on it', () => {
  assert.equal(SELECTED_ROW_ALPHA, 0x15 / 255);
  for (const surface of CARDS) {
    for (const accent of ['#C2410C', '#0369A1', '#7C3AED', '#0F766E', '#4338CA', '#0E7490']) {
      const row = selectedRow(readableOn(accent, surface), surface);
      assert.equal(row.fill, tintOver(readableOn(accent, surface), SELECTED_ROW_ALPHA, surface));
      assert.ok(contrast(row.ink, row.fill) >= 4.5, `${accent} on ${surface}`);
    }
  }
});
