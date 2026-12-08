// Pins the Iqrra design tokens (docs/design/iqrra-tokens.css) and their
// TypeScript mirror (constants/iqrraTokens.ts):
//   • the two never drift (every colour in one is in the other, same value);
//   • every text/background pair is measured, not eyeballed, in both schemes;
//   • the seven review fixes of 2026-12-06 stay fixed;
//   • the palette mapping keeps what it does not own and never breaks a pair
//     the app already relies on.
// constants/colors.ts cannot be imported here (it reads Appearance from
// react-native), so the mapping is tested against a stand-in base palette.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  IQRRA_ROLES, IQRRA_TYPE, IQRRA_RADIUS, IQRRA_SPACE, IQRRA_TOUCH_TARGET, IQRRA_MOTION,
  iqrraPalette, motionDuration, sectionColors, selectedForeground, controlBorder, SECTION_IDS, type IqrraScheme,
} from '../../constants/iqrraTokens.ts';
import { contrast } from '../readableColor.ts';

const here = dirname(fileURLToPath(import.meta.url));
const CSS = readFileSync(join(here, '../../../../docs/design/iqrra-tokens.css'), 'utf8');
const TS_SOURCE = readFileSync(join(here, '../../constants/iqrraTokens.ts'), 'utf8');

const AA = 4.5;
const UI = 3; // WCAG 1.4.11: the edge of a control, a focus ring
const SCHEMES: IqrraScheme[] = ['light', 'dark'];

const atLeast = (min: number, fg: string, bg: string, what: string) =>
  assert.ok(contrast(fg, bg) >= min, `${what}: ${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)}:1, needs ${min}`);

// ── CSS ↔ TS: one source of truth, two spellings ─────────────────────────────

const camel = (cssName: string) =>
  cssName.replace(/^--iqr-/, '').split('-').map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w)).join('');

/** `--iqr-x: #RRGGBB;` declarations in a block of CSS, as { x: '#RRGGBB' }. */
const hexVars = (block: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--iqr-[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\s*;/g)) out[camel(m[1]!)] = m[2]!.toUpperCase();
  return out;
};
const block = (open: string) => {
  const start = CSS.indexOf(open);
  assert.ok(start >= 0, `${open} not found in the CSS`);
  return CSS.slice(start, CSS.indexOf('\n}', start));
};
const cssLight = hexVars(block(':root {'));
const cssDark = { ...cssLight, ...hexVars(block('[data-theme="dark"] {')) };
const CSS_ROLES = { light: cssLight, dark: cssDark };

for (const scheme of SCHEMES) {
  test(`${scheme}: the TS roles are exactly the CSS colour variables`, () => {
    const ts = IQRRA_ROLES[scheme] as Record<string, string>;
    const css = CSS_ROLES[scheme];
    assert.deepEqual(Object.keys(ts).sort(), Object.keys(css).sort(), 'a colour is in one file and not the other');
    for (const k of Object.keys(css)) assert.equal(ts[k]!.toUpperCase(), css[k], `${scheme} ${k} differs between the CSS and the TS`);
  });
}

// ── Every on-* pair, both schemes ────────────────────────────────────────────

const PAIRS: [string, string][] = [
  ['onPrimary', 'primary'], ['onPrimaryContainer', 'primaryContainer'],
  ['onSecondary', 'secondary'], ['onSecondaryContainer', 'secondaryContainer'],
  ['onTertiary', 'tertiary'], ['onTertiaryContainer', 'tertiaryContainer'],
  ['onError', 'error'], ['onErrorContainer', 'errorContainer'],
  ['onSuccess', 'success'], ['onSuccessContainer', 'successContainer'],
  ['onWarning', 'warning'], ['onWarningContainer', 'warningContainer'],
  ['onBackground', 'background'], ['onSurface', 'surface'],
  ['onSurfaceVariant', 'surfaceVariant'], ['inverseOnSurface', 'inverseSurface'],
];
const SURFACES = ['surface', 'surfaceLowest', 'surfaceLow', 'surfaceContainer', 'surfaceHigh', 'surfaceHighest'] as const;

for (const scheme of SCHEMES) {
  const r = IQRRA_ROLES[scheme] as Record<string, string>;

  test(`${scheme}: every on-* role reads ≥ 4.5:1 on its own fill`, () => {
    for (const [fg, bg] of PAIRS) atLeast(AA, r[fg]!, r[bg]!, `${scheme} ${fg}/${bg}`);
  });

  test(`${scheme}: body and secondary text read on every surface a card or page can be`, () => {
    for (const s of SURFACES.filter(x => x !== 'surfaceLowest' || scheme === 'light')) {
      atLeast(AA, r.onSurface!, r[s]!, `${scheme} onSurface/${s}`);
      atLeast(AA, r.onSurfaceVariant!, r[s]!, `${scheme} onSurfaceVariant/${s}`);
    }
  });

  test(`${scheme}: accent, status and error TEXT reads on the page and on a card`, () => {
    for (const s of ['surface', 'surfaceLow'] as const) {
      for (const fg of ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning']) {
        atLeast(AA, r[fg]!, r[s]!, `${scheme} ${fg} text on ${s}`);
      }
    }
  });

  // Review fix 1: a chip's or input's edge is a control boundary (WCAG 1.4.11).
  test(`${scheme}: outline is ≥ 3:1 on every surface; the chip border uses it, not outline-variant`, () => {
    for (const s of SURFACES.filter(x => x !== 'surfaceLowest' || scheme === 'light')) atLeast(UI, r.outline!, r[s]!, `${scheme} outline/${s}`);
    // outline-variant is for dividers: pin that it IS below 3:1 so nobody "fixes" it into a control border by accident.
    assert.ok(contrast(r.outlineVariant!, r.surface!) < UI, 'outline-variant is a divider colour');
  });

  test(`${scheme}: the focus ring (primary) is ≥ 3:1 on the page and on every section container`, () => {
    atLeast(UI, r.primary!, r.surface!, `${scheme} ring/surface`);
    for (const c of ['primaryContainer', 'secondaryContainer', 'tertiaryContainer']) atLeast(UI, r.primary!, r[c]!, `${scheme} ring/${c}`);
  });

  test(`${scheme}: each section's accent and container read on the page`, () => {
    for (const id of SECTION_IDS) {
      const s = sectionColors(id, scheme);
      atLeast(AA, s.onContainer, s.container, `${scheme} ${id} onContainer/container`);
      atLeast(AA, s.accent, r.surface!, `${scheme} ${id} accent/surface`);
    }
  });
}

// ── The review fixes, pinned one by one ──────────────────────────────────────

test('fix 2: dark on-success is no longer white on light green', () => {
  assert.notEqual(IQRRA_ROLES.dark.onSuccess.toUpperCase(), '#FFFFFF');
  atLeast(AA, IQRRA_ROLES.dark.onSuccess, IQRRA_ROLES.dark.success, 'dark onSuccess/success');
});

test('fix 3: success and warning have container pairs, and success text on its container is ≥ 4.5', () => {
  for (const scheme of SCHEMES) {
    const r = IQRRA_ROLES[scheme];
    atLeast(AA, r.onSuccessContainer, r.successContainer, `${scheme} onSuccessContainer`);
    atLeast(AA, r.onWarningContainer, r.warningContainer, `${scheme} onWarningContainer`);
  }
});

test('fix 4: dark containers are dark (a container is darker than the text on it)', () => {
  const d = IQRRA_ROLES.dark;
  for (const c of ['primaryContainer', 'secondaryContainer', 'tertiaryContainer', 'errorContainer', 'successContainer', 'warningContainer'] as const) {
    // On a near-black page a dark container is a few steps lighter than it; a bright one is > 8:1 against it.
    assert.ok(contrast(d[c], d.surface) < 8, `dark ${c} ${d[c]} is a bright block on the dark page`);
  }
});

test('fix 5: the light error container is a pale tint, and the dark one has a lifted label', () => {
  assert.ok(contrast(IQRRA_ROLES.light.errorContainer, IQRRA_ROLES.light.surface) < 1.5, 'light error container should be a tint');
  atLeast(6, IQRRA_ROLES.dark.onErrorContainer, IQRRA_ROLES.dark.errorContainer, 'dark onErrorContainer');
});

test('fix 6: nothing in the type scale is below 14px, and body text is at least 16px', () => {
  for (const [name, t] of Object.entries(IQRRA_TYPE)) assert.ok(t.size >= 14, `${name} is ${t.size}px`);
  assert.ok(IQRRA_TYPE.bodyMd.size >= 16 && IQRRA_TYPE.bodyLg.size >= 16);
  assert.ok(!('labelSm' in IQRRA_TYPE));
  assert.ok(!/--iqr-label-sm/.test(CSS), 'the 12px label token is back in the CSS');
});

test('fix 1 and 7 in the CSS source: chip border, KaTeX display alignment', () => {
  const chip = CSS.slice(CSS.indexOf('.chip {'), CSS.indexOf('}', CSS.indexOf('.chip {')));
  assert.match(chip, /border:\s*1px solid var\(--iqr-outline\)\s*;/);
  assert.doesNotMatch(chip, /outline-variant/);
  const display = CSS.split('\n').filter(l => /\.katex-display\s*\{/.test(l));
  assert.ok(display.length > 0);
  for (const l of display) assert.doesNotMatch(l, /text-align/, '.katex-display must keep KaTeX\'s own centring');
});

// ── Brand teal stays decorative ──────────────────────────────────────────────

test('the brand teal is not a text or button colour: white on it fails AA, and it is never a role', () => {
  assert.ok(contrast('#FFFFFF', IQRRA_ROLES.light.brand) < AA);
  for (const scheme of SCHEMES) {
    const r = IQRRA_ROLES[scheme] as Record<string, string>;
    for (const k of Object.keys(r)) if (k !== 'brand') assert.notEqual(r[k]!.toUpperCase(), r.brand!.toUpperCase(), `${k} reuses the brand teal`);
  }
});

// ── The palette mapping ──────────────────────────────────────────────────────

// A stand-in for constants/colors.ts: every key the app's Palette has, each a
// recognisable sentinel, so "kept" and "replaced" are distinguishable.
const KEPT_KEYS = ['accent', 'accentForeground', 'brand', 'hero', 'ink', 'live', 'info'] as const;
const REPLACED_KEYS = [
  'text', 'tint', 'background', 'foreground', 'card', 'cardForeground', 'primary', 'primaryForeground',
  'secondary', 'secondaryForeground', 'selected', 'muted', 'mutedForeground', 'destructive',
  'destructiveForeground', 'border', 'controlBorder', 'input', 'success', 'warning',
] as const;
const BASE = Object.fromEntries([...KEPT_KEYS, ...REPLACED_KEYS].map(k => [k, `#SENTINEL-${k}`])) as Record<string, string>;

for (const scheme of SCHEMES) {
  test(`${scheme}: iqrraPalette keeps the keys it does not own and replaces the ones it does`, () => {
    const p = iqrraPalette(scheme, BASE as never) as Record<string, string>;
    for (const k of KEPT_KEYS) assert.equal(p[k], BASE[k], `${k} should pass through untouched`);
    for (const k of REPLACED_KEYS) assert.match(p[k]!, /^#[0-9A-F]{6}$/i, `${k} should now be a real colour`);
    assert.deepEqual(Object.keys(p).sort(), Object.keys(BASE).sort(), 'the mapping added or dropped a key');
  });

  test(`${scheme}: every foreground/background pair the app uses still reads (≥ 4.5:1) after the mapping`, () => {
    const p = iqrraPalette(scheme, BASE as never) as Record<string, string>;
    const pairs: [string, string][] = [
      ['foreground', 'background'], ['text', 'background'], ['cardForeground', 'card'], ['foreground', 'card'],
      ['primaryForeground', 'primary'], ['secondaryForeground', 'secondary'],
      ['mutedForeground', 'background'], ['mutedForeground', 'card'], ['mutedForeground', 'muted'],
      ['primary', 'background'], ['primary', 'card'], ['primary', 'selected'], ['foreground', 'selected'],
      // muted text on a selected row: fine in light; in dark it is barred by the RULE test below.
      ...(scheme === 'light' ? [['mutedForeground', 'selected'] as [string, string]] : []),
      ['destructiveForeground', 'destructive'], ['destructive', 'background'], ['destructive', 'card'],
      ['success', 'background'], ['success', 'card'], ['warning', 'background'], ['warning', 'card'],
      ['foreground', 'input'], ['mutedForeground', 'input'],
    ];
    for (const [fg, bg] of pairs) atLeast(AA, p[fg]!, p[bg]!, `${scheme} palette ${fg}/${bg}`);
  });
}

// RULE (decided 2026-12-06, option 3): text on a selected row, chip or tab is
// `foreground`, `primary` or `selectedForeground()`, never `mutedForeground`.
// Why: in dark, Material's secondary text (onSurfaceVariant #A2ADAB) on
// primaryContainer (#265B55) is 3.36:1, while today's palette has 4.78:1. The
// adoption PR audited every file that reads `selected`: three captions broke the
// rule (LiveBits rank, ClassPickerSheet subtitle, RosterCodeClaimForm caption)
// and were fixed there.
test('RULE: a selected row\'s text uses foreground, primary or selectedForeground — all read in both schemes', () => {
  for (const scheme of SCHEMES) {
    const p = iqrraPalette(scheme, BASE as never) as Record<string, string>;
    atLeast(AA, selectedForeground(scheme), p.selected!, `${scheme} selectedForeground/selected`);
    atLeast(AA, p.foreground!, p.selected!, `${scheme} foreground/selected`);
    atLeast(AA, p.primary!, p.selected!, `${scheme} primary/selected`);
  }
  assert.equal(selectedForeground('dark'), IQRRA_ROLES.dark.onPrimaryContainer);
});

// `border` is the hairline on ~674 card and divider edges in 202 files, so it has to
// stay as faint as the palette it replaces (~1.2:1). `controlBorder` is the edge of a
// chip, checkbox or option row, which WCAG 1.4.11 wants at 3:1. Mapping `border` to
// outline-variant (2:1) was tried first and read ~1.7x heavier across the app.
for (const scheme of SCHEMES) {
  test(`${scheme}: border stays a faint hairline and controlBorder is a real control edge`, () => {
    const p = iqrraPalette(scheme, BASE as never) as Record<string, string>;
    for (const bg of ['background', 'card', 'muted', 'input']) {
      const hair = contrast(p.border!, p[bg]!);
      assert.ok(hair < 1.6, `${scheme} border on ${bg} is ${hair.toFixed(2)}:1; a hairline heavier than ~1.6:1 repaints every card edge`);
      atLeast(UI, p.controlBorder!, p[bg]!, `${scheme} controlBorder/${bg}`);
    }
    assert.equal(p.controlBorder, IQRRA_ROLES[scheme].outline);
    assert.equal(p.controlBorder, controlBorder(scheme));
  });
}

test('card is the tonal surface-low in both schemes (other tests derive the dark card from it)', () => {
  for (const scheme of SCHEMES) {
    const p = iqrraPalette(scheme, BASE as never) as Record<string, string>;
    assert.equal(p.card, IQRRA_ROLES[scheme].surfaceLow);
    assert.equal(p.background, IQRRA_ROLES[scheme].background);
  }
});

// The adoption's other half: a control's edge is `controlBorder`. These are the shared pieces every
// form and generator screen is built from; a hairline `colors.border` here would put the whole app
// back under 3:1 (WCAG 1.4.11) while the per-screen chips look fixed.
test('the shared controls draw their edge with controlBorder, not the hairline', () => {
  for (const f of ['components/generator/ChipGroup.tsx', 'components/generator/SegmentedControl.tsx',
    'components/generator/Stepper.tsx', 'components/generator/LessonCard.tsx', 'components/ui/Input.tsx']) {
    const src = readFileSync(join(here, '../..', f), 'utf8');
    assert.match(src, /controlBorder/, `${f} no longer uses colors.controlBorder for its edge`);
  }
  const colorsTs = readFileSync(join(here, '../../constants/colors.ts'), 'utf8');
  assert.match(colorsTs, /light:\s*iqrraPalette\('light'/);
  assert.match(colorsTs, /dark:\s*iqrraPalette\('dark'/);
});

test('RULE rationale: dark muted text on a selected row is below AA, which is why the rule exists', () => {
  const d = IQRRA_ROLES.dark;
  const ratio = contrast(d.onSurfaceVariant, d.primaryContainer);
  // If this ever reaches AA (a lighter onSurfaceVariant, a darker primaryContainer) the rule is no longer
  // forced: move ['mutedForeground','selected'] into the all-schemes pair list and relax the rule.
  assert.ok(ratio < AA, `dark muted-on-selected is now ${ratio.toFixed(2)}:1 — the rule may be relaxed`);
  assert.ok(ratio >= UI, `dark muted-on-selected fell to ${ratio.toFixed(2)}:1`);
});

// ── Shape, space, motion, targets ────────────────────────────────────────────

test('shape, spacing, touch target and motion match the design rules', () => {
  assert.deepEqual({ ...IQRRA_RADIUS }, { chip: 999, input: 12, card: 16, sheet: 28 });
  assert.deepEqual([...IQRRA_SPACE], [4, 8, 12, 16, 24, 32, 48]);
  assert.equal(IQRRA_TOUCH_TARGET, 48);
  for (const ms of Object.values(IQRRA_MOTION.duration)) assert.ok(ms >= 120 && ms <= 320, `${ms}ms is outside 120–320`);
  assert.deepEqual([...IQRRA_MOTION.easing], [0.2, 0, 0, 1], 'the curve must not overshoot (y values stay within 0..1)');
});

test('reduced motion zeroes every duration', () => {
  for (const k of ['short', 'medium', 'long'] as const) {
    assert.equal(motionDuration(k, true), 0);
    assert.equal(motionDuration(k, false), IQRRA_MOTION.duration[k]);
  }
});

test('the TS mirror stays importable by node --test: no react-native, no expo-*', () => {
  assert.doesNotMatch(TS_SOURCE, /from\s+['"](react-native|expo[-/])/);
  // colors.ts is allowed only as a type import (erased at runtime).
  for (const m of TS_SOURCE.matchAll(/import\s+(type\s+)?[^;]*from\s+['"]\.\/colors(\.ts)?['"]/g)) assert.ok(m[1], 'colors.ts must be a type-only import here');
});
