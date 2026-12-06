import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutEarly, earlySize, showNum, lineLanding, type Prim } from '../early.ts';
import { resolveFigure } from '../gate.ts';
import type { EarlyFigure } from '../types.ts';

const fig = (raw: unknown): EarlyFigure => resolveFigure(raw, { early: 'teaching' }) as EarlyFigure;
const texts = (p: Prim[]) => p.flatMap(x => (x.t === 'text' ? [x.s] : []));
const boxOf = (f: EarlyFigure) => earlySize(f, 420);

const LINE = fig({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] });
const FRAME = fig({ kind: 'ten-frame', frames: [{ filled: 6, added: 4 }] });
const CHART = fig({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [27], shaded: [38], arrows: [{ from: 23, by: 10 }] });
const TRI = fig({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' });

describe('layoutEarly: the question view never prints the answer', () => {
  it('number line: the landing tick has no number in a question, and has it in the answer', () => {
    assert.equal(lineLanding(LINE as never), 8);
    const q = texts(layoutEarly(LINE, boxOf(LINE), 'question', 'en'));
    const a = texts(layoutEarly(LINE, boxOf(LINE), 'answer', 'en'));
    assert.ok(!q.includes('8'), 'question view must not print 8');
    assert.ok(a.includes('8'));
    assert.ok(q.includes('5') && q.includes('7') && q.includes('9'), 'the other ticks stay numbered');
    assert.ok(q.includes('+3'), 'the jump is labelled in a question');
  });
  it('ten frame: added dots are empty cells in a question and no total is printed', () => {
    const q = layoutEarly(FRAME, boxOf(FRAME), 'question', 'en');
    const a = layoutEarly(FRAME, boxOf(FRAME), 'answer', 'en');
    const dots = (p: Prim[], role: string) => p.filter(x => x.t === 'circle' && x.fill === role).length;
    assert.equal(dots(q, 'dot'), 6);
    assert.equal(dots(q, 'added'), 0);
    assert.equal(dots(a, 'added'), 4);
    assert.deepEqual(texts(q), []);
    assert.deepEqual(texts(a), ['10']);
  });
  it('hundred chart: hidden cells and the arrow landing are blank in a question', () => {
    const q = texts(layoutEarly(CHART, boxOf(CHART), 'question', 'en'));
    const a = texts(layoutEarly(CHART, boxOf(CHART), 'answer', 'en'));
    for (const hidden of ['27', '33']) {
      assert.ok(!q.includes(hidden), `question view must not print ${hidden}`);
      assert.ok(a.includes(hidden));
    }
    assert.ok(q.includes('23'), 'the arrow start stays numbered');
  });
  it('hundred chart: an arrow landing on a shaded cell is still blank', () => {
    const f = fig({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [], shaded: [33], arrows: [{ from: 23, by: 10 }] });
    assert.ok(!texts(layoutEarly(f, boxOf(f), 'question', 'en')).includes('33'));
  });
  it('fact triangle: the hidden corner is empty in a question', () => {
    const q = texts(layoutEarly(TRI, boxOf(TRI), 'question', 'en'));
    const a = texts(layoutEarly(TRI, boxOf(TRI), 'answer', 'en'));
    assert.ok(!q.includes('9') && q.includes('4') && q.includes('5'));
    assert.ok(a.includes('9'));
  });
});

describe('layoutEarly: geometry and digits', () => {
  it('draws Arabic-Indic digits only at display time', () => {
    assert.equal(showNum(205, 'ar'), '٢٠٥');
    assert.equal(showNum(205, 'en'), '205');
    assert.ok(texts(layoutEarly(LINE, boxOf(LINE), 'answer', 'ar')).includes('٨'));
  });
  it('the jump label uses a real minus for a backwards jump', () => {
    const f = fig({ kind: 'number-line', from: 0, to: 20, step: 1, start: 9, jumps: [{ from: 9, by: -4 }] });
    assert.ok(texts(layoutEarly(f, boxOf(f), 'question', 'en')).includes('−4'));
  });
  it('every primitive stays inside the box, for every kind', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) {
      const box = boxOf(f);
      for (const p of layoutEarly(f, box, 'answer', 'en')) {
        const xs = p.t === 'line' ? [p.x1, p.x2] : p.t === 'rect' ? [p.x, p.x + p.w] : p.t === 'circle' ? [p.cx - p.r, p.cx + p.r] : p.t === 'text' ? [p.x] : [];
        const ys = p.t === 'line' ? [p.y1, p.y2] : p.t === 'rect' ? [p.y, p.y + p.h] : p.t === 'circle' ? [p.cy - p.r, p.cy + p.r] : p.t === 'text' ? [p.y] : [];
        for (const x of xs) assert.ok(x >= -0.5 && x <= box.w + 0.5, `${f.kind} x=${x}`);
        for (const y of ys) assert.ok(y >= -0.5 && y <= box.h + 0.5, `${f.kind} y=${y}`);
      }
    }
  });
  it('is deterministic', () => {
    assert.deepEqual(layoutEarly(CHART, boxOf(CHART), 'question', 'ar'), layoutEarly(CHART, boxOf(CHART), 'question', 'ar'));
  });
});
