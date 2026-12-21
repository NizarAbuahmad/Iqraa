/**
 * buildDeckSlidesHTML (deckSlidesHtml.ts) — the Slides Maker deck's PDF export.
 *
 * What this guards: the export must render the ACTUAL deck the teacher
 * built and edited, not a generic summary derived from something else. It
 * used to call buildLessonPlanSlidesHTML(plan, ...), which re-derived a
 * fixed 6-slide outline from the lesson plan alone — ignoring the graph
 * slide, the verification badges, and any per-slide edit. These tests pin
 * the deck's own content (titles, math, verification state) into the HTML.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildDeckSlidesHTML } from '../deckSlidesHtml.ts';
import { visualForExport } from '../deckVisuals.ts';
import { DECK_THEMES, DECK_THEME_ORDER } from '../deckTheme.ts';
import type { ActivitySlide, ClassroomActivity } from '../ai/AIService.ts';



/**
 * Drop the U+2066/U+2069 directional isolates the exporter adds around Latin
 * and maths runs, so an assertion can talk about the text a reader sees
 * rather than the invisible marks that hold it in order.
 */
function stripIsolates(html: string): string {
  return html.replace(/[\u2066\u2069]/g, '');
}

// The document carries a <style> block naming every class, so searching or
// counting across the whole file hits the CSS rule too \u2014 `doesNotMatch` on a
// class name can never pass against the full document. Assertions about what
// actually *rendered* have to look at the markup only.
const markup = (html: string) => html.slice(html.lastIndexOf('</style>'));

/** The markup of each printed page, in order (the title page first). */
const slidePages = (markupHtml: string) => markupHtml.split(/<div class="deck-slide(?=[" ])/).slice(1);

function deck(slides: ActivitySlide[]): ClassroomActivity {
  return {
    activityName: 'الاشتقاق',
    activityType: 'lesson-slides',
    grade: 'الصف العاشر',
    subject: 'الرياضيات',
    lesson: 'الاشتقاق',
    duration: 45,
    difficulty: 'standard',
    groupType: 'whole-class',
    learningObjective: '',
    materials: [],
    teacherPreparation: '',
    teacherNotes: [],
    answerKey: [],
    printables: [],
    assessment: '',
    extensionChallenge: '',
    slides,
  };
}

const titleSlide: ActivitySlide = {
  slideNumber: 1, type: 'intro', title: 'الاشتقاق',
  content: 'الرياضيات · الصف العاشر\n\nملخص الدرس', durationSeconds: 0,
};

describe('buildDeckSlidesHTML — structure', () => {
  it('emits one .deck-slide per slide, in order', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'intro', title: 'الفكرة 1', content: 'نص', durationSeconds: 0 },
    ]), true);
    assert.equal((html.match(/class="deck-slide/g) ?? []).length, 2);
  });

  it('page numbers reflect the deck size, not a fixed count', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide]), true);
    assert.match(html, /1 \/ 1/);
  });
});

/**
 * Attribution is a licence condition, not decoration. Unsplash requires
 * photographer credit, CC-BY requires it by name, VOA asks for it — and this
 * exporter carried `mediaCaption` to the hero slides and then dropped it,
 * emitting `alt=""` as well, so every hero photo reached the PDF uncredited.
 * A silently-missing credit is a breach that looks exactly like a clean slide,
 * which is why it survived so long and why it is pinned here.
 */
describe('buildDeckSlidesHTML — media attribution', () => {
  const credit = 'Photo by Jane Roe on Unsplash';
  const withPhoto: ActivitySlide = {
    ...titleSlide,
    mediaUrl: 'https://images.example/photo.jpg',
    mediaCaption: credit,
  };

  it('renders the credit on a title slide that has a photo', () => {
    const html = markup(stripIsolates(buildDeckSlidesHTML(deck([withPhoto]), true)));
    assert.match(html, /deck-hero-credit/);
    assert.ok(html.includes(credit), 'the credit text itself must reach the PDF');
  });

  it('renders the credit on a divider slide too', () => {
    const html = markup(stripIsolates(buildDeckSlidesHTML(deck([
      titleSlide,
      { ...withPhoto, slideNumber: 2, type: 'divider', title: 'الوحدة 2' },
    ]), true)));
    assert.ok(html.includes(credit));
  });

  it('links the photographer and Unsplash when the slide carries the credit links', () => {
    const linked: ActivitySlide = {
      ...withPhoto,
      mediaCaption: '📷 Photo by Jane Roe on Unsplash',
      mediaCredit: {
        photographer: 'Jane Roe',
        photographerUrl: 'https://unsplash.com/@jane?utm_source=iqraa&utm_medium=referral',
        unsplashUrl: 'https://unsplash.com/photos/abc?utm_source=iqraa&utm_medium=referral',
      },
    };
    const html = markup(stripIsolates(buildDeckSlidesHTML(deck([linked]), false)));
    assert.match(html, /<a href="https:\/\/unsplash\.com\/@jane\?utm_source=iqraa&amp;utm_medium=referral"[^>]*>Jane Roe<\/a>/);
    assert.match(html, /<a href="https:\/\/unsplash\.com\/photos\/abc[^"]*"[^>]*>Unsplash<\/a>/);
  });

  it('drops the links when the caption was edited after generation', () => {
    const edited: ActivitySlide = {
      ...withPhoto,
      mediaCaption: 'My own caption',
      mediaCredit: {
        photographer: 'Jane Roe',
        photographerUrl: 'https://unsplash.com/@jane',
        unsplashUrl: 'https://unsplash.com/photos/abc',
      },
    };
    const html = markup(stripIsolates(buildDeckSlidesHTML(deck([edited]), false)));
    assert.doesNotMatch(html, /<a href/);
    assert.ok(html.includes('My own caption'));
  });

  it('describes the image to a screen reader instead of alt=""', () => {
    const html = markup(buildDeckSlidesHTML(deck([withPhoto]), true));
    assert.doesNotMatch(html, /class="deck-hero-img"[^>]*alt=""/);
  });

  it('emits no empty credit element when there is no caption', () => {
    const html = markup(buildDeckSlidesHTML(deck([
      { ...titleSlide, mediaUrl: 'https://images.example/photo.jpg' },
    ]), true));
    assert.doesNotMatch(html, /deck-hero-credit/);
  });
});

describe('buildDeckSlidesHTML — math rendering', () => {
  it('renders an equation line as structured HTML, not flat text', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'challenge', title: 'مثال 1', content: '3x^4 - 2x + 7', durationSeconds: 60 },
    ]), true);
    assert.match(html, /<sup>4<\/sup>/);
  });

  it('leaves prose lines as plain escaped text', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'intro', title: 'تمهيد', content: 'اسأل الطلبة عن رأيهم', durationSeconds: 0 },
    ]), true);
    assert.match(html, /اسأل الطلبة عن رأيهم/);
    assert.doesNotMatch(html, /class="mfrac"/);
  });
});

describe('buildDeckSlidesHTML — verification badge', () => {
  it('shows the symbolic shield and the computed evidence, prettified', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'challenge', title: 'مثال 1', content: 'f(x) = x³',
        answer: "f'(x) = 3x²", durationSeconds: 60,
        verified: true, verifiedBy: 'symbolic', computedAnswer: '3*x**2',
      },
    ]), true);
    assert.match(html, /تم التحقق من الإجابة رياضيًا/);
    assert.match(html, /3x<sup>2<\/sup>/, 'evidence line is prettified and math-rendered');
  });

  it('shows the bank label, not a false machine-verified claim', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'challenge', title: 'مثال 1', content: 'حل: x = 5',
        answer: 'x = 5', durationSeconds: 60, verified: true, verifiedBy: 'bank',
      },
    ]), true);
    assert.match(html, /من بنك الأسئلة المُراجَع/);
    assert.doesNotMatch(html, /تم التحقق من الإجابة رياضيًا/);
  });

  it('shows no badge at all for an unverified example — silence, not a false negative', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'challenge', title: 'مثال 1', content: 'س', answer: 'ص', durationSeconds: 60 },
    ]), true);
    assert.doesNotMatch(html, /من بنك الأسئلة المُراجَع/);
    assert.doesNotMatch(html, /تم التحقق من الإجابة رياضيًا/);
  });
});

describe('buildDeckSlidesHTML — media slide', () => {
  it('renders the image and caption for an image media slide', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'media', title: '🖼️ صورة', content: 'caption',
        mediaKind: 'image', mediaUrl: 'https://images.unsplash.com/photo-1.jpg',
        mediaCaption: '📷 A. Photographer · Unsplash', durationSeconds: 0,
      },
    ]), true);
    assert.match(html, /src="https:\/\/images\.unsplash\.com\/photo-1\.jpg"/);
    // The caption's Latin runs carry directional isolates on an RTL page, so
    // assert the credit's content survives rather than its exact byte form —
    // the src above is the one that must stay isolate-free.
    assert.match(stripIsolates(html), /📷 A\. Photographer · Unsplash/);
  });

  it('renders a video media slide as a real clickable link, not an image', () => {
    // A video can't play in a PDF — the link is the deliverable, and it has
    // to survive both on screen (clickable) and on paper (readable URL).
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'media', title: 'فيديو', content: 'فيديو خارجي — راجعه قبل العرض',
        mediaKind: 'video', mediaUrl: 'https://youtu.be/dQw4w9WgXcQ',
        mediaCaption: 'شرح الاشتقاق — قناة الرياضيات', durationSeconds: 0,
      },
    ]), true);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /<a class="deck-video-link"[^>]*href="https:\/\/youtu\.be\/dQw4w9WgXcQ"/);
    assert.match(html, /شاهد الفيديو/);
    // The export has no player to read a title off, so mediaCaption (what the
    // video IS) and content (the preview warning) must BOTH survive — the
    // presenter can drop the title because the embed shows it, this can't.
    assert.match(html, /شرح الاشتقاق — قناة الرياضيات/);
    assert.match(html, /deck-video-note">فيديو خارجي — راجعه قبل العرض/);
    // The bare URL prints too, for the paper case where a link can't be clicked.
    assert.match(stripIsolates(html), /deck-video-url">https:\/\/youtu\.be\/dQw4w9WgXcQ/);
    // …and it prints as ONE isolated unit. Left to the general run detection
    // it would be cut at the "://" and the scheme could swap sides with the
    // host on an RTL page — a URL nobody can retype.
    assert.match(html, /deck-video-url">\u2066https:\/\/youtu\.be\/dQw4w9WgXcQ\u2069</);
  });

  it('renders an audio media slide as a real clickable link, not an image', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'media', title: '\u062a\u0633\u062c\u064a\u0644 \u0635\u0648\u062a\u064a', content: '\u0645\u0644\u0627\u062d\u0638\u0629 \u0635\u0648\u062a\u064a\u0629',
        mediaKind: 'audio', mediaUrl: 'https://example.com/note.mp3',
        mediaCaption: '\u0634\u0631\u062d \u0627\u0644\u0645\u0639\u0644\u0645', durationSeconds: 0,
      },
    ]), true);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /<a class="deck-video-link"[^>]*href="https:\/\/example\.com\/note\.mp3"/);
    assert.match(html, /\u0627\u0633\u062a\u0645\u0639 \u0644\u0644\u062a\u0633\u062c\u064a\u0644/);
    assert.match(html, /\u0634\u0631\u062d \u0627\u0644\u0645\u0639\u0644\u0645/);
    assert.match(stripIsolates(html), /deck-video-url">https:\/\/example\.com\/note\.mp3/);
  });

  it('renders a document media slide as a real clickable link, not an image', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'media', title: 'مستند', content: 'ورقة عمل',
        mediaKind: 'document', mediaUrl: 'https://example.com/handout.pdf',
        mediaCaption: 'ورقة عمل الوحدة الثانية', durationSeconds: 0,
      },
    ]), true);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /<a class="deck-video-link"[^>]*href="https:\/\/example\.com\/handout\.pdf"/);
    assert.match(html, /افتح المستند/);
    assert.match(html, /ورقة عمل الوحدة الثانية/);
    assert.match(stripIsolates(html), /deck-video-url">https:\/\/example\.com\/handout\.pdf/);
  });
});

describe('buildDeckSlidesHTML — graph slide', () => {
  it('draws the curve instead of apologising for it', () => {
    // This used to assert the opposite: that the export printed the equation
    // as text beside a note saying the graph was interactive inside the app.
    // That note WAS the bug — the most valuable picture in a maths deck was
    // missing from the file that goes on the projector.
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'graph', title: '📈 الرسم البياني', content: 'الاشتقاق', graphCommands: ['f(x)=x^2'], durationSeconds: 0 },
    ]), true);
    assert.match(html, /f\(x\)=x\^2/);
    assert.match(html, /<svg/);
    assert.match(html, /<polyline/);
    assert.doesNotMatch(html, /الرسم البياني تفاعلي داخل التطبيق/);
  });

  it('keeps the note when the command is outside the plottable subset', () => {
    // Circle(...) is a real GeoGebra command this build cannot sample. The
    // honest output is the equation plus the note — never a guessed curve.
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'graph', title: '📈 الرسم البياني', content: 'الدائرة', graphCommands: ['Circle((0,0),3)'], durationSeconds: 0 },
    ]), true);
    assert.match(html, /الرسم البياني تفاعلي داخل التطبيق/);
    assert.doesNotMatch(html, /<polyline/);
  });
});

describe('buildDeckSlidesHTML — a check that carries its own figure', () => {
  it('draws the curves on a challenge slide, not only on graph slides', () => {
    // A check whose stem says «في الرسم البياني الظاهر…» now carries the
    // commands for that figure. The printed deck has to draw it for the same
    // reason the projected one does: without it the question is unanswerable.
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'challenge', title: '✋ تحقّق سريع 1',
        content: 'في الرسم البياني الظاهر: y = x + 1 و y = -x + 3. أوجدوا نقطة التقاطع.',
        answer: '(1 ، 2)', graphCommands: ['y=x + 1', 'y=-x + 3'], durationSeconds: 60,
      },
    ]), true);
    assert.match(html, /<polyline/);
  });

  it('draws them on a question slide too', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'question', title: '✋ تحقّق سريع 1',
        content: 'من الرسم البياني الظاهر y = 2x - 3، ما قيمة الميل؟',
        options: ['2', '-3', '3', '-2'], correctIndex: 0,
        graphCommands: ['y=2x-3'], durationSeconds: 45,
      },
    ]), true);
    assert.match(html, /<polyline/);
  });
});

describe('buildDeckSlidesHTML — typography', () => {
  it('loads the app’s real typefaces and uses them, with Arial only as fallback', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide]), true);
    assert.match(html, /fonts\.googleapis\.com\/css2\?family=Almarai[^"]*Readex\+Pro/);
    // Body copy in Almarai, headings in Readex Pro — the split the on-screen UI
    // makes (app/_layout.tsx loads exactly those two). The export named Cairo
    // until 2026-10-08, which the app never loads, so headings differed.
    assert.match(html, /body \{ font-family: 'Almarai'/);
    assert.match(html, /\.deck-title-main[^}]*\{ font-family: 'Readex Pro'|font-family: 'Readex Pro'[^}]*\}/);
    assert.doesNotMatch(html, /Cairo/);
    // Arial must survive as the offline fallback, not disappear entirely.
    assert.match(html, /'Almarai','Arial'/);
  });
});

describe('buildDeckSlidesHTML — print fidelity', () => {
  it('keeps backgrounds when printed', () => {
    // Chrome/Safari drop every background colour and image in print unless
    // this is set, which turned the dark deck into white pages with white
    // text on them. The whole export is a dark deck, so this is not optional.
    const html = buildDeckSlidesHTML(deck([titleSlide]), true);
    assert.match(html, /print-color-adjust: exact/);
    assert.match(html, /-webkit-print-color-adjust: exact/);
  });
});

describe('buildDeckSlidesHTML — hero backgrounds (title + divider)', () => {
  it('renders the title slide as a flat gradient when no photo was fetched', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide]), true);
    assert.doesNotMatch(html, /<img class="deck-hero-img"/);
  });

  it('renders a full-bleed photo behind the title when mediaUrl is set', () => {
    const withPhoto: ActivitySlide = { ...titleSlide, mediaUrl: 'https://images.unsplash.com/photo-1.jpg' };
    const html = buildDeckSlidesHTML(deck([withPhoto]), true);
    assert.match(html, /class="deck-hero-img" src="https:\/\/images\.unsplash\.com\/photo-1\.jpg"/);
    assert.match(html, /deck-hero-gradient/);
  });

  it('renders a divider slide as a flat accent panel with no photo', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'divider', title: 'الاشتقاق', content: 'لنبدأ الشرح', durationSeconds: 0 },
    ]), true);
    assert.match(html, /deck-divider-slide/);
    assert.match(html, /لنبدأ الشرح/);
    assert.doesNotMatch(html, /<img class="deck-hero-img"/);
  });

  it('renders a divider slide with a background photo when mediaUrl is set', () => {
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'divider', title: 'الاشتقاق', content: 'لنبدأ الشرح', durationSeconds: 0,
        mediaUrl: 'https://images.unsplash.com/photo-2.jpg',
      },
    ]), true);
    assert.match(html, /class="deck-hero-img" src="https:\/\/images\.unsplash\.com\/photo-2\.jpg"/);
  });
});

describe('buildDeckSlidesHTML — a visual on a non-graph slide', () => {
  it('draws a chart attached to a content slide', () => {
    // Visuals were only ever wired into the graph branch, so a chart on a
    // content slide reached neither export. Any slide may carry one.
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'intro', title: '📊 البيانات', content: 'الميزانية',
        durationSeconds: 0,
        visual: {
          kind: 'chart', chartType: 'bar',
          categories: ['السكن', 'الطعام', 'النقل'], values: [200, 150, 50],
        },
      },
    ]), true);
    assert.match(html, /<svg/);
    // The 📊 heading now draws a bars icon of its own, so count the bars in the
    // chart itself rather than every rect on the page.
    const plot = html.slice(html.indexOf('class="deck-plot"'));
    assert.equal((plot.match(/<rect/g) ?? []).length, 3);
    assert.match(html, /السكن/);
  });

  it('omits a block kind it does not know rather than throwing', () => {
    // The open-union contract, exercised through the real renderer.
    const html = buildDeckSlidesHTML(deck([
      titleSlide,
      {
        slideNumber: 2, type: 'intro', title: 'x', content: 'y', durationSeconds: 0,
        visual: { kind: 'flow' } as never,
      },
    ]), true);
    assert.doesNotMatch(html, /<svg/);
  });
});

describe('buildDeckSlidesHTML — whole-class MCQ slides', () => {
  const question = {
    slideNumber: 2, type: 'question' as const,
    title: '✋ تحقّق سريع 1',
    content: 'ما مشتقة الاقتران f(x) = x²؟',
    options: ['x', '2x', 'x²', '2'],
    correctIndex: 1,
    verified: true,
    verifiedBy: 'symbolic' as const,
    durationSeconds: 45,
  };

  it('prints the options — before this they existed only on screen', () => {
    // The slide asks the class to answer by letter. Falling through to the
    // generic content renderer printed the stem and no letters to answer with.
    const html = buildDeckSlidesHTML(deck([titleSlide, question]), true);
    assert.match(html, /deck-option/);
    ['أ', 'ب', 'ج', 'د'].forEach(letter => {
      assert.match(html, new RegExp(`deck-option-letter[^>]*>${letter}<`));
    });
    assert.match(html, /2x/);
  });

  it('asks first with nothing marked, then marks the correct option, and only that one', () => {
    // The PDF is projected to the class: the answer waits for the next page.
    const [ask, answer] = slidePages(markup(buildDeckSlidesHTML(deck([titleSlide, question]), true))).slice(1);
    assert.ok(ask && answer, 'the question is printed twice');
    assert.doesNotMatch(ask!, /deck-option-correct|deck-option-tick|deck-verified/);
    assert.equal((answer!.match(/deck-option-correct/g) ?? []).length, 1);
    assert.equal((answer!.match(/deck-option-tick/g) ?? []).length, 1);
    assert.match(answer!, /deck-verified/);
    for (const page of [ask!, answer!]) {
      assert.equal((page.match(/deck-option-letter/g) ?? []).length, 4, 'one row per option');
    }
  });

  it('uses Latin response letters in an English deck', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, question]), false);
    assert.match(html, /deck-option-letter[^>]*>A</);
    assert.doesNotMatch(html, /deck-option-letter[^>]*>أ</);
  });

  it('reports how the key was checked, without overclaiming', () => {
    const symbolic = buildDeckSlidesHTML(deck([titleSlide, question]), true);
    assert.match(symbolic, /SymPy|رياضيًا/);

    const bank = buildDeckSlidesHTML(
      deck([titleSlide, { ...question, verifiedBy: 'bank' as const }]), true,
    );
    assert.match(bank, /بنك الأسئلة/);
    assert.doesNotMatch(bank, /SymPy/);

    const unverified = markup(buildDeckSlidesHTML(
      deck([titleSlide, { ...question, verified: false, verifiedBy: undefined }]), true,
    ));
    assert.doesNotMatch(unverified, /deck-verified/);
  });
});

describe('buildDeckSlidesHTML — slide layouts', () => {
  const base: ActivitySlide = {
    slideNumber: 2, type: 'intro', title: 'الفكرة', content: '', durationSeconds: 0,
  };
  const render = (slide: ActivitySlide) =>
    markup(buildDeckSlidesHTML(deck([titleSlide, slide]), true));

  it('draws a statement as one display line, not a bullet card', () => {
    const html = render({ ...base, layout: 'statement', content: 'الكسر جزء من كلّ' });
    assert.match(html, /deck-statement-text/);
    assert.match(stripIsolates(html), /الكسر جزء من كلّ/);
    assert.doesNotMatch(html, /deck-card/);
  });

  it('draws a stat as a figure over its label', () => {
    const html = render({
      ...base, layout: 'stat', stat: { value: '٩٫٨', label: 'تسارع الجاذبية', source: 'الكتاب' },
    });
    assert.match(html, /deck-stat-value/);
    assert.match(stripIsolates(html), /٩٫٨/);
    assert.match(stripIsolates(html), /تسارع الجاذبية/);
    assert.match(stripIsolates(html), /الكتاب/);
  });

  it('omits the source line when there is none', () => {
    const html = render({ ...base, layout: 'stat', stat: { value: '3', label: 'قوانين نيوتن' } });
    assert.doesNotMatch(html, /deck-stat-source/);
  });

  it('draws a comparison as two titled columns', () => {
    const html = render({
      ...base, layout: 'compare',
      compare: { leftTitle: 'قبل', left: ['بطيء'], rightTitle: 'بعد', right: ['أسرع', 'أوضح'] },
    });
    assert.equal((html.match(/deck-compare-col/g) ?? []).length, 2);
    assert.equal((html.match(/deck-compare-item/g) ?? []).length, 3);
    assert.match(stripIsolates(html), /قبل/);
    assert.match(stripIsolates(html), /أوضح/);
  });

  it('numbers the steps rather than bulleting them', () => {
    const html = render({ ...base, layout: 'steps', content: '• اقرأ\n• احسب\n• تحقّق' });
    assert.equal((html.match(/deck-step-num/g) ?? []).length, 3);
    assert.match(html, />1</);
    assert.match(html, />3</);
    assert.doesNotMatch(html, /deck-card/);
  });

  it('falls back to the ordinary slide when a layout has no data to draw', () => {
    // Half a comparison on a wall in front of a class is worse than a plain
    // slide, so `resolveSlideLayout` refuses and the chain carries on.
    const html = render({
      ...base, layout: 'compare', content: '• سطر\n• سطر',
      compare: { leftTitle: 'قبل', left: [], rightTitle: 'بعد', right: ['أسرع'] },
    });
    assert.doesNotMatch(html, /deck-compare-col/);
    assert.match(html, /deck-card/);
  });

  it('renders a layout it has never heard of as an ordinary slide', () => {
    const html = render({ ...base, layout: 'hologram' as never, content: '• سطر\n• سطر آخر' });
    assert.match(html, /deck-card/);
  });

  it('leaves every slide without a layout exactly as it was', () => {
    const plain: ActivitySlide = { ...base, content: '• سطر\n• سطر آخر' };
    const before = markup(buildDeckSlidesHTML(deck([titleSlide, plain]), true));
    assert.match(before, /deck-card/);
    assert.doesNotMatch(before, /deck-statement|deck-stat-value|deck-compare-col|deck-step-num/);
  });
});

import { fitBodyPx } from '../deckSlidesHtml.ts';

describe('buildDeckSlidesHTML — projector legibility', () => {
  const body = (content: string) => ({
    slideNumber: 2, type: 'intro' as const, title: '💡 أفكار الدرس', content, durationSeconds: 0,
  });
  const render = (content: string) => markup(buildDeckSlidesHTML(deck([titleSlide, body(content)]), true));

  it('prints the footer at a size a projector can resolve', () => {
    const css = buildDeckSlidesHTML(deck([titleSlide]), true);
    const size = css.match(/\.deck-footer span \{ font-size:(\d+)px/);
    assert.ok(size, 'footer span rule not found');
    assert.ok(Number(size![1]) >= 12, `footer text is ${size![1]}px`);
  });

  it('sizes a sparse slide up and centres it', () => {
    const html = render('• طريقة التعويض');
    assert.match(html, /deck-body deck-fit" style="--fit:36px"/);
  });

  it('leaves a full slide at the original size', () => {
    const long = Array.from({ length: 7 }, (_, i) => `• ${'كلمة '.repeat(14)}${i}`).join('\n');
    const html = render(long);
    assert.doesNotMatch(html, /deck-fit/);
  });

  it('does not enlarge a slide that carries a plot', () => {
    const html = markup(buildDeckSlidesHTML(deck([titleSlide, {
      slideNumber: 2, type: 'intro', title: 'منحنى', content: '• سطر', durationSeconds: 0,
      graphCommands: ['f(x)=x^2'],
    }]), true));
    // Whether the figure is drawn depends on the visual resolver; the claim is
    // only that a slide with a plot never takes the sized-up layout.
    if (/deck-plot/.test(html)) assert.doesNotMatch(html, /deck-fit/);
  });
});

describe('fitBodyPx', () => {
  it('gives a one-liner the largest size', () => {
    assert.equal(fitBodyPx(['• 0 أو 1 أو 2']), 36);
  });

  it('steps down as the text grows, never below the original 26', () => {
    const lines = (n: number, w: number) => Array.from({ length: n }, () => `• ${'ك'.repeat(w)}`);
    const sizes = [fitBodyPx(lines(2, 40)), fitBodyPx(lines(4, 60)), fitBodyPx(lines(7, 90)), fitBodyPx(lines(30, 120))];
    for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i]! <= sizes[i - 1]!, `${sizes}`);
    assert.equal(sizes[sizes.length - 1], 26);
    assert.ok(sizes.every(s => s >= 26));
  });

  it('ignores blank lines', () => {
    assert.equal(fitBodyPx(['', '  ']), 26);
  });
});

describe('buildDeckSlidesHTML — a worked example’s answer chain', () => {
  const example = (answer: string): ActivitySlide => ({
    slideNumber: 2, type: 'challenge', title: 'مثال 1', content: 'y = 2x−5 و y = x²−5x+7',
    durationSeconds: 60, answer,
  });
  const render = (answer: string) => markup(buildDeckSlidesHTML(deck([titleSlide, example(answer)]), true));

  it('numbers the working one step per row and sets the result apart', () => {
    const html = render('2x−5 = x²−5x+7 → x²−7x+12=0 → x=3 أو x=4');
    assert.equal((html.match(/class="deck-working-row"/g) ?? []).length, 2);
    assert.match(html, /deck-working-num[^>]*>1</);
    assert.match(html, /deck-working-num[^>]*>2</);
    assert.match(html, /class="deck-eq deck-final"/);
    assert.match(stripIsolates(html), /deck-final[^>]*>x=3 أو x=4</);
  });

  it('keeps an answer with no working as the one line it was', () => {
    const html = render('x=4 أو x=3');
    assert.doesNotMatch(html, /deck-working|deck-final/);
    assert.match(stripIsolates(html), /class="deck-eq">x=4 أو x=3</);
  });

  it('keeps a reaction on one line — an arrow is not always working', () => {
    assert.doesNotMatch(render('N₂ + 3H₂ → 2NH₃'), /deck-working-row/);
  });
});

describe('buildDeckSlidesHTML — teacher notes pages', () => {
  // Neither export carried a word of the `teacher` blocks until 2026-10-09.
  const noted: ActivitySlide = {
    slideNumber: 2, type: 'challenge', title: 'مثال 1', content: 'أوجد الميل', durationSeconds: 60,
    hint: 'استخدم القانون', teacher: { expectedAnswer: 'm = 2', teachingTips: 'اطلب الخطوة الأولى' },
  };

  it('appends the notes after the slides, labelled, without adding a slide', () => {
    const html = markup(buildDeckSlidesHTML(deck([titleSlide, noted]), true));
    assert.equal((html.match(/class="deck-slide/g) ?? []).length, 2);
    assert.ok(html.lastIndexOf('class="deck-slide') < html.indexOf('class="notes-pages"'));
    assert.match(html, /ملاحظات المعلّم/);
    assert.match(html, /notes-title">2 · مثال 1/);
    assert.match(html, /notes-label">تلميح<\/p><p class="notes-text">استخدم القانون/);
    assert.match(html, /الإجابة المتوقعة/);
  });

  it('prints no notes section for a deck with nothing for the teacher', () => {
    const html = markup(buildDeckSlidesHTML(deck([titleSlide]), true));
    assert.doesNotMatch(html, /notes-pages/);
  });
});

describe('buildDeckSlidesHTML — multi-line stems', () => {
  it('keeps each line of a question or example on its own line', () => {
    // HTML collapses newlines, so the whole stem as one block printed a
    // two-line problem as one run-on line the projector had shown as two.
    const html = markup(buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'challenge', title: 'مثال', content: 'المعطيات: نقطتان\nأوجد الميل', durationSeconds: 60 },
      { slideNumber: 3, type: 'question', title: 'سؤال', content: 'السطر الأول\nالسطر الثاني', options: ['أ', 'ب'], correctIndex: 0, durationSeconds: 45 },
    ]), true));
    assert.match(html, /deck-line">المعطيات: نقطتان<\/div><div class="deck-line">أوجد الميل/);
    assert.match(html, /deck-line">السطر الأول<\/div><div class="deck-line">السطر الثاني/);
  });
});

/**
 * ارسم's curve is its answer. The live deck holds it back until «أظهر
 * الإجابة» (`visualOnReveal`); the exports have no reveal, so they draw it
 * only where the slide prints its answer too — beside the answer, not under
 * the question.
 */
describe('a visualOnReveal plot in the exports', () => {
  const plot = { kind: 'plot' as const, series: [{ label: 'y = x', points: [{ x: -1, y: -1 }, { x: 0, y: 0 }, { x: 1, y: 1 }] }] };
  const graphQ = (answer?: string, type: ActivitySlide['type'] = 'challenge'): ActivitySlide => ({
    slideNumber: 2, type, title: 'سؤال 1', content: 'ارسم y = x', durationSeconds: 0,
    visual: plot, visualOnReveal: true, ...(answer ? { answer } : {}),
  } as ActivitySlide);

  it('is not drawn on a question face with no answer', () => {
    assert.doesNotMatch(markup(buildDeckSlidesHTML(deck([titleSlide, graphQ()]), true)), /<svg/);
    assert.doesNotMatch(markup(buildDeckSlidesHTML(deck([titleSlide, graphQ(undefined, 'intro')]), true)), /<svg/);
  });

  it('is drawn inside the answer card when the slide prints the answer', () => {
    const html = markup(buildDeckSlidesHTML(deck([titleSlide, graphQ('(0 ، 0)')]), true));
    assert.match(html, /<svg/);
    assert.ok(html.indexOf('deck-answer-label') < html.indexOf('<svg'), 'the curve sits in the answer card, not under the question');
  });

  it('visualForExport (the pptx gate) follows the same rule', () => {
    assert.equal(visualForExport(graphQ()), null);
    assert.equal(visualForExport(graphQ(undefined, 'intro')), null);
    assert.equal(visualForExport(graphQ('(0 ، 0)'))?.kind, 'plot');
    assert.equal(visualForExport({ ...graphQ(), visualOnReveal: undefined })?.kind, 'plot');
  });

  it('is not drawn on the ask page of a challenge that has an answer', () => {
    const [ask, answer] = slidePages(markup(buildDeckSlidesHTML(deck([titleSlide, graphQ('(0 ، 0)')]), true))).slice(1);
    assert.doesNotMatch(ask!, /<svg/);
    assert.match(answer!, /<svg/);
    // The PowerPoint gate, on its ask slide.
    assert.equal(visualForExport(graphQ('(0 ، 0)'), false), null);
    assert.equal(visualForExport({ ...graphQ('(0 ، 0)'), visualOnReveal: undefined }, false)?.kind, 'plot');
  });
});

describe('buildDeckSlidesHTML — a challenge holds its answer for the next page', () => {
  const example: ActivitySlide = {
    slideNumber: 2, type: 'challenge', title: 'مثال', content: 'جد قيمة x: 2x = 6',
    answer: 'x = 3', verified: true, verifiedBy: 'symbolic', computedAnswer: '3', durationSeconds: 0,
  };

  it('prints the stem alone, then the same slide with its answer, both numbered 2', () => {
    const pages = slidePages(markup(buildDeckSlidesHTML(deck([titleSlide, example]), true)));
    assert.equal(pages.length, 3, 'title, ask, answer');
    const [, ask, answer] = pages;
    for (const page of [ask!, answer!]) {
      assert.match(page, /2x = 6/);
      assert.match(page, /2 \/ 2/, 'the answer page keeps the slide number');
    }
    // Nothing that gives the answer away on the ask page, the verifier's own
    // computed value included.
    assert.doesNotMatch(ask!, /deck-answer|deck-verified|deck-evidence|x = 3/);
    assert.match(answer!, /deck-answer-label/);
    assert.match(answer!, /x = 3/);
    assert.match(answer!, /deck-evidence/);
  });

  it('a challenge with no answer, and every other slide, is printed once', () => {
    const { answer: _a, ...bare } = example;
    const pages = slidePages(markup(buildDeckSlidesHTML(deck([
      titleSlide,
      bare as ActivitySlide,
      { slideNumber: 3, type: 'summary', title: 'الخلاصة', content: '• أ', durationSeconds: 0 },
    ]), true)));
    assert.equal(pages.length, 3);
  });
});

describe('buildDeckSlidesHTML — themes', () => {
  const themed = (over: Partial<ClassroomActivity>) => ({ ...deck([titleSlide]), ...over });
  const withDivider: ActivitySlide[] = [
    titleSlide,
    { slideNumber: 2, type: 'divider', title: 'فاصل', content: 'قسم', durationSeconds: 0 },
    { slideNumber: 3, type: 'summary', title: 'الخلاصة', content: '• أ\n• ب', durationSeconds: 0 },
  ];

  it('draws a maths deck in the ocean theme without being asked', () => {
    const html = buildDeckSlidesHTML({ ...deck(withDivider), subject: 'الرياضيات' }, true);
    assert.match(html, new RegExp(DECK_THEMES.ocean.bg, 'i'));
    assert.match(html, new RegExp(DECK_THEMES.ocean.primary, 'i'));
    assert.doesNotMatch(html, new RegExp(DECK_THEMES.iqraa.bg, 'i'), 'no cream leaking into an ocean deck');
  });

  it('a theme the deck carries wins over its subject', () => {
    const html = buildDeckSlidesHTML({ ...deck(withDivider), subject: 'الرياضيات', themeId: 'parchment' }, true);
    assert.match(html, new RegExp(DECK_THEMES.parchment.bg, 'i'));
    assert.doesNotMatch(html, new RegExp(DECK_THEMES.ocean.bg, 'i'));
  });

  it('an unknown subject keeps the original palette, byte for byte in its colours', () => {
    const html = buildDeckSlidesHTML({ ...deck(withDivider), subject: 'شيء غير معروف' }, true);
    for (const k of ['bg', 'primary', 'secondary', 'blob'] as const) {
      assert.match(html, new RegExp(DECK_THEMES.iqraa[k], 'i'), k);
    }
  });

  it('every theme produces a complete file with its own divider ground', () => {
    for (const id of DECK_THEME_ORDER) {
      const html = buildDeckSlidesHTML(themed({ slides: withDivider, themeId: id }), true);
      assert.match(html, new RegExp(`deck-divider-slide" style="background:${DECK_THEMES[id].primary}`, 'i'), id);
      assert.ok(html.includes('</html>'), id);
    }
  });
});

describe('buildDeckSlidesHTML — the icon a model chose', () => {
  const concept = (over: Partial<ActivitySlide>): ActivitySlide => ({
    slideNumber: 2, type: 'intro', title: 'بنية الذرة', content: '• نواة\n• إلكترونات', durationSeconds: 0, ...over,
  });
  // The chip is the `deck-emoji` span; the stylesheet also names the class, so look in the markup only.
  const chips = (html: string) => (markup(html).match(/<span class="deck-emoji">[\s\S]*?<\/span>/g) ?? []);

  it('draws the chosen icon in the heading chip when the title has no emoji', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, concept({ icon: 'atom' })]), true);
    const found = chips(html);
    assert.equal(found.length, 1);
    assert.match(found[0]!, /<svg class="deck-icon"/);
    assert.match(found[0]!, /A10 4 60/, 'the tilted orbit of the atom icon');
  });

  it('lets an emoji already in the title win — no second marker stacked on', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, concept({ title: '🎯 الأهداف', icon: 'atom' })]), true);
    const found = chips(html);
    assert.equal(found.length, 1);
    assert.doesNotMatch(found[0]!, /A10 4 60/, 'the title\'s own target icon, not the atom');
  });

  it('draws no chip when the slide has no icon and no emoji, as before', () => {
    assert.equal(chips(buildDeckSlidesHTML(deck([titleSlide, concept({})]), true)).length, 0);
  });

  it('refuses a name it cannot draw rather than printing a broken chip', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, concept({ icon: 'rocket' as never })]), true);
    assert.equal(chips(html).length, 0);
  });

  it('puts a large white icon above a section break\'s title', () => {
    const html = markup(buildDeckSlidesHTML(deck([
      titleSlide,
      { slideNumber: 2, type: 'divider', title: 'لنبدأ الشرح', content: 'الذرة', icon: 'atom', durationSeconds: 0 },
    ]), true));
    assert.match(html, /<span class="deck-divider-icon"><svg[^>]*stroke="#FFFFFF"/);
    assert.ok(html.indexOf('deck-divider-icon') < html.indexOf('deck-divider-title'));
  });

  it('draws a chart the model wrote on a content slide, from the same geometry as the projector', () => {
    const html = markup(buildDeckSlidesHTML(deck([
      titleSlide,
      concept({
        title: 'مصروف الأسرة', icon: 'pin',
        visual: { kind: 'chart', chartType: 'pie', categories: ['سكن', 'طعام', 'نقل'], values: [50, 30, 20] },
      }),
    ]), true));
    assert.match(html, /<div class="deck-plot"><svg/);
    assert.match(html, /50% سكن/);
  });
});

describe('buildDeckSlidesHTML — the structure layouts', () => {
  const lay = (over: Partial<ActivitySlide>): ActivitySlide => ({
    slideNumber: 2, type: 'intro', title: 'عنوان', content: 'جملة', durationSeconds: 0, ...over,
  });
  const render = (s: ActivitySlide, isAr = true) => markup(buildDeckSlidesHTML(deck([titleSlide, s]), isAr));
  const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

  const timeline = lay({
    layout: 'timeline',
    timeline: [
      { label: '١٩٢١', text: 'الأول' }, { label: '١٩٤٦', text: 'الثاني' }, { label: '١٩٥٢', text: 'الثالث' },
    ],
  });

  it('timeline: one item per event in order, a rail between them but not after the last', () => {
    const html = render(timeline);
    assert.equal(count(html, /class="deck-tl-item"/g), 3);
    assert.equal(count(html, /class="deck-tl-line"/g), 2);
    assert.ok(html.indexOf('١٩٢١') < html.indexOf('١٩٤٦') && html.indexOf('١٩٤٦') < html.indexOf('١٩٥٢'));
    assert.match(html, /deck-body deck-timeline/);
  });

  it('stats: a card per figure, value and caption', () => {
    const html = render(lay({ layout: 'stats', stats: [{ value: '٤٠٪', label: 'سكن' }, { value: '٣٠٪', label: 'طعام' }] }));
    assert.equal(count(html, /class="deck-stats-card"/g), 2);
    assert.match(html, /deck-stats-value"[^>]*>٤٠٪</);
    assert.match(html, /deck-stats-label">طعام</);
  });

  it('table: a real table with a header cell per column and a cell per value', () => {
    const html = render(lay({
      layout: 'table', table: { headers: ['الدولة', 'العاصمة'], rows: [['الأردن', 'عمّان'], ['مصر', 'القاهرة']] },
    }));
    assert.equal(count(html, /<th /g), 2);
    assert.equal(count(html, /<td>/g), 4);
    assert.match(html, /<tbody><tr><td>الأردن<\/td><td>عمّان<\/td><\/tr>/);
  });

  it('flow: a node per stage and an arrow between each pair; the loop only when it cycles', () => {
    const steps = ['تبخّر', 'تكاثف', 'هطول'];
    const open = render(lay({ layout: 'flow', flow: { steps } }));
    assert.equal(count(open, /class="deck-flow-node"/g), 3);
    assert.equal(count(open, /class="deck-flow-arrow"/g), 2);
    assert.doesNotMatch(open, /class="deck-flow-loop"/);
    const loop = render(lay({ layout: 'flow', flow: { steps, cycle: true } }));
    assert.match(loop, /class="deck-flow-loop"[^>]*>[\s\S]*ثم تتكرر الدورة/);
    assert.match(render(lay({ layout: 'flow', flow: { steps, cycle: true } }), false), /then the cycle repeats/);
  });

  it('quote: the text in display type, attribution only when given, the title kept as a caption', () => {
    const html = render(lay({ layout: 'quote', quote: { text: 'العلم نور', by: 'مثل عربي' } }));
    assert.match(html, /deck-body deck-quote/);
    assert.match(html, /class="deck-quote-text">العلم نور</);
    assert.match(html, /class="deck-quote-by"[^>]*>— مثل عربي</);
    assert.match(html, /class="deck-statement-sub">عنوان</);
    assert.doesNotMatch(render(lay({ layout: 'quote', quote: { text: 'العلم نور' } })), /deck-quote-by/);
  });

  it('quote: the model’s text is escaped, never inserted as markup', () => {
    const html = render(lay({ layout: 'quote', quote: { text: '<img src=x onerror=1>' } }));
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;img/);
  });

  it('photo: drawn as a section break over the picture, with its credit line', () => {
    const html = render(lay({
      layout: 'photo', content: 'جملة واحدة', title: 'الصحراء',
      sideImageUrl: 'https://img.example/a.jpg', sideImageCaption: 'Photo by Jane on Unsplash',
    }));
    assert.match(html, /deck-divider-slide/);
    assert.match(html, /class="deck-hero-img" src="https:\/\/img\.example\/a\.jpg"/);
    assert.match(html, /deck-divider-title">الصحراء</);
    assert.match(html, /deck-divider-subtitle">جملة واحدة</);
    assert.match(html, /class="deck-hero-credit">[^<]*Photo by Jane/);
    // the picture is the slide, not also a column beside text
    assert.equal(count(html, /https:\/\/img\.example\/a\.jpg/g), 1);
  });

  it('photo with no picture falls back to the ordinary slide', () => {
    const html = render(lay({ layout: 'photo', content: 'جملة واحدة' }));
    assert.doesNotMatch(html, /deck-divider-slide|deck-hero-img/);
    assert.match(html, /جملة واحدة/);
  });

  it('a long flow is marked dense so it stays on one row', () => {
    const six = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
    assert.match(render(lay({ layout: 'flow', flow: { steps: six } })), /deck-flow deck-flow-dense/);
    assert.doesNotMatch(render(lay({ layout: 'flow', flow: { steps: six.slice(0, 3) } })), /deck-flow-dense/);
  });

  it('mirrors the arrow in a right-to-left page, in CSS — the icon table has no direction', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, lay({ layout: 'flow', flow: { steps: ['أ', 'ب', 'ج'] } })]), true);
    assert.match(html, /html\[dir="rtl"\] \.deck-flow-arrow svg \{ transform:scaleX\(-1\)/);
  });

  it('never uses row-reverse for these — the document direction already orders them', () => {
    const html = buildDeckSlidesHTML(deck([titleSlide, timeline]), true);
    const css = html.slice(0, html.lastIndexOf('</style>'));
    const from = css.indexOf('.deck-body.deck-timeline');
    const block = css.slice(from, css.indexOf('.deck-flow-loop {', from));
    assert.ok(block.includes('.deck-tl-row'), 'sliced the structure-layout rules');
    assert.doesNotMatch(block, /row-reverse/);
  });

  it('escapes everything the model wrote', () => {
    const html = render(lay({
      layout: 'table', table: { headers: ['<b>x</b>', 'y'], rows: [['<script>1</script>', 'a&b'], ['c', 'd']] },
    }));
    assert.doesNotMatch(html, /<script>|<b>x/);
    assert.match(html, /&lt;script&gt;1&lt;\/script&gt;/);
    // The exporter puts bidi isolates around a Latin run, so «a&b» is not
    // contiguous; what matters is that no bare ampersand survives.
    assert.match(html, /&amp;/);
    assert.doesNotMatch(html.slice(html.indexOf('<table')), /&(?!amp;|lt;|gt;|quot;)/);
  });

  it('a layout the gate refuses is drawn the ordinary way, with its own words — not blank', () => {
    const html = render(lay({ layout: 'timeline', content: '• أول\n• ثانٍ', timeline: [{ label: 'س', text: 'ص' }] }));
    assert.doesNotMatch(html, /deck-timeline/);
    assert.match(html, /أول/);
  });

  it('draws a cycle slide as a diagram, and a refused one as its words', () => {
    const ok = lay({
      title: 'دورة الماء', content: 'الماء يدور', layout: 'cycle',
      cycle: { stages: [{ label: 'تبخر' }, { label: 'تكاثف' }, { label: 'هطول' }] },
    });
    const html = render(ok);
    assert.match(html, /class="deck-diagram"/);
    assert.match(html, /تبخر/);
    const thin = { ...ok, cycle: { stages: [{ label: 'تبخر' }] } };
    assert.doesNotMatch(render(thin), /class="deck-diagram"/);
    assert.match(render(thin), /الماء يدور/);
  });

  it('draws tree, Venn and mind-map slides as diagrams too, in either direction', () => {
    const slides: ActivitySlide[] = [
      lay({ layout: 'tree', tree: { root: 'المادة', branches: [{ label: 'صلبة', leaves: ['حديد'] }, { label: 'سائلة', leaves: ['ماء'] }] } }),
      lay({ layout: 'venn', venn: { sets: [{ label: 'أ', only: ['س'] }, { label: 'ب', only: ['ص'] }], shared: ['ع'] } }),
      lay({ layout: 'mindmap', mindmap: { center: 'الطاقة', nodes: [{ text: 'شمسية' }, { text: 'حرارية' }, { text: 'حركية', role: 'effect' }] } }),
    ];
    for (const s of slides) {
      for (const ar of [true, false]) {
        const html = render(s, ar);
        assert.match(html, /class="deck-diagram"/);
        assert.match(html, ar ? /direction:rtl/ : /direction:ltr/);
      }
    }
  });

  it('the heading carries the slide icon, as on every other content slide', () => {
    const html = render({ ...timeline, icon: 'clock' });
    assert.match(html, /<span class="deck-emoji"><svg class="deck-icon"/);
  });
});

describe('buildDeckSlidesHTML — answer options keep their reading order', () => {
  // In a right-to-left page the bidi algorithm reversed a bare coordinate
  // pair: «(2, 0)» printed «(0 ,2)», a different point from the answer key.
  const options = (opts: string[]) => {
    const html = markup(buildDeckSlidesHTML(deck([titleSlide, {
      slideNumber: 2, type: 'question', title: 'سؤال سريع', content: 'ما رأس القطع المكافئ؟',
      options: opts, correctIndex: 0, durationSeconds: 45,
    }]), true));
    // The ask page's rows; the answer page after it repeats them.
    return [...html.matchAll(/<span class="deck-option-text">(.*?)<\/span>\s*(?:<span class="deck-option-tick|<\/div>)/gs)]
      .map(m => m[1]!)
      .slice(0, opts.length);
  };

  it('lays an option with no Arabic letter out left-to-right, its text intact', () => {
    const got = options(['(0, -4)', '(2, 0)', '-2', 'x² − 4']);
    assert.equal(got.length, 4);
    assert.equal(got[0], '<span dir="ltr">(0, -4)</span>');
    assert.equal(got[1], '<span dir="ltr">(2, 0)</span>');
    assert.equal(got[2], '<span dir="ltr">-2</span>');
    assert.match(got[3]!, /^<span dir="ltr">/);
  });

  it('leaves an Arabic option in the page direction, with its maths isolated', () => {
    const [word, mixed] = options(['لا يوجد رأس', 'النقطة (2, 0)']);
    assert.doesNotMatch(word!, /dir="ltr"/);
    assert.equal(word, 'لا يوجد رأس');
    assert.doesNotMatch(mixed!, /dir="ltr"/);
    assert.notEqual(mixed, 'النقطة (2, 0)', 'the pair inside Arabic goes through isolateForeignRuns');
    assert.equal(stripIsolates(mixed!).replace(/[‪-‮]/g, ''), 'النقطة (2, 0)');
  });
});
