// A source-reading guard for the Arabic corner's views (the components import react-native, so they cannot be loaded here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'components', 'arabic');
const views = ['LetterFindView', 'PositionView', 'SyllableView', 'WordPickView'];

test('the four views exist and finish once through ChoiceFrame', () => {
  const files = readdirSync(dir);
  for (const v of views) {
    assert.ok(files.includes(`${v}.tsx`), `${v}.tsx is missing`);
    assert.match(readFileSync(join(dir, `${v}.tsx`), 'utf8'), /<ChoiceFrame\b/, `${v} does not use ChoiceFrame`);
  }
  const frame = readFileSync(join(dir, 'ChoiceFrame.tsx'), 'utf8');
  assert.match(frame, /doneRef/, 'ChoiceFrame has no double-tap guard');
  assert.match(frame, /starsForAttempts/, 'ChoiceFrame does not score with starsForAttempts');
});

test('the listen button is hidden unless the clip is reviewed', () => {
  const src = readFileSync(join(dir, 'ListenButton.tsx'), 'utf8');
  assert.match(src, /arabicClipAudible\(/, 'ListenButton does not gate on arabicClipAudible');
  assert.match(src, /return null/, 'ListenButton does not render nothing when silent');
});

test('no view imports palette or draws a hand-written hex', () => {
  for (const f of readdirSync(dir)) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.doesNotMatch(src, /\bpalette\b/, `${f} imports palette`);
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}\b/, `${f} has a hand-written hex colour`);
  }
});

test('the lesson screen routes all four kinds', () => {
  const src = readFileSync(join(root, 'app', 'curriculum', 'arabic', '[lessonId].tsx'), 'utf8');
  for (const k of ['letter-find', 'position', 'syllable', 'word-pick']) assert.match(src, new RegExp(`'${k}'`), `lesson screen lacks ${k}`);
});
