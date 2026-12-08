/**
 * A shape drawing (`kind: 'shape'`, question-figures slice 2) reaches every consumer an angles drawing
 * already reaches: the printed worksheet and quiz, the handout slides and their planner, the text export,
 * the class decks, the send-to-students payload, and the edits that drop it. Nothing here may special-case
 * a figure kind — a consumer that does is a bug, and these tests are the proof it does not.
 *
 * The giveaway rule is the risk: a given length may be printed, an unknown's value never. Each test that
 * reads the printed SVG reads its TEXT nodes (the coordinates hold digits of their own).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

// The slice's fixtures, from the lib's own tests (a relative `.ts` path, so nothing is re-declared).
import { CIRCLE, RECT, RT, TRI, rng, randomShape } from '../../../../lib/figure/src/__tests__/shapeGen.ts';
import { studentVisual } from '../../../api-server/src/modules/assessment/questionVisual.ts';

import { buildQuizHTML, buildQuizSlidesHTML, buildWorksheetHTML, buildWorksheetSlidesHTML, planQuestionSlides, questionVisualHTML } from '../exportHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import { buildDeckFromQuiz, buildDeckFromWorksheet, buildGameDeckFromQuiz } from '../classDeck.ts';
import { visualAltLine } from '../visualAlt.ts';
import { worksheetSendPayload } from '../worksheetAssignment.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyOptionEdit, applyQuestionEdit } from '../quizEdits.ts';
import type { QuizOutput, WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف السابع' };
const STEM_AR = 'في الشكل المجاور، جد قيمة س.';
const STEM_EN = 'In the figure, find the value of x.';
const OPTIONS = ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'];

/** name, raw figure, the GIVEN lengths it prints, the unknown's value (null when it has none) */
const RECT_UNKNOWN_H = { kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'unknown', letter: 'x' } };
const FIXTURES: { name: string; raw: unknown; given: number[]; unknown: number | null }[] = [
  { name: 'rectangle', raw: RECT, given: [8, 5], unknown: null },
  { name: 'rectangle, height unknown', raw: RECT_UNKNOWN_H, given: [8], unknown: 5 },
  { name: 'triangle', raw: TRI, given: [10], unknown: 6 },
  { name: 'right-triangle', raw: RT, given: [6, 8], unknown: 10 },
  { name: 'circle', raw: CIRCLE, given: [7], unknown: null },
];
const figureOf = (raw: unknown): Figure => resolveFigure(raw)!;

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
/** The text nodes of every svg in `html`, bidi marks removed. */
const drawings = (html: string): string[] => [...html.matchAll(/<div class="q-visual">\s*<svg[\s\S]*?<\/svg>/g)].map(m => m[0]);
const svgTexts = (html: string): string[] => drawings(html).flatMap(d => [...d.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]!.replace(BIDI, '')));
const ariaLabels = (html: string): string[] => drawings(html).map(d => (d.match(/<svg[^>]*aria-label="([^"]*)"/) ?? [])[1]!);
const numbersIn = (s: string): string[] => s.match(/[0-9٠-٩]+/g) ?? [];
const toArabicDigits = (n: number) => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d)));
const toLatin = (s: string) => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));

describe('every shape fixture prints on a worksheet and a quiz', () => {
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
            const texts = svgTexts(html);
            assert.ok(texts.length > 0, `${kind}: the drawing prints a length or a letter`);
            const all = texts.join(' ');
            if (isAr) {
              assert.match(all, /سم/, `${kind}: Arabic unit`);
              assert.ok(!/[0-9]/.test(all), `${kind}: no Latin digit in the Arabic svg text: ${all}`);
              assert.ok(!/\bcm\b|\bm\b/.test(all) && !/[xX]/.test(all), `${kind}: no Latin unit or x`);
              // Exactly the given lengths, in Arabic-Indic digits: the unknown's value is not among them.
              assert.deepEqual(numbersIn(all).map(toLatin).sort(), fx.given.map(String).sort(), `${kind}: printed numbers: ${all}`);
              for (const g of fx.given) assert.ok(texts.some(t => t.includes(`${toArabicDigits(g)} سم`)), `${kind}: ${g} as «${toArabicDigits(g)} سم»: ${all}`);
            } else {
              assert.match(all, /\bm\b|\bcm\b/, `${kind}: Latin unit`);
              assert.ok(!/[٠-٩]/.test(all) && !/[؀-ۿ]/.test(all), `${kind}: no Arabic in the English svg text: ${all}`);
              // Exactly the given lengths, in Latin digits.
              assert.deepEqual(numbersIn(all).sort(), fx.given.map(String).sort(), `${kind}: printed numbers: ${all}`);
              for (const g of fx.given) assert.ok(texts.some(t => t.includes(`${g} cm`)), `${kind}: ${g} as «${g} cm»: ${all}`);
            }
            if (fx.unknown !== null) {
              // The unknown prints as a letter and its value appears in no text node and not in the alt text.
              assert.ok(texts.some(t => (isAr ? t === 'س' : t === 'x')), `${kind}: the unknown's letter`);
              assert.ok(!numbersIn(texts.join(' ')).map(toLatin).includes(String(fx.unknown)), `${kind}: the unknown's value is printed: ${all}`);
              assert.ok(!numbersIn(alt).map(toLatin).includes(String(fx.unknown)), 'alt text states the unknown');
            }
          }
        });
      }
    }
  }

  it('an unknown marked «?» prints «؟» in Arabic and ? in English, never its value', () => {
    const fig = figureOf({ kind: 'shape', shape: 'rectangle', unit: 'm', w: { value: 9, show: 'given' }, h: { value: 4, show: 'unknown', letter: '?' } });
    assert.ok(fig);
    const ar = svgTexts(questionVisualHTML(fig, true));
    const en = svgTexts(questionVisualHTML(fig, false));
    assert.ok(ar.includes('؟'), ar.join('|'));
    assert.ok(en.includes('?'), en.join('|'));
    assert.ok(!numbersIn(ar.join(' ')).includes('٤') && !numbersIn(en.join(' ')).includes('4'));
    assert.match(ar.join(' '), /م/, 'metres in Arabic');
  });

  it('a length that is «none» prints nothing at all', () => {
    const fig = figureOf({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'none' } });
    assert.ok(fig);
    for (const isAr of [true, false]) {
      const texts = svgTexts(questionVisualHTML(fig, isAr));
      assert.equal(texts.length, 1, `only the given length is printed: ${texts.join('|')}`);
      assert.deepEqual(numbersIn(texts.join(' ')), [isAr ? '٨' : '8'], 'the given length is printed, in the paper\'s digits');
      assert.ok(!numbersIn(texts.join(' ')).map(toLatin).includes('5'));
    }
  });

  it('a question with no drawing prints exactly as before', () => {
    assert.ok(!buildWorksheetHTML(worksheet(undefined), 'ورقة', meta, true, [], false).includes('q-visual"'));
    assert.ok(!buildQuizHTML(quiz(undefined), 'اختبار', meta, true, [], false).includes('q-visual"'));
  });
});

describe('the text export names a shape in words and never states the unknown', () => {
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
          if (fx.unknown !== null) assert.ok(!numbersIn(lines[altAt]!).map(toLatin).includes(String(fx.unknown)), lines[altAt]);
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
  it('a corrupted shape is dropped by the server gate', () => {
    assert.equal(studentVisual({ visual: { ...(RECT as object), w: { value: 0, show: 'given' } } }), null);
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
      // A deck always holds its key (the correct option, revealed by the presenter): the content line is the same with it present.
      const fromQuiz = slideOf(buildDeckFromQuiz(quiz(fig), 'درس', true));
      assert.equal(fromQuiz.content, line);
      assert.ok(!(fromQuiz.content ?? '').includes('ب) 7'), 'the key is not in the content line');
      const game = buildGameDeckFromQuiz(quiz(fig), 'درس', true, { teamCount: 2 });
      assert.ok(game.slides.some(s => (s.content ?? '').includes(line)), 'the game deck carries it too');
      const gameEn = buildGameDeckFromQuiz(quiz(fig, false), 'Lesson', false, { teamCount: 2 });
      assert.ok(gameEn.slides.some(s => (s.content ?? '').includes(`[Drawing: ${figureAltText(fig, 'en')}]`)));
      const en = slideOf(buildDeckFromQuiz(quiz(fig, false), 'Lesson', false)).content!;
      assert.equal(en, `${STEM_EN}\n[Drawing: ${figureAltText(fig, 'en')}]`);
      if (fx.unknown !== null) assert.ok(!numbersIn(en.split('\n')[1]!).map(toLatin).includes(String(fx.unknown)));
    });
  }
});

describe('a corrupted shape renders nothing and never throws', () => {
  // `QuestionVisual.tsx` imports react-native and cannot load under node, so its `questionVisualOf` is not called here:
  // this exercises `resolveFigure`, the gate that helper wraps (`resolveFigure(body.visual)`), plus the print and text paths.
  const BAD = [
    { ...(RECT as object), w: { value: 0, show: 'given' } },
    { ...(TRI as object), height: { value: 6, show: 'unknown' } }, // unknown without a letter
    { ...(RT as object), c: { value: 11, show: 'given' } }, // a² + b² ≠ c²
    { ...(CIRCLE as object), len: { value: Number.NaN, show: 'given' } },
    { ...(RECT as object), extra: 1 },
  ];
  it('HTML, text and the question-visual gate', () => {
    for (const bad of BAD) {
      assert.equal(resolveFigure(bad), null);
      for (const isAr of [true, false]) {
        assert.equal(questionVisualHTML(bad, isAr), '');
        assert.equal(visualAltLine(bad, isAr), '');
        const ws = worksheet(undefined, isAr);
        (ws.sections[0]!.questions[0] as unknown as { visual: unknown }).visual = bad;
        const qz = quiz(undefined, isAr);
        (qz.questions[0] as unknown as { visual: unknown }).visual = bad;
        let out = '';
        assert.doesNotThrow(() => { out = buildWorksheetHTML(ws, 'ورقة', meta, isAr, [], true) + buildQuizHTML(qz, 'اختبار', meta, isAr, [], true); });
        assert.ok(!out.includes('class="q-visual"') && drawings(out).length === 0);
        assert.doesNotThrow(() => { out = formatWorksheetText(ws, 'ورقة', meta, isAr, true) + formatQuizText(qz, 'اختبار', meta, isAr, true); });
        assert.ok(!out.includes('رسم:') && !out.includes('Drawing:'));
        assert.doesNotThrow(() => buildWorksheetSlidesHTML(ws, 'ورقة', meta, isAr, [], false));
        assert.doesNotThrow(() => buildQuizSlidesHTML(qz, 'اختبار', meta, isAr, [], true));
      }
    }
  });
});

describe('an edit drops a shape drawing, as it drops an angles drawing', () => {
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

  it('a draw-format question is unchanged by a shape neighbour: its format survives a points edit, and a text edit still drops it', () => {
    const BLANK = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
    const FINISHED = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }] };
    const DRAW = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED } as unknown as WorksheetQuestionFormat;
    const mixed = () => ({
      title: 't', instructions: '',
      sections: [{ title: 's', questions: [
        { text: STEM_AR, options: ['4', '7'], points: 1, visual: figureOf(TRI) },
        { text: DRAW.stem, points: 3, fromBank: true, format: DRAW },
      ] }],
      answerKey: [{ num: 1, answer: '7' }, { num: 2, answer: 'OB' }],
    }) as any;
    const kept = applyWorksheetQuestionEdit(mixed(), 0, 1, { points: 4 });
    assert.deepEqual(kept.sections[0].questions[1].format, DRAW);
    assert.deepEqual(kept.sections[0].questions[0].visual, figureOf(TRI), 'the neighbour keeps its shape');
    const edited = applyWorksheetQuestionEdit(mixed(), 0, 1, { text: 'ارسم زاوية أخرى' });
    assert.equal(edited.sections[0].questions[1].format, undefined);
    assert.deepEqual(edited.sections[0].questions[0].visual, figureOf(TRI));
    // A draw question never goes to students, and the shape question beside it still does, with its drawing.
    const payload = worksheetSendPayload(mixed());
    assert.equal(payload.sections[0]!.questions.length, 1);
    assert.deepEqual((payload.sections[0]!.questions[0] as { visual?: unknown }).visual, figureOf(TRI));
  });
});

describe('the slide planner counts a shape drawing exactly like an angles drawing', () => {
  const pick = <T,>(r: ReturnType<typeof rng>, xs: readonly T[]): T => xs[Math.floor(r.rnd() * xs.length)]!;
  const SHAPES = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;

  it('over 20 random papers mixing both kinds: same pages as the angles-only twin, nothing lost, no slide holds more than two drawings', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = rng(seed * 7919);
      const n = r.int(4, 14);
      const kinds = Array.from({ length: n }, () => pick(r, ['angles', 'shape', 'none'] as const));
      const shapes = kinds.map(k => (k === 'shape' ? randomShape(r, pick(r, SHAPES), r.rnd() < 0.5) : null));
      shapes.forEach(s => { if (s) assert.ok(resolveFigure(s), `seed ${seed}: generated figure passes the gate`); });
      const visualOfIdx = (i: number, twin: boolean) => (kinds[i] === 'angles' || (twin && kinds[i] === 'shape') ? ANGLES : kinds[i] === 'shape' ? figureOf(shapes[i]) : undefined);
      const q = (i: number, twin: boolean) => ({ text: `${STEM_AR} ${i + 1}`, options: OPTIONS, points: 2, ...(visualOfIdx(i, twin) ? { visual: visualOfIdx(i, twin) } : {}) });
      const mixed = Array.from({ length: n }, (_, i) => q(i, false));
      const twin = Array.from({ length: n }, (_, i) => q(i, true));
      const pagesMixed = planQuestionSlides(mixed).map(p => p.length);
      assert.deepEqual(pagesMixed, planQuestionSlides(twin).map(p => p.length), `seed ${seed}: a shape plans like an angles drawing`);
      assert.equal(pagesMixed.reduce((a, b) => a + b, 0), n);

      // The real slides: every question once, in order, at most two drawings per slide.
      const ws = worksheet(undefined);
      ws.sections[0]!.questions = mixed as never;
      ws.answerKey = mixed.map((_, i) => ({ num: i + 1, answer: 'ب) 7' }));
      const wsHtml = buildWorksheetSlidesHTML(ws, 'ورقة', meta, true, [], false);
      const wsSlides = wsHtml.split('<div class="slide').slice(1).filter(s => s.includes('class="q-card"'));
      assert.deepEqual([...wsHtml.matchAll(/<span class="q-num">(\d+)\.<\/span>/g)].map(m => Number(m[1])), mixed.map((_, i) => i + 1), `seed ${seed}: worksheet slides keep every question once`);
      for (const s of wsSlides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, `seed ${seed}: worksheet slide holds more than two drawings`);
      assert.equal(count(wsHtml, 'class="q-visual"'), kinds.filter(k => k !== 'none').length, `seed ${seed}: every drawing is printed`);

      const z = quiz(undefined);
      z.questions = mixed.map((m, i) => ({ id: `q${i}`, type: 'multiple_choice', text: m.text, options: OPTIONS, correctAnswer: 'ب) 7', points: 2, explanation: '', ...('visual' in m ? { visual: m.visual } : {}) })) as never;
      const qzHtml = buildQuizSlidesHTML(z, 'اختبار', meta, true, [], true);
      const qzSlides = qzHtml.split('<div class="slide">').slice(1).filter(s => s.includes('class="q-card"'));
      assert.deepEqual([...qzHtml.matchAll(/<span class="q-num">(\d+)<\/span>/g)].map(m => Number(m[1])), mixed.map((_, i) => i + 1), `seed ${seed}: quiz slides keep every question once`);
      for (const s of qzSlides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, `seed ${seed}: quiz slide holds more than two drawings`);
      assert.equal(count(qzHtml, 'class="q-visual"'), kinds.filter(k => k !== 'none').length);
    }
  });

  it('shape figures alone: five questions, each with a drawing, split like five angles drawings', () => {
    const mk = (visual: unknown) => Array.from({ length: 5 }, (_, i) => ({ text: `${STEM_AR} ${i}`, options: OPTIONS, visual }));
    const shape = planQuestionSlides(mk(RT)).map(p => p.length);
    assert.deepEqual(shape, planQuestionSlides(mk(ANGLES)).map(p => p.length));
    assert.ok(shape.length >= 2, `a section of drawings continues on a second slide: ${shape}`);
  });
});
