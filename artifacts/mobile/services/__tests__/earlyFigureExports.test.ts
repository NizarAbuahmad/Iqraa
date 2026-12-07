import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuizHTML, buildWorksheetHTML } from '../exportHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import { buildDeckSlidesHTML } from '../deckSlidesHtml.ts';
import { drawPptxEarlyFigure, parsePath } from '../pptxEarlyFigure.ts';
import { figureViewFor, isRenderableVisual, visualToSvg, KNOWN_VISUAL_KINDS } from '../deckVisuals.ts';
import { resolveFigure } from '@workspace/figure';
import { polishDeck } from '../promptSlidesPolish.ts';
import type { ClassroomActivity } from '../ai/AIService.ts';

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
const text = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);
const sheet = () => ({
  title: 't', instructions: '',
  sections: [{ title: 's', type: 'short_answer', questions: [{ text: 'ابدأ من 5 واقفز 3 قفزات', points: 1, visual: LINE }] }],
  answerKey: [{ num: 1, answer: '8' }],
}) as never;
const quiz = () => ({
  title: 'q', duration: 5, totalPoints: 1,
  questions: [{ id: 'a', type: 'short_answer', text: 'ابدأ من 5 واقفز 3 قفزات', correctAnswer: '8', points: 1, explanation: '', visual: LINE }],
}) as never;
const meta = { subject: 'الرياضيات', grade: 'الصف الأول' };
const svgsOf = (html: string) => html.match(/<svg[\s\S]*?<\/svg>/g) ?? [];

describe('printed worksheet', () => {
  it('the student copy draws the question view, the key draws the answer view', () => {
    const student = buildWorksheetHTML(sheet(), 't', meta, true, [], false);
    const teacher = buildWorksheetHTML(sheet(), 't', meta, true, [], true);
    const studentSvgs = svgsOf(student).filter(s => s.includes('role="img"') && s.includes('direction="ltr"'));
    assert.equal(studentSvgs.length, 1);
    assert.ok(!text(studentSvgs[0]!).includes('٨'));
    const svgs = svgsOf(teacher).filter(s => s.includes('unicode-bidi'));
    assert.equal(svgs.length, 2, 'one in the question, one in the key');
    assert.ok(!text(svgs[0]!).includes('٨'));
    assert.ok(text(svgs[1]!).includes('٨'));
  });
  it('a figure that no longer passes the gate prints nothing and leaves the question', () => {
    const bad = sheet();
    (bad as { sections: { questions: { visual: unknown }[] }[] }).sections[0]!.questions[0]!.visual = { ...LINE, to: 400 };
    const html = buildWorksheetHTML(bad, 't', meta, true, [], true);
    assert.ok(!html.includes('unicode-bidi') && html.includes('ابدأ من 5'));
  });
});

describe('printed quiz', () => {
  it('draws the question view in the paper and the answer view in the key', () => {
    const drawn = (html: string) => svgsOf(html).filter(s => s.includes('unicode-bidi'));
    const teacher = drawn(buildQuizHTML(quiz(), 'q', meta, true, [], true));
    assert.equal(teacher.length, 2);
    assert.ok(!text(teacher[0]!).includes('٨') && text(teacher[1]!).includes('٨'));
    assert.equal(drawn(buildQuizHTML(quiz(), 'q', meta, true, [], false)).length, 1);
  });
});

describe('text and Word export', () => {
  it('describe the figure; the question line never names the answer, the key line does', () => {
    const ws = formatWorksheetText(sheet(), 't', meta, true, true);
    const lines = ws.split('\n').filter(l => l.includes('الشكل'));
    assert.equal(lines.length, 2);
    assert.ok(!/[8٨]/.test(lines[0]!), lines[0]);
    assert.ok(/[8٨]/.test(lines[1]!), lines[1]);
    const q = formatQuizText(quiz(), 'q', meta, true, true).split('\n').filter(l => l.includes('الشكل'));
    assert.equal(q.length, 2);
    assert.ok(!/[8٨]/.test(q[0]!) && /[8٨]/.test(q[1]!));
  });
});

describe('slide visual block', () => {
  it('figure is a known, renderable kind and draws per view', () => {
    assert.ok((KNOWN_VISUAL_KINDS as readonly string[]).includes('figure'));
    const block = { kind: 'figure' as const, figure: resolveFigure(LINE, { early: 'question' })! };
    assert.ok(isRenderableVisual(block));
    assert.ok(!text(visualToSvg(block, 640, 320, { mode: 'question', lang: 'ar' })).includes('٨'));
    assert.ok(text(visualToSvg(block, 640, 320, { mode: 'answer', lang: 'ar' })).includes('٨'));
  });
  it('an unknown kind is still skipped, not thrown on', () => {
    assert.equal(isRenderableVisual({ kind: 'hologram' } as never), false);
  });
  it('a slide that asks draws the question view until its answer is shown', () => {
    assert.equal(figureViewFor({ type: 'challenge' }, false), 'question');
    assert.equal(figureViewFor({ type: 'question' }, false), 'question');
    assert.equal(figureViewFor({ type: 'challenge' }, true), 'answer');
    assert.equal(figureViewFor({ type: 'content' }, false), 'answer');
  });
});

describe('slides HTML', () => {
  const block = { kind: 'figure', figure: resolveFigure(LINE, { early: 'question' })! };
  const deck = (type: string) => ({
    title: 'd', slides: [{ type: 'title', title: 'd', content: '' }, { type, title: 's', content: 'ابدأ من 5 واقفز 3 قفزات', answer: '8', visual: block }],
  }) as never;
  it('a challenge draws the question view on the question and the answer view inside the answer', () => {
    const drawn = svgsOf(buildDeckSlidesHTML(deck('challenge'), true)).filter(s => s.includes('unicode-bidi'));
    assert.equal(drawn.length, 2);
    assert.ok(!text(drawn[0]!).includes('٨'));
    assert.ok(text(drawn[1]!).includes('٨'));
  });
});

describe('PowerPoint painter', () => {
  type Call = { kind: 'shape' | 'text'; type?: string; text?: string; o: Record<string, unknown> };
  const draw = (raw: unknown, mode: 'question' | 'answer') => {
    const calls: Call[] = [];
    const slide = {
      addShape: (type: string, o: Record<string, unknown>) => { calls.push({ kind: 'shape', type, o }); },
      addText: (t: string, o: Record<string, unknown>) => { calls.push({ kind: 'text', text: t, o }); },
    };
    drawPptxEarlyFigure(slide, resolveFigure(raw, { early: 'question' })! as never, { x: 1, y: 1, w: 5, h: 2.5, mode, lang: 'ar', font: 'Arial' });
    return calls;
  };
  const labels = (c: Call[]) => c.filter(x => x.kind === 'text').map(x => x.text);
  it('draws native shapes and a text box per label', () => {
    const c = draw(LINE, 'answer');
    assert.ok(c.some(x => x.type === 'line') && c.some(x => x.type === 'custGeom') && c.some(x => x.kind === 'text'));
  });
  it('the question view leaves the landing blank; the answer view prints it', () => {
    assert.ok(!labels(draw(LINE, 'question')).includes('٨'));
    assert.ok(labels(draw(LINE, 'answer')).includes('٨'));
  });
  it('the fact triangle hides its corner in the question view', () => {
    const tri = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' };
    assert.ok(!labels(draw(tri, 'question')).includes('٩'));
    assert.ok(labels(draw(tri, 'answer')).includes('٩'));
  });
  it('every shape stays inside the box it was given', () => {
    for (const raw of [LINE, { kind: 'ten-frame', frames: [{ filled: 6, added: 4 }] }, { kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [27] }]) {
      for (const c of draw(raw, 'answer')) {
        const { x, y, w, h } = c.o as { x: number; y: number; w: number; h: number };
        assert.ok(x >= 1 - 0.8 && y >= 1 - 0.8 && x + w <= 6 + 0.8 && y + h <= 3.5 + 0.8, `${c.type ?? c.text} at ${x},${y},${w},${h}`);
      }
    }
  });
  it('parses the path commands layoutEarly writes', () => {
    const q = parsePath('M 10.0 20.0 Q 30.0 0.0 50.0 20.0');
    assert.equal(q.pts.length, 2);
    assert.deepEqual(q.pts[1]!.q, { x1: 30, y1: 0 });
    assert.equal(parsePath('M 0 0 L 4 0 L 2 3 Z').closed, true);
  });
});

describe('polishDeck keeps a server-shaped figure slide', () => {
  const line = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
  const deckOf = (slide: Record<string, unknown>) => ({ title: 'd', slides: [
    { title: 'عنوان', content: 'مقدمة', type: 'intro' },
    { title: 'ش', content: 'اقفز ثلاث قفزات من ٥.', type: 'content', ...slide },
  ] }) as unknown as ClassroomActivity;
  it('draws {kind:"figure"} and drops a bare figure or a refused one', () => {
    const kept = polishDeck(deckOf({ visual: { kind: 'figure', figure: line } })).slides[1]!;
    assert.equal((kept.visual as { kind?: string } | undefined)?.kind, 'figure');
    assert.equal(polishDeck(deckOf({ visual: line })).slides[1]!.visual, undefined);
    assert.equal(polishDeck(deckOf({ visual: { kind: 'figure', figure: { ...line, to: 400 } } })).slides[1]!.visual, undefined);
  });
});
