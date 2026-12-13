/**
 * The two chart modes added in question-figures slice 4c (`ogive`, the cumulative frequency curve, and `density-histogram`, the
 * histogram of unequal classes) reach every consumer a drawing already reaches, exactly as slice 4b's six modes do
 * (`chartMoreConsumers.test.ts`, which this follows block for block): the printed worksheet and quiz, the handout slides and their
 * planner, the text export, the class decks, the send-to-students payload, and the edits that drop it. Nothing here may special-case
 * a figure kind or mode; these tests are the proof that no consumer does (the last block also reads the consumers' sources).
 *
 * What a chart PRINTS is the risk. Each test that reads the printed SVG reads its TEXT nodes (the coordinates hold digits of their
 * own) and compares the numbers in them, as a multiset, to EXACTLY what the mode legitimately prints:
 *   ogive             the vertical scale, a number at EVERY class boundary (from the first lower to the last upper) and the caption
 *                     «التكرار التراكمي»; never a cumulative value on a point
 *   density-histogram the density scale, a number at EVERY edge and the caption «الكثافة التكرارية»; never a density or a frequency
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as docx from 'docx';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

// The slice's fixtures, from the lib's own tests (a relative `.ts` path, so nothing is re-declared).
import {
  HIST_HEIGHTS, HIST_EDGE, OGIVE_MARKS, OGIVE_FLAT, randomOgive, DENSITY_TV, DENSITY_WIDE, randomDensity,
  randomTally, randomLine as randomLineChart, randomDbar, randomPie, randomHist, randomBox,
  randomBar, randomPicto, randomDot, randomStem,
} from '../../../../lib/figure/src/__tests__/chartGen.ts';
import { randomLine as randomNumberLine } from '../../../../lib/figure/src/__tests__/lineGen.ts';
import { randomCounters } from '../../../../lib/figure/src/__tests__/countersGen.ts';
import { rng, randomShape } from '../../../../lib/figure/src/__tests__/shapeGen.ts';
import { studentVisual } from '../../../api-server/src/modules/assessment/questionVisual.ts';

import { buildQuizHTML, buildQuizSlidesHTML, buildWorksheetHTML, buildWorksheetSlidesHTML, planQuestionSlides, questionVisualHTML } from '../exportHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import { buildDeckFromQuiz, buildDeckFromWorksheet, buildGameDeckFromQuiz } from '../classDeck.ts';
import { visualAltLine } from '../visualAlt.ts';
import { isNumericOnlyOption } from '../optionLabels.ts';
import { buildQuizDocx } from '../quizDocx.ts';
import { worksheetSendPayload } from '../worksheetAssignment.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyOptionEdit, applyQuestionEdit } from '../quizEdits.ts';
import { documentXmlOf } from './docxXml.ts';
import type { QuizOutput, WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف العاشر' };
const STEM_AR = 'اقرأ التمثيل ثم أجب عن السؤال.';
const STEM_EN = 'Read the chart, then answer.';
const OPTIONS = ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'];
const HERE = dirname(fileURLToPath(import.meta.url));

type Raw = Record<string, any>;
const figureOf = (raw: unknown): Figure => resolveFigure(raw)!;

// ---------------------------------------------------------------------------------------------------------------------
// What each new mode prints and what its alt text may state, written independently of the layout code.
// ---------------------------------------------------------------------------------------------------------------------

/** The gridline numbers: 0 up to one step above the top, at most ten intervals (`edgeFrame`). */
const scaleOf = (top: number, step: number): number[] => Array.from({ length: Math.min(10, Math.ceil(top / step) + 1) + 1 }, (_, k) => k * step);
/** Every boundary: an ogive's n + 1 class boundaries, or a density histogram's own edges. */
const edgesOf = (raw: Raw): number[] => raw.mode === 'ogive' ? Array.from({ length: raw.cum.length + 1 }, (_, i) => raw.from + i * raw.width) : raw.edges;
/** The tallest mark: an ogive's total, a density histogram's tallest bar. The scale runs one step above it. */
const topOf = (raw: Raw): number => raw.mode === 'ogive' ? raw.cum[raw.cum.length - 1] : Math.max(...raw.densities);
/** EXACTLY what each new mode may print: its scale and its boundaries. Never a cumulative value, a density or a frequency. */
const allowedNumbers = (raw: Raw) => new Set([...scaleOf(topOf(raw), raw.step), ...edgesOf(raw)]);
const captionOf = (raw: Raw, isAr: boolean): string => raw.mode === 'ogive'
  ? (isAr ? 'التكرار التراكمي' : 'Cumulative frequency')
  : (isAr ? 'الكثافة التكرارية' : 'Frequency density');

/**
 * The scale is THINNED when a small plot cannot keep its numbers apart (`scaleNumbers`): a gridline sits `H / I` apart (the baseline
 * and the topmost dashed gridline are in the svg), a number is 1.15 times its font size plus 2 tall, and every `every`-th gridline
 * counting down from nothing is labelled, with the top one always. Read from the printed svg and restated here, so the scale must be
 * EXACTLY what that gives (it reads the spacing from the svg under test, so it checks the thinning rule, not the layout's geometry): a number printed twice, one off the scale, or a scale thinned when its gridlines are far enough apart fail.
 */
function expectedScale(raw: Raw, svg: string): number[] {
  const scale = scaleOf(topOf(raw), raw.step);
  const I = scale.length - 1;
  const grid = [...svg.matchAll(/<line [^>]*y1="([0-9.-]+)"[^>]*stroke-dasharray/g)].map(m => Number(m[1]));
  assert.equal(grid.length, I, `the svg has one dashed gridline per interval (${I})`);
  const baseline = Number(/<line [^>]*y1="([0-9.-]+)"/.exec(svg)![1]);
  const size = Number(/<text [^>]*font-size="([0-9.]+)"[^>]*text-anchor="end"/.exec(svg)?.[1] ?? 14);
  const gap = (baseline - Math.min(...grid)) / I;
  const every = Math.max(1, Math.ceil((1.15 * size + 2) / gap));
  return every === 1 ? scale : scale.filter((_, k) => k === I || (k % every === 0 && I - k >= every && (k > 0 || I >= every)));
}
/** The numbers its ALT text may state: the axis span and the step; never a cumulative value, a density, a frequency or a class count. */
function altNumbers(raw: Raw): number[] {
  switch (raw.mode) {
    case 'ogive': return [raw.from, raw.from + raw.cum.length * raw.width, raw.step];
    case 'density-histogram': return [raw.edges[0], raw.edges[raw.edges.length - 1], raw.step];
    default: throw new Error(`no such mode ${raw.mode}`);
  }
}

/** One valid chart of each new mode, with the variants that sit on an edge of the gate. */
const FIXTURES: { name: string; raw: Raw }[] = [
  { name: 'ogive, five classes of ten from 20, step 5', raw: OGIVE_MARKS },
  { name: 'ogive, eight classes with flat runs, a total of nine steps', raw: OGIVE_FLAT },
  { name: 'density-histogram, classes of 10, 10, 20 and 20', raw: DENSITY_TV },
  { name: 'density-histogram, six classes from 100 with an empty last one', raw: DENSITY_WIDE },
];
const NEW_MODES = ['ogive', 'density-histogram'] as const;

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
/** The text nodes of every svg in `html`, bidi controls removed. */
const svgTexts = (html: string): string[] => drawings(html).flatMap(d => [...d.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]!.replace(BIDI, '')));
const ariaLabels = (html: string): string[] => drawings(html).map(d => (d.match(/<svg[^>]*aria-label="([^"]*)"/) ?? [])[1]!);
const numbersIn = (s: string): string[] => s.match(/[0-9٠-٩]+/g) ?? [];
const toArabicDigits = (n: number | string) => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d)));
const toLatin = (s: string) => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));
const latinNumbersIn = (s: string): string[] => numbersIn(s).map(toLatin);
const sortedNums = (xs: number[]): string[] => xs.map(String).sort();
/** A drawing's alt text and its aria-label are in the paper's digits: Arabic-Indic in Arabic, Latin in English, never both. */
function assertDigitScript(text: string, isAr: boolean, where: string): void {
  if (isAr) assert.ok(!/[0-9]/.test(text), `${where}: a Latin digit in the Arabic alt text: ${text}`);
  else assert.ok(!/[٠-٩]/.test(text), `${where}: an Arabic-Indic digit in the English alt text: ${text}`);
}

/** The checks on one chart's printed svg text, in one language. Shared by the fixtures and the seeded draws. */
function assertPrints(raw: Raw, html: string, isAr: boolean, where: string): void {
  const svg = drawings(html)[0]!;
  const texts = svgTexts(html);
  const all = texts.join(' ');
  const digitsOf = (n: number) => (isAr ? toArabicDigits(n) : String(n));
  // The root is drawn left to right, so `text-anchor` and the scale read the same inside an Arabic page.
  assert.match(svg, /^<div class="q-visual">\s*<svg [^>]*direction="ltr"/, `${where}: the svg root carries direction="ltr"`);
  if (isAr) assert.ok(!/[0-9]/.test(all), `${where}: no Latin digit in the Arabic svg text: ${all}`);
  else assert.ok(!/[٠-٩]/.test(all), `${where}: no Arabic-Indic digit in the English svg text: ${all}`);

  // Every number is the scale's or a boundary's (the set), and the multiset is EXACTLY the boundaries plus the scale as drawn: a value
  // on a point or a bar, a density, a frequency, a number twice or one more all fail.
  const allowed = allowedNumbers(raw);
  const printed = latinNumbersIn(all);
  for (const n of printed) assert.ok(allowed.has(Number(n)), `${where}: «${n}» is neither on the scale nor a boundary: ${all}`);
  const want = [...edgesOf(raw), ...expectedScale(raw, svg)];
  assert.equal(printed.sort().join(' '), sortedNums(want).join(' '), `${where}: not exactly the boundaries and the scale: ${all}`);
  // Every boundary is printed, each in a node of its own.
  for (const e of edgesOf(raw)) assert.ok(texts.includes(digitsOf(e)), `${where}: the boundary ${e} is printed: ${all}`);
  // The caption names what a height is, once, and nothing but numbers and the caption is written in the svg.
  assert.equal(texts.filter(t => t === captionOf(raw, isAr)).length, 1, `${where}: the caption «${captionOf(raw, isAr)}» once: ${all}`);
  assert.deepEqual(texts.filter(t => !/^[0-9٠-٩]+$/.test(t)), [captionOf(raw, isAr)], `${where}: nothing but numbers and the caption`);
}

describe('every new chart fixture prints on a worksheet and a quiz', () => {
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
            assertDigitScript(ariaLabels(html)[0]!, isAr, `${label} ${kind} aria-label`);
            assertPrints(fx.raw, html, isAr, `${label} ${kind}`);
          }
          // The alt text states the axis span and the step (given), and nothing else numeric.
          assert.deepEqual(latinNumbersIn(alt).sort(), sortedNums(altNumbers(fx.raw)), `alt numbers: ${alt}`);
          assertDigitScript(alt, isAr, `${label} alt`);
        });
      }
    }
  }

  it('100 random ogives and 100 random density histograms: the svg prints exactly the mode\'s numbers, in the paper\'s digits', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const [mode, make] of [['ogive', randomOgive], ['density-histogram', randomDensity]] as const) {
        const raw = make(seed) as Raw;
        const fig = figureOf(raw);
        assert.ok(fig, `seed ${seed} ${mode}: generated figure passes the gate`);
        for (const isAr of [true, false]) {
          const html = questionVisualHTML(fig, isAr);
          assert.equal(drawings(html).length, 1, `seed ${seed} ${mode}`);
          assertPrints(raw, html, isAr, `seed ${seed} ${mode} ${isAr ? 'ar' : 'en'}`);
          const alt = figureAltText(fig, isAr ? 'ar' : 'en');
          assert.deepEqual(latinNumbersIn(alt).sort(), sortedNums(altNumbers(raw)), `seed ${seed} ${mode}: alt numbers`);
          assertDigitScript(alt, isAr, `seed ${seed} ${mode} ${isAr ? 'ar' : 'en'} alt`);
          assertDigitScript(ariaLabels(html)[0]!, isAr, `seed ${seed} ${mode} ${isAr ? 'ar' : 'en'} aria-label`);
        }
      }
    }
  });

  it('a question with no drawing prints exactly as before', () => {
    assert.ok(!buildWorksheetHTML(worksheet(undefined), 'ورقة', meta, true, [], false).includes('q-visual"'));
    assert.ok(!buildQuizHTML(quiz(undefined), 'اختبار', meta, true, [], false).includes('q-visual"'));
  });

  it('every new mode is exercised by a fixture', () => {
    assert.deepEqual([...new Set(FIXTURES.map(f => f.raw.mode))].sort(), [...NEW_MODES].sort());
  });
});

describe('a Grade 6 histogram\'s class option «a–b» (the existing histogram mode, the new G6 family) prints as one plain range too', () => {
  // `g6HistDraft` keys `${a}–${a + w - 1}` (`chartFigureClasses.ts`), the same label the drawing writes under each class.
  for (const fx of [{ name: 'histogram, five classes of ten', raw: HIST_HEIGHTS }, { name: 'histogram, eight classes ending at 995', raw: HIST_EDGE }] as { name: string; raw: Raw }[]) {
    for (const isAr of [true, false]) {
      it(`${fx.name} ${isAr ? 'ar' : 'en'}`, async () => {
        const fig = figureOf(fx.raw);
        const options = (fx.raw.counts as number[]).map((_, i) => `${fx.raw.from + i * fx.raw.width}–${fx.raw.from + (i + 1) * fx.raw.width - 1}`);
        for (const o of options) assert.ok(isNumericOnlyOption(o), `«${o}» is a bare range`);
        const q = { text: isAr ? 'ما الفئة التي يمثلها أطول عمود؟' : 'Which class has the tallest bar?', options, points: 1, visual: fig };
        const ws = { title: 'w', instructions: '', sections: [{ title: 's', questions: [q] }], answerKey: [{ num: 1, answer: options[0] }] } as unknown as WorksheetOutput;
        const page = buildWorksheetHTML(ws, 'w', meta, isAr, [], true);
        for (const o of options) assert.ok(page.includes(`<span><bdi dir="ltr">${o}</bdi></span>`), `the printed option «${o}»`);
        assert.ok(page.includes(`<bdi dir="ltr">${options[0]}</bdi>`), 'the key line too');
        // Each option is also a class label of the drawing, in the paper's digits.
        const texts = svgTexts(page);
        for (const o of options) assert.ok(texts.includes(isAr ? toArabicDigits(o) : o), `the option «${o}» labels a class of the drawing`);
        const text = formatWorksheetText(ws, 'w', meta, isAr, true);
        for (const o of options) assert.ok(text.includes(o), `the exported option «${o}»`);
        assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(text), 'no bidi control in the text export');
        const qz = { title: 'w', duration: 10, totalPoints: 1, questions: [{ id: 'q1', type: 'multiple_choice', text: q.text, options, correctAnswer: options[0], points: 1, explanation: '', visual: fig }] } as unknown as QuizOutput;
        const xml = documentXmlOf(await docx.Packer.toBuffer(buildQuizDocx(qz, 'q', meta, isAr, true, docx)));
        for (const o of options) {
          assert.ok(xml.includes(isAr ? `\u2066${o}\u2069` : o), `the Word option «${o}»`);
          if (!isAr) assert.ok(!xml.includes(`\u2066${o}\u2069`), 'English is not isolated');
        }
      });
    }
  }
});

describe('a density histogram\'s densest-class option «a–b» prints as one plain range, on paper, in Word and in the text export', () => {
  // The offline density question («أي فئة لها أكبر كثافة تكرارية؟») keys `${edges[i]}–${edges[i + 1]}` in Latin digits (`densityLabelKey`).
  // The drawing prints the edges as separate numbers, not the range, so the range lives in the option: it must not be scrambled.
  const labelOf = (lo: number, hi: number) => `${lo}–${hi}`;
  for (const fx of FIXTURES.filter(f => f.raw.mode === 'density-histogram')) {
    for (const isAr of [true, false]) {
      it(`${fx.name} ${isAr ? 'ar' : 'en'}`, async () => {
        const fig = figureOf(fx.raw);
        const edges = fx.raw.edges as number[];
        const options = edges.slice(0, -1).map((e, i) => labelOf(e, edges[i + 1]!));
        for (const o of options) assert.ok(isNumericOnlyOption(o), `«${o}» is a bare range`);
        // On the printed paper the option is in a left-to-right isolate (an en-dash range reorders in a right-to-left page).
        const q = { text: isAr ? 'أي فئة لها أكبر كثافة تكرارية؟' : 'Which class has the greatest frequency density?', options, points: 1, visual: fig };
        const ws = { title: 'w', instructions: '', sections: [{ title: 's', questions: [q] }], answerKey: [{ num: 1, answer: options[0] }] } as unknown as WorksheetOutput;
        const page = buildWorksheetHTML(ws, 'w', meta, isAr, [], true);
        for (const o of options) assert.ok(page.includes(`<span><bdi dir="ltr">${o}</bdi></span>`), `the printed option «${o}»`);
        assert.ok(page.includes(`<bdi dir="ltr">${options[0]}</bdi>`), 'the key line too');
        // The text export keeps it whole, and the override and the isolates never reach it.
        const text = formatWorksheetText(ws, 'w', meta, isAr, true);
        for (const o of options) assert.ok(text.includes(o), `the exported option «${o}»`);
        assert.ok(!/[‪-‮⁦-⁩]/.test(text), 'no bidi control in the text export');
        // Word: Arabic isolates the whole range (U+2066 … U+2069); English is left-to-right already and stays bare.
        const qz = { title: 'w', duration: 10, totalPoints: 1, questions: [{ id: 'q1', type: 'multiple_choice', text: q.text, options, correctAnswer: options[0], points: 1, explanation: '', visual: fig }] } as unknown as QuizOutput;
        const xml = documentXmlOf(await docx.Packer.toBuffer(buildQuizDocx(qz, 'q', meta, isAr, true, docx)));
        for (const o of options) {
          assert.ok(xml.includes(isAr ? `⁦${o}⁩` : o), `the Word option «${o}»`);
          if (!isAr) assert.ok(!xml.includes(`⁦${o}⁩`), 'English is not isolated');
        }
      });
    }
  }
});

describe('the text export names a chart in words and never states a cumulative value, a density or a frequency', () => {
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
            // Only the axis span and the step: never a cumulative value, a density, a frequency.
            assert.deepEqual(latinNumbersIn(lines[altAt]!).sort(), sortedNums(altNumbers(fx.raw)), `the alt line states a datum: ${lines[altAt]}`);
            // Nothing else in the export prints the chart: the figure adds exactly its one line to the paper.
            const bare = (out === ws ? formatWorksheetText(worksheet(undefined, isAr), 'ورقة', meta, isAr, answers) : formatQuizText(quiz(undefined, isAr), 'اختبار', meta, isAr, answers)).split('\n');
            assert.deepEqual(lines.filter((_, i) => i !== altAt), bare, 'the chart adds only its alt line');
            assert.ok(!/[⁦-⁩‪-‮]/.test(out), 'no bidi control reaches the text export');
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
      // What the server does with the stored body: studentVisual re-runs the gate and keeps a good one whole.
      assert.deepEqual(studentVisual({ visual: (q as { visual?: unknown }).visual }), fig);
    });
    it(`${fx.name}: a corrupted copy of the stored drawing is dropped by the server`, () => {
      const fig = figureOf(fx.raw);
      const [q] = worksheetSendPayload(worksheet(fig)).sections[0]!.questions;
      const stored = (q as { visual?: Raw }).visual!;
      const corrupt = fx.raw.mode === 'ogive' ? { ...stored, cum: [...stored.cum].reverse() } : { ...stored, densities: [...stored.densities, 1] };
      assert.equal(studentVisual({ visual: corrupt }), null);
    });
  }
});

// Each mode, each failing whole.
const BAD: { name: string; raw: unknown }[] = [
  { name: 'ogive: a cumulative frequency that falls', raw: { ...OGIVE_MARKS, cum: [5, 3, 20, 30, 40] } },
  { name: 'ogive: two classes', raw: { ...OGIVE_MARKS, cum: [20, 40] } },
  { name: 'ogive: nine classes', raw: { ...OGIVE_MARKS, from: 0, width: 10, cum: [5, 10, 15, 20, 25, 30, 35, 40, 45] } },
  { name: 'ogive: a value off its step', raw: { ...OGIVE_MARKS, cum: [5, 10, 21, 30, 40] } },
  { name: 'ogive: a total of ten steps', raw: { ...OGIVE_MARKS, cum: [5, 10, 20, 30, 50] } },
  { name: 'ogive: all zero', raw: { ...OGIVE_MARKS, cum: [0, 0, 0, 0, 0] } },
  { name: 'ogive: classes past 1000', raw: { ...OGIVE_MARKS, from: 900, width: 100 } },
  { name: 'ogive: a width of zero', raw: { ...OGIVE_MARKS, width: 0 } },
  { name: 'ogive: a fractional value', raw: { ...OGIVE_MARKS, cum: [5, 10, 20, 30, 40.5] } },
  { name: 'ogive: cum is an object', raw: { ...OGIVE_MARKS, cum: { 0: 5, 1: 10, 2: 20, length: 3 } } },
  { name: 'ogive: a hole in cum', raw: { ...OGIVE_MARKS, cum: [5, , 20, 30, 40] } },
  { name: 'ogive: a string value', raw: { ...OGIVE_MARKS, cum: [5, 10, '20', 30, 40] } },
  { name: 'density-histogram: a fractional density', raw: { ...DENSITY_TV, densities: [6.5, 5, 4, 1] } },
  { name: 'density-histogram: equal edges', raw: { ...DENSITY_TV, edges: [0, 10, 10, 20, 30] } },
  { name: 'density-histogram: classes all of one width', raw: { ...DENSITY_TV, edges: [0, 10, 20, 30, 40] } },
  { name: 'density-histogram: edges that fall', raw: { ...DENSITY_TV, edges: [0, 10, 40, 20, 60] } },
  { name: 'density-histogram: the widest over four times the narrowest', raw: { ...DENSITY_TV, edges: [0, 10, 20, 70, 130] } },
  { name: 'density-histogram: one density too many', raw: { ...DENSITY_TV, densities: [2, 5, 4, 1, 3] } },
  { name: 'density-histogram: a density off its step', raw: { ...DENSITY_TV, step: 2, densities: [2, 4, 5, 2] } },
  { name: 'density-histogram: all zero', raw: { ...DENSITY_TV, densities: [0, 0, 0, 0] } },
  { name: 'density-histogram: a total frequency of 1000 or more', raw: { ...DENSITY_TV, step: 10, edges: [0, 50, 100, 200, 250], densities: [50, 60, 50, 40] } },
  { name: 'density-histogram: two classes', raw: { ...DENSITY_TV, edges: [0, 10, 30], densities: [2, 5] } },
  { name: 'scatter: not a mode of this slice', raw: { kind: 'chart', mode: 'scatter', items: [] } },
];
/** The valid fixtures, hostilely re-built: an own `__proto__` (what `JSON.parse` makes of it), an extra key, and a `-0`. */
const HOSTILE: { name: string; raw: unknown }[] = FIXTURES.flatMap(fx => [
  { name: `${fx.raw.mode}: an own __proto__`, raw: JSON.parse(JSON.stringify(fx.raw).replace(/^\{/, '{"__proto__":{"x":1},')) },
  { name: `${fx.raw.mode}: an extra key`, raw: { ...fx.raw, extra: 1 } },
]);
HOSTILE.push({ name: 'ogive: a -0 start', raw: { ...OGIVE_MARKS, from: -0 } });
HOSTILE.push({ name: 'ogive: a -0 value', raw: { ...OGIVE_FLAT, cum: [-0, 10, 10, 40, 60, 80, 90, 90] } });
HOSTILE.push({ name: 'density-histogram: a -0 density', raw: { ...DENSITY_WIDE, densities: [1, 2, 4, 3, 1, -0] } });
HOSTILE.push({ name: 'density-histogram: a -0 edge', raw: { ...DENSITY_TV, edges: [-0, 10, 20, 40, 60] } });

describe('a corrupted chart of each new mode renders nothing and never throws', () => {
  it('the list holds every mode', () => {
    const modes = new Set([...BAD, ...HOSTILE].map(b => b.name.split(':')[0]));
    for (const m of NEW_MODES) assert.ok(modes.has(m), m);
  });
  // `QuestionVisual.tsx` imports react-native and cannot load under node, so its `questionVisualOf` is not called
  // here: this exercises `resolveFigure`, the gate that helper wraps, plus the print, text and slide paths.
  it('HTML, text, both slide builders, the decks, the payload gate', () => {
    for (const { name, raw: bad } of [...BAD, ...HOSTILE]) {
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
        // The payload to students carries what is stored, and the server's gate is what drops it.
        assert.doesNotThrow(() => worksheetSendPayload(ws), name);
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

  it('a draw-format question is unchanged by a new-chart neighbour: its format survives a points edit, and a text edit still drops it', () => {
    const BLANK = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
    const FINISHED = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }] };
    const DRAW = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED } as unknown as WorksheetQuestionFormat;
    const OGIVE = figureOf(OGIVE_MARKS);
    const mixed = () => ({
      title: 't', instructions: '',
      sections: [{ title: 's', questions: [
        { text: STEM_AR, options: ['4', '7'], points: 1, visual: OGIVE },
        { text: DRAW.stem, points: 3, fromBank: true, format: DRAW },
      ] }],
      answerKey: [{ num: 1, answer: '7' }, { num: 2, answer: 'OB' }],
    }) as any;
    const kept = applyWorksheetQuestionEdit(mixed(), 0, 1, { points: 4 });
    assert.deepEqual(kept.sections[0].questions[1].format, DRAW);
    assert.deepEqual(kept.sections[0].questions[0].visual, OGIVE, 'the neighbour keeps its chart');
    const edited = applyWorksheetQuestionEdit(mixed(), 0, 1, { text: 'ارسم زاوية أخرى' });
    assert.equal(edited.sections[0].questions[1].format, undefined);
    assert.deepEqual(edited.sections[0].questions[0].visual, OGIVE);
    // A draw question never goes to students, and the chart question beside it still does, with its drawing.
    const payload = worksheetSendPayload(mixed());
    assert.equal(payload.sections[0]!.questions.length, 1);
    assert.deepEqual((payload.sections[0]!.questions[0] as { visual?: unknown }).visual, OGIVE);
  });
});

describe('the slide planner counts a new chart exactly like an angles drawing', () => {
  const pick = <T,>(r: ReturnType<typeof rng>, xs: readonly T[]): T => xs[Math.floor(r.rnd() * xs.length)]!;
  const SHAPES = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;
  const CHARTS = [randomOgive, randomDensity, randomTally, randomLineChart, randomDbar, randomPie, randomHist, randomBox, randomBar, randomPicto, randomDot, randomStem] as const;
  type K = 'angles' | 'shape' | 'number-line' | 'counters' | 'chart' | 'none';
  const KINDS: readonly K[] = ['angles', 'shape', 'number-line', 'counters', 'chart', 'none'];

  it('over 20 random papers mixing every kind: same pages as the angles-only twin, nothing lost, no slide holds more than two drawings', () => {
    let charts = 0;
    let fresh = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = rng(seed * 7919);
      const n = r.int(4, 14);
      const kinds = Array.from({ length: n }, () => pick(r, KINDS));
      const drawn = kinds.map((k, i): Figure | undefined => {
        if (k === 'none') return undefined;
        if (k === 'angles') return ANGLES;
        const make = k === 'chart' ? CHARTS[(seed + i) % CHARTS.length]! : null;
        const raw = k === 'shape' ? randomShape(r, pick(r, SHAPES), r.rnd() < 0.5)
          : k === 'number-line' ? randomNumberLine(seed * 101 + i)
          : k === 'counters' ? randomCounters(seed * 101 + i)
          : make!(seed * 101 + i);
        const fig = resolveFigure(raw);
        assert.ok(fig, `seed ${seed}: generated ${k} figure passes the gate`);
        if (k === 'chart') {
          charts++;
          if (make === randomOgive || make === randomDensity) fresh++;
        }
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
    assert.ok(fresh >= 3, `and some of them were ogives or density histograms (${fresh})`);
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

describe('no consumer special-cases a chart mode by name, and the on-screen chart is drawn left to right', () => {
  // `DrawingView` imports react-native, so it cannot be loaded here: read the sources, as the other source-pinned tests do.
  const at = (...p: string[]) => readFileSync(join(HERE, '..', '..', ...p), 'utf8');
  const CONSUMERS = [
    ['services', 'exportHtml.ts'], ['services', 'exportText.ts'], ['services', 'classDeck.ts'], ['services', 'visualAlt.ts'],
    ['services', 'worksheetAssignment.ts'], ['services', 'worksheetEdits.ts'], ['services', 'quizEdits.ts'],
    ['components', 'ui', 'DrawingView.tsx'], ['components', 'ui', 'FigureView.tsx'], ['components', 'ui', 'QuestionFigure.tsx'],
    // The other files that import the figure lib.
    ['components', 'ui', 'QuestionVisual.tsx'], ['services', 'quizDocx.ts'], ['services', 'deckVisuals.ts'], ['services', 'formatPrintHtml.ts'],
    ['services', 'mathViewport.ts'], ['services', 'lessonExplanationCards.ts'],
  ];
  /** The code with its comments taken out (a block comment, a line comment that starts a line or follows a space: never the `//` of a URL). */
  const codeOf = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  /**
   * How a source names a new mode in CODE: in any quote form (so `startsWith('ogive')`, `=== "ogive"` and a template literal all
   * count), as a `case`, or as a bare word. Each check stands on its own: the quoted-literal one does not stand in for the others.
   */
  const modeMentions = (src: string): string[] => {
    const code = codeOf(src);
    const found: string[] = [];
    if (/['"`](ogive|density-histogram)['"`]/.test(code)) found.push('a quoted mode name');
    if (/\bcase\s*['"`]?\s*(ogive|density-histogram)\b/.test(code)) found.push('a case on a mode');
    if (/\.mode\s*[=!]==?\s*[^;)\n]*\b(ogive|density-histogram)\b/.test(code)) found.push('a comparison with a mode');
    if (/(^|[^\w$-])(ogive|density-histogram)([^\w$-]|$)/.test(code)) found.push('the bare mode name');
    return found;
  };
  it('the scanner itself catches every form and ignores a comment', () => {
    for (const bad of [
      "if (f.mode === 'ogive') {}", 'if (f.mode === "ogive") {}', 'if (f.mode !== `density-histogram`) {}', "m.startsWith('ogive')",
      "switch (m) { case 'density-histogram': break; }", "switch (m) { case\"ogive\": break; }", 'const m = ogive;',
    ]) assert.ok(modeMentions(bad).length > 0, `not caught: ${bad}`);
    for (const ok of [
      "// the ogive is drawn like every chart\nconst x = 1;", "/* the density-histogram\n   mode */ const x = 1;", "const x = 1; // an ogive here",
      "const url = 'https://example.com/ogive-guide'; const y = isOgive;",
    ]) assert.deepEqual(modeMentions(ok), [], `flagged: ${ok}`);
  });
  it('no consumer file names a new mode', () => {
    for (const p of CONSUMERS) assert.deepEqual(modeMentions(at(...p)), [], `${p.join('/')} names a new mode in code`);
  });
  const src = at('components', 'ui', 'DrawingView.tsx');
  // The opening <Svg …> tag, read to its own closing `>`: braces and strings inside an attribute (an arrow's `=>`) do not end it.
  const svgTag = (() => {
    const start = src.indexOf('<Svg');
    if (start < 0) return '';
    let depth = 0;
    let quote = '';
    for (let i = start; i < src.length; i++) {
      const c = src[i]!;
      if (quote) { if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && src[i - 1] !== '=') return src.slice(start, i + 1);
    }
    return '';
  })();
  it('the Svg of a chart takes direction: ltr, whatever its mode (the whole kind, once)', () => {
    assert.ok(svgTag, 'DrawingView draws an <Svg>');
    assert.match(svgTag, /style=\{[^}]*figure\.kind === 'chart'[^}]*direction: 'ltr'/);
    assert.match(svgTag, /: undefined\}/);
    assert.equal(/direction: 'ltr'/.test(src.replace(svgTag, '')), false, 'direction is set once, on the Svg');
  });
  it('the printed svg of every new fixture, in both languages, is left to right at its root', () => {
    for (const fx of FIXTURES) for (const isAr of [true, false]) {
      assert.match(questionVisualHTML(figureOf(fx.raw), isAr), /^<div class="q-visual">\s*<svg [^>]*direction="ltr"/, `${fx.name} ${isAr ? 'ar' : 'en'}`);
    }
  });
});
