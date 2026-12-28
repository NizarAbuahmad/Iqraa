// LessonPlanView cannot be imported under bare `node --test` (react-native), so the
// values card is pinned by reading its source, like generatorScreens.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import translations from '../i18n.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const code = (src: string) => src.split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');

test('the values card is text-tagged, labelled, token-spaced and palette-free', () => {
  const src = code(read('components', 'ui', 'LessonPlanView.tsx'));
  assert.ok(src.includes('aria-label'));
  assert.ok(src.includes('valueTag'));
  assert.ok(src.includes('sectionValues'));
  assert.ok(src.includes('valuesDelete'));
  assert.ok(src.includes('clampTeacherValues'));
  assert.ok(!src.includes('sanitizePlanValues'));
  assert.ok(!src.includes('accessibilityState='));
  assert.ok(!/\bpalette\b/.test(src));
});

test('the lesson-plan screen hands the values to the Ministry form, and a value edit does not count as a phase edit', () => {
  const src = code(read('app', 'ai-tools', 'lesson-plan.tsx'));
  const fn = src.slice(src.indexOf('const handleMinistry'), src.indexOf('const handleMinistry') + 2400);
  assert.ok(/values:\s*result\.values\?\.map\(v => v\.value\)/.test(fn), 'handleMinistry passes the value names');
  assert.ok(fn.includes('teacherFromPhases: editedPhases(editedFields)'));
  assert.ok(!fn.includes('editedFields.size'));
});

test('a saved plan opened in the workspace shows its values, read-only, outside the string-array sections', () => {
  const src = code(read('app', 'workspace', 'view.tsx'));
  const start = src.indexOf('function LessonView');
  const view = src.slice(start, src.indexOf('function ActivityView', start));
  assert.ok(view.includes('sectionValues'));
  assert.ok(view.includes('valueTag'));
  assert.ok(view.includes('plan.values'));
  assert.ok(!/key:\s*'values'/.test(view), "'values' is not one of the string-array sections");
  assert.ok(/Exclude<keyof LessonPlanOutput,[^>]*'values'/.test(view));
  assert.ok(!/\bpalette\b/.test(view));
});

test('the locale keys exist in both languages', () => {
  for (const lang of ['ar', 'en'] as const) {
    assert.ok(translations[lang].sectionValues, `${lang}.sectionValues`);
    assert.ok(translations[lang].valuesDelete, `${lang}.valuesDelete`);
  }
  assert.equal(translations.ar.sectionValues, 'القيم والاتجاهات');
  assert.equal(translations.en.sectionValues, 'Values & Attitudes');
  assert.equal(translations.ar.valuesDelete, 'حذف القيمة');
  assert.equal(translations.en.valuesDelete, 'Remove value');
});
