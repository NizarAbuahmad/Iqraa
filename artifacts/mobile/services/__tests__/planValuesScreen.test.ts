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
