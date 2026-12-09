/**
 * The six chart modes added in question-figures slice 4b (tally, line, double-bar, pie, histogram, box plot) reach every
 * consumer a drawing already reaches, exactly as slice 4's four modes do (`chartConsumers.test.ts`, which this follows):
 * the printed worksheet and quiz, the handout slides and their planner, the text export, the class decks, the
 * send-to-students payload, and the edits that drop it. Nothing here may special-case a figure kind; these tests are the
 * proof that no consumer does (the last block also reads the consumers' sources for a mode name).
 *
 * What a chart PRINTS is the risk. Each test that reads the printed SVG reads its TEXT nodes (the coordinates hold digits of
 * their own) and compares the numbers in them, as a multiset, to EXACTLY what the mode legitimately prints:
 *   tally       no number at all (its strokes are the count)
 *   line        the scale (a number at each gridline, up to one step over the tallest point) and the names; never a value on a point
 *   double-bar  the scale, the names and the legend (the two series names); never a value on a bar
 *   pie         every sector's share but the unknown's (which is «؟»), and the caption «المجموع: N» when a total is given
 *   histogram   the scale and a «a–b» label per class; never a count on a bar
 *   box         the axis, a number at every tick; never a value on one of the five marks
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

// The slice's fixtures, from the lib's own tests (a relative `.ts` path, so nothing is re-declared).
import {
  TALLY_CARS, TALLY_SPARSE, LINE_TEMP, LINE_FLAT_EDGE, DBAR_SPORTS, DBAR_TIGHT, PIE_SPORTS, PIE_DEGREES, PIE_TWO,
  HIST_HEIGHTS, HIST_EDGE, BOX_MARKS, BOX_NARROW,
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
import { worksheetSendPayload } from '../worksheetAssignment.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyOptionEdit, applyQuestionEdit } from '../quizEdits.ts';
import type { QuizOutput, WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف الخامس' };
const STEM_AR = 'اقرأ التمثيل ثم أجب عن السؤال.';
const STEM_EN = 'Read the chart, then answer.';
const OPTIONS = ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'];
const HERE = dirname(fileURLToPath(import.meta.url));

type Raw = Record<string, any>;
const figureOf = (raw: unknown): Figure => resolveFigure(raw)!;

// ---------------------------------------------------------------------------------------------------------------------
// What each mode prints and what its alt text may state, written independently of the layout code.
// ---------------------------------------------------------------------------------------------------------------------

/** The gridline numbers of a bar-like scale: 0 up to one step above the tallest value, at most ten intervals (`scaleFrame`). */
const scaleOf = (top: number, step: number): number[] => {
  const intervals = Math.min(10, Math.ceil(top / step) + 1);
  return Array.from({ length: intervals + 1 }, (_, k) => k * step);
};
/** A histogram's class bounds as the drawing writes them: «lo–hi», or the one number when the class is one wide. */
const classBounds = (raw: Raw): [number, number][] => raw.counts.map((_: number, i: number) => [raw.from + i * raw.width, raw.from + (i + 1) * raw.width - 1]);
const boxAxis = (raw: Raw): number[] => {
  const intervals = Math.max(1, Math.min(12, Math.round((raw.to - raw.from) / raw.tick)));
  return Array.from({ length: intervals + 1 }, (_, k) => raw.from + k * raw.tick);
};

/**
 * The numbers a chart prints besides a scale: nothing for a tally, a line, a double bar and a box plot's axis is all scale; a pie's
 * shares (the unknown's left out) and its total; a histogram's class bounds.
 */
function printedOther(raw: Raw): number[] {
  switch (raw.mode) {
    case 'tally': case 'line': case 'double-bar': case 'box': return [];
    case 'pie': return [...raw.items.filter((_: Raw, i: number) => i !== raw.unknown).map((i: Raw) => i.value), ...(raw.total ? [raw.total] : [])];
    case 'histogram': return classBounds(raw).flatMap(([lo, hi]) => (lo === hi ? [lo] : [lo, hi]));
    default: throw new Error(`no such mode ${raw.mode}`);
  }
}
/** The scale of a mode: gridline numbers (bar-like modes) or every tick of the axis (box); none for a tally and a pie. */
function printedScale(raw: Raw): number[] {
  switch (raw.mode) {
    case 'tally': case 'pie': return [];
    case 'line': return scaleOf(Math.max(...raw.items.map((i: Raw) => i.value)), raw.step);
    case 'double-bar': return scaleOf(Math.max(...raw.items.flatMap((i: Raw) => [i.a, i.b])), raw.step);
    case 'histogram': return scaleOf(Math.max(...raw.counts), raw.step);
    case 'box': return boxAxis(raw);
    default: throw new Error(`no such mode ${raw.mode}`);
  }
}
/**
 * A bar-like scale is THINNED when a small plot cannot keep its numbers apart (the widest double bar graph, with its legend and four
 * names, prints every second one). The thinning is decided by the drawing's own geometry, so it is read from the printed svg and
 * restated here: a gridline sits `H / I` apart (the baseline and the topmost dashed gridline are in the svg), a number is 1.15 times
 * its font size plus 2 tall, and every `every`-th gridline counting down from nothing is labelled, with the top one always
 * (`scaleFrame`). The scale must be EXACTLY what that gives for this fixture, not any thinning: a number printed twice, one off the
 * scale, or a scale thinned when its gridlines are far enough apart all fail. A box plot's axis is never thinned: a number at EVERY tick.
 */
function expectedScale(raw: Raw, svg: string): number[] {
  const scale = printedScale(raw);
  if (raw.mode === 'box' || scale.length === 0) return scale;
  const I = scale.length - 1;
  const grid = [...svg.matchAll(/<line [^>]*y1="([0-9.-]+)"[^>]*stroke-dasharray/g)].map(m => Number(m[1]));
  assert.equal(grid.length, I, `the svg has one dashed gridline per interval (${I})`);
  const baseline = Number(/<line [^>]*y1="([0-9.-]+)"/.exec(svg)![1]);
  const size = Number(/<text [^>]*font-size="([0-9.]+)"[^>]*text-anchor="end"/.exec(svg)?.[1] ?? 14);
  const gap = (baseline - Math.min(...grid)) / I;
  const every = Math.max(1, Math.ceil((1.15 * size + 2) / gap));
  return every === 1 ? scale : scale.filter((_, k) => k === I || (k % every === 0 && I - k >= every && (k > 0 || I >= every)));
}
/** The printed numbers as a sorted list of strings, with the shares / bounds taken out; what is left must be this chart's exact scale. */
function assertNumbersPrinted(raw: Raw, all: string, svg: string, where: string): void {
  const rest = latinNumbersIn(all);
  for (const o of printedOther(raw).map(String)) {
    const at = rest.indexOf(o);
    assert.ok(at >= 0, `${where}: «${o}» is not printed: ${all}`);
    rest.splice(at, 1);
  }
  const key = rest.sort().join(' ');
  const want = expectedScale(raw, svg);
  assert.equal(key, sortedNums(want).join(' '), `${where}: the scale is not exactly this chart's (scale ${printedScale(raw).join(' ')}, expected ${want.join(' ')}): ${all}`);
}
/**
 * The numbers its ALT text may state: a step, the histogram's span and step, the box axis's tick, a pie's printed total (a given,
 * the drawing prints it as a caption); never a datum, a share or the unknown. The single switch for every alt assertion below.
 */
function altNumbers(raw: Raw): number[] {
  switch (raw.mode) {
    case 'tally': return [];
    case 'pie': return raw.total ? [raw.total] : [];
    case 'line': case 'double-bar': return [raw.step];
    case 'histogram': return [raw.from, raw.from + raw.counts.length * raw.width - 1, raw.step];
    case 'box': return [raw.tick];
    default: throw new Error(`no such mode ${raw.mode}`);
  }
}
/** The category names a chart prints (every mode but a histogram and a box plot). */
const namesOf = (raw: Raw): string[] => (raw.items ?? []).map((i: Raw) => i.name);

/** One valid chart of every new mode, with the variants that sit on an edge of the gate. */
const FIXTURES: { name: string; raw: Raw }[] = [
  { name: 'tally, a row of seven, twelve, five and three', raw: TALLY_CARS },
  { name: 'tally, an empty row, five groups and one stroke', raw: TALLY_SPARSE },
  { name: 'line, five points, step 5', raw: LINE_TEMP },
  { name: 'line, a zero, a flat run and nine intervals', raw: LINE_FLAT_EDGE },
  { name: 'double-bar, three categories', raw: DBAR_SPORTS },
  { name: 'double-bar, the widest legal one', raw: DBAR_TIGHT },
  { name: 'pie, percent, one unknown', raw: PIE_SPORTS },
  { name: 'pie, degrees, an unknown and a printed total', raw: PIE_DEGREES },
  { name: 'pie, two sectors, no unknown', raw: PIE_TWO },
  { name: 'histogram, five classes of ten', raw: HIST_HEIGHTS },
  { name: 'histogram, eight classes ending at 995', raw: HIST_EDGE },
  { name: 'box, every mark on a tick of five', raw: BOX_MARKS },
  { name: 'box, a narrow box on an axis of twelve ticks', raw: BOX_NARROW },
];
const NEW_MODES = ['tally', 'line', 'double-bar', 'pie', 'histogram', 'box'] as const;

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
const BIDI = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** Every svg in `html`, whole. */
const drawings = (html: string): string[] => [...html.matchAll(/<div class="q-visual">\s*<svg[\s\S]*?<\/svg>/g)].map(m => m[0]);
/** The text nodes of every svg in `html`, exactly as written (bidi controls kept). */
const rawTexts = (html: string): string[] => drawings(html).flatMap(d => [...d.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]!));
/** The same, bidi marks removed. */
const svgTexts = (html: string): string[] => rawTexts(html).map(t => t.replace(BIDI, ''));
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
  const texts = svgTexts(html);
  const raws = rawTexts(html);
  const all = texts.join(' ');
  const digitsOf = (n: number) => (isAr ? toArabicDigits(n) : String(n));
  // The root is drawn left to right, so `text-anchor` and the scale read the same inside an Arabic page.
  assert.match(drawings(html)[0]!, /^<div class="q-visual">\s*<svg [^>]*direction="ltr"/, `${where}: the svg root carries direction="ltr"`);
  if (isAr) assert.ok(!/[0-9]/.test(all), `${where}: no Latin digit in the Arabic svg text: ${all}`);
  else assert.ok(!/[٠-٩]/.test(all), `${where}: no Arabic-Indic digit in the English svg text: ${all}`);
  // EXACTLY the scale / axis / class labels / shares: any other number (a value on a point or bar, a mark, an unknown's value) fails.
  assertNumbersPrinted(raw, all, drawings(html)[0]!, where);
  for (const nm of namesOf(raw)) assert.ok(texts.some(t => t.includes(nm)), `${where}: the name «${nm}» appears: ${all}`);

  switch (raw.mode) {
    case 'tally': {
      // A name per row and not one digit: the strokes are the count.
      assert.deepEqual(numbersIn(all), [], `${where}: a tally prints no number`);
      assert.deepEqual([...texts].sort(), namesOf(raw).sort(), `${where}: only the names`);
      break;
    }
    case 'line': case 'double-bar': {
      // Nothing is printed on a line graph but the scale and the names (a double bar graph adds its legend, below).
      if (raw.mode === 'line') assert.deepEqual(texts.filter(t => !/^[0-9٠-٩]+$/.test(t) && !namesOf(raw).includes(t)), [], `${where}: a line graph prints nothing but the scale and the names`);
      // The scale: each gridline's number is its own node, and the topmost is above every plotted value.
      const scale = printedScale(raw);
      assert.ok(texts.includes(digitsOf(0)) && texts.includes(digitsOf(scale[scale.length - 1]!)), `${where}: the baseline and the top gridline are labelled: ${all}`);
      const values = raw.mode === 'line' ? raw.items.map((i: Raw) => i.value) : raw.items.flatMap((i: Raw) => [i.a, i.b]);
      const topLabel = Math.max(...latinNumbersIn(all).map(Number));
      for (const v of values) assert.ok(topLabel > v, `${where}: the top label ${topLabel} is above the value ${v}`);
      if (raw.mode === 'double-bar') {
        // The legend: both series names, each in a node of its own, and nothing else that is not a scale number or a category.
        for (const s of raw.series) assert.ok(texts.includes(s), `${where}: the legend «${s}»: ${all}`);
        const rest = texts.filter(t => !/^[0-9٠-٩]+$/.test(t) && !namesOf(raw).includes(t) && !raw.series.includes(t));
        assert.deepEqual(rest, [], `${where}: nothing but the scale, the names and the legend`);
      }
      break;
    }
    case 'pie': {
      const shown = raw.items.filter((_: Raw, i: number) => i !== raw.unknown).map((i: Raw) => i.value);
      const unit = raw.unit === 'degree' ? '°' : (isAr ? '٪' : '%');
      // Every share but the unknown's, each in one node with its unit sign.
      const shareNodes = texts.filter(t => /^[0-9٠-٩]+[°٪%]$/.test(t));
      assert.deepEqual([...shareNodes].sort(), shown.map((v: number) => `${digitsOf(v)}${unit}`).sort(), `${where}: the printed shares: ${all}`);
      // The unknown is «؟» exactly once, and its value is printed nowhere (the multiset above has no spare number for it).
      const marks = texts.filter(t => t === (isAr ? '؟' : '?'));
      assert.equal(marks.length, raw.unknown === undefined ? 0 : 1, `${where}: one unknown mark: ${all}`);
      // The caption is a given: «المجموع: N» / «Total: N» once when the figure has a total, never otherwise.
      const captions = texts.filter(t => /المجموع|Total/.test(t));
      assert.deepEqual(captions, raw.total ? [`${isAr ? 'المجموع' : 'Total'}: ${digitsOf(raw.total)}`] : [], `${where}: the total caption`);
      break;
    }
    case 'histogram': {
      // A «a–b» label under each class, one node each, written in order with the bounds left to right in both languages.
      const labels = classBounds(raw).map(([lo, hi]) => (lo === hi ? digitsOf(lo) : `${digitsOf(lo)}–${digitsOf(hi)}`));
      for (const l of labels) assert.equal(texts.filter(t => t === l).length, 1, `${where}: the class label ${l} is one node: ${all}`);
      // And nothing but the scale and the class labels: no title, no caption, no count.
      assert.deepEqual(texts.filter(t => !/^[0-9٠-٩]+$/.test(t) && !labels.includes(t)), [], `${where}: a histogram prints nothing but the scale and the class labels`);
      if (raw.width > 1) {
        // In Arabic the label is ONE text node inside a left-to-right override (U+202D … U+202C): isolating the digits would
        // lay «٣٠–٣٩» out as «٣٩–٣٠». An override is safe only because the run holds digits and the dash and no letter.
        for (const [lo, hi] of classBounds(raw)) {
          const w = isAr ? `\u202D${toArabicDigits(lo)}–${toArabicDigits(hi)}\u202C` : `${lo}–${hi}`;
          assert.equal(raws.filter(t => t === w).length, 1, `${where}: the class «${lo}–${hi}» is written as one node: ${JSON.stringify(raws)}`);
        }
        for (const t of raws.filter(t => t.includes('–'))) {
          assert.ok(!/[ء-ي]/.test(t), `${where}: no Arabic letter inside the override: ${t}`);
          assert.equal(/\u202D/.test(t), isAr, `${where}: the override is for Arabic only`);
        }
      }
      break;
    }
    case 'box': {
      // A number at every tick of the axis, each its own node, and not one of the five marks printed besides.
      const axis = boxAxis(raw);
      assert.equal(texts.filter(t => /[0-9٠-٩]/.test(t)).length, axis.length, `${where}: one number node per tick: ${all}`);
      for (const n of axis) assert.ok(texts.includes(digitsOf(n)), `${where}: axis label ${n}: ${all}`);
      assert.deepEqual(texts.filter(t => !/^[0-9٠-٩]+$/.test(t)), [], `${where}: nothing but the axis numbers`);
      break;
    }
  }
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
          // The alt text states what the figure prints as a given (a step, a span, a tick), and nothing else numeric.
          assert.deepEqual(latinNumbersIn(alt).sort(), sortedNums(altNumbers(fx.raw)), `alt numbers: ${alt}`);
          assertDigitScript(alt, isAr, `${label} alt`);
        });
      }
    }
  }

  const RANDOM = [['tally', randomTally], ['line', randomLineChart], ['double-bar', randomDbar], ['pie', randomPie], ['histogram', randomHist], ['box', randomBox]] as const;
  it('random charts of every new mode: the svg prints exactly the mode\'s numbers, in the paper\'s digits', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const [mode, make] of RANDOM) {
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

describe('a histogram\'s class labels agree with the question\'s options written as plain «a–b»', () => {
  // The offline histogram question («ما الفئة التي يمثلها أطول عمود؟») writes its options as `${a}–${a + w - 1}` in Latin digits.
  // The drawing writes the same class as one text node, in the paper's digits. They must be the same class once digits are converted.
  const labelOf = (lo: number, hi: number) => `${lo}–${hi}`;
  for (const fx of FIXTURES.filter(f => f.raw.mode === 'histogram')) {
    for (const isAr of [true, false]) {
      it(`${fx.name} ${isAr ? 'ar' : 'en'}`, () => {
        const fig = figureOf(fx.raw);
        const options = classBounds(fx.raw).map(([lo, hi]) => labelOf(lo, hi));
        const html = questionVisualHTML(fig, isAr);
        const texts = svgTexts(html);
        for (const o of options) {
          assert.ok(texts.includes(isAr ? toArabicDigits(o) : o), `the option «${o}» is a label of the drawing: ${texts.join(' | ')}`);
          // The label's own digits, converted back, are the option and nothing else.
          const own = texts.find(t => toLatin(t) === o)!;
          assert.equal(toLatin(own), o);
        }
        // And the drawing has no class label that is not an option.
        const classLabels = texts.filter(t => t.includes('–')).map(toLatin).sort();
        assert.deepEqual(classLabels, [...options].sort());
        // On the printed paper the options are the same strings (the paper keeps an option's own digits), each in a left-to-right
        // isolate (an en-dash range reorders in a right-to-left page), and the text export too.
        const q = { text: isAr ? 'ما الفئة التي يمثلها أطول عمود؟' : 'Which class has the tallest bar?', options, points: 1, visual: fig };
        const ws = { title: 'w', instructions: '', sections: [{ title: 's', questions: [q] }], answerKey: [{ num: 1, answer: options[0] }] } as unknown as WorksheetOutput;
        const page = buildWorksheetHTML(ws, 'w', meta, isAr, [], true);
        for (const o of options) assert.ok(page.includes(`<span><bdi dir="ltr">${o}</bdi></span>`), `the printed option «${o}»`);
        const text = formatWorksheetText(ws, 'w', meta, isAr, true);
        for (const o of options) assert.ok(text.includes(o), `the exported option «${o}»`);
        // The override and the isolates never reach the exported text: the drawing is one alt line there.
        assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(text), 'no bidi control in the text export');
      });
    }
  }
});

describe('the text export names a chart in words and never states a value, a share, a count or a mark', () => {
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
            // Only a step, a span, a tick, a pie's printed total or nothing: never an item value, a share, a count, a mark.
            assert.deepEqual(latinNumbersIn(lines[altAt]!).sort(), sortedNums(altNumbers(fx.raw)), `the alt line states a datum: ${lines[altAt]}`);
            // Nothing else in the export prints the chart: the figure adds exactly its one line to the paper
            // (so a pie's shares, and every other number the drawing carries, are not in the export).
            const bare = (out === ws ? formatWorksheetText(worksheet(undefined, isAr), 'ورقة', meta, isAr, answers) : formatQuizText(quiz(undefined, isAr), 'اختبار', meta, isAr, answers)).split('\n');
            assert.deepEqual(lines.filter((_, i) => i !== altAt), bare, 'the chart adds only its alt line');
            assert.ok(!/[\u2066-\u2069\u202A-\u202E]/.test(out), 'no bidi control reaches the text export');
            if (fx.raw.mode === 'pie') {
              assert.ok(!/[%٪°]/.test(lines[altAt]!), 'no share sign in the alt line');
              assert.equal(/المجموع|Total/.test(lines[altAt]!), Boolean(fx.raw.total), 'the alt line names the total exactly when the figure prints one');
            }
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
  }
});

// Each mode, each failing whole.
const BAD: { name: string; raw: unknown }[] = [
  { name: 'tally: a row of 26', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 26 }, { name: 'زرقاء', n: 3 }] } },
  { name: 'tally: a digit in a name', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 7 }, { name: 'زرقاء2', n: 3 }] } },
  { name: 'tally: a duplicate name', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 7 }, { name: 'حمراء', n: 3 }] } },
  { name: 'tally: a name over 8 letters', raw: { ...TALLY_CARS, items: [{ name: 'سيارات حمراء', n: 7 }, { name: 'زرقاء', n: 3 }] } },
  { name: 'tally: one row', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 7 }] } },
  { name: 'tally: nothing tallied', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 0 }, { name: 'زرقاء', n: 0 }] } },
  { name: 'tally: a fractional count', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: 7.5 }, { name: 'زرقاء', n: 3 }] } },
  { name: 'line: all equal', raw: { ...LINE_TEMP, items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 10 }, { name: 'ج', value: 10 }] } },
  { name: 'line: a value off its step', raw: { ...LINE_TEMP, items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 12 }, { name: 'ج', value: 5 }] } },
  { name: 'line: two points', raw: { ...LINE_TEMP, items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 15 }] } },
  { name: 'line: a digit in a name', raw: { ...LINE_TEMP, items: [{ name: 'يوم1', value: 10 }, { name: 'ب', value: 15 }, { name: 'ج', value: 5 }] } },
  { name: 'line: an extra key', raw: { ...LINE_TEMP, extra: 1 } },
  { name: 'double-bar: both series named alike', raw: { ...DBAR_SPORTS, series: ['أولاد', 'أولاد'] } },
  { name: 'double-bar: a tie in every category', raw: { ...DBAR_SPORTS, items: [{ name: 'كرة', a: 20, b: 20 }, { name: 'سباحة', a: 15, b: 15 }] } },
  { name: 'double-bar: a digit in a series name', raw: { ...DBAR_SPORTS, series: ['أولاد1', 'بنات'] } },
  { name: 'double-bar: all zero', raw: { ...DBAR_SPORTS, items: [{ name: 'كرة', a: 0, b: 0 }, { name: 'سباحة', a: 0, b: 0 }] } },
  { name: 'double-bar: a series of one', raw: { ...DBAR_SPORTS, series: ['أولاد'] } },
  { name: 'pie: shares that do not sum to 100', raw: { ...PIE_SPORTS, items: [{ name: 'كرة', value: 40 }, { name: 'سباحة', value: 25 }, { name: 'جري', value: 20 }, { name: 'تنس', value: 10 }] } },
  { name: 'pie: an unknown out of range', raw: { ...PIE_SPORTS, unknown: 9 } },
  { name: 'pie: degrees off a multiple of five', raw: { ...PIE_DEGREES, items: [{ name: 'A', value: 121 }, { name: 'B', value: 239 }], unknown: 0, total: undefined } },
  { name: 'pie: an unknown unit', raw: { ...PIE_SPORTS, unit: 'radian' } },
  { name: 'pie: a total of zero', raw: { ...PIE_DEGREES, total: 0 } },
  { name: 'pie: a digit in a name', raw: { ...PIE_SPORTS, items: [{ name: 'كرة', value: 40 }, { name: 'سباحة2', value: 25 }, { name: 'جري', value: 20 }, { name: 'تنس', value: 15 }] } },
  { name: 'pie: a negative sector', raw: { ...PIE_TWO, items: [{ name: 'نعم', value: 105 }, { name: 'لا', value: -5 }] } },
  { name: 'histogram: a count off its step', raw: { ...HIST_HEIGHTS, counts: [5, 15, 31, 20, 10] } },
  { name: 'histogram: classes past 1000', raw: { ...HIST_HEIGHTS, from: 900, width: 100 } },
  { name: 'histogram: nine classes', raw: { ...HIST_HEIGHTS, step: 1, counts: [1, 2, 3, 4, 5, 6, 7, 8, 9] } },
  { name: 'histogram: all zero', raw: { ...HIST_HEIGHTS, counts: [0, 0, 0, 0, 0] } },
  { name: 'histogram: a width of zero', raw: { ...HIST_HEIGHTS, width: 0 } },
  { name: 'box: a mark off its tick', raw: { ...BOX_MARKS, q1: 17 } },
  { name: 'box: marks out of order', raw: { ...BOX_MARKS, q1: 30, median: 25 } },
  { name: 'box: a mark outside the axis', raw: { ...BOX_MARKS, max: 55 } },
  { name: 'box: an axis of thirteen intervals', raw: { ...BOX_MARKS, from: 0, to: 65 } },
  { name: 'box: minimum equals maximum', raw: { ...BOX_MARKS, min: 25, q1: 25, median: 25, q3: 25, max: 25 } },
  { name: 'box: a tick of 3', raw: { ...BOX_MARKS, tick: 3 } },
  { name: 'scatter: not a mode of this slice', raw: { kind: 'chart', mode: 'scatter', items: [] } },
];
/** The valid fixtures, hostilely re-built: an own `__proto__` (what `JSON.parse` makes of it), an extra key, and a `-0` in every mode that has a number to put it in. */
const HOSTILE: { name: string; raw: unknown }[] = FIXTURES.flatMap(fx => [
  { name: `${fx.raw.mode}: an own __proto__`, raw: JSON.parse(JSON.stringify(fx.raw).replace(/^\{/, '{"__proto__":{"x":1},')) },
  { name: `${fx.raw.mode}: an extra key`, raw: { ...fx.raw, extra: 1 } },
]);
HOSTILE.push({ name: 'line: a -0 value', raw: { ...LINE_TEMP, items: [{ name: 'أ', value: -0 }, { name: 'ب', value: 15 }, { name: 'ج', value: 5 }] } });
HOSTILE.push({ name: 'double-bar: a -0 value', raw: { ...DBAR_SPORTS, items: [{ name: 'كرة', a: -0, b: 20 }, ...DBAR_SPORTS.items.slice(1)] } });
HOSTILE.push({ name: 'pie: a -0 sector', raw: { ...PIE_TWO, items: [{ name: 'نعم', value: 100 }, { name: 'لا', value: -0 }] } });
HOSTILE.push({ name: 'histogram: a -0 count', raw: { ...HIST_HEIGHTS, counts: [-0, 15, 30, 20, 10] } });
HOSTILE.push({ name: 'histogram: a -0 start', raw: { ...HIST_HEIGHTS, from: -0 } });
HOSTILE.push({ name: 'box: a -0 axis start', raw: { ...BOX_MARKS, from: -0 } });
HOSTILE.push({ name: 'tally: a -0 count', raw: { ...TALLY_CARS, items: [{ name: 'حمراء', n: -0 }, { name: 'زرقاء', n: 3 }] } });

describe('a corrupted chart of every new mode renders nothing and never throws', () => {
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
    const PIE = figureOf(PIE_SPORTS);
    const mixed = () => ({
      title: 't', instructions: '',
      sections: [{ title: 's', questions: [
        { text: STEM_AR, options: ['4', '7'], points: 1, visual: PIE },
        { text: DRAW.stem, points: 3, fromBank: true, format: DRAW },
      ] }],
      answerKey: [{ num: 1, answer: '7' }, { num: 2, answer: 'OB' }],
    }) as any;
    const kept = applyWorksheetQuestionEdit(mixed(), 0, 1, { points: 4 });
    assert.deepEqual(kept.sections[0].questions[1].format, DRAW);
    assert.deepEqual(kept.sections[0].questions[0].visual, PIE, 'the neighbour keeps its chart');
    const edited = applyWorksheetQuestionEdit(mixed(), 0, 1, { text: 'ارسم زاوية أخرى' });
    assert.equal(edited.sections[0].questions[1].format, undefined);
    assert.deepEqual(edited.sections[0].questions[0].visual, PIE);
    // A draw question never goes to students, and the chart question beside it still does, with its drawing.
    const payload = worksheetSendPayload(mixed());
    assert.equal(payload.sections[0]!.questions.length, 1);
    assert.deepEqual((payload.sections[0]!.questions[0] as { visual?: unknown }).visual, PIE);
  });
});

describe('the slide planner counts a new chart exactly like an angles drawing', () => {
  const pick = <T,>(r: ReturnType<typeof rng>, xs: readonly T[]): T => xs[Math.floor(r.rnd() * xs.length)]!;
  const SHAPES = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;
  const CHARTS = [randomTally, randomLineChart, randomDbar, randomPie, randomHist, randomBox, randomBar, randomPicto, randomDot, randomStem] as const;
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
          : k === 'number-line' ? randomNumberLine(seed * 101 + i)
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

describe('no consumer special-cases a chart mode by name, and the on-screen chart is drawn left to right', () => {
  // `DrawingView` imports react-native, so it cannot be loaded here: read the sources, as the other source-pinned tests do.
  const at = (...p: string[]) => readFileSync(join(HERE, '..', '..', ...p), 'utf8');
  const CONSUMERS = [
    ['services', 'exportHtml.ts'], ['services', 'exportText.ts'], ['services', 'classDeck.ts'], ['services', 'visualAlt.ts'],
    ['services', 'worksheetAssignment.ts'], ['services', 'worksheetEdits.ts'], ['services', 'quizEdits.ts'],
    ['components', 'ui', 'DrawingView.tsx'], ['components', 'ui', 'FigureView.tsx'], ['components', 'ui', 'QuestionFigure.tsx'],
  ];
  it('no consumer file names a new mode', () => {
    for (const p of CONSUMERS) {
      const src = at(...p);
      for (const mode of ['tally', 'double-bar', 'histogram', 'stem-leaf', 'picto']) {
        assert.ok(!new RegExp(`['"]${mode}['"]`).test(src), `${p.join('/')} names the mode «${mode}»`);
      }
      assert.ok(!/mode\s*[=!]==?\s*['"](pie|line|box|bar|dot)['"]/.test(src), `${p.join('/')} branches on a chart mode`);
      assert.ok(!/\bcase\s+['"](pie|line|box|bar|dot|tally|double-bar|histogram|stem-leaf|picto)['"]\s*:/.test(src), `${p.join('/')} switches on a chart mode`);
    }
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
