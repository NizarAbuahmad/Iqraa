import { test } from 'node:test';
import assert from 'node:assert/strict';
import translations from '../i18n.ts';

const TEXT = ['artMakeSpinTitle', 'artMakeSpinHint', 'artMakeSpinPrompt', 'artMakeShadeTitle', 'artMakeShadeHint', 'artMakeShadePrompt', 'artMakeRingInner', 'artMakeRingOuter', 'artMakeSelected', 'artMakeLightest', 'artMakeDarkest'];

test('the words of the two new toys exist in both languages, as text', () => {
  for (const k of TEXT) for (const lang of ['en', 'ar'] as const) {
    const v = (translations[lang] as Record<string, unknown>)[k];
    assert.equal(typeof v, 'string', `${lang}.${k}`);
    assert.ok((v as string).trim().length > 0, `${lang}.${k} is empty`);
  }
});

test('the two labels that take arguments put them in the sentence, in both languages', () => {
  for (const lang of ['en', 'ar'] as const) {
    const t = translations[lang] as Record<string, unknown>;
    const cell = (t.artMakeSpinCell as (w: number, ring: string, what: string) => string)(3, 'RING', 'WHAT');
    assert.ok(cell.includes('3') && cell.includes('RING') && cell.includes('WHAT'), `${lang} spin cell: ${cell}`);
    const place = (t.artMakeShadePlace as (n: number, total: number) => string)(2, 5);
    assert.ok(place.includes('2') && place.includes('5'), `${lang} shade place: ${place}`);
  }
});
