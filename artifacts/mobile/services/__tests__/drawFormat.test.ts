/**
 * The «ارسم» draw format (slice 1b): a blank on the student's paper, the finished figure only in the key.
 * The finished figure is an ANSWER — every test here that prints a student copy asserts it is absent.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

import { buildFormatQuestion } from '../ai/worksheetFormats.ts';
import { formatBodyHTML, formatKeyExtraHTML } from '../formatPrintHtml.ts';
import { buildWorksheetHTML, buildWorksheetSlidesHTML, planKeySlides, planQuestionSlides } from '../exportHtml.ts';
import { formatWorksheetText } from '../exportText.ts';
import { paperOnlyCount, worksheetSendPayload } from '../worksheetAssignment.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import type { WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';

const G7 = 'العلاقات بين الزوايا';
const G10_GRAPH = 'حل نظام معادلتين بيانيا';
const ctx = (topic: string, lang: 'ar' | 'en' = 'ar') => ({ topic, kb: null, lang, points: 3, session: new Set<string>() });
const meta = { subject: 'الرياضيات', grade: 'الصف السابع' };

const BLANK: Figure = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
// `ZQ` is a label the blank lacks: if it shows on a student's copy, the finished figure leaked.
const FINISHED: Figure = {
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }],
  arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }],
};
const DRAW: WorksheetQuestionFormat = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED };

const sheet = (n = 1): WorksheetOutput => ({
  title: 'ورقة', instructions: '',
  sections: [{
    type: 'graph', title: 'ارسم',
    questions: Array.from({ length: n }, () => ({ text: DRAW.stem, points: 3, fromBank: true as const, format: DRAW })),
  }],
  answerKey: Array.from({ length: n }, (_, i) => ({ num: i + 1, answer: 'OB يصنع 70° مع OA' })),
}) as unknown as WorksheetOutput;

describe('buildFormatQuestion: the draw pick', () => {
  it('Grade 7 «العلاقات بين الزوايا» builds a draw question under the unchanged «ارسم» section', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const r = buildFormatQuestion('graph', ctx(G7, i % 2 ? 'en' : 'ar'))!;
      assert.ok(r, 'a draw is built');
      const q = r.section.questions[0]!;
      const f = q.format as Extract<WorksheetQuestionFormat, { kind: 'draw' }>;
      assert.equal(f.kind, 'draw');
      kinds.add(f.kind);
      assert.equal(r.section.type, 'graph');
      // English: «Draw the graph» would head a question that asks for an angle, not a graph.
      assert.equal(r.section.title, i % 2 ? 'Draw' : 'ارسم');
      assert.equal(f.stem, q.text);
      assert.ok(resolveFigure(f.blank, { allowBlank: true }), 'the blank passes the gate with allowBlank');
      if (f.blank.kind === 'angles' && f.blank.rays.length === 1) assert.equal(resolveFigure(f.blank), null, 'a one-ray blank only with it');
      assert.ok(resolveFigure(f.finished), 'the finished figure passes the plain gate');
      assert.equal(q.fromBank, true);
      assert.equal(q.visual, undefined, 'the drawing is in `format`, never in `visual`');
      assert.deepEqual(Object.keys(r.key), ['answer'], 'no solution, check or verified');
      assert.ok(r.key.answer.length > 0);
      assert.ok(!('verified' in q) && !('check' in q));
    }
    assert.deepEqual([...kinds], ['draw']);
  });

  it('a Grade 10 graph lesson still builds the coordinate graph', () => {
    const f = buildFormatQuestion('graph', ctx(G10_GRAPH))!.section.questions[0]!.format!;
    assert.equal(f.kind, 'graph');
    assert.equal(buildFormatQuestion('graph', ctx(G10_GRAPH, 'en'))!.section.title, 'Draw the graph', 'the graph keeps its title');
  });
});

describe('formatBodyHTML: the student paper', () => {
  it('prints the blank under an answer line and never the finished figure', () => {
    const h = formatBodyHTML(DRAW, true);
    assert.match(h, /<svg/);
    assert.match(h, /الإجابة/);
    assert.ok(!/ZQ/.test(h), 'the finished figure carries a label the blank lacks');
    assert.ok(!h.includes('110'), 'nor its arc value');
    assert.match(h, /aria-label="[^"]*A/, 'the blank is the figure drawn');
    assert.equal(formatBodyHTML(DRAW, false).includes('Answer'), true);
  });

  it('a blank that fails the gate prints no drawing and does not throw', () => {
    const bad = { ...DRAW, blank: { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 1, label: 'B' }], arcs: [] } } as unknown as WorksheetQuestionFormat;
    let h = '';
    assert.doesNotThrow(() => { h = formatBodyHTML(bad, true); });
    assert.ok(!h.includes('<svg'));
    const junk = { ...DRAW, blank: 'nope' } as unknown as WorksheetQuestionFormat;
    assert.ok(!formatBodyHTML(junk, true).includes('<svg'));
  });
});

describe('formatKeyExtraHTML: the key', () => {
  it('draws the finished figure', () => {
    const h = formatKeyExtraHTML(DRAW, true);
    assert.match(h, /<svg/);
    assert.match(h, /ZQ/);
  });

  it('is still empty for every other non-graph kind and for a finished figure that fails the gate', () => {
    assert.equal(formatKeyExtraHTML({ kind: 'match', stem: 's', left: ['a'], right: ['b'], pairs: [0] }, true), '');
    assert.equal(formatKeyExtraHTML({ kind: 'order', stem: 's', steps: ['a', 'b'], order: [1, 0] }, true), '');
    assert.equal(formatKeyExtraHTML(null, true), '');
    const bad = { ...DRAW, finished: { kind: 'angles', rays: [] } } as unknown as WorksheetQuestionFormat;
    assert.equal(formatKeyExtraHTML(bad, true), '');
  });
});

describe('the worksheet paper', () => {
  it('answers off: the blank is there, the finished figure is not anywhere', () => {
    const h = buildWorksheetHTML(sheet(), 'ورقة', meta, true, [], false);
    assert.match(h, /<svg/);
    assert.ok(!h.includes('ZQ'));
    assert.ok(!h.includes('ak-graph"'), 'no key row');
  });

  it('answers on: the key row holds the finished figure and is one unbreakable block', () => {
    const h = buildWorksheetHTML(sheet(), 'ورقة', meta, true, [], true);
    const row = h.split('<div class="answer-row').slice(1).find(r => r.includes('ZQ'))!;
    assert.ok(row, 'the finished figure is in a key row');
    assert.match(row, /^ ak-graph"/);
  });

  it('the paper before the key never carries the finished figure', () => {
    const h = buildWorksheetHTML(sheet(), 'ورقة', meta, true, [], true);
    const keyAt = h.indexOf('answer-row');
    assert.ok(keyAt > 0);
    assert.ok(!h.slice(0, keyAt).includes('ZQ'));
  });
});

describe('the handout slides', () => {
  it('answers off: no finished figure; answers on: it is after the key heading', () => {
    const off = buildWorksheetSlidesHTML(sheet(), 'ورقة', meta, true, [], false);
    assert.ok(!off.includes('ZQ'));
    assert.match(off, /<svg/, 'the blank is drawn');
    const on = buildWorksheetSlidesHTML(sheet(), 'ورقة', meta, true);
    assert.ok(on.includes('ZQ'));
    assert.ok(on.indexOf('ZQ') > on.indexOf('مفتاح الإجابات'));
  });

  it('a draw key row is wide: it costs what a graph row costs, so no slide holds more than the budget lets it', () => {
    const one = planKeySlides(sheet(1));
    assert.equal(one.length, 1);
    const g = planKeySlides({
      ...sheet(2),
      sections: [{ type: 'graph', title: 'g', questions: [1, 2].map(() => ({ text: 'x', points: 1, format: { kind: 'graph', stem: 'x', exprs: ['x'], window: { xMin: -3, xMax: 3, yMin: -3, yMax: 3 } } })) }],
    } as unknown as WorksheetOutput);
    assert.deepEqual(planKeySlides(sheet(2)).map(p => p!.length), g.map(p => p!.length), 'same paging as the same number of graph rows');
    assert.ok(planKeySlides(sheet(2)).length >= 2, 'two figures do not share a key slide');
  });

  it('a draw question counts as a drawing for the question slides', () => {
    const pages = planQuestionSlides(sheet(6).sections[0]!.questions);
    assert.ok(pages.length > 1, 'six figures cannot share one slide');
    assert.equal(pages.flat().length, 6, 'nothing dropped');
  });

  it('never clips a draw row across 20 random worksheets', () => {
    // A key slide is a fixed page; rows are costed, never measured. Mix plain, working and draw rows.
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let w = 0; w < 20; w++) {
      const n = 4 + Math.floor(rnd() * 12);
      const questions: any[] = [];
      const answerKey: any[] = [];
      for (let i = 0; i < n; i++) {
        const draw = rnd() < 0.5;
        questions.push(draw ? { text: DRAW.stem, points: 2, format: DRAW } : { text: `q${i}`, points: 1 });
        answerKey.push({ num: i + 1, answer: 'a', ...(rnd() < 0.25 ? { solution: ['s1', 's2', 's3'] } : {}) });
      }
      const ws = { title: 't', instructions: '', sections: [{ type: 'mixed', title: 's', questions }], answerKey } as unknown as WorksheetOutput;
      const pages = planKeySlides(ws);
      assert.equal(pages.flatMap(p => p!).length, n, `worksheet ${w}: no row dropped`);
      for (const page of pages) {
        const draws = page!.filter(item => questions[item.num - 1].format).length;
        assert.ok(draws <= 1, `worksheet ${w}: a key slide holds ${draws} figures, each needs ~340px of a 620px page`);
      }
    }
  });
});

describe('the text export', () => {
  it('prints the stem and the blank\'s alt line, never the finished figure, on the student copy', () => {
    const t = formatWorksheetText(sheet(), 'ورقة', meta, true, false);
    assert.ok(t.includes(DRAW.stem));
    const blankAlt = figureAltText(resolveFigure(BLANK, { allowBlank: true })!, 'ar');
    assert.ok(t.includes(`[رسم: ${blankAlt}]`), t);
    assert.ok(!t.includes('ZQ'));
    assert.ok(!t.includes('110°'));
  });

  it('with the key it still never prints the finished figure in words', () => {
    const t = formatWorksheetText(sheet(), 'ورقة', meta, true, true);
    assert.ok(t.includes('OB يصنع 70° مع OA'));
    assert.ok(!t.includes('ZQ'));
  });

  it('English paper says Drawing', () => {
    const t = formatWorksheetText(sheet(), 'Sheet', meta, false, false);
    assert.match(t, /\[Drawing: Angle vertex O with ray A drawn from it\]/);
  });
});

describe('edits: a text edit drops the format; a key edit keeps the question paper-only', () => {
  const q = (ws: WorksheetOutput) => ws.sections[0]!.questions[0]!;
  const fmt = (ws: WorksheetOutput) => q(ws).format as { kind: string; stem: string; blank: Figure; finished?: Figure } | undefined;

  it('a new answer keeps the draw format (stem and blank), drops only the key figure, and stays paper-only', () => {
    const next = applyWorksheetAnswerEdit(sheet(), 0, 0, 'جواب آخر');
    assert.equal(fmt(next)?.kind, 'draw');
    assert.equal(fmt(next)?.stem, DRAW.stem);
    assert.deepEqual(fmt(next)?.blank, BLANK);
    assert.equal('finished' in fmt(next)!, false, 'the key figure was made for the replaced key');
    assert.equal(q(next).text, DRAW.stem);
    assert.equal(next.answerKey![0]!.answer, 'جواب آخر');
    assert.equal(paperOnlyCount(next), 1, 'still paper-only');
    const json = JSON.stringify(worksheetSendPayload(next));
    assert.equal(json.includes(DRAW.stem), false, 'the question is not sent to the class');
    assert.equal(json.includes('جواب آخر'), false);
  });

  it('after a key edit the student paper still shows the blank, and the key shows the new text and no figure', () => {
    const next = applyWorksheetAnswerEdit(sheet(), 0, 0, 'جواب آخر');
    const off = buildWorksheetHTML(next, 'ورقة', meta, true, [], false);
    assert.match(off, /<svg/, 'the blank is printed');
    const on = buildWorksheetHTML(next, 'ورقة', meta, true, [], true);
    assert.match(on, /جواب آخر/);
    assert.ok(!on.includes('ZQ'));
    const keyAt = on.indexOf('<div class="answer-row');
    assert.ok(keyAt > 0);
    assert.ok(!on.slice(keyAt).includes('<svg'), 'no figure in the key rows');
  });

  it('a draw format without a finished figure prints no key figure and does not throw', () => {
    const { finished: _f, ...bare } = DRAW as Extract<WorksheetQuestionFormat, { kind: 'draw' }>;
    let h = 'x';
    assert.doesNotThrow(() => { h = formatKeyExtraHTML(bare as WorksheetQuestionFormat, true); });
    assert.equal(h, '');
    assert.match(formatBodyHTML(bare as WorksheetQuestionFormat, true), /<svg/);
    assert.doesNotThrow(() => planKeySlides(applyWorksheetAnswerEdit(sheet(), 0, 0, 'جواب آخر')));
  });

  it('new text drops the whole format: the teacher rewrote the question and it is theirs', () => {
    const next = applyWorksheetQuestionEdit(sheet(), 0, 0, { text: 'سؤال جديد' });
    assert.equal(q(next).format, undefined);
    assert.equal(q(next).text, 'سؤال جديد');
    assert.equal(paperOnlyCount(next), 0);
  });
  it('a points-only edit keeps it', () => {
    assert.equal(q(applyWorksheetQuestionEdit(sheet(), 0, 0, { points: 5 })).format?.kind, 'draw');
  });
  it('an option edit', () => {
    const next = applyWorksheetOptionEdit(sheet(), 0, 0, 0, 'خيار');
    assert.equal(q(next).format, undefined);
    assert.equal(q(next).text, DRAW.stem);
  });
});
