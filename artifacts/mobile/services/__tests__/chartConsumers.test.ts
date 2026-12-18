/**
 * A chart drawing (`kind: 'chart'`, question-figures slice 4: bar, picto, dot, stem-leaf) reaches every consumer an
 * angles drawing already reaches: the printed worksheet and quiz, the handout slides and their planner, the text
 * export, the class decks, the send-to-students payload, and the edits that drop it. Nothing here may special-case a
 * figure kind; these tests are the proof that no consumer does.
 *
 * What a chart PRINTS is the risk: its scale, key, axis or stems and leaves are printed and nothing else. A value on a
 * column, a count beside a row, a dot total or a composed «٢|٣ = ٢٣» would hand the student the answer. So each test
 * that reads the printed SVG reads its TEXT nodes (the coordinates hold digits of their own) and compares the numbers
 * in them, as a multiset, to EXACTLY what the mode prints.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

// The slice's fixtures, from the lib's own tests (a relative `.ts` path, so nothing is re-declared).
import {
  BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW,
  randomBar, randomPicto, randomDot, randomStem,
} from '../../../../lib/figure/src/__tests__/chartGen.ts';
import { randomLine } from '../../../../lib/figure/src/__tests__/lineGen.ts';
import { randomCounters } from '../../../../lib/figure/src/__tests__/countersGen.ts';
import { rng, randomShape } from '../../../../lib/figure/src/__tests__/shapeGen.ts';
import { studentVisual } from '../../../api-server/src/modules/assessment/questionVisual.ts';

import { buildQuizHTML, buildQuizSlidesHTML, buildWorksheetHTML, buildWorksheetSlidesHTML, planQuestionSlides, questionVisualHTML } from '../exportHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import { buildDeckFromQuiz, buildDeckFromWorksheet, buildGameDeckFromQuiz } from '../classDeck.ts';
import { visualAltLine } from '../visualAlt.ts';
import { worksheetSendPayload } from '../worksheetAssignment.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyOptionEdit, applyQuestionEdit } from '../quizEdits.ts';
import type { QuizOutput, WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف الرابع' };
const STEM_AR = 'اقرأ التمثيل ثم أجب عن السؤال.';
const STEM_EN = 'Read the chart, then answer.';
const OPTIONS = ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'];

type Raw = Record<string, any>;
const figureOf = (raw: unknown): Figure => resolveFigure(raw)!;

/** What a chart of this mode prints as numbers in its svg text (Latin, in print order is irrelevant: compared sorted). */
function printedNumbers(raw: Raw): number[] {
  if (raw.mode === 'bar') {
    const top = Math.max(...raw.items.map((i: Raw) => i.value));
    const intervals = Math.min(10, Math.ceil(top / raw.step) + 1);
    return Array.from({ length: intervals + 1 }, (_, k) => k * raw.step);
  }
  if (raw.mode === 'picto') return [raw.each];
  if (raw.mode === 'dot') return Array.from({ length: raw.to - raw.from + 1 }, (_, i) => raw.from + i);
  return raw.rows.flatMap((r: Raw) => [r.stem, ...r.leaves]);
}
/** The numbers its ALT text may state: the scale step, the key, the axis range, the number of stems, never a datum. */
function altNumbers(raw: Raw): number[] {
  if (raw.mode === 'bar') return [raw.step];
  if (raw.mode === 'picto') return [raw.each];
  if (raw.mode === 'dot') return [raw.from, raw.to];
  return [raw.rows.length];
}
/** The category names a chart prints (none for dot and stem-leaf). */
const namesOf = (raw: Raw): string[] => (raw.items ?? []).map((i: Raw) => i.name);
/** One valid chart of every mode, with a variant that has empty columns, a tied mode or an empty stem. */
const FIXTURES: { name: string; raw: Raw }[] = [
  { name: 'bar, Arabic names', raw: BAR_FRUIT },
  { name: 'bar, Latin names, empty columns', raw: BAR_SPARSE },
  { name: 'picto, stars', raw: PICTO_PETS },
  { name: 'picto, circles', raw: PICTO_TWO },
  { name: 'dot, a tallest stack of 4', raw: DOT_QUIZ },
  { name: 'dot, a gap at both ends', raw: DOT_SPARSE },
  { name: 'stem-leaf', raw: STEM_AGES },
  { name: 'stem-leaf, an empty stem', raw: STEM_EMPTY_ROW },
];

const ANGLES = figureOf({
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
});

const worksheet = (visual: Figure | undefined, isAr = true): WorksheetOutput => ({
  title: 'ورقة', instructions: isAr ? 'أجب.' : 'Answer.',
  sections: [{ title: isAr ? 'القسم الأول' : 'Section 1', questions: [{ text: isAr ? STEM_AR : STEM_EN, options: OPTIONS, points: 2, ...(visual ? { visual } : {}) }] }],
  answerKey: [{ num: 1, answer: 'ب) 7' }],
}) as unknown as WorksheetOutput;

const quiz = (visual: Figure | undefined, isAr = true): QuizOutput => ({
  title: 'اختبار', duration: 10, totalPoints: 2,
  questions: [{
    id: 'q1', type: 'multiple_choice', text: isAr ? STEM_AR : STEM_EN, options: OPTIONS, correctAnswer: 'ب) 7', points: 2, explanation: '',
    ...(visual ? { visual } : {}),
  }],
}) as unknown as QuizOutput;

const count = (hay: string, needle: string) => hay.split(needle).length - 1;
const BIDI = /[‎‏‪-‮⁦-⁩]/g;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** Every svg in `html`, whole. */
const drawings = (html: string): string[] => [...html.matchAll(/<div class="q-visual">\s*<svg[\s\S]*?<\/svg>/g)].map(m => m[0]);
/** The text nodes of every svg in `html`, bidi marks removed. */
const svgTexts = (html: string): string[] => drawings(html).flatMap(d => [...d.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]!.replace(BIDI, '')));
const ariaLabels = (html: string): string[] => drawings(html).map(d => (d.match(/<svg[^>]*aria-label="([^"]*)"/) ?? [])[1]!);
const numbersIn = (s: string): string[] => s.match(/[0-9٠-٩]+/g) ?? [];
const toArabicDigits = (n: number) => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d)));
const toLatin = (s: string) => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));
const latinNumbersIn = (s: string): string[] => numbersIn(s).map(toLatin);
const sortedNums = (xs: number[]): string[] => xs.map(String).sort();

/** The checks on one chart's printed svg text, in one language. Shared by the fixtures and the seeded draws. */
function assertPrints(raw: Raw, html: string, isAr: boolean, where: string): void {
  const texts = svgTexts(html);
  const all = texts.join(' ');
  assert.ok(texts.length > 0, `${where}: a chart prints text`);
  if (isAr) assert.ok(!/[0-9]/.test(all), `${where}: no Latin digit in the Arabic svg text: ${all}`);
  else assert.ok(!/[٠-٩]/.test(all), `${where}: no Arabic-Indic digit in the English svg text: ${all}`);
  // EXACTLY the scale / key / axis / stems and leaves: any other number (an item value, a count, a composed value) fails.
  assert.deepEqual(latinNumbersIn(all).sort(), sortedNums(printedNumbers(raw)), `${where}: printed numbers: ${all}`);
  for (const nm of namesOf(raw)) assert.ok(texts.some(t => t.includes(nm)), `${where}: the category «${nm}» appears: ${all}`);

  const digitsOf = (n: number) => (isAr ? toArabicDigits(n) : String(n));
  if (raw.mode === 'bar') {
    // Each gridline's number is its own text node; the topmost is above every column (the scale alone never says the maximum).
    const scale = printedNumbers(raw);
    for (const s of scale) assert.ok(texts.includes(digitsOf(s)), `${where}: scale ${s}: ${all}`);
    const topLabel = Math.max(...latinNumbersIn(all).map(Number));
    for (const it of raw.items) assert.ok(topLabel > it.value, `${where}: the top label ${topLabel} is above «${it.name}» (${it.value})`);
  } else if (raw.mode === 'picto') {
    assert.ok(texts.some(t => t.includes('=') && t.includes(digitsOf(raw.each))), `${where}: the key «= ${raw.each}»: ${all}`);
  } else if (raw.mode === 'dot') {
    for (const n of printedNumbers(raw)) assert.ok(texts.includes(digitsOf(n)), `${where}: axis label ${n}: ${all}`);
  } else {
    // Stems and leaves are each their own node, a leaf one digit, and no node is a composed value or a key line.
    assert.ok(texts.some(t => t === (isAr ? 'الساق' : 'Stem')) && texts.some(t => t === (isAr ? 'الورقة' : 'Leaf')), `${where}: the header: ${all}`);
    assert.ok(!texts.some(t => t.includes('=') || t.includes('|')), `${where}: no key line: ${all}`);
    for (const t of texts) if (/[0-9٠-٩]/.test(t)) assert.ok(/^[0-9٠-٩]{1,2}$/.test(t), `${where}: a number node is a stem or a leaf: «${t}»`);
    const leafCount = raw.rows.reduce((a: number, r: Raw) => a + r.leaves.length, 0);
    const oneDigit = texts.filter(t => /^[0-9٠-٩]$/.test(t)).length;
    assert.ok(oneDigit >= leafCount, `${where}: every leaf is its own one-digit node (${oneDigit} < ${leafCount})`);
  }
}

describe('every chart fixture prints on a worksheet and a quiz', () => {
  for (const fx of FIXTURES) {
    for (const isAr of [true, false]) {
      for (const answers of [false, true]) {
        const label = `${fx.name} ${isAr ? 'ar' : 'en'} answers ${answers ? 'on' : 'off'}`;
        it(label, () => {
          const fig = figureOf(fx.raw);
          assert.ok(fig, 'fixture passes the gate');
          const alt = figureAltText(fig, isAr ? 'ar' : 'en');
          for (const [kind, html] of [
            ['worksheet', buildWorksheetHTML(worksheet(fig, isAr), 'ورقة', meta, isAr, [], answers)],
            ['quiz', buildQuizHTML(quiz(fig, isAr), 'اختبار', meta, isAr, [], answers)],
          ] as const) {
            assert.equal(count(html, 'class="q-visual"'), 1, `${kind}: one drawing, none added under the key`);
            assert.match(html, /<svg /);
            assert.deepEqual(ariaLabels(html), [esc(alt)], `${kind}: aria-label is the figure's alt text`);
            assertPrints(fx.raw, html, isAr, `${label} ${kind}`);
          }
          // The alt text states the scale, key, axis or number of stems, and nothing else numeric.
          assert.deepEqual(latinNumbersIn(alt).sort(), sortedNums(altNumbers(fx.raw)), `alt numbers: ${alt}`);
        });
      }
    }
  }

  it('random charts of every mode: the svg prints exactly the mode\'s numbers, in the paper\'s digits', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const [mode, make] of [['bar', randomBar], ['picto', randomPicto], ['dot', randomDot], ['stem-leaf', randomStem]] as const) {
        const raw = make(seed) as Raw;
        const fig = figureOf(raw);
        assert.ok(fig, `seed ${seed} ${mode}: generated figure passes the gate`);
        for (const isAr of [true, false]) {
          const html = questionVisualHTML(fig, isAr);
          assert.equal(drawings(html).length, 1, `seed ${seed} ${mode}`);
          assertPrints(raw, html, isAr, `seed ${seed} ${mode} ${isAr ? 'ar' : 'en'}`);
          assert.deepEqual(latinNumbersIn(figureAltText(fig, isAr ? 'ar' : 'en')).sort(), sortedNums(altNumbers(raw)), `seed ${seed} ${mode}: alt numbers`);
        }
      }
    }
  });

  it('a question with no drawing prints exactly as before', () => {
    assert.ok(!buildWorksheetHTML(worksheet(undefined), 'ورقة', meta, true, [], false).includes('q-visual"'));
    assert.ok(!buildQuizHTML(quiz(undefined), 'اختبار', meta, true, [], false).includes('q-visual"'));
  });
});

describe('the text export names a chart in words and never states a value, a count or a leaf', () => {
  for (const fx of FIXTURES) {
    for (const isAr of [true, false]) {
      it(`${fx.name} ${isAr ? 'ar' : 'en'}`, () => {
        const fig = figureOf(fx.raw);
        const alt = figureAltText(fig, isAr ? 'ar' : 'en');
        assert.equal(visualAltLine(fig, isAr), `[${isAr ? 'رسم' : 'Drawing'}: ${alt}]`);
        for (const answers of [false, true]) {
          const ws = formatWorksheetText(worksheet(fig, isAr), 'ورقة', meta, isAr, answers);
          const qz = formatQuizText(quiz(fig, isAr), 'اختبار', meta, isAr, answers);
          for (const out of [ws, qz]) {
            assert.equal(count(out, alt), 1, `answers ${answers ? 'on' : 'off'}`);
            const lines = out.split('\n');
            const stemAt = lines.findIndex(l => l.includes(isAr ? STEM_AR : STEM_EN));
            const altAt = lines.findIndex(l => l.includes(alt));
            assert.equal(altAt, stemAt + 1, 'the alt line sits directly under the stem');
            // Only the scale step, the key, the axis ends or the number of stems: never an item value, a count, a leaf.
            assert.deepEqual(latinNumbersIn(lines[altAt]!).sort(), sortedNums(altNumbers(fx.raw)), `the alt line states a datum: ${lines[altAt]}`);
            // Nothing else in the export prints the chart: the figure adds exactly its one line to the paper.
            const bare = (out === ws ? formatWorksheetText(worksheet(undefined, isAr), 'ورقة', meta, isAr, answers) : formatQuizText(quiz(undefined, isAr), 'اختبار', meta, isAr, answers)).split('\n');
            assert.deepEqual(lines.filter((_, i) => i !== altAt), bare, 'the chart adds only its alt line');
          }
        }
      });
    }
  }
});

describe('worksheetSendPayload and the server re-gate', () => {
  for (const fx of FIXTURES) {
    it(`${fx.name}: the payload carries the drawing and the server keeps it`, () => {
      const fig = figureOf(fx.raw);
      const [q] = worksheetSendPayload(worksheet(fig)).sections[0]!.questions;
      assert.deepEqual((q as { visual?: unknown }).visual, fig);
      // What the server does with the stored body: studentVisual re-runs the gate.
      assert.deepEqual(studentVisual({ visual: (q as { visual?: unknown }).visual }), fig);
    });
  }
});

// Each mode, each failing whole: a duplicate name, a digit in a name, an unsorted leaf, an off-step bar value, a dot count of 9, a gap in stems.
const BAD: { name: string; raw: unknown }[] = [
  { name: 'bar: a duplicate name', raw: { ...BAR_FRUIT, items: [{ name: 'تفاح', value: 6 }, { name: 'تفاح', value: 10 }] } },
  { name: 'bar: a digit in a name', raw: { ...BAR_FRUIT, items: [{ name: 'تفاح', value: 6 }, { name: 'موز2', value: 10 }] } },
  { name: 'bar: a value off its step', raw: { ...BAR_FRUIT, items: [{ name: 'تفاح', value: 5 }, { name: 'موز', value: 10 }] } },
  { name: 'bar: a punctuated name', raw: { ...BAR_FRUIT, items: [{ name: 'تفاح', value: 6 }, { name: 'موز-٣', value: 10 }] } },
  { name: 'bar: all zero', raw: { ...BAR_FRUIT, items: [{ name: 'تفاح', value: 0 }, { name: 'موز', value: 0 }] } },
  { name: 'bar: an extra key', raw: { ...BAR_FRUIT, extra: 1 } },
  { name: 'picto: a duplicate name', raw: { ...PICTO_PETS, items: [{ name: 'قطط', n: 4 }, { name: 'قطط', n: 3 }] } },
  { name: 'picto: a digit in a name', raw: { ...PICTO_PETS, items: [{ name: 'قطط', n: 4 }, { name: 'كلاب 2', n: 3 }] } },
  { name: 'picto: a row over ten symbols', raw: { ...PICTO_PETS, items: [{ name: 'قطط', n: 11 }, { name: 'كلاب', n: 3 }] } },
  { name: 'picto: an unknown symbol', raw: { ...PICTO_PETS, symbol: 'heart' } },
  { name: 'dot: a count of 9', raw: { ...DOT_QUIZ, counts: [1, 0, 3, 3, 9, 2, 1] } },
  { name: 'dot: counts of the wrong length', raw: { ...DOT_QUIZ, counts: [1, 0, 3] } },
  { name: 'dot: an axis wider than 12', raw: { kind: 'chart', mode: 'dot', from: 0, to: 13, counts: Array.from({ length: 14 }, () => 1) } },
  { name: 'stem-leaf: an unsorted leaf', raw: { ...STEM_AGES, rows: [{ stem: 1, leaves: [5, 2, 8] }, { stem: 2, leaves: [0, 3] }] } },
  { name: 'stem-leaf: a gap in the stems', raw: { ...STEM_AGES, rows: [{ stem: 1, leaves: [2, 5] }, { stem: 3, leaves: [0, 3] }] } },
  { name: 'stem-leaf: a two-digit leaf', raw: { ...STEM_AGES, rows: [{ stem: 1, leaves: [2, 15] }, { stem: 2, leaves: [0, 3] }] } },
  { name: 'stem-leaf: an unknown mode', raw: { ...STEM_AGES, mode: 'histogram' } },
];

describe('a corrupted chart of every mode renders nothing and never throws', () => {
  // `QuestionVisual.tsx` imports react-native and cannot load under node, so its `questionVisualOf` is not called
  // here: this exercises `resolveFigure`, the gate that helper wraps, plus the print, text and slide paths.
  it('HTML, text, both slide builders, the decks, the payload gate', () => {
    for (const { name, raw: bad } of BAD) {
      assert.equal(resolveFigure(bad), null, name);
      assert.equal(studentVisual({ visual: bad }), null, `${name}: the server drops it`);
      for (const isAr of [true, false]) {
        assert.equal(questionVisualHTML(bad, isAr), '', name);
        assert.equal(visualAltLine(bad, isAr), '', name);
        const ws = worksheet(undefined, isAr);
        (ws.sections[0]!.questions[0] as unknown as { visual: unknown }).visual = bad;
        const qz = quiz(undefined, isAr);
        (qz.questions[0] as unknown as { visual: unknown }).visual = bad;
        let out = '';
        assert.doesNotThrow(() => { out = buildWorksheetHTML(ws, 'ورقة', meta, isAr, [], true) + buildQuizHTML(qz, 'اختبار', meta, isAr, [], true); }, name);
        assert.ok(!out.includes('class="q-visual"') && drawings(out).length === 0, name);
        assert.doesNotThrow(() => { out = formatWorksheetText(ws, 'ورقة', meta, isAr, true) + formatQuizText(qz, 'اختبار', meta, isAr, true); }, name);
        assert.ok(!out.includes('رسم:') && !out.includes('Drawing:'), name);
        assert.doesNotThrow(() => { out = buildWorksheetSlidesHTML(ws, 'ورقة', meta, isAr, [], false); }, name);
        assert.ok(!out.includes('class="q-visual"'), name);
        assert.doesNotThrow(() => { out = buildQuizSlidesHTML(qz, 'اختبار', meta, isAr, [], true); }, name);
        assert.ok(!out.includes('class="q-visual"'), name);
        // The class decks tolerate it too, and add no alt line.
        const deckQ = buildDeckFromQuiz(qz, 'درس', isAr).slides.find(s => s.type === 'question' || s.type === 'challenge')!;
        assert.ok(!(deckQ.content ?? '').includes('رسم:') && !(deckQ.content ?? '').includes('Drawing:'), name);
        assert.doesNotThrow(() => buildDeckFromWorksheet(ws, 'درس', isAr), name);
        assert.doesNotThrow(() => buildGameDeckFromQuiz(qz, 'درس', isAr, { teamCount: 2 }), name);
      }
    }
  });
});

describe('the class decks carry the alt line on the question slide', () => {
  for (const fx of FIXTURES) {
    it(fx.name, () => {
      const fig = figureOf(fx.raw);
      const slideOf = (deck: { slides: { type: string; content?: string }[] }) => deck.slides.find(s => s.type === 'question' || s.type === 'challenge')!;
      const line = `${STEM_AR}\n[رسم: ${figureAltText(fig, 'ar')}]`;
      assert.equal(slideOf(buildDeckFromQuiz(quiz(fig), 'درس', true)).content, line);
      assert.equal(slideOf(buildDeckFromWorksheet(worksheet(fig), 'درس', true)).content, line);
      assert.ok(!(slideOf(buildDeckFromQuiz(quiz(fig), 'درس', true)).content ?? '').includes('ب) 7'), 'the key is not in the content line');
      const game = buildGameDeckFromQuiz(quiz(fig), 'درس', true, { teamCount: 2 });
      assert.ok(game.slides.some(s => (s.content ?? '').includes(line)), 'the game deck carries it too');
      const gameEn = buildGameDeckFromQuiz(quiz(fig, false), 'Lesson', false, { teamCount: 2 });
      assert.ok(gameEn.slides.some(s => (s.content ?? '').includes(`[Drawing: ${figureAltText(fig, 'en')}]`)));
      const en = slideOf(buildDeckFromQuiz(quiz(fig, false), 'Lesson', false)).content!;
      assert.equal(en, `${STEM_EN}\n[Drawing: ${figureAltText(fig, 'en')}]`);
      assert.deepEqual(latinNumbersIn(en.split('\n')[1]!).sort(), sortedNums(altNumbers(fx.raw)), 'the deck line states no datum');
    });
  }
});

describe('an edit drops a chart drawing, as it drops an angles drawing', () => {
  for (const fx of FIXTURES) {
    const FIG = figureOf(fx.raw);
    const ws = () => ({
      title: 't', instructions: '',
      sections: [{ title: 's', questions: [{ text: STEM_AR, options: ['4', '7', '12'], points: 1, visual: FIG }] }],
      answerKey: [{ num: 1, answer: '7' }],
    }) as any;
    const visualOf = (w: any) => w.sections[0].questions[0].visual;
    const quizOf = () => ({
      title: 't', duration: 10, totalPoints: 1,
      questions: [{ id: 'q1', type: 'multiple_choice', text: STEM_AR, options: ['4', '7', '12'], correctAnswer: '7', points: 1, explanation: 'e', visual: FIG }],
    }) as any;
    it(`${fx.name}: worksheet text, option and answer edits remove it; points keep it`, () => {
      assert.equal(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { text: 'سؤال آخر' })), undefined);
      assert.equal(visualOf(applyWorksheetOptionEdit(ws(), 0, 0, 1, '60')), undefined);
      assert.equal(visualOf(applyWorksheetAnswerEdit(ws(), 0, 0, '12')), undefined);
      assert.deepEqual(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { points: 3 })), FIG);
    });
    it(`${fx.name}: quiz text, option and answer edits remove it; points keep it`, () => {
      assert.equal(applyQuestionEdit(quizOf(), 0, { text: 'سؤال آخر' }).questions[0]!.visual, undefined);
      assert.equal(applyQuestionEdit(quizOf(), 0, { correctAnswer: '12' }).questions[0]!.visual, undefined);
      assert.equal(applyQuestionEdit(quizOf(), 0, { options: ['1', '2', '3'] }).questions[0]!.visual, undefined);
      assert.equal(applyOptionEdit(quizOf().questions[0], 1, '60').visual, undefined);
      assert.deepEqual(applyQuestionEdit(quizOf(), 0, { points: 3 }).questions[0]!.visual, FIG);
    });
  }

  it('a draw-format question is unchanged by a chart neighbour: its format survives a points edit, and a text edit still drops it', () => {
    const BLANK = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
    const FINISHED = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }] };
    const DRAW = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED } as unknown as WorksheetQuestionFormat;
    const mixed = () => ({
      title: 't', instructions: '',
      sections: [{ title: 's', questions: [
        { text: STEM_AR, options: ['4', '7'], points: 1, visual: figureOf(BAR_FRUIT) },
        { text: DRAW.stem, points: 3, fromBank: true, format: DRAW },
      ] }],
      answerKey: [{ num: 1, answer: '7' }, { num: 2, answer: 'OB' }],
    }) as any;
    const kept = applyWorksheetQuestionEdit(mixed(), 0, 1, { points: 4 });
    assert.deepEqual(kept.sections[0].questions[1].format, DRAW);
    assert.deepEqual(kept.sections[0].questions[0].visual, figureOf(BAR_FRUIT), 'the neighbour keeps its chart');
    const edited = applyWorksheetQuestionEdit(mixed(), 0, 1, { text: 'ارسم زاوية أخرى' });
    assert.equal(edited.sections[0].questions[1].format, undefined);
    assert.deepEqual(edited.sections[0].questions[0].visual, figureOf(BAR_FRUIT));
    // A draw question never goes to students, and the chart question beside it still does, with its drawing.
    const payload = worksheetSendPayload(mixed());
    assert.equal(payload.sections[0]!.questions.length, 1);
    assert.deepEqual((payload.sections[0]!.questions[0] as { visual?: unknown }).visual, figureOf(BAR_FRUIT));
  });
});

describe('the slide planner counts a chart exactly like an angles drawing', () => {
  const pick = <T,>(r: ReturnType<typeof rng>, xs: readonly T[]): T => xs[Math.floor(r.rnd() * xs.length)]!;
  const SHAPES = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;
  const CHARTS = [randomBar, randomPicto, randomDot, randomStem] as const;
  type K = 'angles' | 'shape' | 'number-line' | 'counters' | 'chart' | 'none';
  const KINDS: readonly K[] = ['angles', 'shape', 'number-line', 'counters', 'chart', 'none'];

  it('over 20 random papers mixing every kind: same pages as the angles-only twin, nothing lost, no slide holds more than two drawings', () => {
    let charts = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = rng(seed * 7919);
      const n = r.int(4, 14);
      const kinds = Array.from({ length: n }, () => pick(r, KINDS));
      const drawn = kinds.map((k, i): Figure | undefined => {
        if (k === 'none') return undefined;
        if (k === 'angles') return ANGLES;
        const raw = k === 'shape' ? randomShape(r, pick(r, SHAPES), r.rnd() < 0.5)
          : k === 'number-line' ? randomLine(seed * 101 + i)
          : k === 'counters' ? randomCounters(seed * 101 + i)
          : CHARTS[(seed + i) % CHARTS.length]!(seed * 101 + i);
        const fig = resolveFigure(raw);
        assert.ok(fig, `seed ${seed}: generated ${k} figure passes the gate`);
        if (k === 'chart') charts++;
        return fig!;
      });
      const q = (i: number, twin: boolean) => {
        const visual = twin && drawn[i] ? ANGLES : drawn[i];
        return { text: `${STEM_AR} ${i + 1}`, options: OPTIONS, points: 2, ...(visual ? { visual } : {}) };
      };
      const mixed = Array.from({ length: n }, (_, i) => q(i, false));
      const twin = Array.from({ length: n }, (_, i) => q(i, true));
      const pagesMixed = planQuestionSlides(mixed).map(p => p.length);
      assert.deepEqual(pagesMixed, planQuestionSlides(twin).map(p => p.length), `seed ${seed}: a chart plans like an angles drawing`);
      assert.equal(pagesMixed.reduce((a, b) => a + b, 0), n);
      const drawnCount = kinds.filter(k => k !== 'none').length;

      // The real slides: every question once, in order, at most two drawings per slide.
      const ws = worksheet(undefined);
      ws.sections[0]!.questions = mixed as never;
      ws.answerKey = mixed.map((_, i) => ({ num: i + 1, answer: 'ب) 7' }));
      const wsHtml = buildWorksheetSlidesHTML(ws, 'ورقة', meta, true, [], false);
      const wsSlides = wsHtml.split('<div class="slide').slice(1).filter(s => s.includes('class="q-card"'));
      assert.deepEqual([...wsHtml.matchAll(/<span class="q-num">(\d+)\.<\/span>/g)].map(m => Number(m[1])), mixed.map((_, i) => i + 1), `seed ${seed}: worksheet slides keep every question once`);
      for (const s of wsSlides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, `seed ${seed}: worksheet slide holds more than two drawings`);
      assert.equal(count(wsHtml, 'class="q-visual"'), drawnCount, `seed ${seed}: every drawing is printed`);

      const z = quiz(undefined);
      z.questions = mixed.map((m, i) => ({ id: `q${i}`, type: 'multiple_choice', text: m.text, options: OPTIONS, correctAnswer: 'ب) 7', points: 2, explanation: '', ...('visual' in m ? { visual: m.visual } : {}) })) as never;
      const qzHtml = buildQuizSlidesHTML(z, 'اختبار', meta, true, [], true);
      const qzSlides = qzHtml.split('<div class="slide">').slice(1).filter(s => s.includes('class="q-card"'));
      assert.deepEqual([...qzHtml.matchAll(/<span class="q-num">(\d+)<\/span>/g)].map(m => Number(m[1])), mixed.map((_, i) => i + 1), `seed ${seed}: quiz slides keep every question once`);
      for (const s of qzSlides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, `seed ${seed}: quiz slide holds more than two drawings`);
      assert.equal(count(qzHtml, 'class="q-visual"'), drawnCount);
    }
    assert.ok(charts >= 20, `the papers really held charts (${charts})`);
  });

  for (const fx of FIXTURES) {
    it(`${fx.name}: five questions, each with a drawing, split like five angles drawings`, () => {
      const mk = (visual: unknown) => Array.from({ length: 5 }, (_, i) => ({ text: `${STEM_AR} ${i}`, options: OPTIONS, visual }));
      const pages = planQuestionSlides(mk(fx.raw)).map(p => p.length);
      assert.deepEqual(pages, planQuestionSlides(mk(ANGLES)).map(p => p.length));
      assert.ok(pages.length >= 2, `a section of drawings continues on a second slide: ${pages}`);
    });
  }
});

describe('the on-screen chart is drawn left to right, like the printed one', () => {
  // `DrawingView` imports react-native, so it cannot be loaded here: read its source, as the other source-pinned tests do.
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'components', 'ui', 'DrawingView.tsx'), 'utf8');
  const svgTag = /<Svg\b[^>]*>/.exec(src)?.[0] ?? '';
  it('the Svg of a chart takes direction: ltr (scale numbers and stems read left to right even if the page is ever rtl)', () => {
    assert.ok(svgTag, 'DrawingView draws an <Svg>');
    assert.match(svgTag, /style=\{[^}]*figure\.kind === 'chart'[^}]*direction: 'ltr'/);
  });
  it('only a chart: every other kind keeps the Svg exactly as it was (no style)', () => {
    assert.match(svgTag, /: undefined\}/);
    assert.equal(/direction: 'ltr'/.test(src.replace(svgTag, '')), false, 'direction is set once, on the Svg');
  });
});
