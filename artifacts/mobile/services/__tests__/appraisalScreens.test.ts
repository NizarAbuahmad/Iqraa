// The appraisal screens (docs/superpowers/specs/2026-12-29-teacher-appraisal-design.md §5): pinned by reading
// their source, because bare `node --test` cannot load react-native. How they LOOK is checked in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
/** Code only: a comment may name `palette` or a colour to explain why it is not used. */
const code = (src: string) => src.split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');

const FILES = [
  'components/school/MyAppraisals.tsx',
  'app/manager-notes/appraisal/[id].tsx',
  'components/school/RatingPicker.tsx',
  'components/school/AppraisalReadOnly.tsx',
  'components/school/AppraisalSection.tsx',
  'app/manage-school/appraisal/[id].tsx',
];

test('every appraisal screen exists', () => {
  for (const f of FILES) assert.ok(existsSync(join(ROOT, f)), f);
});

test('no hand-written palette, accessibilityState or banned wording', () => {
  for (const f of FILES) {
    if (!existsSync(join(ROOT, f))) continue;
    const src = code(read(f));
    assert.doesNotMatch(src, /\bpalette\b/, `${f} must take colours from useColors()`);
    assert.doesNotMatch(src, /accessibilityState\s*=/, `${f} uses aria-* instead`);
    assert.doesNotMatch(src, /طلاب|تم التحقق|Iqraa|منزلي|please /i, `${f} uses banned wording`);
    assert.doesNotMatch(src, /Ministry|وزارة/, `${f} must not call this an official appraisal`);
  }
});

test('a rating target is at least 44 points and reports its state with aria-checked', () => {
  const src = code(read('components/school/RatingPicker.tsx'));
  assert.match(src, /minHeight:\s*44/);
  assert.match(src, /aria-checked=/);
  assert.match(src, /primaryForeground/);
});

test('the manager form says it is internal, asks before freezing, and never feeds activity into a rating', () => {
  const src = read('app/manage-school/appraisal/[id].tsx');
  assert.match(src, /تقييم داخلي للمدرسة/);
  assert.match(src, /confirm\(/);
  assert.match(src, /لا يمكن تعديله/);
  // The activity strip is context only: its counts never reach the save payload.
  // The payload is exactly the ratings and the comment: pinned positively, since `[^)]*` stops at the first `)`.
  assert.match(src, /saveAppraisal\(appraisalId, \{ ratings: toPayload\(ratings\), overallComment: comment \}\)/);
  assert.equal((src.match(/saveAppraisal\(/g) ?? []).length, 1, 'one call site');
  assert.doesNotMatch(src, /toPayload\([^)]*counts/);
  assert.match(src, /للاطلاع فقط/);
});

test('a refetch on focus never overwrites unsaved edits, and a language change never refetches', () => {
  const src = code(read('app/manage-school/appraisal/[id].tsx'));
  assert.match(src, /const dirty = useRef\(false\)/);
  // every edit handler marks the form dirty; applying server data clears it
  assert.equal((src.match(/edit\(\(\) => set/g) ?? []).length, 3, 'rating, note and comment go through edit()');
  assert.match(src, /dirty\.current = true/);
  // applying server data also drops any load still in flight, so an older refetch cannot land after a save
  assert.match(src, /apply = useCallback\(\(d: AppraisalDetail\) => \{\s*seq\.current\+\+;\s*dirty\.current = false/);
  // the load applies only when clean
  assert.match(src, /mine === seq\.current && !dirty\.current\) apply\(/);
  // lang is not a dependency of load (it is read through a ref)
  assert.match(src, /\}, \[appraisalId, apply\]\);/);
});

test('finalising stops when the manager edited while the confirm dialog was open', () => {
  const src = code(read('app/manage-school/appraisal/[id].tsx'));
  assert.match(src, /if \(!ok\) return;\s*if \(dirty\.current\) return;\s*await run\(/);
});

test('the editor shows the scale legend, the level with its meaning, and why finalise is disabled', () => {
  const src = code(read('app/manage-school/appraisal/[id].tsx'));
  assert.match(src, /APPRAISAL_SCALE\.map\(/);
  assert.match(src, /ratingLabel\(r\.rating, lang\)\}: \$\{ratingMeaning\(r\.rating, lang\)/);
  assert.match(src, /!canFinalise\(ratings\) \? <Text style=\{caption\}>[^]*?قيّم المعايير الستة أولًا/);
});

test('the read-only criterion label carries the meaning and the note, not just the rating', () => {
  const src = code(read('components/school/AppraisalReadOnly.tsx'));
  assert.match(src, /ratingMeaning\(r\.rating, lang\) : ''/);
  assert.match(src, /r\?\.note \?\? ''/);
  assert.match(src, /replacementText\(appraisal, lang\)/);
});

test('lists offer a retry when they fail to load with nothing to show; the teacher list drops the average', () => {
  const section = code(read('components/school/AppraisalSection.tsx'));
  assert.match(section, /!!error && !items \? \([^]*?onPress=\{load\}/);
  const mine = code(read('components/school/MyAppraisals.tsx'));
  assert.match(mine, /onPress=\{load\}/);
  assert.match(mine, /\{ forTeacher: true \}/);
});

test('the teacher page mounts the appraisal section, but never on the signed-in manager’s own page', () => {
  const src = read('app/manage-school/teacher/[id].tsx');
  assert.match(src, /<AppraisalSection\b/);
  assert.match(src, /teacherId\.toLowerCase\(\) !== \(user\?\.id \?\? ''\)\.toLowerCase\(\) \? <AppraisalSection\b/);
});

test('the teacher page mounts «تقييم المدير لي» and the teacher view is read-only', () => {
  assert.match(code(read('components/school/MyAppraisals.tsx')), /تقييم المدير لي/);
  assert.match(code(read('components/school/MyAppraisals.tsx')), /Appraisals of me/);
  assert.match(read('app/manager-notes/index.tsx'), /<MyAppraisals\b/);
  const view = code(read('app/manager-notes/appraisal/[id].tsx'));
  assert.match(view, /<AppraisalReadOnly\b/);
  assert.doesNotMatch(view, /saveAppraisal|finaliseAppraisal|createAppraisal|TextInput/);
});

test('the teacher view treats a 404 as gone: calm line, no retry, stale detail cleared', () => {
  const src = code(read('app/manager-notes/appraisal/[id].tsx'));
  assert.match(src, /status === 404\) \{ setDetail\(null\); setError\(\{ kind: 'gone'/);
  assert.match(src, /error\?\.kind === 'gone' \? \(\s*<Text style=\{caption\}>[^]*?<\/Text>\s*\) : detail/);
  assert.equal((src.match(/<Chip\b/g) ?? []).length, 1, 'the only retry chip is the failed branch');
  assert.match(src, /useEffect\(\(\) => \{ setDetail\(null\); setError\(null\); \}, \[appraisalId\]\)/);
});
