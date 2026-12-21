/**
 * Slides HTML (Slides Maker deck) — the projector deck exported to PDF.
 *
 * Every "Slides HTML" builder in share.ts is a light, print-optimised
 * handout — correct for a worksheet or lesson plan going through a printer.
 * This one is not that: it is the projector deck itself, exported so a
 * teacher can present from PowerPoint/Google Slides/Preview when the app
 * isn't in front of the class, or file it for later. It renders the SAME
 * `ClassroomActivity` object the presenter shows on screen — same dark
 * background, same per-type accent colour, same math layout, same
 * verification badge — because a deck that looked different exported than it
 * did on the projector would just be a second, wrong deck.
 *
 * Pure logic, no React Native — kept out of share.ts deliberately, since that
 * file imports `react-native` at module scope (for Platform/Share), which
 * node:test cannot parse. Everything here only imports other pure modules,
 * so it's directly testable.
 */
import { visualForSlide, visualToSvg } from './deckVisuals.ts';
import { isBulletLine, looksLikeEquation, splitEmoji, stripBullet, workingSteps } from './deckText.ts';
import { asPhotoHero, resolveSlideLayout } from './slideLayout.ts';
import { deckIconSvg, iconForGlyph, isSectionIconName, type DeckIconName } from './deckIcons.ts';
import { slideTeacherNotes } from './deckNotes.ts';
import { exportPages } from './deckReveal.ts';
import type { ActivitySlide, ClassroomActivity } from './ai/AIService.ts';
import { creditSegments, type PhotoCredit } from './photoCredit.ts';
import { splitFigureCaption } from './figureCaption.ts';
import { hasArabicLetter, hasRenderableMath, isolateForeignRuns, mathLineToHtml, MATH_HTML_STYLES, prettifySymPy } from './mathRender.ts';

import { diagramTint, resolveDeckTheme, slideTypeAccent as deckSlideAccent } from './deckTheme.ts';
import { diagramGeometry, DIAGRAM_H, DIAGRAM_W, isDiagram } from './diagramGeometry.ts';
import { diagramHtml } from './diagramHtml.ts';

/** Escape only. For attribute values — above all the media and video URLs,
 *  which must not carry the directional isolates `esc` adds. */
const escAttr = (s: string) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Escape *and* bidi-isolate. A handout printed from a deck carries the same
 * model-written Arabic-with-equations the projector shows, and reordering
 * «f(x) = 2x⁴ - x² + 3» on paper is worse than on screen: nobody in the room
 * can reload it. `escAttr` is the deliberate opt-out for URL attributes.
 */
const esc = (s: string) => escAttr(isolateForeignRuns(s));

/**
 * A URL printed as visible text — one left-to-right unit, isolated whole.
 * Run detection would cut it at the `://` (a colon is not a maths character),
 * leaving the scheme free to swap sides with the host on an RTL page.
 */
const escUrlText = (s: string) => `\u2066${escAttr(s)}\u2069`;

/**
 * A small icon that sits in a line of text — a link, a badge, a correct-answer
 * tick. The same table the heading icons come from (deckIcons.ts), drawn inline
 * and in the colour of the text it sits beside, instead of the emoji or glyph
 * each of these used to be: an emoji is a different picture on every device and
 * never takes the slide's colour.
 */
const inlineIcon = (name: DeckIconName, color: string, size = 16) =>
  deckIconSvg(name, color, size, 'deck-icon-inline');

/**
 * The slide header: section glyph in a chip, title on the reading edge, accent
 * rule under it — the row `SlideView` draws on screen.
 *
 * The glyph comes off the title itself when there is one. Every branch used to
 * hard-code an emoji AND print the untouched title next to it, so a heading
 * like "🎯 نتاجات التعلم" reached the PDF with its target twice.
 *
 * No glyph of our own when the title has none — the presenter draws none
 * either, and a per-type fallback put the same 🎯 on every concept slide.
 */
function deckHeader(title: string, accent: string, slideIcon?: DeckIconName): string {
  const [glyph, heading] = splitEmoji(title);
  // A section icon in the slide's accent where the glyph has one (see
  // deckIcons.ts); the emoji itself for the playful ones that do not, which are
  // the picture rather than a marker. A title with no emoji of its own takes
  // the icon the model chose for the slide, so a deck written without emoji
  // still has a symbol in every heading.
  const icon = glyph ? iconForGlyph(glyph) : (isSectionIconName(slideIcon) ? slideIcon : null);
  return `<div class="deck-header" style="border-color:${accent}44">
        ${glyph || icon ? `<span class="deck-emoji">${icon ? deckIconSvg(icon, accent, 34) : glyph}</span>` : ''}
        <span class="deck-eyebrow" style="color:${accent}">${esc(heading)}</span>
      </div>`;
}

/**
 * Full-bleed photo + dark gradient, or a flat accent panel with no photo — used
 * by both the title and divider slides.
 *
 * `alt` used to be empty here, which told a screen reader the photo carried no
 * meaning. The caption is the best description we hold, so it goes in.
 */
function deckHeroLayer(mediaUrl: string | undefined, mediaCaption?: string): string {
  if (!mediaUrl) return '';
  return `<img class="deck-hero-img" src="${mediaUrl.replace(/"/g, '&quot;')}" alt="${esc(mediaCaption ?? '')}" />
      <div class="deck-hero-gradient"></div>`;
}

/**
 * The photo credit, for the two slide types that render a photo full-bleed.
 *
 * A licence condition, not decoration: Unsplash requires photographer
 * attribution, CC-BY requires it by name, VOA asks for it. This exporter
 * carried `mediaCaption` to the hero slides and then drew nothing, so every
 * hero photo reached the PDF uncredited.
 *
 * Emitted as a flex child between the content and the footer rather than
 * absolutely positioned above it: a long credit — PhET's required string is
 * ~100 characters — wraps to a second line, and a fixed offset chosen to clear
 * a 30px footer stops clearing it the moment that happens.
 */
function deckHeroCredit(mediaUrl: string | undefined, mediaCaption?: string, credit?: PhotoCredit): string {
  if (!mediaUrl || !mediaCaption) return '';
  return `<div class="deck-hero-credit">${captionHtml(mediaCaption, credit)}</div>`;
}

/**
 * A caption, with the Unsplash credit's two runs as links when `credit` still
 * matches it (see `creditSegments`). Links survive in the PDF, and the colour is
 * inherited so they read as part of the line rather than as default blue.
 */
function captionHtml(caption: string, credit?: PhotoCredit): string {
  const segs = creditSegments(caption, credit);
  if (!segs) return esc(caption);
  return segs
    .map(s => (s.url ? `<a href="${escAttr(s.url)}" style="color:inherit;text-decoration:underline">${esc(s.text)}</a>` : esc(s.text)))
    .join('');
}

/**
 * A figure's caption: an approved note at reading size, then the citation as an
 * ordinary small caption (`splitFigureCaption`). A caption with no note is
 * `captionHtml` exactly, so photo credits and bare citations are unchanged.
 */
function figureCaptionHtml(caption: string, credit?: PhotoCredit): string {
  const { note, citation } = splitFigureCaption(caption);
  if (!note) return captionHtml(caption, credit);
  return `<span class="deck-fig-note">${esc(note)}</span>${captionHtml(citation, credit)}`;
}

/**
 * One body line of a content slide, laid out the way the projector lays it
 * out: a bullet becomes a bordered card with an accent bar, an equation gets
 * its own box, everything else is a plain line. The export used to print all
 * three as identical small paragraphs, which is most of what "the PDF doesn't
 * look like the deck" meant.
 */
function deckBodyLine(line: string, accent: string): string {
  if (!line.trim()) return '';
  if (isBulletLine(line)) {
    return `<div class="deck-card">
          <span class="deck-card-bar" style="background:${accent}"></span>
          <span class="deck-card-text">${esc(stripBullet(line))}</span>
        </div>`;
  }
  if (looksLikeEquation(line)) {
    return `<div class="deck-formula">${
      hasRenderableMath(line) ? mathLineToHtml(line) : esc(line)
    }</div>`;
  }
  return `<div class="deck-line">${esc(line)}</div>`;
}

/**
 * Type sizes a content slide may use, largest first. 26 is the floor — the size
 * every slide used before this existed, so a slide that cannot take more keeps
 * exactly the layout it always had.
 */
const FIT_SIZES_PX = [36, 32, 28, 26] as const;

/**
 * The body size for a slide, from how much it has to say.
 *
 * Every content slide was set at 26px whatever it held, so a three-line outcome
 * list or a one-line rule used the top third of a 794px page and left the rest
 * blank — fine on a phone, small on a wall. This picks the largest size whose
 * wrapped text still fits the body, estimating the wrap from character count
 * (0.55em is a deliberately wide guess for Almarai, so the estimate errs
 * towards too few characters per line and therefore a smaller size). A text
 * block that does not fit at any size stays at 26px rather than overflowing:
 * `.deck-body` clips.
 */
export function fitBodyPx(lines: readonly string[]): number {
  const texts = lines.filter(l => l.trim()).map(stripBullet);
  if (texts.length === 0) return FIT_SIZES_PX[FIT_SIZES_PX.length - 1];
  for (const px of FIT_SIZES_PX) {
    const perRow = Math.floor(940 / (px * 0.55));
    const rows = texts.reduce((n, t) => n + Math.max(1, Math.ceil(t.length / perRow)), 0);
    // 46px per line of text = card padding, border and the gap between cards.
    if (rows * px * 1.7 + texts.length * 46 <= 540) return px;
  }
  return FIT_SIZES_PX[FIT_SIZES_PX.length - 1];
}

/**
 * The body of a worked example's answer card.
 *
 * The book stores the working and the result as one chain joined by arrows, so
 * the card used to print «2x−5 = x²−5x+7 → x²−7x+12=0 → x=3 أو x=4» as a single
 * line. When `workingSteps` can split it, each step gets its own numbered row
 * and the result is set apart beneath; otherwise it is the one line it always
 * was.
 */
function deckAnswerBody(answer: string, accent: string): string {
  const working = workingSteps(answer);
  if (!working) return `<div class="deck-eq">${mathLineToHtml(answer)}</div>`;
  return `<div class="deck-working">${working.steps.map((step, i) => `
              <div class="deck-working-row">
                <span class="deck-working-num" style="background:${accent}">${i + 1}</span>
                <span class="deck-working-eq">${mathLineToHtml(step)}</span>
              </div>`).join('')}
            </div>
            <div class="deck-eq deck-final" style="border-color:${accent}66">${mathLineToHtml(working.final)}</div>`;
}

/** One content line, math-aware — mirrors MathText.tsx's decision on native. */
function deckContentLine(line: string, isEquation: boolean): string {
  if (!line.trim()) return '';
  const cls = isEquation && hasRenderableMath(line) ? 'deck-eq' : 'deck-line';
  // The plain-text branch is the printed twin of the projector's plain <Text>
  // fallback — the one that showed «f(x) = 2x⁴ - x² + 3» reordered. It needs
  // the same isolation; the mathLineToHtml branch builds its own markup.
  const html = isEquation && hasRenderableMath(line) ? mathLineToHtml(line) : esc(line);
  return `<div class="${cls}">${html}</div>`;
}

/**
 * An answer option's text. It went straight through `mathLineToHtml`, which
 * isolates nothing, so in a right-to-left page «(2, 0)» printed «(0 ,2)» — a
 * different point from the key — and «(-4, 0)» printed «(0 ,4-)». An option
 * with no Arabic letter is a value: it is laid out left-to-right as a whole
 * (an inline `dir`, so the row's alignment is untouched). One with Arabic in
 * it is laid out as a stem line is.
 */
function deckOptionText(opt: string): string {
  if (!hasArabicLetter(opt)) return `<span dir="ltr">${mathLineToHtml(opt)}</span>`;
  return hasRenderableMath(opt) ? mathLineToHtml(opt) : esc(opt);
}

/**
 * A question or worked-example stem, one block per line. The whole stem used
 * to go through `deckContentLine` as one string, and HTML collapses newlines,
 * so a two-line problem — the givens, then the ask — printed as one run-on
 * line the projector had shown as two.
 */
function deckStem(content: string): string {
  return content.split('\n').map(l => deckContentLine(l, true)).join('');
}

export function buildDeckSlidesHTML(deck: ClassroomActivity, isAr: boolean): string {
  // One theme for the whole file: the one the deck carries, else its subject's.
  const T = resolveDeckTheme(deck);
  const dir = isAr ? 'rtl' : 'ltr';
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const total = deck.slides.length;

  const footer = (num: number) => `
    <div class="deck-footer">
      <span>${L('أُنشئ بواسطة إقرأ — مساعد التدريس الذكي', 'Generated by Iqra — AI Teaching Assistant')}</span>
      <span>${num} / ${total}</span>
    </div>`;

  const titleSlide = (slide: ActivitySlide, num: number) => {
    const [meta, ...rest] = slide.content.split('\n\n');
    return `<div class="deck-slide deck-title-slide${slide.mediaUrl ? ' deck-on-photo' : ''}">
      ${deckHeroLayer(slide.mediaUrl, slide.mediaCaption)}
      <div class="deck-title-content">
        <div class="deck-title-badge">Iqrra</div>
        <h1 class="deck-title-main">${esc(slide.title)}</h1>
        <div class="deck-title-rule"></div>
        ${meta ? `<div class="deck-title-meta">${esc(meta)}</div>` : ''}
        ${rest.length ? `<div class="deck-title-summary">${esc(rest.join(' '))}</div>` : ''}
      </div>
      ${deckHeroCredit(slide.mediaUrl, slide.mediaCaption, slide.mediaCredit)}
      ${footer(num)}</div>`;
  };

  const dividerSlide = (slide: ActivitySlide, num: number) => {
    const accent = deckSlideAccent('divider', T);
    return `<div class="deck-slide deck-divider-slide" style="${slide.mediaUrl ? '' : `background:${accent}`}">
      ${deckHeroLayer(slide.mediaUrl, slide.mediaCaption)}
      <div class="deck-divider-content">
        ${isSectionIconName(slide.icon) ? `<span class="deck-divider-icon">${deckIconSvg(slide.icon, '#FFFFFF', 64)}</span>` : ''}
        <h1 class="deck-divider-title">${esc(slide.title)}</h1>
        ${slide.content ? `<div class="deck-divider-subtitle">${esc(slide.content)}</div>` : ''}
      </div>
      ${deckHeroCredit(slide.mediaUrl, slide.mediaCaption, slide.mediaCredit)}
      ${footer(num)}</div>`;
  };

  /**
   * The plotted curve a slide carries, if any.
   *
   * Split out of `contentSlide` because question and challenge slides need it
   * too: a check whose stem says «في الرسم البياني الظاهر…» now carries the
   * `graphCommands` for that figure (see lessonSlides.ts), and the printed
   * deck has to draw it for the same reason the projected one does.
   */
  // `answerShown`: the caller is drawing inside the slide's printed answer.
  // A `visualOnReveal` plot (ارسم's curve, which IS the answer) is drawn only
  // there — `visualForExport` is the same gate for the PowerPoint export.
  const slidePlot = (slide: ActivitySlide, answerShown = false) => {
    if (slide.visualOnReveal && !answerShown) return '';
    const visual = visualForSlide(slide);
    const svg = visual ? visualToSvg(visual, 640, 320, isAr ? 'ar' : 'en') : '';
    return svg ? `<div class="deck-plot">${svg}</div>` : '';
  };

  const graphSlide = (slide: ActivitySlide, num: number) => {
    const accent = deckSlideAccent('graph', T);
    const commands = slide.graphCommands ?? [];
    const [context] = slide.content.split('\n\n');
    // The curve itself, drawn as inline SVG. Until this existed the export
    // printed `f(x)=x^2` as a text chip beside a note saying the graph was
    // interactive inside the app — so the most valuable picture in a maths
    // deck was absent from the file that goes on the projector. Inline rather
    // than an <img> so it is vector-sharp in print and there is no asset to
    // fetch and race.
    const svg = (() => {
      const visual = visualForSlide(slide);
      return visual ? visualToSvg(visual, 640, 320, isAr ? 'ar' : 'en') : '';
    })();
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${context ? `<div class="deck-line" style="text-align:center;margin-bottom:18px">${esc(context)}</div>` : ''}
        <div class="deck-chip-row">
          ${commands.map(c => `<span class="deck-chip" style="border-color:${accent}66;color:${accent}">${esc(c)}</span>`).join('')}
        </div>
        ${svg ? `<div class="deck-plot">${svg}</div>` : ''}
        ${svg ? '' : `<div class="deck-graph-note">${L(
          'الرسم البياني تفاعلي داخل التطبيق — افتح الشرائح على الشاشة لتحريك المنحنى مباشرة أمام الصف.',
          'The graph is interactive inside the app — open the deck on screen to drag the curve live in front of the class.',
        )}</div>`}
      </div>
      ${footer(num)}</div>`;
  };

  // `showAnswer` false is the ask page of `exportPages`: the stem alone, the
  // answer card on the page after it.
  const challengeSlide = (slide: ActivitySlide, num: number, showAnswer: boolean) => {
    const accent = deckSlideAccent('challenge', T);
    const verifiedBadge = slide.verified ? `
      <div class="deck-verified" style="color:${slide.verifiedBy === 'symbolic' ? '#22C55E' : T.muted}">
        ${inlineIcon(slide.verifiedBy === 'symbolic' ? 'shield' : 'books', slide.verifiedBy === 'symbolic' ? '#22C55E' : T.muted, 15)}
        ${slide.verifiedBy === 'symbolic' ? L('تم التحقق من الإجابة رياضيًا (SymPy)', 'Answer symbolically verified (SymPy)') : L('من بنك الأسئلة المُراجَع', 'From the reviewed question bank')}
        ${slide.verifiedBy === 'symbolic' && slide.computedAnswer ? `<div class="deck-evidence">${L('حسبها المُحقِّق مستقلًّا', 'Verifier computed independently')}: ${mathLineToHtml(prettifySymPy(slide.computedAnswer))}</div>` : ''}
      </div>` : '';
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${deckStem(slide.content)}
        ${slidePlot(slide)}
        ${slide.answer && showAnswer ? `
          <div class="deck-answer" style="border-color:${accent}44">
            <div class="deck-answer-label" style="color:${accent}">${L('الإجابة', 'Answer')}</div>
            ${deckAnswerBody(slide.answer, accent)}
            ${slide.visualOnReveal ? slidePlot(slide, true) : ''}
            ${verifiedBadge}
          </div>` : ''}
      </div>
      ${footer(num)}</div>`;
  };

  const mediaSlide = (slide: ActivitySlide, num: number) => {
    const accent = deckSlideAccent(slide.type, T);
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center deck-body-media">
        <img class="deck-media-img" src="${escAttr(slide.mediaUrl ?? '')}" alt="${esc(slide.mediaCaption ?? '')}" />
        ${slide.mediaCaption ? `<div class="deck-media-caption">${figureCaptionHtml(slide.mediaCaption, slide.mediaCredit)}</div>` : ''}
      </div>
      ${footer(num)}</div>`;
  };

  /**
   * A video can't play in a PDF. Rather than dropping the slide (the teacher
   * would lose the link entirely) or faking a player, this prints the link
   * as a real clickable anchor plus the URL in plain text — so it works both
   * on screen and on paper, where a printed page can only be typed back in.
   */
  const videoSlide = (slide: ActivitySlide, num: number) => {
    const accent = '#B45309';
    const url = slide.mediaUrl ?? '';
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${slide.mediaCaption ? `<div class="deck-video-title">${esc(slide.mediaCaption)}</div>` : ''}
        <a class="deck-video-link" style="border-color:${accent}66;color:${accent}" href="${escAttr(url)}">${inlineIcon('play', accent)}${L('شاهد الفيديو', 'Watch the video')}</a>
        <div class="deck-video-url">${escUrlText(url)}</div>
        ${slide.content ? `<div class="deck-video-note">${esc(slide.content)}</div>` : ''}
      </div>
      ${footer(num)}</div>`;
  };

  /**
   * Audio can't play in a PDF either — same reasoning as `videoSlide`, same
   * shape: a real clickable link plus the URL as plain text.
   */
  const audioSlide = (slide: ActivitySlide, num: number) => {
    const accent = '#B45309';
    const url = slide.mediaUrl ?? '';
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${slide.mediaCaption ? `<div class="deck-video-title">${esc(slide.mediaCaption)}</div>` : ''}
        <a class="deck-video-link" style="border-color:${accent}66;color:${accent}" href="${escAttr(url)}">${inlineIcon('play', accent)}${L('استمع للتسجيل', 'Listen to the recording')}</a>
        <div class="deck-video-url">${escUrlText(url)}</div>
        ${slide.content ? `<div class="deck-video-note">${esc(slide.content)}</div>` : ''}
      </div>
      ${footer(num)}</div>`;
  };

  /**
   * A document (PDF handout, worksheet) is the same story as video/audio —
   * no in-page viewer, so the link is the deliverable rather than an embed.
   */
  const documentSlide = (slide: ActivitySlide, num: number) => {
    const accent = '#B45309';
    const url = slide.mediaUrl ?? '';
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${slide.mediaCaption ? `<div class="deck-video-title">${esc(slide.mediaCaption)}</div>` : ''}
        <a class="deck-video-link" style="border-color:${accent}66;color:${accent}" href="${escAttr(url)}">${inlineIcon('file', accent)}${L('افتح المستند', 'Open the document')}</a>
        <div class="deck-video-url">${escUrlText(url)}</div>
        ${slide.content ? `<div class="deck-video-note">${esc(slide.content)}</div>` : ''}
      </div>
      ${footer(num)}</div>`;
  };

  /**
   * Whole-class MCQ. Until this existed the exports had no `question` branch
   * at all, so these fell through to the generic content slide and printed as
   * a bare stem: the projected deck asked the class to answer by letter and
   * the PDF showed no letters to answer with.
   *
   * The correct option is marked only on the answer page `exportPages` adds
   * after it (`showAnswer`), as the live presenter marks it only on reveal: the
   * PDF is projected to the class, and it used to give every answer away.
   */
  const questionSlide = (slide: ActivitySlide, num: number, showAnswer: boolean) => {
    const accent = deckSlideAccent('question', T);
    const options = slide.options ?? [];
    const letters = isAr ? ['أ', 'ب', 'ج', 'د', 'هـ'] : ['A', 'B', 'C', 'D', 'E'];
    const verifiedBadge = slide.verified ? `
      <div class="deck-verified" style="color:${slide.verifiedBy === 'symbolic' ? '#22C55E' : T.muted}">
        ${inlineIcon(slide.verifiedBy === 'symbolic' ? 'shield' : 'books', slide.verifiedBy === 'symbolic' ? '#22C55E' : T.muted, 15)}
        ${slide.verifiedBy === 'symbolic' ? L('تم التحقق من الإجابة رياضيًا (SymPy)', 'Answer symbolically verified (SymPy)') : L('من بنك الأسئلة المُراجَع', 'From the reviewed question bank')}
      </div>` : '';
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-body-center">
        ${deckStem(slide.content)}
        ${slidePlot(slide)}
        <div class="deck-options">
          ${options.map((opt, i) => {
            const correct = showAnswer && i === slide.correctIndex;
            return `<div class="deck-option${correct ? ' deck-option-correct' : ''}"${correct ? ` style="border-color:${accent}"` : ''}>
              <span class="deck-option-letter" style="color:${accent}">${letters[i] ?? String(i + 1)}</span>
              <span class="deck-option-text">${deckOptionText(opt)}</span>
              ${correct ? `<span class="deck-option-tick" style="color:${accent}">${inlineIcon('tick', accent, 22)}</span>` : ''}
            </div>`;
          }).join('')}
        </div>
        ${showAnswer ? verifiedBadge : ''}
      </div>
      ${footer(num)}</div>`;
  };

  /**
   * A slide drawn in one of the shapes from `services/slideLayout.ts`.
   *
   * Returns null when the slide asked for no shape, or asked for one whose
   * data was too thin to draw — both of which mean "render it the ordinary
   * way", which is what the caller does. That fallback is the whole reason a
   * layout can be added to one renderer at a time.
   */
  const layoutSlide = (slide: ActivitySlide, num: number): string | null => {
    const layout = resolveSlideLayout(slide);
    // `photo` is drawn by `dividerSlide` (see the dispatch below), not here.
    if (!layout || layout.kind === 'photo') return null;
    const accent = deckSlideAccent(slide.type, T);
    const head = esc(splitEmoji(slide.title)[1]);

    if (isDiagram(layout)) {
      const g = diagramGeometry(layout, DIAGRAM_W, DIAGRAM_H, isAr);
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-diagram-body">
        ${diagramHtml(g, { card: T.card, tint: diagramTint(T), accent, border: T.border, text: T.text }, isAr, esc)}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'statement') {
      return `<div class="deck-slide">
      <div class="deck-body deck-statement">
        <p class="deck-statement-text" style="color:${accent}">${esc(layout.text)}</p>
        <div class="deck-title-rule" style="background:${accent}"></div>
        ${head ? `<p class="deck-statement-sub">${head}</p>` : ''}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'stat') {
      return `<div class="deck-slide">
      <div class="deck-body deck-stat">
        <p class="deck-stat-value" style="color:${accent}">${esc(layout.value)}</p>
        <div class="deck-title-rule" style="background:${accent}"></div>
        <p class="deck-stat-label">${esc(layout.label)}</p>
        ${layout.source ? `<p class="deck-stat-source">${esc(layout.source)}</p>` : ''}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'compare') {
      const column = (title: string, items: string[], primary: boolean) => `
        <div class="deck-compare-col"${primary ? ` style="border-color:${accent}"` : ''}>
          <p class="deck-compare-head"${primary ? ` style="color:${accent}"` : ''}>${esc(title)}</p>
          ${items.map(i => `<p class="deck-compare-item">${esc(i)}</p>`).join('')}
        </div>`;
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-compare">
        ${column(layout.leftTitle, layout.left, true)}
        ${column(layout.rightTitle, layout.right, false)}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'timeline') {
      const last = layout.events.length - 1;
      // A flex row: the document's own direction puts the first event on the
      // reading edge — never `row-reverse`, which would cancel it.
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-timeline">
        <div class="deck-tl-row">
          ${layout.events.map((e, i) => `
          <div class="deck-tl-item">
            <div class="deck-tl-rail"><span class="deck-tl-dot" style="border-color:${accent}"></span>${i < last ? `<span class="deck-tl-line" style="background:${accent}55"></span>` : ''}</div>
            <p class="deck-tl-label" style="color:${accent}">${esc(e.label)}</p>
            <p class="deck-tl-text">${esc(e.text)}</p>
          </div>`).join('')}
        </div>
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'stats') {
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-stats">
        ${layout.items.map(it => `
        <div class="deck-stats-card">
          <p class="deck-stats-value" style="color:${accent}">${esc(it.value)}</p>
          <p class="deck-stats-label">${esc(it.label)}</p>
        </div>`).join('')}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'table') {
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-tablewrap">
        <table class="deck-table">
          <thead><tr>${layout.headers.map(h => `<th style="background:${accent}">${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${layout.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'flow') {
      const arrow = `<span class="deck-flow-arrow">${deckIconSvg('arrow', accent, 34)}</span>`;
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-flow${layout.nodes.length >= 5 ? ' deck-flow-dense' : ''}">
        <div class="deck-flow-row">
          ${layout.nodes.map((n, i) => `${i > 0 ? arrow : ''}<div class="deck-flow-node" style="border-color:${accent}">${esc(n)}</div>`).join('')}
        </div>
        ${layout.cycle ? `<div class="deck-flow-loop" style="border-color:${accent};color:${accent}">${deckIconSvg('refresh', accent, 22)}${L('ثم تتكرر الدورة', 'then the cycle repeats')}</div>` : ''}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'concepts') {
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-concepts${layout.items.length === 4 ? ' deck-concepts-four' : ''}">
        ${layout.items.map(it => `<div class="deck-concept" style="border-top-color:${accent}"><p class="deck-concept-text">${esc(it)}</p></div>`).join('')}
      </div>
      ${footer(num)}</div>`;
    }

    if (layout.kind === 'quote') {
      return `<div class="deck-slide">
      <div class="deck-body deck-quote">
        <p class="deck-quote-mark" style="color:${accent}">“</p>
        <p class="deck-quote-text">${esc(layout.text)}</p>
        ${layout.by ? `<p class="deck-quote-by" style="color:${accent}">— ${esc(layout.by)}</p>` : ''}
        ${head ? `<p class="deck-statement-sub">${head}</p>` : ''}
      </div>
      ${footer(num)}</div>`;
    }

    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body deck-steps">
        ${layout.steps.map((step, i) => `
        <div class="deck-step">
          <span class="deck-step-num" style="background:${accent}">${i + 1}</span>
          <p class="deck-step-text">${esc(step)}</p>
        </div>`).join('')}
      </div>
      ${footer(num)}</div>`;
  };

  const contentSlide = (slide: ActivitySlide, num: number) => {
    const accent = deckSlideAccent(slide.type, T);
    const lines = slide.content.split('\n').filter(Boolean);
    const body = `${lines.map(l => deckBodyLine(l, accent)).join('')}
        ${/* Any slide may carry a visual, not just graph slides. A chart
             attached to a content slide rendered nowhere in the exports until
             this existed — the drawing was only ever wired into the graph
             branch. */ slidePlot(slide)}`;
    // A figure the slide carries sits beside its text, not under it. The
    // column order follows the document's own `direction` — never
    // `row-reverse`, which would cancel it (see exportHtml.ts's header for
    // the printed-page version of the same rule).
    if (slide.sideImageUrl) {
      return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body split">
        <div class="split-text">${body}</div>
        <figure class="split-fig">
          <img src="${escAttr(slide.sideImageUrl)}" alt="${esc(slide.sideImageCaption ?? '')}"/>
          ${slide.sideImageCaption ? `<figcaption>${figureCaptionHtml(slide.sideImageCaption, slide.sideImageCredit)}</figcaption>` : ''}
        </figure>
      </div>
      ${footer(num)}</div>`;
    }
    // A visual shares the page with the text, so only a text-only slide is
    // sized up and centred; one with a plot keeps the 26px layout it was
    // designed around.
    const fit = slidePlot(slide) ? FIT_SIZES_PX[FIT_SIZES_PX.length - 1] : fitBodyPx(lines);
    const fitted = fit > FIT_SIZES_PX[FIT_SIZES_PX.length - 1];
    return `<div class="deck-slide">
      ${deckHeader(slide.title, accent, slide.icon)}
      <div class="deck-body${fitted ? ' deck-fit' : ''}"${fitted ? ` style="--fit:${fit}px"` : ''}>
        ${body}
      </div>
      ${footer(num)}</div>`;
  };

  // A check is printed twice, ask then answer (`exportPages`); the answer page
  // keeps the slide's number.
  const slidesHtml = exportPages(deck.slides).map(({ slide, index: i, showAnswer }) => {
    const num = i + 1;
    if (i === 0) return titleSlide(slide, num);
    // Above the type branches, because a layout is a request about drawing and
    // the types below are about content. It returns null for every slide that
    // did not ask, so the chain behaves exactly as it did.
    const photo = asPhotoHero(slide);
    if (photo) return dividerSlide(photo, num);
    const shaped = layoutSlide(slide, num);
    if (shaped) return shaped;
    if (slide.type === 'graph') return graphSlide(slide, num);
    if (slide.type === 'challenge') return challengeSlide(slide, num, showAnswer);
    if (slide.type === 'question') return questionSlide(slide, num, showAnswer);
    if (slide.type === 'media' && slide.mediaKind === 'image') return mediaSlide(slide, num);
    if (slide.type === 'media' && slide.mediaKind === 'video') return videoSlide(slide, num);
    if (slide.type === 'media' && slide.mediaKind === 'audio') return audioSlide(slide, num);
    if (slide.type === 'media' && slide.mediaKind === 'document') return documentSlide(slide, num);
    if (slide.type === 'divider') return dividerSlide(slide, num);
    return contentSlide(slide, num);
  }).join('\n');

  // The teacher's notes, after the last slide, on pages of their own. Not on
  // the slides: this file is projected to the class. Until 2026-10-09 neither
  // export carried a word of the `teacher` blocks the prompt pays for, so a
  // PDF taken to a borrowed laptop was the deck with its teaching stripped out.
  // Class names deliberately avoid the slide prefix — a test counts it.
  const notesHtml = (() => {
    const blocks = deck.slides.flatMap((slide, i) => {
      const sections = slideTeacherNotes(slide, isAr);
      if (sections.length === 0) return [];
      return [`<section class="notes-slide">
      <h2 class="notes-title">${i + 1} · ${esc(splitEmoji(slide.title)[1] || slide.title)}</h2>
      ${sections.map(s => `<p class="notes-label">${esc(s.label)}</p><p class="notes-text">${esc(s.text).replace(/\n/g, '<br/>')}</p>`).join('')}
    </section>`];
    });
    if (blocks.length === 0) return '';
    return `<div class="notes-pages">
    <h1 class="notes-heading">${L('ملاحظات المعلّم', 'Teacher notes')} — ${esc(deck.activityName)}</h1>
    ${blocks.join('\n')}
  </div>`;
  })();

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isAr ? 'ar' : 'en'}">
<head>
<meta charset="utf-8"/>
<!--
  The app's real typefaces, rather than the generic Arial this used to print
  in. Linked from Google Fonts instead of base64-embedded: the four faces are
  ~440KB, which would sit in the repo AND in every user's JS bundle including
  those who never export. This export already fetches remote images, so it
  already assumes network; with none, the stack below falls back to Arial —
  exactly what it printed before, so offline is no worse than today.

  These being Google Fonts is also what makes a .pptx uploaded to Google
  Slides resolve them (see exportPptx.ts).
-->
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Almarai:wght@400;700&family=Readex+Pro:wght@500;600;700&display=swap" rel="stylesheet"/>
<style>
@page { size: A4 landscape; margin: 0; }
/* Chrome and Safari drop every background colour, gradient and background
   image when printing unless this is set. Without it the dark projector deck
   printed as white pages with near-invisible white text on them — the export
   looked nothing like what the teacher saw on screen. */
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
/* Almarai carries body copy, Readex Pro every heavier weight — the same split
   app/_layout.tsx makes for the on-screen UI, so an exported deck reads as
   the same product as the projector. (Until 2026-10-08 it named a heading face
   the app never loads, so the PDF's headings were in a different typeface from
   the projected deck's.) Arial stays as the offline fallback. */
body { font-family: 'Almarai','Arial','Tahoma',sans-serif; background:${T.border}; }
.deck-title-badge, .deck-title-main, .deck-divider-title, .deck-eyebrow,
.deck-eq, .deck-answer-label, .deck-chip, .deck-video-link,
.deck-option-letter, .deck-title-meta,
.deck-statement-text, .deck-concept-text, .deck-quote-mark, .deck-quote-text, .deck-quote-by, .deck-stat-value, .deck-stat-label, .deck-compare-head,
.deck-step-num, .deck-tl-label, .deck-stats-value, .deck-table th, .deck-flow-node, .deck-flow-loop { font-family: 'Readex Pro','Arial','Tahoma',sans-serif; }
/* ─── Layout shapes (services/slideLayout.ts) ───────────────────────────────
   Sizes run above the presenter's: this page is a fixed 297mm projected
   full-screen, where the presenter's 21pt body is sized for a phone that also
   has to fit it. A statement sits at cover-title size, a stat above it, both
   centred in the body so the slide reads as one object rather than a
   heading with something under it. text-align:start keeps these
   direction-agnostic — never row-reverse, per this file's own rule. */
.deck-body.deck-statement, .deck-body.deck-stat { justify-content:center; gap:4px; }
.deck-statement-text { font-size:40px; line-height:1.5; font-weight:700; text-align:start; }
.deck-statement-sub { font-size:24px; line-height:1.6; color:${T.muted}; margin-top:12px; text-align:start; }
.deck-stat-value { font-size:96px; line-height:1.1; font-weight:700; text-align:start; }
/* Key terms as cards: three to a row, a four a 2x2 (a lone fourth would hang off the edge). The grid takes the document's own direction. */
.deck-body.deck-concepts { display:grid; grid-template-columns:repeat(3, 1fr); gap:24px; align-content:center; align-items:stretch; }
.deck-body.deck-concepts-four { grid-template-columns:repeat(2, 1fr); }
.deck-concept { display:flex; align-items:center; padding:44px 32px; min-height:230px; background:${T.card}; border:1px solid ${T.border}; border-top-width:6px; border-radius:24px; }
.deck-concept-text { font-size:36px; line-height:1.45; font-weight:600; text-align:start; }
.deck-body.deck-quote { justify-content:center; gap:4px; }
.deck-quote-mark { font-size:96px; line-height:0.9; font-weight:700; text-align:start; }
.deck-quote-text { font-size:36px; line-height:1.65; font-weight:600; text-align:start; }
.deck-quote-by { font-size:22px; line-height:1.6; font-weight:600; margin-top:22px; text-align:start; }
.deck-stat-label { font-size:26px; line-height:1.5; font-weight:600; text-align:start; }
.deck-stat-source { font-size:14px; line-height:1.6; color:${T.muted}; margin-top:10px; text-align:start; }
.deck-body.deck-compare { display:flex; flex-direction:row; gap:18px; align-items:stretch; }
.deck-compare-col { flex:1; border:2px solid ${T.border}; border-radius:18px; padding:24px 28px; background:${T.card}; }
.deck-compare-head { font-size:30px; line-height:1.4; font-weight:700; color:${T.muted}; margin-bottom:12px; text-align:start; }
.deck-compare-item { font-size:24px; line-height:1.7; margin-bottom:8px; text-align:start; }
.deck-steps { gap:18px; }
/* Structure layouts. Flex rows and table cells use the document's own direction —
   never row-reverse or a hand-flipped order, which would cancel it. */
.deck-body.deck-timeline { justify-content:center; }
.deck-tl-row { display:flex; align-items:flex-start; width:100%; }
.deck-tl-item { flex:1; min-width:0; padding-inline-end:10px; }
.deck-tl-rail { display:flex; align-items:center; height:38px; margin-bottom:18px; }
.deck-tl-dot { width:26px; height:26px; border-radius:50%; border:6px solid; background:${T.card}; flex-shrink:0; box-sizing:content-box; }
.deck-tl-line { flex:1; height:5px; border-radius:3px; }
.deck-tl-label { font-size:36px; font-weight:700; line-height:1.3; margin-bottom:10px; text-align:start; }
.deck-tl-text { font-size:26px; line-height:1.55; text-align:start; }
.deck-body.deck-stats { flex-direction:row; align-items:center; justify-content:center; gap:26px; }
.deck-stats-card { flex:1; max-width:330px; padding:48px 24px; text-align:center; background:${T.card}; border:1px solid ${T.border}; border-radius:28px; }
.deck-stats-value { font-size:84px; line-height:1.1; font-weight:700; }
.deck-stats-label { font-size:26px; line-height:1.45; margin-top:14px; }
.deck-body.deck-tablewrap { justify-content:center; }
.deck-table { width:100%; border-collapse:separate; border-spacing:0; background:${T.card}; border:1px solid ${T.border}; border-radius:18px; overflow:hidden; }
.deck-table th { color:#fff; font-size:28px; font-weight:700; padding:18px 24px; text-align:start; }
.deck-table td { font-size:26px; line-height:1.5; padding:18px 24px; text-align:start; border-top:1px solid ${T.border}; }
.deck-table tbody tr:nth-child(even) td { background:${T.bg}; }
.deck-body.deck-flow { align-items:stretch; justify-content:center; }
.deck-flow-row { display:flex; flex-wrap:nowrap; align-items:center; justify-content:center; gap:12px; }
.deck-flow-node { flex:1 1 0; min-width:0; max-width:270px; padding:24px 14px; background:${T.card}; border:3px solid; border-radius:20px; font-size:24px; font-weight:700; line-height:1.4; text-align:center; overflow-wrap:break-word; }
.deck-flow-dense .deck-flow-node { font-size:21px; padding:20px 10px; }
.deck-flow-arrow { display:flex; flex-shrink:0; }
html[dir="rtl"] .deck-flow-arrow svg { transform:scaleX(-1); }
.deck-flow-loop { align-self:center; display:inline-flex; align-items:center; gap:10px; margin-top:34px; padding:12px 28px; border:2px solid; border-radius:999px; font-size:22px; font-weight:700; }
.deck-body.deck-diagram-body { align-items:center; justify-content:center; }
.deck-diagram { position:relative; margin:0 auto; flex-shrink:0; }
.deck-diagram svg { position:absolute; inset:0; }
.deck-diagram-text { position:absolute; display:flex; align-items:center; justify-content:center; text-align:center; line-height:1.25; overflow:hidden; box-sizing:border-box; }
.deck-diagram-lines { display:block; max-width:100%; }
.deck-step { display:flex; flex-direction:row; align-items:center; gap:16px; }
.deck-step-num { flex-shrink:0; width:56px; height:56px; border-radius:50%; color:#fff; font-size:28px; font-weight:700; display:flex; align-items:center; justify-content:center; }
.deck-step-text { font-size:28px; line-height:1.6; text-align:start; }
.deck-slide { width:297mm; height:210mm; background:${T.bg}; color:${T.text}; position:relative; overflow:hidden; page-break-after:always; display:flex; flex-direction:column; }
.deck-title-slide { background:radial-gradient(circle at 30% 20%, ${T.blob}, transparent 60%), ${T.bg}; }
.deck-hero-img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:0; }
.deck-hero-gradient { position:absolute; inset:0; z-index:1; background:linear-gradient(180deg, rgba(13,13,20,0.35), rgba(13,13,20,0.92)); }
/* A flow child above the footer, not an overlay pinned near it: PhET's required
   credit is ~100 characters and wraps, and a fixed offset would stop clearing
   the footer the moment it did. */
.deck-hero-credit { position:relative; z-index:2; flex-shrink:0; text-align:center; padding:0 32px 8px; font-size:12px; line-height:1.5; color:rgba(255,255,255,0.85); }
.deck-title-content { position:relative; z-index:2; flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:50px; text-align:center; }
.deck-divider-slide { display:flex; flex-direction:column; }
/* The projected deck sits on two low-contrast circles; pseudo-elements keep
   them out of the markup. Not on title or divider slides — those carry a photo
   or a flat accent panel and the circles would muddy both. */
.deck-slide:not(.deck-title-slide):not(.deck-divider-slide)::before { content:''; position:absolute; top:-95px; inset-inline-start:-70px; width:300px; height:300px; border-radius:50%; background:${T.blob}; z-index:0; }
.deck-slide:not(.deck-title-slide):not(.deck-divider-slide)::after { content:''; position:absolute; bottom:-130px; inset-inline-end:-90px; width:340px; height:340px; border-radius:50%; background:${T.blob}; z-index:0; }
.deck-divider-content { position:relative; z-index:2; flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:50px; text-align:center; }
.deck-divider-icon { display:block; margin-bottom:18px; opacity:0.92; }
.deck-divider-title { font-size:56px; font-weight:700; color:#fff; line-height:1.35; max-width:860px; }
.deck-title-rule { width:74px; height:5px; border-radius:3px; background:${T.secondary}; margin:0 0 18px; }
.deck-on-photo .deck-title-main, .deck-on-photo .deck-title-meta, .deck-on-photo .deck-title-summary { color:#fff; }
.deck-on-photo .deck-title-badge { background:rgba(255,255,255,0.16); color:#fff; }
.deck-divider-subtitle { font-size:24px; color:rgba(255,255,255,0.85); margin-top:14px; }
.deck-title-badge { background:${T.accent}1F; color:${T.accent}; font-size:14px; letter-spacing:3px; font-weight:700; padding:5px 18px; border-radius:20px; margin-bottom:24px; }
.deck-title-main { font-size:54px; font-weight:700; color:${T.text}; line-height:1.3; margin-bottom:18px; max-width:860px; }
.deck-title-meta { font-size:24px; line-height:1.6; max-width:760px; color:${T.muted}; margin-bottom:12px; }
.deck-title-summary { font-size:18px; color:${T.muted}; max-width:720px; line-height:1.7; }
.deck-header { position:relative; z-index:2; display:flex; align-items:center; gap:10px; min-height:96px; flex-shrink:0; padding:16px 48px; border-bottom:1.5px solid; }
.deck-emoji { font-size:32px; display:inline-flex; align-items:center; }
.deck-icon { display:block; }
.deck-icon-inline { display:inline-block; vertical-align:-0.2em; margin-inline-end:6px; }
.deck-eyebrow { font-size:36px; line-height:1.35; font-weight:700; }
.deck-body { position:relative; z-index:2; flex:1; padding:32px 48px; overflow:hidden; display:flex; flex-direction:column; justify-content:flex-start; gap:14px; }
/* Two columns when the slide carries its own figure. flex-direction:row
   only - the document's dir attribute already lays these right-to-left in
   Arabic, and row-reverse would reverse a reversal.
   Named "split" rather than reusing the slide class prefix: a test counts
   that prefix to count slides, so a prefixed child class would inflate it -
   and so would naming it in this comment, which is why it is not named here.
   No backticks either: this whole stylesheet is one template literal. */
.deck-body.split { flex-direction:row; align-items:center; gap:28px; }
.split-text { flex:1 1 55%; min-width:0; display:flex; flex-direction:column; gap:10px; }
.split-fig { flex:0 1 42%; margin:0; display:flex; flex-direction:column; align-items:center; gap:8px; }
.split-fig img { max-width:100%; max-height:120mm; object-fit:contain; border-radius:10px; }
.split-fig figcaption { font-size:12px; color:#6b7280; text-align:center; white-space:pre-line; }
.deck-body-center { align-items:center; justify-content:center; text-align:center; }
/* A text-only slide with room to spare: --fit is set inline by fitBodyPx and the
   block is centred in the body instead of hugging the header. */
.deck-body.deck-fit { justify-content:center; }
.deck-fit .deck-line, .deck-fit .deck-card-text { font-size:var(--fit); }
/* A lone plain line is a value or a sentence, not a list: centre it too. */
.deck-fit .deck-line:only-child { text-align:center; }
.deck-line { font-size:26px; line-height:1.8; color:${T.text}; }
.deck-card { display:flex; align-items:center; gap:14px; background:${T.card}; border:1px solid ${T.border}; border-radius:14px; padding:16px 22px; }
.deck-card-bar { width:5px; align-self:stretch; border-radius:3px; flex-shrink:0; }
.deck-card-text { flex:1; font-size:26px; line-height:1.7; }
.deck-formula { background:${T.card}; border:1px solid ${T.border}; border-radius:16px; padding:18px 20px; text-align:center; font-size:32px; font-weight:700; color:${T.text}; font-family:'Readex Pro','Arial','Tahoma',sans-serif; }
.deck-eq { font-size:32px; font-weight:700; color:${T.text}; text-align:center; line-height:1.6; }
.deck-answer { margin-top:22px; border:1.5px solid; border-radius:12px; padding:16px 24px; background:${T.card}; min-width:320px; }
.deck-answer-label { font-size:14px; font-weight:700; letter-spacing:1px; text-transform:uppercase; margin-bottom:8px; }
/* Worked-example answer: the working one numbered row per step, the result set
   apart beneath. Row direction is left to the document's own dir — never
   row-reverse. The equations are LTR runs, so each row's text is start-aligned. */
.deck-working { display:flex; flex-direction:column; gap:10px; margin-bottom:12px; }
.deck-working-row { display:flex; flex-direction:row; align-items:center; gap:12px; font-size:24px; line-height:1.6; }
.deck-working-num { flex-shrink:0; width:34px; height:34px; border-radius:50%; color:#fff; font-size:18px; font-weight:700; display:flex; align-items:center; justify-content:center; font-family:'Readex Pro','Arial','Tahoma',sans-serif; }
.deck-working-eq { text-align:start; }
.deck-final { border-top:1.5px solid; padding-top:10px; }
/* width:100% is what makes the SVG (width:100%) fill the box: the box has auto
   side margins, which stop a flex item stretching, so on a content slide it used
   to shrink to the SVG's own intrinsic size — a pie the size of a thumbnail. */
.deck-plot { width:100%; margin:14px auto 0; max-width:660px; }
.deck-plot svg { width:100%; height:auto; }
.deck-verified { margin-top:12px; font-size:11px; font-weight:600; display:flex; flex-direction:column; align-items:center; gap:4px; }
.deck-evidence { font-size:10px; color:${T.muted}; font-weight:400; }
.deck-options { display:flex; flex-direction:column; gap:10px; margin-top:22px; min-width:560px; }
.deck-option { display:flex; align-items:center; gap:12px; border:1.5px solid ${T.border}; border-radius:12px; padding:14px 22px; font-size:22px; color:${T.text}; background:${T.card}; }
.deck-option-correct { background:${T.accent}14; border-color:${T.accent}; font-weight:700; }
.deck-option-letter { font-size:22px; font-weight:700; min-width:20px; }
.deck-option-text { flex:1; }
.deck-option-tick { font-size:22px; font-weight:700; }
.deck-chip-row { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin-bottom:18px; }
.deck-chip { border:1.5px solid; border-radius:8px; padding:5px 12px; font-size:13px; font-weight:700; }
.deck-graph-note { font-size:11px; color:${T.muted}; max-width:420px; line-height:1.7; }
.deck-body-media { gap:16px; }
.deck-media-img { max-width:80%; max-height:130mm; object-fit:cover; border-radius:12px; box-shadow:0 8px 24px rgba(34,48,60,0.18); }
.deck-media-caption { font-size:11px; color:${T.muted}; white-space:pre-line; }
.deck-fig-note { display:block; font-size:20px; line-height:1.55; color:${T.text}; margin:0 auto 6px; max-width:900px; }
.split-fig .deck-fig-note { font-size:17px; }
.deck-video-title { font-size:15px; color:${T.text}; max-width:520px; line-height:1.6; margin-bottom:20px; }
.deck-video-link { display:inline-block; border:1.5px solid; border-radius:10px; padding:10px 22px; font-size:15px; font-weight:700; text-decoration:none; }
.deck-video-url { font-size:10px; color:${T.muted}; margin-top:14px; word-break:break-all; max-width:420px; }
.deck-video-note { font-size:11px; color:${T.muted}; margin-top:12px; }
/* 13px, not the 9px it was: the credit line and page counter are read from the
   back of a room, and 9px is below what a projector resolves. The two dark
   surfaces (the photo slides and the flat teal divider) need light text — muted
   brown on teal was close to invisible. */
.deck-footer { position:relative; z-index:2; height:40px; border-top:1px solid ${T.border}; display:flex; align-items:center; justify-content:space-between; padding:0 32px; flex-shrink:0; }
.deck-footer span { font-size:13px; color:${T.muted}; }
.deck-divider-slide .deck-footer, .deck-on-photo .deck-footer { border-top-color:rgba(255,255,255,0.35); }
.deck-divider-slide .deck-footer span, .deck-on-photo .deck-footer span { color:rgba(255,255,255,0.9); }
/* Teacher notes: ordinary flowing pages after the deck, paginated by the
   browser, each slide's block kept whole. Body-sized type — these are read at
   a desk, not off a wall. */
.notes-pages { page-break-before:always; background:${T.card}; color:${T.text}; padding:18mm 20mm; }
.notes-heading { font-size:26px; font-weight:700; color:${T.primary}; margin-bottom:18px; font-family:'Readex Pro','Arial','Tahoma',sans-serif; }
.notes-slide { break-inside:avoid; page-break-inside:avoid; border-top:1px solid ${T.border}; padding:14px 0 10px; }
.notes-title { font-size:17px; font-weight:700; margin-bottom:8px; font-family:'Readex Pro','Arial','Tahoma',sans-serif; }
.notes-label { font-size:11px; font-weight:700; color:${T.muted}; text-transform:uppercase; letter-spacing:1px; margin-top:8px; }
.notes-text { font-size:14px; line-height:1.7; }
${MATH_HTML_STYLES}
</style>
</head>
<body>
${slidesHtml}
${notesHtml}
</body>
</html>`;
}
