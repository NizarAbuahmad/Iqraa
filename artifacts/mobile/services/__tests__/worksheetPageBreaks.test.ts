/**
 * A worksheet section held together on one page moved there whole, leaving the
 * first page with a title and nothing else.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorksheetHTML } from '../exportHtml.ts';

const ws = {
  title: 'ورقة عمل', instructions: '',
  sections: [{ title: 'السؤال الأول', type: 'short_answer' as const, questions: [{ text: 'x = 1', points: 2 }] }],
  answerKey: [],
};

describe('worksheet page breaks', () => {
  const html = buildWorksheetHTML(ws, ws.title, { subject: 'الرياضيات', grade: 'الصف العاشر' }, true);

  it('lets a section run onto the next page, card by card', () => {
    assert.match(html, /class="section ws-section"/);
    assert.match(html, /\.ws-section \{ break-inside: auto; \}/);
    assert.match(html, /\.q-card \{[^}]*break-inside: avoid/);
  });

  it('keeps a section heading with its first question', () => {
    assert.match(html, /\.ws-section \.sec-band \{ break-after: avoid; \}/);
  });
});
