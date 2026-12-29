import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorksheetHTML } from '../exportHtml.ts';
import { isolateForeignRuns } from '../mathRender.ts';
import { workingProvenance } from '../worksheetWorking.ts';
import { applyWorksheetAnswerEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import type { WorksheetOutput } from '../ai/AIService.ts';

// What a book question looks like on a printed worksheet: several maths lines,
// composition written «◦», and a key that cites the book instead of showing steps.
const ws = (): WorksheetOutput => ({
  title: 'ورقة', instructions: '',
  sections: [{ title: 'أ', type: 'short_answer', questions: [
    { text: 'أجد الاقتران العكسي للاقتران الآتي\ng(x) = (8 − 3x)/(5x), x ≠ 0', points: 2 },
    { text: 'ما الحد العام للمتتالية الآتية؟\n11, 20, 35, 56, ...', points: 2 },
  ] }],
  answerKey: [
    { num: 1, answer: 'x = −2, x = 1', solution: ['كتاب الطالب ص ٤٠، س ١٥'], fromBook: true },
    { num: 2, answer: 'T(n) = 3n² + 8', solution: ['كتاب الطالب ص ٥٠، س ١'], fromBook: true },
  ],
});
const bare = (s: string) => s.replace(/[\u2066\u2069]/g, '');
const ltr = (html: string, line: string) => bare(html).includes(`<bdi dir="ltr">${line}</bdi>`);

describe('a printed worksheet of book questions', () => {
  const html = buildWorksheetHTML(ws(), 'ورقة', { subject: 'الرياضيات', grade: 'العاشر' }, true);

  it('lays a maths line with commas out left to right', () => {
    assert.ok(ltr(html, 'g(x) = (8 − 3x)/(5x), x ≠ 0'));
    assert.ok(ltr(html, '11, 20, 35, 56, ...'));
    assert.ok(ltr(html, 'x = −2, x = 1'));
    assert.ok(!ltr(html, 'ما الحد العام للمتتالية الآتية؟'));
  });

  it('keeps a composition in one left-to-right run', () => {
    assert.equal(isolateForeignRuns('(f◦g)(x) = −4'), '\u2066(f◦g)(x) = −4\u2069');
  });

  it('does not call a book citation unreviewed AI working, nor number it as steps', () => {
    assert.equal(workingProvenance(ws()).needsAiNote, false);
    assert.ok(!html.includes('class="working-note"'));
    assert.ok(!html.includes('<ol class="solution">'));
    assert.match(bare(html), /كتاب الطالب ص ٤٠/);
  });

  it('keeps the mark through an edit of another question, and drops it with the citation', () => {
    const other = applyWorksheetQuestionEdit(ws(), 0, 1, { text: 'سؤال آخر' });
    assert.equal(other.answerKey[0]!.fromBook, true);
    assert.equal(other.answerKey[1]!.fromBook, undefined);
    assert.equal(applyWorksheetAnswerEdit(ws(), 0, 0, 'x = 1').answerKey[1]!.fromBook, true);
  });
});
