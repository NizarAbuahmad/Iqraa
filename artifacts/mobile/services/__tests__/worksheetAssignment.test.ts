/**
 * Sending a worksheet to a class: what the send sheet offers and what it sends.
 *
 * The objectives offered are the worksheet's own lesson's — the id a worksheet
 * carries IS the curriculum lesson id (checked 2026-10-09 on «النسب المثلثية»),
 * so no title is re-searched (CLAUDE.md: a lesson title does not identify a
 * lesson). Classes matching the sheet's grade and subject come first. The body
 * carries only what the server converts; the worked example, provenance and
 * pooling ids stay behind.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { classesForSend, lessonObjectivesForSend, paperOnlyCount, worksheetSendPayload } from '../worksheetAssignment.ts';
import { arPaperOnlyLine, enPaperOnlyLine } from '../paperOnlyNote.ts';
import { getT } from '../i18n.ts';
import type { WorksheetOutput, WorksheetQuestionFormat } from '../ai/AIService.ts';
import type { Figure } from '@workspace/figure';

describe('lessonObjectivesForSend', () => {
  it("lists the lesson's own objectives, all in its book", () => {
    const objs = lessonObjectivesForSend('kbl-math-s1-nccd-u3_l1');
    assert.ok(objs.length >= 1);
    for (const o of objs) {
      assert.match(o.id, /^o-nccd-s1-u3_l1-/);
      assert.equal(o.bookId, 'book-math-10');
    }
  });

  it('is empty for no lesson or an unknown one', () => {
    assert.deepEqual(lessonObjectivesForSend(undefined), []);
    assert.deepEqual(lessonObjectivesForSend('kbl-nope'), []);
  });
});

describe('classesForSend', () => {
  const c = (id: string, gradeId: string, subjectId: string, subjectIds?: string[]) => ({ id, gradeId, subjectId, subjectIds });

  it('puts classes of this grade and subject first and keeps the rest', () => {
    const out = classesForSend(
      [c('a', 'grade-9', 'mathematics'), c('b', 'grade-10', 'chemistry'), c('d', 'grade-10', 'physics', ['physics', 'mathematics']), c('e', 'grade-10', 'mathematics')],
      'grade-10',
      'mathematics',
    );
    assert.deepEqual(out.map(x => x.id), ['d', 'e', 'a', 'b']);
  });

  it('treats a class with no grade or subject set as matching', () => {
    assert.deepEqual(classesForSend([c('a', 'grade-9', 'x'), c('b', '', '')], 'grade-10', 'mathematics').map(x => x.id), ['b', 'a']);
  });
});

describe('worksheetSendPayload', () => {
  const ws = {
    title: 'ورقة',
    instructions: 'أجب.',
    workedExample: { problem: 'p', steps: ['s'], answer: 'a' },
    sections: [{
      type: 'mixed',
      title: 'أ',
      questions: [
        { text: 'س١', options: ['1', '2', '3'], points: 2, fromBank: true, figure: { uri: 'u', page: 4, caption: 'c' } },
        { text: 'س٢', points: 1 },
      ],
    }],
    answerKey: [{ num: 1, answer: '2' }, { num: 2, answer: '5', solution: ['خطوة'] }],
    variantId: 'v1',
  } as unknown as WorksheetOutput;

  it('sends the questions, their points, options, figures and the key — nothing else', () => {
    assert.deepEqual(worksheetSendPayload(ws), {
      title: 'ورقة',
      sections: [{ questions: [
        { text: 'س١', options: ['1', '2', '3'], points: 2, figure: { uri: 'u', caption: 'c' } },
        { text: 'س٢', points: 1 },
      ] }],
      answerKey: [{ num: 1, answer: '2' }, { num: 2, answer: '5', solution: ['خطوة'] }],
    });
  });

  it('copies a question format through unchanged', () => {
    const format = { kind: 'order' as const, stem: 'رتّب', steps: ['b', 'a'], order: [1, 0] };
    const withFormat = {
      ...ws,
      sections: [{ ...ws.sections[0], questions: [{ text: 'س', points: 2, format }] }],
    } as unknown as WorksheetOutput;
    const q = worksheetSendPayload(withFormat).sections[0]!.questions[0]!;
    assert.deepEqual(q.format, format);
    assert.equal(q.text, 'س');
  });

  it('adds no format key to a question without one', () => {
    for (const q of worksheetSendPayload(ws).sections[0]!.questions) assert.equal('format' in q, false);
  });
});

describe('worksheetSendPayload — a draw question is paper-only', () => {
  const BLANK: Figure = { kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] };
  // `ZQ` is a label only the finished figure has: if it shows in the payload, the answer leaked.
  const FINISHED: Figure = {
    kind: 'angles', vertex: 'O',
    rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'ZQ' }],
    arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, given: 110 }],
  };
  const DRAW: WorksheetQuestionFormat = { kind: 'draw', stem: 'ارسم الزاوية AOB التي قياسها 70°.', blank: BLANK, finished: FINISHED };
  const draw = (text = 'ارسم') => ({ text, points: 3, fromBank: true, format: DRAW });
  const plain = (text: string) => ({ text, points: 1 });
  const sheet = (sections: { questions: unknown[] }[], answerKey: unknown[]) =>
    ({ title: 'ورقة', instructions: '', sections: sections.map(s => ({ type: 'mixed', title: 'أ', ...s })), answerKey }) as unknown as WorksheetOutput;

  it('omits the draw question and renumbers the key so each answer still points at its question', () => {
    const ws = sheet(
      [{ questions: [plain('أولى'), draw(), plain('ثالثة')] }],
      [{ num: 1, answer: 'A1' }, { num: 2, answer: 'OB يصنع 70°' }, { num: 3, answer: 'A3', solution: ['خطوة'] }],
    );
    const out = worksheetSendPayload(ws);
    assert.deepEqual(out.sections[0]!.questions.map(q => q.text), ['أولى', 'ثالثة']);
    assert.deepEqual(out.answerKey, [{ num: 1, answer: 'A1' }, { num: 2, answer: 'A3', solution: ['خطوة'] }]);
    assert.equal(paperOnlyCount(ws), 1);
  });

  it('renumbers across sections by flat position and drops a section left empty', () => {
    const ws = sheet(
      [{ questions: [draw()] }, { questions: [plain('ب١'), draw(), draw()] }, { questions: [plain('ج١')] }],
      [{ num: 1, answer: 'K1' }, { num: 2, answer: 'K2' }, { num: 3, answer: 'K3' }, { num: 4, answer: 'K4' }, { num: 5, answer: 'K5' }],
    );
    const out = worksheetSendPayload(ws);
    assert.equal(out.sections.length, 2, 'the all-draw first section disappears');
    assert.deepEqual(out.sections.map(s => s.questions.map(q => q.text)), [['ب١'], ['ج١']]);
    assert.deepEqual(out.answerKey, [{ num: 1, answer: 'K2' }, { num: 2, answer: 'K5' }]);
    assert.equal(paperOnlyCount(ws), 3);
  });

  it('never carries the finished figure: the payload holds no label only the key has', () => {
    const ws = sheet([{ questions: [plain('أ'), draw(), plain('ب')] }], [{ num: 1, answer: 'a' }, { num: 2, answer: 'b' }, { num: 3, answer: 'c' }]);
    const json = JSON.stringify(worksheetSendPayload(ws));
    assert.equal(json.includes('ZQ'), false);
    assert.equal(json.includes('"draw"'), false);
    assert.equal(json.includes('finished'), false);
  });

  it('a worksheet with no draw question is sent exactly as before, for every existing format kind', () => {
    const formats: (WorksheetQuestionFormat | undefined)[] = [
      undefined,
      { kind: 'order', stem: 's', steps: ['b', 'a'], order: [1, 0] },
      { kind: 'match', stem: 's', left: ['a'], right: ['b'], pairs: [0] },
      { kind: 'spot_error', stem: 's', steps: ['1'], wrongStep: 0, fix: 'f', why: 'w' },
      { kind: 'graph', stem: 's', exprs: ['x+1'], window: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 } },
    ] as (WorksheetQuestionFormat | undefined)[];
    // The old body, written out: the reference the new one must equal.
    const oldBody = (ws: WorksheetOutput) => ({
      title: ws.title,
      sections: ws.sections.map(sec => ({
        questions: sec.questions.map(q => ({
          text: q.text,
          ...(q.options?.length ? { options: q.options } : {}),
          points: q.points,
          ...(q.figure ? { figure: { uri: q.figure.uri, caption: q.figure.caption } } : {}),
          ...(q.visual ? { visual: q.visual } : {}),
          ...(q.format ? { format: q.format } : {}),
        })),
      })),
      answerKey: ws.answerKey.map(k => ({ num: k.num, answer: k.answer, ...(k.solution?.length ? { solution: k.solution } : {}) })),
    });
    for (let i = 0; i < 20; i++) {
      const f = formats[i % formats.length];
      const qs = [
        { text: `س${i}`, points: 1, ...(f ? { format: f } : {}) },
        { text: 'خيارات', options: ['1', '2'], points: 2, figure: { uri: 'u', page: 1, caption: 'c' } },
        { text: 'شكل', points: 1, visual: BLANK },
      ];
      const ws = sheet(i % 2 ? [{ questions: qs }] : [{ questions: qs.slice(0, 1) }, { questions: qs.slice(1) }], [
        { num: 1, answer: 'a', solution: ['s'] }, { num: 2, answer: 'b' }, { num: 3, answer: 'c' },
      ]);
      assert.deepEqual(worksheetSendPayload(ws), oldBody(ws), `fixture ${i}`);
      assert.equal(paperOnlyCount(ws), 0);
    }
  });
});

describe('the send sheet’s paper-only note', () => {
  it('is plural-safe in Arabic: one, two, a few, many', () => {
    assert.equal(arPaperOnlyLine(1), 'سؤال واحد للرسم يبقى على الورق');
    assert.equal(arPaperOnlyLine(2), 'سؤالان للرسم يبقيان على الورق');
    assert.equal(arPaperOnlyLine(3), '3 أسئلة للرسم تبقى على الورق');
    assert.equal(arPaperOnlyLine(10), '10 أسئلة للرسم تبقى على الورق');
    assert.equal(arPaperOnlyLine(11), '11 سؤالًا للرسم يبقى على الورق');
  });

  it('reads right in English', () => {
    assert.equal(enPaperOnlyLine(1), '1 drawing question stays on paper');
    assert.equal(enPaperOnlyLine(3), '3 drawing questions stay on paper');
  });

  it('comes through the strings table in both languages', () => {
    assert.equal(getT('ar')('sendToClassPaperOnly', 2), arPaperOnlyLine(2));
    assert.equal(getT('en')('sendToClassPaperOnly', 1), '1 drawing question stays on paper');
  });
});
