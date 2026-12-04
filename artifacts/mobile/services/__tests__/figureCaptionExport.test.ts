/**
 * A figure's caption keeps its line break in the PDF export.
 *
 * Since the book-figure notes (PR 1, «Physics book figures can carry a
 * teacher-approved explanation»), an approved note puts its explanation, a
 * line break, then the book citation into `mediaCaption` (a figure slide of its
 * own) or `sideImageCaption` (the figure beside the rule or a revision slide).
 * HTML collapses a newline to a space, so without `white-space: pre-line` the
 * PDF ran the explanation straight into «كتاب الطالب · …» on one line.
 *
 * Run (from artifacts/mobile):
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/figureCaptionExport.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildDeckSlidesHTML } from '../deckSlidesHtml.ts';
import type { ActivitySlide, ClassroomActivity } from '../ai/AIService.ts';

const CAPTION = 'متجهان مرسومان رأسًا بذيل، والمحصلة من ذيل الأول إلى رأس الثاني.\nكتاب الطالب · الفصل الأول · صفحة ٢٢';

// The export draws a deck's first slide as its cover, whatever its type, so
// every fixture opens with one and the slide under test comes second.
const COVER: ActivitySlide = { slideNumber: 0, type: 'intro', title: 'جمع المتجهات', content: 'الفيزياء', durationSeconds: 0 };

function deck(slides: ActivitySlide[]): ClassroomActivity {
  slides = [COVER, ...slides];
  return {
    activityName: 'جمع المتجهات', activityType: 'lesson-slides', grade: 'الصف العاشر', subject: 'الفيزياء',
    lesson: 'جمع المتجهات', duration: 45, difficulty: 'standard', groupType: 'whole-class',
    learningObjective: '', materials: [], teacherPreparation: '', teacherNotes: [], answerKey: [],
    printables: [], assessment: '', extensionChallenge: '', slides,
  };
}

/** The declarations of one CSS rule in the document's style block. */
function rule(html: string, selector: string): string {
  const css = html.slice(0, html.lastIndexOf('</style>'));
  const at = css.indexOf(`${selector} {`) >= 0 ? css.indexOf(`${selector} {`) : css.indexOf(`${selector}{`);
  assert.ok(at >= 0, `probe: the stylesheet has a rule for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
}

describe('figure captions in the PDF export', () => {
  it('a figure slide of its own keeps the line between note and citation', () => {
    const html = buildDeckSlidesHTML(deck([{
      slideNumber: 1, type: 'media', title: 'من كتاب الطالب', content: CAPTION,
      mediaKind: 'image', mediaUrl: 'https://img.example/p022.png', mediaCaption: CAPTION, durationSeconds: 0,
    }]), true);
    assert.match(rule(html, '.deck-media-caption'), /white-space:\s*pre-line/);
    const markup = html.slice(html.lastIndexOf('</style>'));
    assert.match(markup, /class="deck-media-caption">[^<]*\n[^<]*كتاب الطالب/, 'the newline reaches the markup');
  });

  it('a figure beside a slide keeps it too', () => {
    const html = buildDeckSlidesHTML(deck([{
      slideNumber: 1, type: 'intro', title: 'القاعدة', content: '• المحصلة هي مجموع المتجهات',
      sideImageUrl: 'https://img.example/p022.png', sideImageCaption: CAPTION, durationSeconds: 0,
    }]), true);
    assert.match(rule(html, '.split-fig figcaption'), /white-space:\s*pre-line/);
    const markup = html.slice(html.lastIndexOf('</style>'));
    assert.match(markup, /<figcaption>[^<]*\n[^<]*كتاب الطالب/, 'the newline reaches the markup');
  });
});
