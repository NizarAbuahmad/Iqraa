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

/** Task 6 adds `components/school/MyAppraisals.tsx` and `app/manager-notes/appraisal/[id].tsx` to this list. */
const FILES = [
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
  assert.doesNotMatch(src, /saveAppraisal\([^)]*counts/);
  assert.match(src, /للاطلاع فقط/);
});

test('the teacher page mounts the appraisal section', () => {
  const src = read('app/manage-school/teacher/[id].tsx');
  assert.match(src, /<AppraisalSection\b/);
});
