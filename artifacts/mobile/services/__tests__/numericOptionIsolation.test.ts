/**
 * A histogram's class label «15-19» (written with an en dash) is a multiple-choice option. In an Arabic (right-to-left) paper
 * the bidi algorithm reads it as 15, then an en dash, then 19, with the dash neutral, so it prints
 * as «19-15» in print, PDF and Word (the screen is fine: react-native-web puts dir="auto" on every
 * Text). `isolateForeignRuns` isolates a hyphen range but not an en-dash one. A numeric-only option
 * is therefore printed in its own left-to-right isolate, in the HTML (`<bdi dir="ltr">`) and in Word
 * (U+2066 … U+2069), on the option row and on the key line. An ordinary option is left as it was.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as docx from 'docx';

import { buildQuizHTML, buildQuizSlidesHTML, buildWorksheetHTML } from '../exportHtml.ts';
import { quizExports } from '../quizExport.ts';
import { isNumericOnlyOption } from '../optionLabels.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';
import { documentXmlOf } from './docxXml.ts';

const meta = { subject: 'الرياضيات', grade: 'الصف العاشر' };
const EN_DASH = '\u2013';
const LRI = '\u2066';
const PDI = '\u2069';
const range = (a: string, b: string) => `${a}${EN_DASH}${b}`;

const quiz = (): QuizOutput => ({
  duration: 10,
  totalPoints: 2,
  questions: [
    {
      id: 'q1', type: 'multiple_choice', text: 'ما الفئة الأكثر تكرارا؟',
      options: [range('10', '14'), range('15', '19'), range('20', '24'), range('25', '29')],
      correctAnswer: range('15', '19'), points: 1, explanation: '',
    },
    {
      id: 'q2', type: 'multiple_choice', text: 'أي مما يلي صحيح؟',
      options: ['الأول', 'الثاني'], correctAnswer: 'الثاني', points: 1, explanation: '',
    },
  ],
}) as unknown as QuizOutput;

describe('isNumericOnlyOption', () => {
  it('is true for numbers, ranges, decimals, times, percents and degrees', () => {
    for (const s of [range('15', '19'), '15-19', '15\u221219', '3.5', '3,5', '٣٫٥', '10:30', '1/2', '40%', '90°', '١٥ \u2013 ١٩', '25']) {
      assert.equal(isNumericOnlyOption(s), true, s);
    }
  });

  it('is false for words, for a number with a unit word, and for an empty option', () => {
    for (const s of ['الثاني', '15 cm', '15 سم', 'x = 2', '', ' ', '-', EN_DASH, 'a\u201319']) {
      assert.equal(isNumericOnlyOption(s), false, JSON.stringify(s));
    }
  });
});

describe('a numeric-only option in an Arabic paper', () => {
  it('prints a histogram class label inside a left-to-right bdi, on the option row', () => {
    const html = buildQuizHTML(quiz(), 'اختبار', meta, true, [], false);
    assert.ok(html.includes(`<span><bdi dir="ltr">${range('15', '19')}</bdi></span>`), 'option row is not isolated');
    for (const label of ['10', '20', '25']) {
      assert.ok(html.includes(`<bdi dir="ltr">${range(label, String(Number(label) + 4))}</bdi>`), label);
    }
  });

  it('isolates the label in the answer key line too, after the option letter', () => {
    const html = buildQuizHTML(quiz(), 'اختبار', meta, true, [], true);
    const key = html.slice(html.indexOf('answer-key'));
    assert.ok(key.includes(`<bdi dir="ltr">${range('15', '19')}</bdi>`), 'key line is not isolated');
  });

  it('leaves an ordinary text option exactly as it printed', () => {
    const html = buildQuizHTML(quiz(), 'اختبار', meta, true, [], true);
    assert.ok(html.includes('<div class="q-option"><span>أ.</span> <span>الأول</span></div>'));
    assert.ok(html.includes('<div class="q-option"><span>ب.</span> <span>الثاني</span></div>'));
    assert.ok(!html.includes('<bdi dir="ltr">الثاني'), 'a word option was wrapped');
  });

  it('is isolated in an English paper as well (no harm, and a range there is already ltr)', () => {
    const html = buildQuizHTML(quiz(), 'Quiz', meta, false, [], false);
    assert.ok(html.includes(`<bdi dir="ltr">${range('15', '19')}</bdi>`));
  });

  it('isolates a worksheet key that is a bare class label, and not a word key', () => {
    const ws = {
      title: 'w', sections: [{ title: 's', questions: [{ id: 'a', text: 'ما الفئة؟' }] }],
      answerKey: [{ num: 1, answer: range('15', '19') }],
    } as unknown as WorksheetOutput;
    const html = buildWorksheetHTML(ws, 'ورقة', meta, true, [], true);
    assert.ok(html.includes(`<bdi dir="ltr">${range('15', '19')}</bdi>`), 'worksheet key is not isolated');
    const word = { ...ws, answerKey: [{ num: 1, answer: 'خمسة عشر' }] } as unknown as WorksheetOutput;
    assert.ok(!buildWorksheetHTML(word, 'ورقة', meta, true, [], true).includes('<bdi dir="ltr">خمسة'));
  });
});

describe('the handout slides', () => {
  it('isolate a class-label option on the question slide, and leave a word option as it was', () => {
    const html = buildQuizSlidesHTML(quiz(), 'اختبار', meta, true, [], true);
    assert.ok(html.includes(`<div class="q-opt">ب. <bdi dir="ltr">${range('15', '19')}</bdi></div>`), 'slide option is not isolated');
    assert.ok(html.includes('<div class="q-opt">ب. الثاني</div>'), 'the word option line is as it was');
    assert.ok(!html.includes('<bdi dir="ltr">الثاني'), 'a word option was wrapped');
  });
});

describe('Word', () => {
  it('wraps a numeric-only option and key in a left-to-right isolate, and leaves a word option bare', async () => {
    const out = quizExports(quiz(), 'اختبار', meta, true, 'teacher');
    const xml = documentXmlOf(await docx.Packer.toBuffer(out.word(docx)));
    assert.ok(xml.includes(`${LRI}${range('15', '19')}${PDI}`), 'Word label is not isolated');
    assert.ok(xml.includes(`${LRI}${range('10', '14')}${PDI}`));
    assert.ok(!xml.includes(`${LRI}الثاني`), 'a word option was isolated');
  });
});
