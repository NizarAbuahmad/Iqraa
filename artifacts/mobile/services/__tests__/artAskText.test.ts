import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOUR_NAMES } from '@workspace/curriculum/art';
import type { Ask, SortRule } from '@workspace/curriculum/art';
import translations from '../i18n.ts';
import { BIN_KEYS, askText, colourKey } from '../art/askText.ts';

const has = (key: string) => key in translations.en && key in translations.ar;

test('every ask in every activity has words in both languages', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    const { key, colour } = askText(a.ask);
    assert.ok(has(key), `${a.id}: ${key} is missing from en or ar`);
    assert.equal(colour !== undefined, a.ask.type === 'colour' || a.ask.type === 'complement-of', `${a.id}: a colour is named only for a colour ask`);
  }
});

test('every colour name and both bin labels of both rules exist in both languages', () => {
  for (const c of COLOUR_NAMES) assert.ok(has(colourKey(c)), colourKey(c));
  for (const keys of Object.values(BIN_KEYS)) for (const k of keys) assert.ok(has(k), k);
  assert.equal(colourKey('red'), 'artColourRed');
});

test('the strings the art room adds are plain text or take the arguments the views give them', () => {
  const en = translations.en as Record<string, unknown>;
  for (const k of ['artAskColour', 'artMixPrompt', 'artSortItemN', 'artChoiceN', 'artLessonStars'] as const) assert.equal(typeof en[k], 'function', k);
  assert.equal((en.artAskColour as (c: string) => string)('red').includes('red'), true);
});

const NEW_ASKS: Ask[] = [
  { type: 'radial', value: true }, { type: 'radial', value: false }, { type: 'radial-count', n: 6 }, { type: 'depth' }, { type: 'receding' },
  { type: 'monochrome', value: true }, { type: 'monochrome', value: false }, { type: 'shadow-side' },
  { type: 'shadow-length', which: 'longest' }, { type: 'shadow-length', which: 'shortest' }, { type: 'dominant', value: true }, { type: 'dominant', value: false },
  { type: 'hatch', directions: 'one' }, { type: 'hatch', directions: 'two' }, { type: 'hatch-dark', which: 'darkest' }, { type: 'hatch-dark', which: 'lightest' },
  { type: 'space', which: 'positive' }, { type: 'space', which: 'negative' }, { type: 'complementary', value: true }, { type: 'complementary', value: false },
  { type: 'complement-of', colour: 'red' }, { type: 'proportion', w: 4, h: 2 },
  { type: 'converge', value: true }, { type: 'converge', value: false }, { type: 'vp-on-horizon' },
  { type: 'vp-side', side: 'left' }, { type: 'vp-side', side: 'centre' }, { type: 'vp-side', side: 'right' },
];

test('every new ask has words in both languages, and the right argument', () => {
  const keys = new Set<string>();
  for (const ask of NEW_ASKS) {
    const { key, colour, n } = askText(ask);
    assert.ok(has(key), `${ask.type}: ${key} is missing from en or ar`);
    keys.add(key);
    assert.equal(colour !== undefined, ask.type === 'complement-of', ask.type);
    assert.equal(n !== undefined, ask.type === 'radial-count', ask.type);
  }
  assert.equal(keys.size, NEW_ASKS.length, 'two asks share a key');
  assert.equal(askText({ type: 'radial-count', n: 6 }).n, 6);
  const rule: SortRule = { type: 'value' };
  for (const k of BIN_KEYS[rule.type]) assert.ok(has(k), k);
});

test('the new strings that take arguments interpolate them', () => {
  const en = translations.en as Record<string, unknown>;
  const ar = translations.ar as Record<string, unknown>;
  assert.ok((en.artAskRadialCount as (n: number) => string)(6).includes('6'));
  assert.ok((ar.artAskRadialCount as (n: number) => string)(6).includes('6'));
  assert.ok((en.artAskComplementOf as (c: string) => string)('red').includes('red'));
  assert.ok((ar.artAskComplementOf as (c: string) => string)('أحمر').includes('أحمر'));
});
