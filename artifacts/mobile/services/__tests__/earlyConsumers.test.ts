/**
 * A number-line or counters drawing (question-figures slice 3, Grades 1-2) reaches every consumer an angles
 * drawing already reaches: the printed worksheet and quiz, the handout slides and their planner, the text
 * export, the class decks, the send-to-students payload, and the edits that drop it. Nothing here may
 * special-case a figure kind; these tests are the proof that no consumer does.
 *
 * The giveaway rule is the risk: a given number may be printed, an unknown's value never, and a counters
 * drawing prints no text at all (its count is the question's data). Each test that reads the printed SVG reads
 * its TEXT nodes (the coordinates hold digits of their own).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

// The slice's fixtures, from the lib's own tests (a relative `.ts` path, so nothing is re-declared).
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, randomLine } from '../../../../lib/figure/src/__tests__/lineGen.ts';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO, randomCounters } from '../../../../lib/figure/src/__tests__/countersGen.ts';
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

const meta = { subject: 'الرياضيات', grade: 'الصف الأول' };
const STEM_AR = 'انظر إلى الشكل ثم أجب.';
const STEM_EN = 'Look at the figure, then answer.';
const OPTIONS = ['أ) 4', 'ب) 7', 'ج) 12', 'د) 20'];

/**
 * name, raw figure, the numbers its svg TEXT prints (Latin; none for counters), the unknown's value (null when it
 * has none), and a number that must not appear in the alt line (the unknown, or the count the question asks).
 */
const FIXTURES: { name: string; raw: unknown; printed: number[]; unknown: number | null; hidden: number[] }[] = [
  { name: 'line, jumps right to an unknown', raw: LINE_JUMP_ADD, printed: [0, 6, 20], unknown: 11, hidden: [11] },
  { name: 'line, jumps left to an unknown', raw: LINE_JUMP_SUB, printed: [0, 15, 20], unknown: 11, hidden: [11] },
  { name: 'line, one unknown point on tens', raw: LINE_POINT, printed: [200, 300], unknown: 240, hidden: [240] },
  { name: 'line, count the jumps', raw: LINE_COUNT_JUMPS, printed: [0, 4, 9, 20], unknown: null, hidden: [5] },
  { name: 'counters, base-ten', raw: COUNTERS_TENS, printed: [], unknown: null, hidden: [3, 4, 34] },
  { name: 'counters, ten-frame', raw: COUNTERS_FRAME, printed: [], unknown: null, hidden: [6, 4] },
  { name: 'counters, crossed out', raw: COUNTERS_TAKEN, printed: [], unknown: null, hidden: [15, 6, 9] },
  { name: 'counters, two groups', raw: COUNTERS_TWO, printed: [], unknown: null, hidden: [7, 5, 12] },
];
const isCounters = (raw: unknown) => (raw as { kind: string }).kind === 'counters';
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
/** Every svg in `html`, whole. */
const drawings = (html: string): string[] => [...html.matchAll(/<div class="q-visual">\s*<svg[\s\S]*?<\/svg>/g)].map(m => m[0]);
/** The text nodes of every svg in `html`, bidi marks removed. */
const svgTexts = (html: string): string[] => drawings(html).flatMap(d => [...d.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]!.replace(BIDI, '')));
const ariaLabels = (html: string): string[] => drawings(html).map(d => (d.match(/<svg[^>]*aria-label="([^"]*)"/) ?? [])[1]!);
const numbersIn = (s: string): string[] => s.match(/[0-9٠-٩]+/g) ?? [];
const toArabicDigits = (n: number) => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d)));
const toLatin = (s: string) => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660));
const latinNumbersIn = (s: string): string[] => numbersIn(s).map(toLatin);

describe('every number-line and counters fixture prints on a worksheet and a quiz', () => {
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
            const all = texts.join(' ');

            if (isCounters(fx.raw)) {
              // A counters drawing holds no text primitive at all: no digit, no letter, no «؟».
              assert.ok(!/<text|<tspan/.test(drawings(html)[0]!), `${kind}: a counters svg has a text element`);
              assert.equal(texts.length, 0, `${kind}: counters print no text: ${all}`);
              continue;
            }

            assert.ok(texts.length > 0, `${kind}: a number line prints its labels`);
            if (isAr) {
              assert.ok(!/[0-9]/.test(all), `${kind}: no Latin digit in the Arabic svg text: ${all}`);
              assert.ok(!/[xX]/.test(all), `${kind}: no Latin letter`);
              // Exactly the given labels, in Arabic-Indic digits.
              assert.deepEqual(latinNumbersIn(all).sort(), fx.printed.map(String).sort(), `${kind}: printed numbers: ${all}`);
              for (const p of fx.printed) assert.ok(texts.includes(toArabicDigits(p)), `${kind}: ${p} as «${toArabicDigits(p)}»: ${all}`);
              if (fx.unknown !== null) assert.ok(texts.includes('؟'), `${kind}: the unknown prints «؟»: ${all}`);
            } else {
              assert.ok(!/[٠-٩]/.test(all) && !/[؀-ۿ]/.test(all), `${kind}: no Arabic in the English svg text: ${all}`);
              assert.deepEqual(numbersIn(all).sort(), fx.printed.map(String).sort(), `${kind}: printed numbers: ${all}`);
              for (const p of fx.printed) assert.ok(texts.includes(String(p)), `${kind}: ${p}: ${all}`);
              if (fx.unknown !== null) assert.ok(texts.includes('?'), `${kind}: the unknown prints ?: ${all}`);
            }
            if (fx.unknown !== null) {
              assert.ok(!latinNumbersIn(all).includes(String(fx.unknown)), `${kind}: the unknown's value is printed: ${all}`);
            }
          }
          for (const h of fx.hidden) assert.ok(!latinNumbersIn(alt).includes(String(h)), `alt text states ${h}: ${alt}`);
        });
      }
    }
  }

  it('an unknown point prints «؟» in Arabic and ? in English, never its value', () => {
    for (const isAr of [true, false]) {
      const texts = svgTexts(questionVisualHTML(figureOf(LINE_POINT), isAr));
      assert.ok(texts.includes(isAr ? '؟' : '?'), texts.join('|'));
      assert.ok(!latinNumbersIn(texts.join(' ')).includes('240'), 'the unknown tick is never labelled');
    }
  });

  it('random lines and counters of every mode: no hidden value in any text node, no text in counters', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const line = figureOf(randomLine(seed, { unknown: seed % 2 === 0 }));
      const raw = randomLine(seed, { unknown: seed % 2 === 0 });
      const unknown = raw.points?.find(p => p.show === 'unknown')?.at;
      for (const isAr of [true, false]) {
        const html = questionVisualHTML(line, isAr);
        assert.equal(drawings(html).length, 1, `seed ${seed}`);
        const all = svgTexts(html).join(' ');
        assert.ok(isAr ? !/[0-9]/.test(all) : !/[٠-٩؀-ۿ]/.test(all), `seed ${seed} ${isAr ? 'ar' : 'en'}: wrong digit set: ${all}`);
        if (unknown !== undefined) {
          assert.ok(!latinNumbersIn(all).includes(String(unknown)), `seed ${seed}: the unknown ${unknown} is printed: ${all}`);
          assert.ok(!latinNumbersIn(figureAltText(line, isAr ? 'ar' : 'en')).includes(String(unknown)), `seed ${seed}: alt states the unknown`);
        }
        const c = figureOf(randomCounters(seed));
        const chtml = questionVisualHTML(c, isAr);
        assert.equal(drawings(chtml).length, 1, `seed ${seed}`);
        assert.ok(!/<text|<tspan/.test(chtml), `seed ${seed}: counters svg has a text element`);
      }
    }
  });

  it('a question with no drawing prints exactly as before', () => {
    assert.ok(!buildWorksheetHTML(worksheet(undefined), 'ورقة', meta, true, [], false).includes('q-visual"'));
    assert.ok(!buildQuizHTML(quiz(undefined), 'اختبار', meta, true, [], false).includes('q-visual"'));
  });
});

describe('the text export names the drawing in words and never states an unknown or a count', () => {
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
            for (const h of fx.hidden) assert.ok(!latinNumbersIn(lines[altAt]!).includes(String(h)), `${h} stated: ${lines[altAt]}`);
            if (isCounters(fx.raw)) assert.deepEqual(numbersIn(lines[altAt]!), [], `a counters alt line holds no number: ${lines[altAt]}`);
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

// A jump off its tick, a non-integer count, an extra key: each kind, each failing whole.
const BAD: { name: string; raw: unknown }[] = [
  { name: 'a jump off its tick', raw: { ...LINE_JUMP_ADD, step: 2, from: 0, to: 20, jumps: [{ from: 6, to: 7 }] } },
  { name: 'a jump to a half tick', raw: { ...LINE_JUMP_ADD, jumps: [{ from: 6, to: 6.5 }] } },
  { name: 'a point off its tick', raw: { ...LINE_POINT, points: [{ at: 245, show: 'unknown', letter: '?' }] } },
  { name: 'an unknown point with a letter other than ?', raw: { ...LINE_POINT, points: [{ at: 240, show: 'unknown', letter: 'x' }] } },
  { name: 'a line with an extra key', raw: { ...LINE_JUMP_ADD, extra: 1 } },
  { name: 'a line labelling every tick with an unknown', raw: { ...LINE_POINT, labels: 'every' } },
  { name: 'a non-integer tens count', raw: { ...COUNTERS_TENS, tens: 3.5 } },
  { name: 'a ten-frame past its cells', raw: { ...COUNTERS_FRAME, filled: 11 } },
  { name: 'more crossed out than there are', raw: { ...COUNTERS_TAKEN, groups: [{ n: 5, crossed: 6 }] } },
  { name: 'counters with an extra key', raw: { ...COUNTERS_TWO, extra: 1 } },
];

describe('a corrupted figure of either kind renders nothing and never throws', () => {
  // `QuestionVisual.tsx` imports react-native and cannot load under node, so its `questionVisualOf` is not called
  // here: this exercises `resolveFigure`, the gate that helper wraps, plus the print, text and slide paths.
  it('HTML, text, both slide builders, the payload gate', () => {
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
      for (const h of fx.hidden) assert.ok(!latinNumbersIn(en.split('\n')[1]!).includes(String(h)), `${h} stated in the deck`);
    });
  }
});

describe('an edit drops a number-line or counters drawing, as it drops an angles drawing', () => {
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

  for (const neighbour of [LINE_JUMP_ADD, COUNTERS_TENS]) {
    it(`a draw-format question is unchanged by a ${(neighbour as { kind: string }).kind} neighbour`, () => {
      const BLANK = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
      const FINISHED = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }] };
      const DRAW = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED } as unknown as WorksheetQuestionFormat;
      const mixed = () => ({
        title: 't', instructions: '',
        sections: [{ title: 's', questions: [
          { text: STEM_AR, options: ['4', '7'], points: 1, visual: figureOf(neighbour) },
          { text: DRAW.stem, points: 3, fromBank: true, format: DRAW },
        ] }],
        answerKey: [{ num: 1, answer: '7' }, { num: 2, answer: 'OB' }],
      }) as any;
      const kept = applyWorksheetQuestionEdit(mixed(), 0, 1, { points: 4 });
      assert.deepEqual(kept.sections[0].questions[1].format, DRAW);
      assert.deepEqual(kept.sections[0].questions[0].visual, figureOf(neighbour), 'the neighbour keeps its drawing');
      const edited = applyWorksheetQuestionEdit(mixed(), 0, 1, { text: 'ارسم زاوية أخرى' });
      assert.equal(edited.sections[0].questions[1].format, undefined);
      assert.deepEqual(edited.sections[0].questions[0].visual, figureOf(neighbour));
      // A draw question never goes to students, and the question beside it still does, with its drawing.
      const payload = worksheetSendPayload(mixed());
      assert.equal(payload.sections[0]!.questions.length, 1);
      assert.deepEqual((payload.sections[0]!.questions[0] as { visual?: unknown }).visual, figureOf(neighbour));
    });
  }
});

describe('the slide planner counts both kinds as a drawing exactly like an angles drawing', () => {
  const pick = <T,>(r: ReturnType<typeof rng>, xs: readonly T[]): T => xs[Math.floor(r.rnd() * xs.length)]!;
  const SHAPES = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;
  type K = 'angles' | 'shape' | 'number-line' | 'counters' | 'none';
  const KINDS: readonly K[] = ['angles', 'shape', 'number-line', 'counters', 'none'];

  it('over 20 random papers mixing every kind: same pages as the angles-only twin, nothing lost, no slide holds more than two drawings', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = rng(seed * 7919);
      const n = r.int(4, 14);
      const kinds = Array.from({ length: n }, () => pick(r, KINDS));
      const drawn = kinds.map((k, i): Figure | undefined => {
        if (k === 'none') return undefined;
        if (k === 'angles') return ANGLES;
        const raw = k === 'shape' ? randomShape(r, pick(r, SHAPES), r.rnd() < 0.5)
          : k === 'number-line' ? randomLine(seed * 101 + i) : randomCounters(seed * 101 + i);
        const fig = resolveFigure(raw);
        assert.ok(fig, `seed ${seed}: generated ${k} figure passes the gate`);
        return fig!;
      });
      const q = (i: number, twin: boolean) => {
        const visual = twin && drawn[i] ? ANGLES : drawn[i];
        return { text: `${STEM_AR} ${i + 1}`, options: OPTIONS, points: 2, ...(visual ? { visual } : {}) };
      };
      const mixed = Array.from({ length: n }, (_, i) => q(i, false));
      const twin = Array.from({ length: n }, (_, i) => q(i, true));
      const pagesMixed = planQuestionSlides(mixed).map(p => p.length);
      assert.deepEqual(pagesMixed, planQuestionSlides(twin).map(p => p.length), `seed ${seed}: a line or counters drawing plans like an angles drawing`);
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
  });

  for (const [name, raw] of [['number-line', LINE_JUMP_ADD], ['counters', COUNTERS_TENS]] as const) {
    it(`${name} figures alone: five questions, each with a drawing, split like five angles drawings`, () => {
      const mk = (visual: unknown) => Array.from({ length: 5 }, (_, i) => ({ text: `${STEM_AR} ${i}`, options: OPTIONS, visual }));
      const pages = planQuestionSlides(mk(raw)).map(p => p.length);
      assert.deepEqual(pages, planQuestionSlides(mk(ANGLES)).map(p => p.length));
      assert.ok(pages.length >= 2, `a section of drawings continues on a second slide: ${pages}`);
    });
  }
});
