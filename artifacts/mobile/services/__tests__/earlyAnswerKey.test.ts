/**
 * The teacher's key redraws a hundred chart's blank cells and a fact triangle's hidden corner with their numbers written
 * in (port phase 4, part C). It is the ONLY place that happens: the question's own drawing prints no answer, the student's
 * copy has no key, and every other kind keeps #1629's rule that the key shows no figure.
 *
 * Each test reads the printed SVG's TEXT nodes (the coordinates hold digits of their own).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveFigure, type Figure } from '@workspace/figure';
import { buildQuizHTML, buildWorksheetHTML, buildWorksheetSlidesHTML, planKeySlides } from '../exportHtml.ts';
import { keyFigureHTML, holdsKeyFigure } from '../formatPrintHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import { visualAltLine } from '../visualAlt.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف الأول' };
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const plain = (s: string) => s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
const figureOf = (raw: unknown): Figure => {
  const f = resolveFigure(raw);
  assert.ok(f, JSON.stringify(raw));
  return f;
};

const CHART = figureOf({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46, 57], shaded: [] });
const CHART_NO_BLANK = figureOf({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [], shaded: [43, 44] });
const TRIANGLE = figureOf({ kind: 'fact-triangle', top: 91, left: 13, right: 78, op: 'add', hidden: 'top' });
const LINE = figureOf({ kind: 'number-line', from: 0, to: 100, step: 10, labels: 'none', points: [{ at: 30, show: 'unknown', letter: '?' }, { at: 50, show: 'given' }] });
const FRAME = figureOf({ kind: 'counters', mode: 'ten-frame', filled: 7 });

/** The figure `<svg>` blocks of a page, in order (the print size, not the brand mark's), and the text of one's `<text>` nodes. */
const drawings = (html: string) => (html.match(/<svg [\s\S]*?<\/svg>/g) ?? []).filter(s => s.includes('viewBox="0 0 300 200"'));
const textsOf = (svg: string) => [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => plain(m[1]!));
const qVisuals = (html: string) => (html.match(/class="q-visual"/g) ?? []).length;

const worksheet = (visual: unknown, answer = 'ب) 7'): WorksheetOutput => ({
  title: 'ورقة', instructions: 'أجب.',
  sections: [{ title: 'القسم الأول', questions: [{ text: 'انظر إلى الشكل ثم أجب.', options: ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'], points: 2, ...(visual ? { visual } : {}) }] }],
  answerKey: [{ num: 1, answer }],
}) as unknown as WorksheetOutput;

const quiz = (visual: unknown): QuizOutput => ({
  title: 'اختبار', duration: 10, totalPoints: 2,
  questions: [{ id: 'q1', type: 'multiple_choice', text: 'انظر إلى الشكل ثم أجب.', options: ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'], correctAnswer: 'ب) 7', points: 2, explanation: '', ...(visual ? { visual } : {}) }],
}) as unknown as QuizOutput;

describe('a printed worksheet: the key redraws the chart and the triangle, the paper does not', () => {
  for (const isAr of [true, false]) {
    it(`hundred chart, ${isAr ? 'ar' : 'en'}: the question prints no blank number, the key prints exactly the blanks`, () => {
      const html = buildWorksheetHTML(worksheet(CHART), 'ورقة', meta, isAr, [], true);
      assert.equal(qVisuals(html), 2, 'the question drawing and the key drawing');
      const [question, key] = drawings(html);
      assert.ok(question && key);
      const q = textsOf(question);
      const a = textsOf(key);
      assert.ok(!q.includes('46') && !q.includes('57'), `question: ${q.join(' ')}`);
      assert.deepEqual(a.filter(t => !q.includes(t)).sort(), ['46', '57']);
      assert.equal(a.length, q.length + 2);
    });
    it(`fact triangle, ${isAr ? 'ar' : 'en'}: the question hides 91, the key writes it in`, () => {
      const html = buildWorksheetHTML(worksheet(TRIANGLE), 'ورقة', meta, isAr, [], true);
      assert.equal(qVisuals(html), 2);
      const [question, key] = drawings(html);
      assert.ok(question && key);
      assert.ok(!textsOf(question).includes('91'));
      assert.deepEqual(textsOf(key).sort(), ['+', '13', '78', '91']);
      assert.ok(!plain(question).includes('91'), 'not in the alt text either');
    });
  }
  it('the key drawing sits inside the answer key, after the question, and nowhere on the student copy', () => {
    const teacher = buildWorksheetHTML(worksheet(TRIANGLE), 'ورقة', meta, true, [], true);
    const keyAt = teacher.indexOf('class="answer-key"');
    assert.ok(keyAt > 0);
    assert.equal(teacher.slice(0, keyAt).match(/class="q-visual"/g)?.length, 1);
    assert.equal(teacher.slice(keyAt).match(/class="q-visual"/g)?.length, 1);
    const student = buildWorksheetHTML(worksheet(TRIANGLE), 'ورقة', meta, true, [], false);
    assert.equal(qVisuals(student), 1);
    assert.ok(!plain(student).includes('>91<'), 'the student copy never holds the answer');
  });
  it('a chart with nothing blank asks about what is printed: the key adds no drawing', () => {
    assert.equal(qVisuals(buildWorksheetHTML(worksheet(CHART_NO_BLANK), 'ورقة', meta, true, [], true)), 1);
  });
  it('number line, counters: main\'s rule stands, the key shows no figure', () => {
    for (const fig of [LINE, FRAME]) {
      assert.equal(qVisuals(buildWorksheetHTML(worksheet(fig), 'ورقة', meta, true, [], true)), 1, fig.kind);
    }
  });
  it('a corrupted visual adds nothing to the key and never throws', () => {
    for (const bad of [{ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' }, { kind: 'hundred-chart', startRow: 0, rows: 1, hidden: [1, 1], shaded: [] }, 'x', 7, {}]) {
      const html = buildWorksheetHTML(worksheet(bad), 'ورقة', meta, true, [], true);
      assert.equal(qVisuals(html), 0, JSON.stringify(bad));
    }
  });
  it('the text export is unchanged: it names the drawing once and never draws a key figure', () => {
    const text = formatWorksheetText(worksheet(TRIANGLE), 'ورقة', meta, true, true);
    assert.equal((text.match(/\[رسم:/g) ?? []).length, 1);
  });
});

describe('a printed quiz', () => {
  it('key row: the hundred chart and the triangle come back with their answers, the paper does not', () => {
    for (const [fig, written] of [[CHART, ['46', '57']], [TRIANGLE, ['91']]] as const) {
      const html = buildQuizHTML(quiz(fig), 'اختبار', meta, true, [], true);
      assert.equal(qVisuals(html), 2, fig.kind);
      const [question, key] = drawings(html);
      assert.ok(question && key);
      for (const w of written) {
        assert.ok(!textsOf(question).includes(w), `${fig.kind}: ${w} on the question`);
        assert.ok(textsOf(key).includes(w), `${fig.kind}: ${w} on the key`);
      }
      assert.equal(qVisuals(buildQuizHTML(quiz(fig), 'اختبار', meta, true, [], false)), 1, `${fig.kind}: student copy`);
    }
  });
  it('the other kinds print no key drawing', () => {
    for (const fig of [LINE, FRAME, CHART_NO_BLANK]) assert.equal(qVisuals(buildQuizHTML(quiz(fig), 'اختبار', meta, true, [], true)), 1, fig.kind);
  });
});

describe('the handout slides', () => {
  it('the worksheet key slide carries the answer drawing; with answers off there is no key slide and no answer number', () => {
    const on = buildWorksheetSlidesHTML(worksheet(TRIANGLE), 'ورقة', meta, true, [], true);
    const off = buildWorksheetSlidesHTML(worksheet(TRIANGLE), 'ورقة', meta, true, [], false);
    assert.equal(drawings(on).length, drawings(off).length + 1);
    assert.ok(!plain(off).includes('>91<'));
    assert.ok(drawings(on).some(s => textsOf(s).includes('91')));
  });
  it('the key planner counts a key drawing as tall as a graph: a long run of them spreads over more slides than plain rows', () => {
    const many = (visual: unknown): WorksheetOutput => ({
      title: 'ورقة', instructions: 'أجب.',
      sections: [{ title: 'القسم', questions: Array.from({ length: 8 }, () => ({ text: 'انظر.', options: ['أ) 4', 'ب) 7'], points: 1, ...(visual ? { visual } : {}) })) }],
      answerKey: Array.from({ length: 8 }, (_, i) => ({ num: i + 1, answer: 'ب) 7' })),
    }) as unknown as WorksheetOutput;
    assert.ok(planKeySlides(many(TRIANGLE)).length > planKeySlides(many(undefined)).length);
    assert.equal(planKeySlides(many(CHART_NO_BLANK)).length, planKeySlides(many(undefined)).length);
    assert.equal(planKeySlides(many(LINE)).length, planKeySlides(many(undefined)).length);
    assert.equal(planKeySlides(many(TRIANGLE)).flat().length, 8, 'no key row is lost');
  });
});

describe('keyFigureHTML and holdsKeyFigure agree, and answer only for a gated figure', () => {
  it('true exactly when a drawing is produced', () => {
    const cases: [unknown, boolean][] = [[CHART, true], [TRIANGLE, true], [CHART_NO_BLANK, false], [LINE, false], [FRAME, false], [null, false], ['x', false], [{ kind: 'fact-triangle' }, false]];
    for (const [v, want] of cases) {
      assert.equal(holdsKeyFigure(v), want, JSON.stringify(v));
      assert.equal(keyFigureHTML(v, true) !== '', want, JSON.stringify(v));
    }
  });
});

// react-native-svg cannot load under bare `node --test`, so the screens are checked as source, as figureView.test.ts does.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');

describe('the screens ask for the answer side only where the teacher is looking at the key', () => {
  it('DrawingView threads `side` to both layouts and to the screen-reader label', () => {
    const src = read('../../components/ui/DrawingView.tsx');
    assert.match(src, /layoutHundredChart\(figure, \{ w: W, h: H \}, lang, side\)/);
    assert.match(src, /layoutFactTriangle\(figure, \{ w: W, h: H \}, lang, side\)/);
    assert.match(src, /accessibilityLabel=\{figureAltText\(figure, lang, side\)\}/);
    assert.match(src, /side = 'question'/, 'the default is the question');
  });
  it('FigureView and DrawnFigure default to the question; KeyFigure draws only what hasAnswerView names', () => {
    assert.match(read('../../components/ui/FigureView.tsx'), /side = 'question'/);
    const q = read('../../components/ui/QuestionVisual.tsx');
    assert.match(q, /side = 'question'/);
    assert.match(q, /gated && hasAnswerView\(gated\) \? <FigureView figure=\{gated\} lang=\{lang\} side="answer" \/> : null/);
  });
  it('the quiz asks for the answer side only while «show answers» is on, the worksheet and the saved view in their key rows', () => {
    assert.match(read('../../app/ai-tools/quiz.tsx'), /side=\{showAnswers \? 'answer' : 'question'\}/);
    assert.match(read('../../app/ai-tools/worksheet.tsx'), /<KeyFigure figure=\{result\.sections\[pos\.si\]/);
    assert.match(read('../../app/workspace/view.tsx'), /<KeyFigure figure=\{ws\.sections\.flatMap/);
  });
  it('no student-facing screen asks for it', () => {
    for (const rel of ['../../app/take/[code].tsx', '../../app/evaluations/[id]/index.tsx']) {
      const src = read(rel);
      assert.doesNotMatch(src, /side="answer"|side=\{[^}]*'answer'|KeyFigure/, rel);
    }
  });
});

describe('part D: the plain-text and Word description line already covers both new kinds, and never states the answer', () => {
  it('visualAltLine names the drawing in either language and holds no blank number', () => {
    for (const isAr of [true, false]) {
      const chart = visualAltLine(CHART, isAr);
      const tri = visualAltLine(TRIANGLE, isAr);
      assert.match(chart, isAr ? /^\[رسم: / : /^\[Drawing: /);
      assert.match(tri, isAr ? /^\[رسم: / : /^\[Drawing: /);
      assert.ok(!/\b(46|57)\b/.test(plain(chart)), chart);
      assert.ok(!plain(tri).includes('91'), tri);
      assert.ok(plain(tri).includes('13') && plain(tri).includes('78'), 'the given corners are in the line, the data is in the figure');
    }
  });
  it('the quiz text export carries the line once per question, key or no key', () => {
    for (const answers of [true, false]) {
      const text = formatQuizText(quiz(TRIANGLE), 'اختبار', meta, true, answers);
      assert.equal((text.match(/\[رسم:/g) ?? []).length, 1, `answers ${answers}`);
    }
  });
});
