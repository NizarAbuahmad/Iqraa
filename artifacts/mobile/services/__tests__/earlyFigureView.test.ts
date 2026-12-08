/**
 * react-native-svg cannot load under bare `node --test`, so the early-figure
 * drawing is checked as source, like `figureView.test.ts`: colours come from
 * the theme (never the global palette), every layout role has a paint, and the
 * view is passed through to the layout so a question never draws the answer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLES } from '@workspace/figure';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '../../components/ui/EarlyFigureView.tsx'), 'utf8');

test('EarlyFigureView draws the layout it is given, from the theme', () => {
  assert.match(src, /layoutEarly\(figure, box, mode, lang\)/);
  assert.match(src, /useColors\(\)/);
  assert.doesNotMatch(src, /import[^;]*\bpalette\b/);
  assert.match(src, /accessibilityLabel=\{earlyAltText\(figure, lang, mode\)\}/);
});

test('every layout role has a colour, and no hex is written outside the three constants', () => {
  for (const role of ROLES) assert.match(src, new RegExp(`\\b${role}:`), `no paint for role ${role}`);
  const hexes = src.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
  assert.deepEqual(hexes, ['#2563EB', '#15803D', '#DC2626']);
  assert.match(src, /readableOn\(ANSWER, colors\.card, 4\.5\)/);
});

test('an operator label is wrapped in an LTR override so «+٣» keeps its order', () => {
  assert.match(src, /const LRO = '\\u202D'/);
  assert.match(src, /hasOperator\(p\.s\)/);
});

test('FigureView hands the view to early figures and keeps graphs on their own path', () => {
  const fv = readFileSync(join(here, '../../components/ui/FigureView.tsx'), 'utf8');
  assert.match(fv, /isEarlyFigure\(figure\) \? <EarlyFigureView figure=\{figure\} lang=\{lang\} mode=\{mode\} \/>/);
  assert.match(fv, /mode = 'question'/);
});
