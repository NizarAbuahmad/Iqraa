// A source-reading guard for the Islamic corner's views (the components import react-native, so they cannot be loaded here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const dir = join(root, 'components', 'islamic');

test('the choice views finish once through ChoiceFrame, stacked, with the Islamic listen button', () => {
  for (const v of ['ClauseLessonView', 'LessonClauseView', 'ClozeView']) {
    const src = read('components', 'islamic', `${v}.tsx`);
    assert.match(src, /<ChoiceFrame\b/, `${v} does not use ChoiceFrame`);
    assert.match(src, /\bstack\b/, `${v} does not stack its choices`);
    assert.match(src, /renderListen=/, `${v} does not pass the Islamic listen button`);
  }
});

test('ChoiceFrame keeps its guards and offers stack and renderListen', () => {
  const frame = read('components', 'arabic', 'ChoiceFrame.tsx');
  assert.match(frame, /doneRef\.current = true;[\s\S]*?onDone\(/);
  assert.match(frame, /stack\?: boolean/);
  assert.match(frame, /renderListen\?:/);
});

test('the listen button is hidden unless the clip is reviewed', () => {
  const src = read('components', 'islamic', 'ListenButton.tsx');
  assert.match(src, /if \(!islamicClipAudible\([^)]*\)\)\s*return null/);
  assert.match(src, /playIslamicClip/);
});

test('the cloze view shows the whole sentence, and speaks it, only once solved', () => {
  const src = read('components', 'islamic', 'ClozeView.tsx');
  assert.match(src, /activity\.stem/);
  assert.match(src, /activity\.clause/);
  assert.match(src, /solved/);
});

test('the order view guards a double finish and scores with starsForAttempts', () => {
  const src = read('components', 'islamic', 'OrderView.tsx');
  assert.match(src, /doneRef/);
  assert.match(src, /starsForAttempts/);
  assert.match(src, /activity\.shown/);
});

test('no view imports palette or draws a hand-written hex', () => {
  for (const f of readdirSync(dir)) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.doesNotMatch(src, /\bpalette\b/, `${f} imports palette`);
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}\b/, `${f} has a hand-written hex colour`);
  }
});

test('the lesson screen routes all four kinds and keys every view by the activity id', () => {
  const src = read('app', 'curriculum', 'islamic', '[lessonId].tsx');
  for (const [kind, view] of [['clause-lesson', 'ClauseLessonView'], ['lesson-clause', 'LessonClauseView'], ['cloze', 'ClozeView'], ['order', 'OrderView']]) {
    assert.match(src, new RegExp(`'${kind}'`), `lesson screen lacks ${kind}`);
    assert.match(src, new RegExp(`<${view}\\b[^>]*key=\\{activity!\\.id\\}`), `${view} is not keyed by activity!.id`);
  }
  assert.match(src, /prefetchIslamicLesson/);
});

test('the header never names the lesson while a clause-lesson question is on screen', () => {
  const src = read('app', 'curriculum', 'islamic', '[lessonId].tsx');
  // The title is the answer to «which lesson is this sentence from?», so the header is the neutral corner title then.
  assert.match(src, /headerTitle\s*=\s*activity\?\.kind === 'clause-lesson' \? t\('islamicTitle'\) : title/);
  assert.match(src, /<CornerFrame title=\{headerTitle\}/);
  assert.doesNotMatch(src, /<CornerFrame title=\{title\}/);
});

test('every lesson of the corner resolves in the knowledge base', async () => {
  const { ISLAMIC_LESSONS } = await import('@workspace/curriculum/islamic');
  const { getLessonById } = await import('../knowledgeBase.ts');
  for (const l of ISLAMIC_LESSONS) assert.ok(getLessonById(l.lessonId), `${l.lessonId} is not in the knowledge base`);
});

test('the hub lists lessons by semester and unit and shows the silent note while nothing is reviewed', () => {
  const src = read('app', 'curriculum', 'islamic', 'index.tsx');
  assert.match(src, /ISLAMIC_LESSONS/);
  assert.match(src, /islamicSemesterUnitN/);
  assert.match(src, /gradeHasAudibleClip\(gradeId, ISLAMIC_AUDIO_REVIEWED/);
  assert.match(src, /gradeReady && gradeSilent/);
});

test('the hub switches grade with the shared SegmentedControl, remembers it, and lists only that grade', () => {
  const src = read('app', 'curriculum', 'islamic', 'index.tsx');
  assert.match(src, /<SegmentedControl\b/);
  assert.match(src, /islamicGrade1/);
  assert.match(src, /islamicGrade2/);
  assert.match(src, /loadIslamicGrade/);
  assert.match(src, /saveIslamicGrade\(accountId, next\)/);
  assert.match(src, /const next = ISLAMIC_GRADE_OPTIONS\[i\] \?\? 1/);
  assert.match(src, /userPicked\.current = true;\s*setGrade\(next\)/);
  assert.match(src, /if \(!userPicked\.current\) setGrade\(g\)/);
  assert.match(src, /gradeReady && groups\.map/);
  assert.match(src, /gradeIdOf\(/);
  assert.match(src, /l\.gradeId === /);
});

test('the cloze view draws listen buttons on the choices only when every choice is audible', () => {
  const src = read('components', 'islamic', 'ClozeView.tsx');
  assert.match(src, /allClipsAudible\(choiceSlugs, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL\)/);
  assert.match(src, /choiceSlugs=\{choicesAudible \? choiceSlugs : undefined\}/);
});
