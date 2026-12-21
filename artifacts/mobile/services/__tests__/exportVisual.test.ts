/**
 * A drawing a worksheet or quiz question carries reaches the paper: printed as an inline SVG between
 * the question and its options, and named in words (never solved) in the text export. The saved
 * paper is read directly, so the print gate re-checks the figure instead of trusting it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, resolveFigure, type Figure } from '@workspace/figure';

import { buildQuizHTML, buildWorksheetHTML, questionVisualHTML } from '../exportHtml.ts';
import { formatQuizText, formatWorksheetText } from '../exportText.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';

const RAW = {
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
};
const FIG = resolveFigure(RAW)!;
const meta = { subject: 'الرياضيات', grade: 'الصف السابع' };
const STEM = 'في الشكل المجاور، جد قيمة س.';
const OPTIONS = ['أ) 40', 'ب) 130', 'ج) 50', 'د) 90'];

const worksheet = (visual: Figure | undefined): WorksheetOutput => ({
  instructions: 'أجب عن جميع الأسئلة.',
  sections: [{
    title: 'القسم الأول',
    questions: [{ text: STEM, options: OPTIONS, points: 2, ...(visual ? { visual } : {}) }],
  }],
  answerKey: [{ num: 1, answer: 'ب) 130' }],
}) as unknown as WorksheetOutput;

const quiz = (visual: Figure | undefined): QuizOutput => ({
  duration: 10,
  totalPoints: 2,
  questions: [{
    id: 'q1', type: 'multiple_choice', text: STEM, options: OPTIONS, correctAnswer: 'ب) 130', points: 2,
    ...(visual ? { visual } : {}),
  }],
}) as unknown as QuizOutput;

const count = (hay: string, needle: string) => hay.split(needle).length - 1;

describe('questionVisualHTML', () => {
  it('is an inline svg inside a .q-visual wrapper', () => {
    const html = questionVisualHTML(FIG, true);
    assert.match(html, /^<div class="q-visual">\s*<svg /);
    assert.match(html, /<\/svg>\s*<\/div>$/);
  });

  it('re-gates: an invalid figure prints nothing, not a broken picture', () => {
    assert.equal(questionVisualHTML({ kind: 'angles', rays: [], arcs: [] }, true), '');
    assert.equal(questionVisualHTML(undefined, true), '');
    assert.equal(questionVisualHTML('<script>alert(1)</script>', true), '');
  });

  it('refuses a figure whose label could carry markup, so nothing hostile is interpolated', () => {
    const inVertex = { ...RAW, vertex: '<script>alert(1)</script>' };
    const inRay = { ...RAW, rays: [{ deg: 0, label: '<script>' }, ...RAW.rays.slice(1)] };
    assert.equal(questionVisualHTML(inVertex, true), '');
    assert.equal(questionVisualHTML(inRay, true), '');
    // And the paper around it is still built, without a picture.
    const ws = worksheet(undefined);
    (ws.sections[0]!.questions[0] as unknown as { visual: unknown }).visual = inRay;
    const html = buildWorksheetHTML(ws, 'ورقة', meta, true, [], false);
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('class="q-visual"'));
  });
});

describe('a worksheet and a quiz with a drawing', () => {
  it('worksheet print puts the drawing between the question and its options', () => {
    const html = buildWorksheetHTML(worksheet(FIG), 'ورقة', meta, true, [], false);
    const text = html.indexOf('class="q-text');
    const visual = html.indexOf('class="q-visual"');
    const options = html.indexOf('class="q-options');
    assert.ok(text >= 0 && visual >= 0 && options >= 0);
    assert.ok(text < visual, 'question text, then the drawing');
    assert.ok(visual < options, 'the drawing, then the options');
    assert.equal(count(html, 'class="q-visual"'), 1);
  });

  it('quiz print puts the drawing between the question and its options', () => {
    const html = buildQuizHTML(quiz(FIG), 'اختبار', meta, true, [], false);
    const text = html.indexOf('class="q-text');
    const visual = html.indexOf('class="q-visual"');
    const options = html.indexOf('class="q-option');
    assert.ok(text >= 0 && visual >= 0 && options >= 0);
    assert.ok(text < visual, 'question text, then the drawing');
    assert.ok(visual < options, 'the drawing, then the options');
    assert.equal(count(html, 'class="q-visual"'), 1);
  });

  it('a question with no drawing prints exactly as before', () => {
    assert.ok(!buildWorksheetHTML(worksheet(undefined), 'ورقة', meta, true, [], false).includes('q-visual"'));
    assert.ok(!buildQuizHTML(quiz(undefined), 'اختبار', meta, true, [], false).includes('class="q-visual"'));
  });

  it('the answer key does not print the figure (the finished figure is a later slice)', () => {
    // One drawing, in the question; none added under the key.
    assert.equal(count(buildWorksheetHTML(worksheet(FIG), 'ورقة', meta, true, [], true), 'class="q-visual"'), 1);
    assert.equal(count(buildQuizHTML(quiz(FIG), 'اختبار', meta, true, [], true), 'class="q-visual"'), 1);
  });

  it('the text export names the drawing in words and never states the unknown', () => {
    const alt = figureAltText(FIG, 'ar');
    const ws = formatWorksheetText(worksheet(FIG), 'ورقة', meta, true, false);
    assert.equal(count(ws, alt), 1);
    const qz = formatQuizText(quiz(FIG), 'اختبار', meta, true, false);
    assert.equal(count(qz, alt), 1);
    // The unknown angle is 130; the alt text must not give it away (the options do list it, so look at the line itself).
    assert.ok(!alt.includes('130'));
    for (const out of [ws, qz]) {
      const line = out.split('\n').find(l => l.includes(alt))!;
      assert.ok(!line.includes('130'));
    }
  });

  it('an invalid stored drawing is left out of the text export', () => {
    const ws = worksheet(undefined);
    (ws.sections[0]!.questions[0] as unknown as { visual: unknown }).visual = { kind: 'angles', rays: [], arcs: [] };
    assert.ok(!formatWorksheetText(ws, 'ورقة', meta, true, false).includes('رسم'));
  });
});
