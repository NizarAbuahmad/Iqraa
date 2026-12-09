/**
 * The other places a stored worksheet or quiz question is read: a question that carries a drawing
 * (`visual`) must not reach any of them as a stem about «الشكل المجاور» with nothing to look at.
 * Places that can draw it do (the handout slides, the send-to-students payload carries it for the
 * server to re-gate); places that cannot (Word quiz, the class deck) say it in words, without ever
 * stating the unknown.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as docx from 'docx';
import { figureAltText, resolveFigure } from '@workspace/figure';

import { buildQuizSlidesHTML, buildWorksheetSlidesHTML } from '../exportHtml.ts';
import { buildDeckFromQuiz, buildDeckFromWorksheet, buildGameDeckFromQuiz } from '../classDeck.ts';
import { buildQuizDocx } from '../quizDocx.ts';
import { visualAltLine, withVisualAlt } from '../visualAlt.ts';
import { worksheetSendPayload } from '../worksheetAssignment.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';
import { documentXmlOf } from './docxXml.ts';

const RAW = {
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
};
const FIG = resolveFigure(RAW)!;
const ALT_AR = figureAltText(FIG, 'ar');
const ALT_EN = figureAltText(FIG, 'en');
const meta = { subject: 'الرياضيات', grade: 'الصف السابع' };
const STEM = 'في الشكل المجاور، جد قيمة س.';
const OPTIONS = ['40', '130', '50', '90'];

const worksheet = (withFigure: boolean): WorksheetOutput => ({
  title: 'ورقة',
  instructions: 'أجب.',
  sections: [{
    title: 'القسم الأول',
    questions: [{ text: STEM, options: OPTIONS, points: 2, ...(withFigure ? { visual: FIG } : {}) }],
  }],
  answerKey: [{ num: 1, answer: '130' }],
}) as unknown as WorksheetOutput;

const quiz = (withFigure: boolean): QuizOutput => ({
  title: 'اختبار', duration: 10, totalPoints: 2,
  questions: [{
    id: 'q1', type: 'multiple_choice', text: STEM, options: OPTIONS, correctAnswer: '130', points: 2, explanation: '',
    ...(withFigure ? { visual: FIG } : {}),
  }],
}) as unknown as QuizOutput;

describe('visualAltLine', () => {
  it('names a gated drawing in words, in the paper language', () => {
    assert.equal(visualAltLine(FIG, true), `[رسم: ${ALT_AR}]`);
    assert.equal(visualAltLine(FIG, false), `[Drawing: ${ALT_EN}]`);
  });
  it('is empty for no drawing or a malformed one, and never states the unknown (130)', () => {
    assert.equal(visualAltLine(undefined, true), '');
    assert.equal(visualAltLine({ kind: 'angles', rays: [], arcs: [] }, true), '');
    assert.ok(!visualAltLine(FIG, true).includes('130'));
  });
  it('withVisualAlt leaves a question without a drawing exactly as it was', () => {
    assert.equal(withVisualAlt(STEM, undefined, true), STEM);
    assert.equal(withVisualAlt(STEM, FIG, true), `${STEM}\n[رسم: ${ALT_AR}]`);
  });
});

describe('worksheetSendPayload', () => {
  it('carries a question\'s drawing, and omits the key when there is none', () => {
    const [withFig] = worksheetSendPayload(worksheet(true)).sections[0]!.questions;
    assert.deepEqual((withFig as { visual?: unknown }).visual, FIG);
    const [without] = worksheetSendPayload(worksheet(false)).sections[0]!.questions;
    assert.ok(!('visual' in without!));
  });
});

describe('the handout slides draw it', () => {
  it('worksheet slides: .q-visual between the stem and the options, only for a question with a figure', () => {
    const html = buildWorksheetSlidesHTML(worksheet(true), 'ورقة', meta, true);
    const stem = html.indexOf('class="q-text');
    const visual = html.indexOf('class="q-visual"');
    const options = html.indexOf('class="q-opts"');
    assert.ok(stem >= 0 && visual > stem && options > visual);
    assert.ok(!buildWorksheetSlidesHTML(worksheet(false), 'ورقة', meta, true).includes('class="q-visual"'));
  });
  it('quiz slides: the same', () => {
    const html = buildQuizSlidesHTML(quiz(true), 'اختبار', meta, true);
    const stem = html.indexOf('<div class="q-text">');
    const visual = html.indexOf('class="q-visual"');
    const options = html.indexOf('class="q-opts"');
    assert.ok(stem >= 0 && visual > stem && options > visual);
    assert.ok(!buildQuizSlidesHTML(quiz(false), 'اختبار', meta, true).includes('class="q-visual"'));
  });
  it('the slide stylesheets size it to fit a slide', () => {
    for (const html of [
      buildWorksheetSlidesHTML(worksheet(true), 'ورقة', meta, true),
      buildQuizSlidesHTML(quiz(true), 'اختبار', meta, true),
    ]) {
      assert.match(html, /\.q-visual svg\s*\{[^}]*max-height:\s*\d+mm/);
    }
  });
  it('a section whose drawings would not fit one slide continues on the next: no question is dropped or cut', () => {
    // Five questions, four with a drawing: one slide held three (driven 2026-12-06: the last was cut off).
    const ws = worksheet(true);
    const q = (visual: boolean, i: number) => ({ text: `${STEM} ${i}`, options: OPTIONS, points: 2, ...(visual ? { visual: FIG } : {}) });
    ws.sections[0]!.questions = [q(true, 1), q(true, 2), q(true, 3), q(true, 4), q(false, 5)] as never;
    ws.answerKey = [1, 2, 3, 4, 5].map(num => ({ num, answer: '130' }));
    const html = buildWorksheetSlidesHTML(ws, 'ورقة', meta, true, [], false);
    const slides = html.split('<div class="slide').slice(1).filter(s => s.includes('class="q-card"'));
    assert.ok(slides.length >= 2, `section slides: ${slides.length}`);
    for (const s of slides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, 'at most two 42 mm drawings on one slide');
    // Every question appears exactly once, in order, and the footers count the extra slide.
    assert.deepEqual([...html.matchAll(/<span class="q-num">(\d+)\.<\/span>/g)].map(m => m[1]), ['1', '2', '3', '4', '5']);
    const total = (html.match(/<span>\d+ \/ (\d+)<\/span>/) ?? [])[1];
    assert.equal(html.split('class="slide-footer"').length - 1, Number(total), 'the «n / total» footers agree with the slides drawn');
  });
  it('quiz slides: a group of three whose drawings would not fit continues on the next slide; every question appears once', () => {
    const q = (visual: boolean, i: number) => ({
      id: `q${i}`, type: 'multiple_choice', text: `${STEM} ${i}`, options: OPTIONS, correctAnswer: '130', points: 2, explanation: '',
      ...(visual ? { visual: FIG } : {}),
    });
    const z = quiz(true);
    z.questions = [q(true, 1), q(true, 2), q(true, 3), q(true, 4), q(true, 5), q(false, 6), q(true, 7)] as never;
    const html = buildQuizSlidesHTML(z, 'اختبار', meta, true, [], true);
    const slides = html.split('<div class="slide">').slice(1).filter(s => s.includes('class="q-card"'));
    assert.ok(slides.length > 3, `question slides: ${slides.length} (three per slide would be 3)`);
    for (const s of slides) assert.ok((s.match(/class="q-visual"/g) ?? []).length <= 2, 'at most two drawings on one slide');
    assert.deepEqual([...html.matchAll(/<span class="q-num">(\d+)<\/span>/g)].map(m => m[1]), ['1', '2', '3', '4', '5', '6', '7']);
    // The header range names the questions the slide holds, and the «n / total» footers agree with the slides drawn.
    const ranges = slides.map(s => (s.match(/class="slide-eyebrow">([^<]*)</) ?? [])[1]);
    let next = 1;
    slides.forEach((s, i) => {
      const n = (s.match(/class="q-card"/g) ?? []).length;
      assert.equal(ranges[i], n === 1 ? `الأسئلة ${next}–${next}` : `الأسئلة ${next}–${next + n - 1}`);
      next += n;
    });
    const total = (html.match(/<span>\d+ \/ (\d+)<\/span>/) ?? [])[1];
    assert.equal(html.split('class="slide-footer"').length - 1, Number(total));
  });
  it('a quiz with no drawing keeps its groups of three, as before', () => {
    const z = quiz(false);
    z.questions = Array.from({ length: 7 }, (_, i) => ({
      id: `q${i}`, type: 'multiple_choice', text: `${STEM} ${i}`, options: OPTIONS, correctAnswer: '130', points: 2, explanation: '',
    })) as never;
    const html = buildQuizSlidesHTML(z, 'اختبار', meta, true, [], true);
    const slides = html.split('<div class="slide">').slice(1).filter(s => s.includes('class="q-card"'));
    assert.deepEqual(slides.map(s => (s.match(/class="q-card"/g) ?? []).length), [3, 3, 1]);
    assert.deepEqual(slides.map(s => (s.match(/class="slide-eyebrow">([^<]*)</) ?? [])[1]), ['الأسئلة 1–3', 'الأسئلة 4–6', 'الأسئلة 7–7']);
    assert.equal(html.split('class="slide-footer"').length - 1, 1 + 3 + 1);
  });
  it('a section with no drawing stays one slide however long, as before', () => {
    const ws = worksheet(false);
    ws.sections[0]!.questions = Array.from({ length: 9 }, (_, i) => ({ text: `${STEM} ${i}`, options: OPTIONS, points: 2 })) as never;
    const html = buildWorksheetSlidesHTML(ws, 'ورقة', meta, true, [], false);
    assert.equal(html.split('<div class="slide').slice(1).filter(s => s.includes('class="q-card"')).length, 1);
  });
});

describe('what cannot draw it says it in words', () => {
  it('the Word quiz carries the alt line under the stem, not the unknown', async () => {
    const xml = documentXmlOf(await docx.Packer.toBuffer(buildQuizDocx(quiz(true), 'اختبار', meta, true, false, docx)));
    assert.ok(xml.includes('[رسم: '), 'the drawing is named');
    assert.ok(xml.indexOf('[رسم: ') > xml.indexOf('الشكل المجاور'));
    const bare = documentXmlOf(await docx.Packer.toBuffer(buildQuizDocx(quiz(false), 'اختبار', meta, true, false, docx)));
    assert.ok(!bare.includes('[رسم: '));
  });
  it('the class decks carry it in the question slide content', () => {
    const slideOf = (deck: { slides: { type: string; content?: string }[] }) => deck.slides.find(s => s.type === 'question' || s.type === 'challenge')!;
    const fromQuiz = slideOf(buildDeckFromQuiz(quiz(true), 'درس', true));
    assert.equal(fromQuiz.content, `${STEM}\n[رسم: ${ALT_AR}]`);
    const fromSheet = slideOf(buildDeckFromWorksheet(worksheet(true), 'درس', true));
    assert.equal(fromSheet.content, `${STEM}\n[رسم: ${ALT_AR}]`);
    const game = buildGameDeckFromQuiz(quiz(true), 'درس', true, { teamCount: 2 });
    assert.ok(game.slides.some(s => (s.content ?? '').includes(`[رسم: ${ALT_AR}]`)));
    // No drawing: the stem is untouched.
    assert.equal(slideOf(buildDeckFromQuiz(quiz(false), 'درس', true)).content, STEM);
  });
});
