// A source-reading guard for the Arabic corner's views (the components import react-native, so they cannot be loaded here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'components', 'arabic');
const views = ['LetterFindView', 'PositionView', 'SyllableView', 'WordPickView', 'ShaddaView'];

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

test('the lesson screen routes all five kinds', () => {
  const src = readFileSync(join(root, 'app', 'curriculum', 'arabic', '[lessonId].tsx'), 'utf8');
  for (const k of ['letter-find', 'position', 'syllable', 'word-pick', 'shadda-pick']) assert.match(src, new RegExp(`'${k}'`), `lesson screen lacks ${k}`);
});

const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('ChoiceFrame declares its state and marks done before it reports', () => {
  const frame = read('components', 'arabic', 'ChoiceFrame.tsx');
  assert.match(frame, /aria-selected=/, 'no aria-selected');
  assert.match(frame, /aria-disabled=\{off\}/, 'aria-disabled must mirror the Pressable disabled');
  assert.match(frame, /\sdisabled=\{off\}/, 'disabled and aria-disabled must share one value');
  assert.match(frame, /doneRef\.current = true;[\s\S]*?onDone\(/, 'doneRef must be set before onDone is called');
});

test('the lesson screen keys every view by the activity id', () => {
  const src = read('app', 'curriculum', 'arabic', '[lessonId].tsx');
  for (const v of views) assert.match(src, new RegExp(`<${v}\\b[^>]*key=\\{activity!\\.id\\}`), `${v} is not keyed by activity!.id`);
});

test('SyllableView picks tanween prompts by the lesson rule', () => {
  const src = read('components', 'arabic', 'SyllableView.tsx');
  for (const k of ['Fatha', 'Damma', 'Kasra']) {
    assert.match(src, new RegExp(`arabicAskTanween${k}`), `arabicAskTanween${k} is not referenced`);
    assert.match(src, new RegExp(`arabicAskSyllable${k}`), `arabicAskSyllable${k} is not referenced`);
  }
  assert.match(src, /kind === 'tanween'/, 'SyllableView does not tell tanween lessons by their row');
});

test('ShaddaView asks the shadda question', () => {
  const src = read('components', 'arabic', 'ShaddaView.tsx');
  assert.match(src, /arabicAskShadda/);
  assert.match(src, /choiceSlugs=/);
});

test('ListenButton returns null only after the audibility check', () => {
  assert.match(read('components', 'arabic', 'ListenButton.tsx'), /if \(!arabicClipAudible\([^)]*\)\)\s*return null/, 'return null is not behind arabicClipAudible');
});

test('RuleView draws a rule-pick through ChoiceFrame and gives the choices speakers only when every one is audible', () => {
  const src = read('components/arabic/RuleView.tsx');
  assert.match(src, /ChoiceFrame/);
  assert.match(src, /allClipsAudible\(/);
  assert.match(src, /activity\.sayChoices/);
  assert.doesNotMatch(src, /from '@\/constants\/colors'|palette/);
});

test('the lesson screen draws rule-pick and reads the combined activities', () => {
  const src = read('app/curriculum/arabic/[lessonId].tsx');
  assert.match(src, /activity!\.kind === 'rule-pick'/);
  assert.match(src, /RuleView/);
});

test('the Arabic hub has a grade switch that never overwrites a tap, never flashes, and follows the grade for its silent note', () => {
  const src = read('app/curriculum/arabic/index.tsx');
  assert.match(src, /SegmentedControl/);
  assert.match(src, /ARABIC_GRADE_OPTIONS/);
  assert.match(src, /userPicked\.current = true/);
  assert.match(src, /if \(!userPicked\.current\) setGrade\(g\)/);
  assert.match(src, /gradeReady/);
  assert.match(src, /gradeHasAudibleClip\(gradeId,/);
  assert.match(src, /saveArabicGrade\(accountId, next\)/);
  assert.match(src, /ARABIC_ALL_LESSONS/);
  assert.doesNotMatch(src, /ARABIC_AUDIO_REVIEWED\.size === 0/);
});
