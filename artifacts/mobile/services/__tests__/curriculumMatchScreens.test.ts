// artifacts/mobile/services/__tests__/curriculumMatchScreens.test.ts
//
// The match card is mounted on the quiz and worksheet result screens and must stay a FACTS card: no «تم التحقق»,
// no score, colours only from useColors, and it sits right after the grounding notice. The bare `node --test`
// runner cannot load react-native, so the screens and the component are pinned by reading their source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import translations from '../i18n.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const code = (src: string) => src.split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');

const CARD = read('components', 'ui', 'CurriculumMatchCard.tsx');
const QUIZ = read('app', 'ai-tools', 'quiz.tsx');
const WORKSHEET = read('app', 'ai-tools', 'worksheet.tsx');

const KEYS = ['cmTitle', 'cmLesson', 'cmWide', 'cmNoLesson', 'cmScope', 'cmSample', 'cmTerms', 'cmTermsUsed', 'cmTermsNot', 'cmFooter', 'cmMore', 'cmLess'];

test('both screens mount the card right after the grounding notice', () => {
  for (const [name, src] of [['quiz', QUIZ], ['worksheet', WORKSHEET]] as const) {
    assert.match(src, /import \{ CurriculumMatchCard \} from '@\/components\/ui\/CurriculumMatchCard'/, name);
    const notice = src.indexOf('<GroundingNotice');
    const card = src.indexOf('<CurriculumMatchCard');
    assert.ok(notice > -1 && card > notice, `${name}: the card must come after GroundingNotice`);
    assert.equal(src.split('<CurriculumMatchCard').length - 1, 1, `${name}: mounted once`);
    // Between the notice and the card there is nothing but the notice's own props: same block.
    assert.ok(card - notice < 900, `${name}: card is next to the notice`);
  }
});

test('each screen builds the match from its own result with the right adapter and the output language', () => {
  assert.match(QUIZ, /quizMatchQuestions\(result\)/);
  assert.match(WORKSHEET, /worksheetMatchQuestions\(result\)/);
  for (const src of [QUIZ, WORKSHEET]) {
    assert.match(src, /buildCurriculumMatch\(/);
    assert.match(src, /outLang === 'ar' \? k\.ar : k\.en/);
    assert.match(src, /wideFrozen \? 'wide'/);
  }
  for (const src of [QUIZ, WORKSHEET]) assert.match(src, /termsForOutput\(/);
  assert.match(QUIZ, /kinds=\{\['quiz'\]\}/);
  assert.match(WORKSHEET, /kinds=\{\['worksheet', 'homework'\]\}/);
});

test('the card says only facts: no verified wording, no score, no percent', () => {
  const src = code(CARD);
  assert.doesNotMatch(src, /تم التحقق|verified|score|percent|%/i);
  for (const lang of ['ar', 'en'] as const) {
    for (const k of KEYS) {
      const v = (translations as Record<string, Record<string, unknown>>)[lang][k];
      assert.ok(v !== undefined, `${lang}.${k} exists`);
      const text = typeof v === 'function' ? (v as (...a: number[]) => string)(1, 2) : String(v);
      assert.doesNotMatch(text, /تم التحقق|verified|طلاب|اقرأ|Iqraa|منزلي|please /i, `${lang}.${k}`);
    }
  }
});

test('the footer says the meaning is not checked', () => {
  const t = translations as Record<string, Record<string, unknown>>;
  assert.match(String(t.ar.cmFooter), /لا يقيّم صحة المعنى/);
  assert.match(String(t.en.cmFooter), /does not judge whether the meaning is right/);
  assert.match(code(CARD), /t\('cmFooter'\)/);
});

test('the card follows the design rules: useColors, no palette, aria state, 44pt toggle, readableOn on warnings', () => {
  const src = code(CARD);
  assert.match(src, /useColors\(\)/);
  assert.doesNotMatch(src, /\bpalette\b/);
  assert.doesNotMatch(src, /accessibilityState=/);
  assert.match(src, /aria-expanded=\{open\}/);
  assert.match(src, /minHeight: 44/);
  assert.match(src, /readableOn\(colors\.warning, colors\.card\)/);
  assert.doesNotMatch(src, /overflow: 'hidden'/);
});

test('the offline line is decided like AiFallbackNotice does, inside the card', () => {
  const src = code(CARD);
  assert.match(src, /useLastGeneration\(\)/);
  assert.match(src, /resultFallbackNotice\(DEMO_MODE, last, kinds\)/);
});

test('the book/bank line is gone and the card uses the tested line order', () => {
  const t = translations as Record<string, Record<string, unknown>>;
  for (const lang of ['ar', 'en']) assert.equal(t[lang].cmBank, undefined, `${lang}.cmBank removed`);
  assert.doesNotMatch(code(CARD), /cmBank|bankCount|fromBank/);
  assert.match(code(CARD), /matchLineKeys\(/);
});

test('the card text uses the same font family convention as the grounding notice beside it', () => {
  const src = code(CARD);
  assert.match(src, /fontFamily: 'ReadexPro_600SemiBold'/);
  assert.match(src, /fontFamily: 'Almarai_400Regular'/);
});
