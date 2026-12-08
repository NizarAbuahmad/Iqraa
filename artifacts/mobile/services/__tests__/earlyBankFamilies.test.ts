import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EARLY_TOPICS } from '../../../../lib/math-practice/src/early.ts';
import { resolveFigure, figureSvg, figureAltText } from '@workspace/figure';
import { aiService } from '../ai/generators.ts';
import { questionFigureOf } from '../questionFigure.ts';
import type { AIRequest } from '../ai/AIService.ts';

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The numbers a figure legitimately shows or states: every number in its data except
 * the corner a fact triangle hides. An answer that equals one of these is a coincidence
 * («10 − 5 = 5» beside a frame with 5 dots), not a leak, so the check skips that draw.
 */
function givenNumbers(visual: Record<string, unknown>): Set<number> {
  const out = new Set<number>();
  const walk = (v: unknown, key = '') => {
    if (typeof v === 'number') { if (key !== visual.hidden) out.add(Math.abs(v)); }
    else if (Array.isArray(v)) v.forEach(x => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(visual);
  return out;
}

const text = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);
const FAMILIES: Record<string, { grade: number; kinds: string[] }> = {
  line_add: { grade: 1, kinds: ['number-line'] },
  line_sub: { grade: 1, kinds: ['number-line'] },
  make_ten: { grade: 1, kinds: ['ten-frame'] },
  number_chart: { grade: 1, kinds: ['hundred-chart'] },
  related_g1: { grade: 1, kinds: ['fact-triangle'] },
  related_g3: { grade: 3, kinds: ['fact-triangle'] },
  nearest_ten_g1: { grade: 1, kinds: ['number-line'] },
};

describe('the early families draw, and never print their own answer', () => {
  for (const [id, { grade, kinds }] of Object.entries(FAMILIES)) {
    it(id, () => {
      const topic = EARLY_TOPICS.find(t => t.id === id)!;
      assert.ok(topic, id);
      let seen = 0;
      for (let seed = 1; seed <= 300; seed++) {
        for (const diff of ['easy', 'medium', 'hard'] as const) {
          const d = topic.make({ rng: mulberry(seed * 7919 + 1), diff, grade });
          if (!d.visual) continue;
          seen++;
          const fig = resolveFigure(d.visual, { early: 'question' });
          assert.ok(fig, `${id} seed ${seed}: the gate refused ${JSON.stringify(d.visual)}`);
          assert.ok(kinds.includes(fig!.kind));
          // nearest_ten_g1 reads its answer off the line the child is looking at, by design
          if (id === 'nearest_ten_g1') continue;
          if (givenNumbers(d.visual).has(Number(d.answer))) continue;
          const q = text(figureSvg(fig!, { mode: 'question', lang: 'en' }));
          assert.ok(!q.includes(d.answer), `${id} seed ${seed}: the question view printed the answer ${d.answer}`);
          // the window («from 21 to 30») is the picture's own extent: the blank sits in it, drawn
          assert.ok(!new RegExp(`(^|\\D)${d.answer}(\\D|$)`)
            .test(figureAltText(fig!, 'en', 'question').replace(/from \d+ to \d+/, '')),
            `${id} seed ${seed}: the alt text names the answer ${d.answer}`);
        }
      }
      assert.ok(seen > 20, `${id} drew only ${seen} times in 900 draws`);
    });
  }
});

describe('a text-only variant stays text-only', () => {
  it('number line: "which number did she start from" carries no figure', () => {
    const topic = EARLY_TOPICS.find(t => t.id === 'line_add')!;
    let checked = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const d = topic.make({ rng: mulberry(seed * 7919 + 1), diff: 'medium', grade: 1 });
      if (d.ar.startsWith('قفزت')) { assert.equal(d.visual, undefined); checked++; }
    }
    assert.ok(checked > 10);
  });
});

describe('the offline paper carries the drawing', () => {
  const G1 = { topic: 'الجمع باستعمال خط الاعداد', subject: 'الرياضيات', grade: 'الصف الأول' };
  const G10 = { topic: 'المعادلات الأسية', subject: 'الرياضيات', grade: 'الصف العاشر' };
  const base = { language: 'arabic', totalMarks: 20, duration: 20, difficulty: 'medium', numQuestions: 12, questionTypes: ['multiple_choice', 'short_answer'] };
  it('a Grade 1 number-line quiz has questions with a figure that passes the gate', async () => {
    let drawn = 0;
    for (let i = 0; i < 5; i++) {
      const q = await aiService.generateQuiz({ ...G1, ...base } as AIRequest);
      for (const x of q.questions) if (x.visual) { assert.ok(questionFigureOf(x.visual), 'stored figure fails the gate'); drawn++; }
    }
    assert.ok(drawn > 0, 'no question drew a number line');
  });
  it('a Grade 1 number-line worksheet does too, and its key still comes from `answer`', async () => {
    let drawn = 0;
    for (let i = 0; i < 5; i++) {
      const w = await aiService.generateWorksheet({ ...G1, ...base, questionTypes: ['short_answer'] } as AIRequest);
      for (const sec of w.sections) for (const x of sec.questions) if (x.visual) { assert.ok(questionFigureOf(x.visual)); drawn++; }
      assert.ok(w.answerKey.every(k => typeof k.answer === 'string' && k.answer.length > 0));
    }
    assert.ok(drawn > 0);
  });
  it('a Grade 10 lesson returns none', async () => {
    const q = await aiService.generateQuiz({ ...G10, ...base } as AIRequest);
    assert.ok(q.questions.every(x => !x.visual));
  });
});
