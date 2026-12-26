import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOUR_NAMES } from '@workspace/curriculum/art';
import translations from '../i18n.ts';
import { BIN_KEYS, askText, colourKey } from '../art/askText.ts';

const has = (key: string) => key in translations.en && key in translations.ar;

test('every ask in every activity has words in both languages', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    const { key, colour } = askText(a.ask);
    assert.ok(has(key), `${a.id}: ${key} is missing from en or ar`);
    assert.equal(colour !== undefined, a.ask.type === 'colour', `${a.id}: a colour is named only for a colour ask`);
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
