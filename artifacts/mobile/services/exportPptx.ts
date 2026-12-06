/**
 * Real .pptx export for a Slides Maker deck — a native PowerPoint file the
 * teacher can open, edit, and reuse, not a PDF that merely looks like slides.
 *
 * PPTX text runs have no layout engine: there's no way to draw a stacked
 * fraction bar or a raised exponent inside a text box the way MathText.tsx
 * or the HTML export can. `mathLineToUnicode` degrades math to real Unicode
 * superscripts where one exists (covers every exponent this curriculum
 * actually uses) and parenthesized `(a)/(b)` / `√(...)` otherwise — readable,
 * and the teacher can still reshape it once the file is open in PowerPoint.
 *
 * Save/share follows the exact pattern `exportAsWord` already established for
 * `docx` in `share.ts`: a Blob + browser download on web, a base64 write to
 * cache + the native share sheet everywhere else. Kept in its own module
 * (rather than folded into share.ts) because pptxgenjs is a meaningfully
 * larger dependency than docx and this way it only loads when exported.
 */
import { fetchWithTimeout } from './fetchWithTimeout';
import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

import { figureViewFor, visualForExport, visualForSlide, type VisualBlock } from './deckVisuals.ts';
import { drawPptxEarlyFigure } from './pptxEarlyFigure.ts';
import { isEarlyFigure } from '@workspace/figure';
import { isBulletLine, looksLikeEquation, stripBullet, workingSteps } from './deckText.ts';
import { asPhotoHero, resolveSlideLayout } from './slideLayout.ts';
import { diagramGeometry, isDiagram } from './diagramGeometry.ts';
import { drawPptxDiagram } from './pptxDiagram.ts';
import { slideTeacherNotesText } from './deckNotes.ts';
import { textDefaults, withTextDefaults } from './pptxText.ts';
import { saveBlob } from './webSave.ts';
import { creditSegments, type PhotoCredit } from './photoCredit.ts';
import { splitFigureCaption } from './figureCaption.ts';
import type { ActivitySlide, ClassroomActivity } from '@/services/ai/AIService';
import { mathLineToUnicode, prettifySymPy } from '@/services/mathRender';
import { trackEvent } from '@/services/analytics';

/**
 * Readex Pro carries headings, Almarai body copy — the same split
 * app/_layout.tsx makes on screen. It said Cairo until 2026-10-08, a face the
 * app never loads, so the exported deck's headings were in a different
 * typeface from the projected one.
 */
const HEAD_FONT = 'Readex Pro';
const BODY_FONT = 'Almarai';

import * as theme from './deckTheme.ts';

// pptxgenjs takes hex without the leading '#'; deckTheme stores it with one.
// Built per export from the deck's own theme — see `resolveDeckTheme`.
function pptxPalette(T: theme.DeckTheme) {
  return {
    bg: theme.pptxHex(T.bg),
    card: theme.pptxHex(T.card),
    border: theme.pptxHex(T.border),
    text: theme.pptxHex(T.text),
    muted: theme.pptxHex(T.muted),
    accent: theme.pptxHex(T.accent),
    primary: theme.pptxHex(T.primary),
    secondary: theme.pptxHex(T.secondary),
    blob: theme.pptxHex(T.blob),
  };
}

/**
 * Fetches an image URL ourselves and hands pptxgenjs the raw bytes (`data:`)
 * instead of a remote `path`. pptxgenjs's own remote-image path does an
 * internal XHR/https fetch with no error boundary the caller can react to —
 * if that fetch fails (offline, a CORS-restrictive host, a dead link), the
 * whole `pptx.write()` call rejects and the export fails outright. Fetching
 * up front means a failed photo degrades to "no photo on this slide",
 * matching the unconfigured-key fallback, rather than losing the export.
 */
/**
 * The slide's own figure, in the column the caller reserved for it.
 *
 * Degrades to nothing when the fetch fails, for the reason `fetchAsDataUrl`
 * documents: a rejected image would otherwise reject the whole `pptx.write()`
 * and cost the teacher the entire export rather than one picture. The text
 * column is already laid out narrow by then, which leaves whitespace — the
 * honest outcome, and the same one the on-screen and HTML renderers reach
 * when a figure was never bundled.
 */
async function addSideImage(
  s: PptxSlide,
  slide: ActivitySlide,
  x: number,
  w: number,
  mutedHex: string,
  textHex: string,
): Promise<void> {
  const dataUrl = await fetchAsDataUrl(slide.sideImageUrl!);
  if (!dataUrl) return;
  const h = 2.9;
  const y = 1.35;
  s.addImage({ data: dataUrl, x, y, w, h, sizing: { type: 'contain', w, h } });
  if (slide.sideImageCaption) {
    // Tall enough for a figure note above its book citation (bookFigureNotes.ts):
    // the side column is under 3 inches wide, so a 140-character note at 12 pt
    // wraps to four or five lines before the citation. Top-aligned, so a
    // one-line caption still sits right under the picture.
    s.addText(figureCaptionRuns(slide.sideImageCaption, slide.sideImageCredit, 12, textHex), {
      x, y: y + h + 0.1, w, h: 1.15,
      align: 'center', valign: 'top', fit: 'shrink', fontSize: 10, color: mutedHex,
    });
  }
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  // A teacher's uploaded photo is kept in the deck as a data URL already.
  if (/^data:image\//i.test(url)) return url;
  try {
    // A stalled image host left `exportingPptx` true for good — the export
    // button spun until the app was restarted.
    const res = await fetchWithTimeout(url, {}, 20_000);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Full-bleed cover image plus a dark scrim, for the title slide and dividers.
 * pptxgenjs has no gradient fill, so the scrim is one flat semi-transparent
 * rectangle rather than the top-to-bottom fade the HTML/native versions use.
 * Returns whether a photo was actually placed, so the caller can fall back
 * to a flat accent panel when the fetch above came back empty.
 */
type PptxSlide = ReturnType<InstanceType<typeof import('pptxgenjs').default>['addSlide']>;

/**
 * A caption as PowerPoint text: the Unsplash credit's photographer and
 * "Unsplash" runs become real hyperlinks when `credit` still matches the
 * caption (see `creditSegments`); anything else stays the plain string.
 */
function captionRuns(caption: string, credit?: PhotoCredit): Parameters<PptxSlide['addText']>[0] {
  const segs = creditSegments(caption, credit);
  if (!segs) return caption;
  return segs.map(s => (s.url ? { text: s.text, options: { hyperlink: { url: s.url } } } : { text: s.text }));
}

/**
 * A figure's caption as PowerPoint runs: an approved note (`splitFigureCaption`)
 * at `noteSize` in the slide's text colour, then the citation on its own line
 * at the box's small caption size. A caption with no note is `captionRuns`
 * exactly, so photo credits and bare citations are unchanged.
 */
function figureCaptionRuns(
  caption: string,
  credit: PhotoCredit | undefined,
  noteSize: number,
  noteHex: string,
): Parameters<PptxSlide['addText']>[0] {
  const { note, citation } = splitFigureCaption(caption);
  if (!note) return captionRuns(caption, credit);
  const cite = captionRuns(citation, credit);
  return [
    { text: note, options: { fontSize: noteSize, color: noteHex, breakLine: true } },
    ...(typeof cite === 'string' ? [{ text: cite }] : cite),
  ];
}

/**
 * The scrim under a hero photo — its own constant, NOT `DECK_BG`. It was
 * `DECK_BG` while the deck was near-black, and when the palette went cream the
 * scrim went with it: a 75%-opaque cream wash with white text on top, which is
 * an unreadable cover in every PPTX that had a photo. The white text below
 * needs a dark ground whatever colour the slides are. Matches the midpoint of
 * the `rgba(13,13,20,0.35→0.92)` gradient the HTML and native covers use.
 */
const HERO_SCRIM = '0D0D14';
const HERO_SCRIM_TRANSPARENCY = 40;

/**
 * The two soft circles the projected slide sits on. Drawn first so every
 * later shape and text box stacks above them — pptxgenjs has no z-index, add
 * order is the whole story.
 */
function addBlobs(s: PptxSlide, blobHex: string): void {
  const blob = { color: blobHex };
  s.addShape('ellipse', { x: -1.0, y: -1.1, w: 3.2, h: 3.2, fill: blob, line: blob });
  s.addShape('ellipse', { x: 7.9, y: 3.7, w: 3.4, h: 3.4, fill: blob, line: blob });
}

/**
 * The plotted curves as a NATIVE PowerPoint line chart, not a picture of one.
 * The teacher can restyle it and it stays sharp at any projector resolution.
 *
 * One definition for all three slide kinds that draw a curve — the graph
 * slide, and a check that carries the figure its stem refers to. Only the box
 * differs, so only the box is a parameter; the styling drifting between them
 * is how one export ends up looking like a different product from the other.
 */
function addPlotChart(
  s: PptxSlide,
  plot: VisualBlock,
  box: { x: number; y: number; w: number; h: number },
): void {
  // A check may carry a data chart rather than a curve («according to the
  // chart…»); it sits in the same box above the options.
  // A figure is not a chart; it is drawn by `addFigure`, never here.
  if (plot.kind === 'figure') return;
  if (plot.kind === 'chart') {
    s.addChart(plot.chartType === 'pie' ? 'pie' : 'bar', [{ name: '', labels: plot.categories, values: plot.values }], {
      ...box, showLegend: plot.chartType === 'pie', legendPos: 'r', showValue: plot.chartType !== 'pie',
    });
    return;
  }
  s.addChart(
    'line',
    plot.series.map(series => ({
      name: series.label,
      labels: series.points.map(pt => pt.x.toFixed(2)),
      values: series.points.map(pt => pt.y),
    })),
    {
      ...box,
      showLegend: plot.series.length > 1,
      legendPos: 'b',
      lineSmooth: true,
      lineDataSymbol: 'none',
      // Sampled at 80 points — every category label would be an unreadable
      // smear along the axis.
      catAxisHidden: true,
    },
  );
}

/**
 * `credit` is a licence condition, not decoration: Unsplash requires
 * photographer attribution, CC-BY requires it by name, VOA asks for it. A
 * .pptx travels further than any other export here — it gets emailed, reused
 * and re-presented — so a hero photo leaving without its credit is the worst
 * of the three paths that used to drop it.
 */
async function addHeroBackground(s: PptxSlide, url: string, credit?: string, creditLinks?: PhotoCredit): Promise<boolean> {
  const dataUrl = await fetchAsDataUrl(url);
  if (!dataUrl) return false;
  s.addImage({ data: dataUrl, x: 0, y: 0, w: 10, h: 5.63, sizing: { type: 'cover', w: 10, h: 5.63 } });
  s.addShape('rect', { x: 0, y: 0, w: 10, h: 5.63, fill: { color: HERO_SCRIM, transparency: HERO_SCRIM_TRANSPARENCY } });
  if (credit) {
    s.addText(captionRuns(credit, creditLinks), {
      x: 0.4, y: 5.18, w: 9.2, h: 0.28, align: 'center',
      fontSize: 9, color: 'FFFFFF', transparency: 28,
    });
  }
  return true;
}

/** A line rendered for a PowerPoint text run: math-aware, HTML-safe is moot (no HTML here). */
function pptxLine(line: string, isEquation: boolean): string {
  return isEquation ? mathLineToUnicode(line) : line;
}

export async function exportDeckAsPptx(
  deck: ClassroomActivity,
  isAr: boolean,
  filename: string,
): Promise<void> {
  trackEvent('material_exported', { format: 'pptx' });
  // Dynamic import: pptxgenjs is a meaningfully sized dependency, loaded only
  // when a teacher actually exports — same reasoning as docx in share.ts.
  const PptxGenJS = (await import('pptxgenjs')).default;
  const L = (ar: string, en: string) => (isAr ? ar : en);
  // One theme for the whole file: the one the deck carries, else its subject's.
  const T = theme.resolveDeckTheme(deck);
  const P = pptxPalette(T);
  const deckSlideAccent = (type: ActivitySlide['type']): string =>
    theme.pptxHex(theme.slideTypeAccent(type, T));

  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'IQRA_16x9', width: 10, height: 5.63 });
  pptx.layout = 'IQRA_16x9';
  pptx.rtlMode = isAr;
  // The app's real typefaces instead of Arial. PowerPoint cannot embed a font
  // from pptxgenjs — this NAMES them, so the deck renders correctly wherever
  // Readex Pro/Almarai are installed and falls back to a system Arabic face
  // otherwise, which is no worse than the Arial it printed before. Uploaded to
  // Google Slides (checked 2026-11-27), Readex Pro comes through but Almarai
  // is substituted with Arial, although every run names it.
  // The theme names them for Latin text only — it has no complex-script face,
  // which is the one PowerPoint draws Arabic in — so every text box also gets
  // its face per run, in the addText wrapper below (`withTextDefaults`).
  pptx.theme = { headFontFace: HEAD_FONT, bodyFontFace: BODY_FONT };

  const rtlAlign: 'right' | 'left' = isAr ? 'right' : 'left';

  // A for-of loop, not forEach, because addHeroBackground fetches the photo
  // itself now (see its comment) — forEach can't be awaited, so the fetch
  // would still be in flight when pptx.write() below runs and the image
  // would silently never make it into the file.
  for (const [i, slide] of deck.slides.entries()) {
    const s = pptx.addSlide();
    s.background = { color: P.bg };
    // The teacher's notes go in the speaker-notes pane, where PowerPoint's
    // presenter view shows them to the teacher and never to the class. Set
    // here, before the per-type branches, because most of those `continue`.
    const notes = slideTeacherNotesText(slide, isAr);
    if (notes) s.addNotes(notes);
    // Every text box's direction, typeface and language, defaulted here once so
    // no individual addText call can be missed — see `withTextDefaults`. An
    // Arabic line is laid out right-to-left (without it Arabic is
    // right-aligned but laid out LTR, punctuation and bullets on the wrong
    // side); a line with no Arabic letter left-to-right, or «(2, 0)» prints
    // as «(0 ,2)».
    {
      const addText = s.addText.bind(s) as (text: unknown, opts?: object) => unknown;
      s.addText = ((text: unknown, opts?: Record<string, unknown>) =>
        addText(...withTextDefaults(text, opts, isAr, BODY_FONT))) as typeof s.addText;
    }

    if (i === 0) {
      // Title slide.
      const onPhoto = slide.mediaUrl ? await addHeroBackground(s, slide.mediaUrl, slide.mediaCaption, slide.mediaCredit) : false;
      if (!onPhoto) addBlobs(s, P.blob);
      const [meta, ...rest] = slide.content.split('\n\n');
      s.addText('Iqrra', {
        x: 0, y: 0.5, w: '100%', h: 0.4, align: 'center',
        fontSize: 12, color: onPhoto ? 'FFFFFF' : P.accent, bold: true, charSpacing: 4,
      });
      s.addText(slide.title, {
        x: 0.6, y: 1.6, w: 8.8, h: 1.4, align: 'center',
        fontSize: 32, color: onPhoto ? 'FFFFFF' : P.text, bold: true, fontFace: HEAD_FONT, valign: 'middle',
      });
      // The pink rule under the title — the projector's one flash of the
      // second accent, and the quickest tell that this is the same deck.
      s.addShape('rect', { x: 4.4, y: 3.0, w: 1.2, h: 0.06, fill: { color: P.secondary } });
      if (meta) {
        s.addText(meta, {
          x: 0.6, y: 3.2, w: 8.8, h: 0.5, align: 'center',
          fontSize: 14, color: onPhoto ? 'FFFFFF' : P.muted,
        });
      }
      if (rest.length) {
        s.addText(rest.join(' '), {
          x: 1.2, y: 3.8, w: 7.6, h: 1.2, align: 'center',
          fontSize: 11, color: onPhoto ? 'FFFFFF' : P.muted,
        });
      }
      continue;
    }

    // A `photo` layout is drawn as the section break is: same full-bleed photo,
    // same scrim, same credit line.
    const photoHero = asPhotoHero(slide);
    if (slide.type === 'divider' || photoHero) {
      const hs = photoHero ?? slide;
      // Full-bleed, like the title slide — a pacing break, not another
      // header-bar-and-bullets content slide.
      const gotPhoto = hs.mediaUrl ? await addHeroBackground(s, hs.mediaUrl, hs.mediaCaption, hs.mediaCredit) : false;
      if (!gotPhoto) s.background = { color: deckSlideAccent('divider') };
      s.addText(hs.title, {
        x: 0.6, y: 2.1, w: 8.8, h: 1.2, align: 'center', valign: 'middle',
        fontSize: 36, color: 'FFFFFF', bold: true, fontFace: HEAD_FONT,
      });
      if (hs.content) {
        s.addText(hs.content, {
          x: 1.2, y: 3.3, w: 7.6, h: 0.6, align: 'center',
          fontSize: 14, color: 'FFFFFF',
        });
      }
      continue;
    }

    const accent = deckSlideAccent(slide.type);
    addBlobs(s, P.blob);

    // Header: title on the reading edge with a short accent rule under it —
    // the same shape SlideView draws on screen. It used to be a sliver of
    // accent in the top-left corner, which in an Arabic deck sat on the wrong
    // edge entirely and read as a rendering artefact.
    s.addText(slide.title, {
      x: 0.55, y: 0.22, w: 8.9, h: 0.5, align: rtlAlign, valign: 'middle',
      fontSize: 20, color: accent, bold: true, fontFace: HEAD_FONT,
    });
    s.addShape('rect', {
      x: isAr ? 8.55 : 0.55, y: 0.78, w: 0.9, h: 0.05, fill: { color: accent },
    });

    // A slide that asked to be drawn in one of the shapes from
    // `services/slideLayout.ts`. Sits above the type branches for the same
    // reason it does in the other two renderers: a layout is about drawing,
    // the types below are about content. `null` — no layout, or one whose data
    // was too thin — falls through untouched.
    const layout = resolveSlideLayout(slide);
    // Cycle, tree, Venn and mind map: native shapes from the shared geometry,
    // built in inches for the 8.9 × 3.99 in area under the heading (the rule
    // under the title ends at y 0.83, the drawing ends at 5.34 of 5.63).
    if (isDiagram(layout)) {
      const g = diagramGeometry(layout, 8.9, 3.99, isAr);
      drawPptxDiagram(s, g, {
        card: P.card, tint: theme.pptxHex(theme.diagramTint(T)), accent, border: P.border, text: P.text,
      }, { x: 0.55, y: 1.35, rtl: isAr, font: HEAD_FONT });
      continue;
    }
    if (layout && layout.kind !== 'photo') {
      if (layout.kind === 'statement') {
        s.addText(layout.text, {
          x: 0.55, y: 1.6, w: 8.9, h: 2.2, align: rtlAlign, valign: 'middle',
          fontSize: 40, color: accent, bold: true, fontFace: HEAD_FONT,
        });
        s.addShape('rect', {
          x: isAr ? 8.55 : 0.55, y: 3.9, w: 0.9, h: 0.05, fill: { color: accent },
        });
        continue;
      }

      if (layout.kind === 'stat') {
        s.addText(layout.value, {
          x: 0.55, y: 1.3, w: 8.9, h: 1.6, align: rtlAlign, valign: 'bottom',
          fontSize: 88, color: accent, bold: true, fontFace: HEAD_FONT,
        });
        s.addShape('rect', {
          x: isAr ? 8.55 : 0.55, y: 3.05, w: 0.9, h: 0.05, fill: { color: accent },
        });
        s.addText(layout.label, {
          x: 0.55, y: 3.25, w: 8.9, h: 0.9, align: rtlAlign, valign: 'top',
          fontSize: 22, color: P.text, bold: true, fontFace: HEAD_FONT,
        });
        if (layout.source) {
          s.addText(layout.source, {
            x: 0.55, y: 4.2, w: 8.9, h: 0.5, align: rtlAlign, valign: 'top',
            fontSize: 12, color: P.muted, fontFace: BODY_FONT,
          });
        }
        continue;
      }

      if (layout.kind === 'compare') {
        // Columns follow the reading order: in an Arabic deck the first column
        // belongs on the right, and pptx positions absolutely, so the swap is
        // done here rather than by any direction flag.
        const cols: [string, string[], boolean][] = [
          [layout.leftTitle, layout.left, true],
          [layout.rightTitle, layout.right, false],
        ];
        cols.forEach(([colTitle, items, primary], idx) => {
          const order = isAr ? cols.length - 1 - idx : idx;
          const x = 0.55 + order * 4.55;
          s.addShape('roundRect', {
            x, y: 1.05, w: 4.35, h: 4.05,
            fill: { color: P.card }, line: { color: primary ? accent : P.border, width: 1.5 },
            rectRadius: 0.12,
          });
          s.addText(colTitle, {
            x: x + 0.25, y: 1.25, w: 3.85, h: 0.5, align: rtlAlign, valign: 'middle',
            fontSize: 18, color: primary ? accent : P.muted, bold: true, fontFace: HEAD_FONT,
          });
          s.addText(items.map(i => `• ${i}`).join('\n'), {
            x: x + 0.25, y: 1.85, w: 3.85, h: 3.05, align: rtlAlign, valign: 'top',
            fontSize: 14, color: P.text, fontFace: BODY_FONT, lineSpacingMultiple: 1.4,
          });
        });
        continue;
      }

      if (layout.kind === 'timeline') {
        // Positions are absolute, so the reading order is applied here: in an
        // Arabic deck the first event belongs on the right.
        const n = layout.events.length;
        const colW = 8.9 / n;
        const railY = 2.0;
        s.addShape('rect', {
          x: 0.55, y: railY - 0.025, w: 8.9, h: 0.05, fill: { color: accent, transparency: 55 },
        });
        layout.events.forEach((ev, i) => {
          const x = 0.55 + (isAr ? n - 1 - i : i) * colW;
          s.addShape('ellipse', {
            x: x + (colW - 0.3) / 2, y: railY - 0.15, w: 0.3, h: 0.3,
            fill: { color: P.card }, line: { color: accent, width: 3 },
          });
          s.addText(ev.label, {
            x: x + 0.05, y: railY + 0.3, w: colW - 0.1, h: 0.5, align: 'center', valign: 'middle',
            fontSize: 20, bold: true, color: accent, fontFace: HEAD_FONT,
          });
          s.addText(ev.text, {
            x: x + 0.05, y: railY + 0.85, w: colW - 0.1, h: 2.2, align: 'center', valign: 'top',
            fontSize: n > 4 ? 12 : 14, color: P.text, fontFace: BODY_FONT,
          });
        });
        continue;
      }

      if (layout.kind === 'stats') {
        const n = layout.items.length;
        const gap = 0.3;
        const cardW = Math.min(2.9, (8.9 - gap * (n - 1)) / n);
        const x0 = 0.55 + (8.9 - (cardW * n + gap * (n - 1))) / 2;
        layout.items.forEach((it, i) => {
          const x = x0 + (isAr ? n - 1 - i : i) * (cardW + gap);
          s.addShape('roundRect', {
            x, y: 1.5, w: cardW, h: 3.0,
            fill: { color: P.card }, line: { color: P.border, width: 1 }, rectRadius: 0.2,
          });
          s.addText(it.value, {
            x, y: 1.75, w: cardW, h: 1.3, align: 'center', valign: 'middle',
            fontSize: n > 3 ? 36 : 44, bold: true, color: accent, fontFace: HEAD_FONT,
          });
          s.addText(it.label, {
            x: x + 0.15, y: 3.1, w: cardW - 0.3, h: 1.2, align: 'center', valign: 'top',
            fontSize: 14, color: P.text, fontFace: BODY_FONT,
          });
        });
        continue;
      }

      if (layout.kind === 'table') {
        // A real PowerPoint table — the teacher can edit a cell. It does not
        // mirror for a right-to-left deck, so the first column is put on the
        // reading edge by reversing each row here.
        const inReadingOrder = (cells: string[]) => (isAr ? [...cells].reverse() : cells);
        const cols = layout.headers.length;
        const head = inReadingOrder(layout.headers).map(h => ({
          text: h,
          options: {
            bold: true, color: 'FFFFFF', fill: { color: accent }, fontSize: 16,
            align: rtlAlign, valign: 'middle' as const, ...textDefaults(h, isAr, HEAD_FONT),
          },
        }));
        // A table does not go through the addText wrapper, so its cells take
        // the same defaults here: a «-2» cell laid out right-to-left read «2-».
        const body = layout.rows.map((row, ri) => inReadingOrder(row).map(c => ({
          text: c,
          options: {
            color: P.text, fill: { color: ri % 2 === 0 ? P.card : P.bg }, fontSize: 14,
            align: rtlAlign, valign: 'middle' as const, ...textDefaults(c, isAr, BODY_FONT),
          },
        })));
        s.addTable([head, ...body], {
          x: 0.55, y: 1.3, w: 8.9, colW: Array(cols).fill(8.9 / cols), rowH: 0.5,
          border: { type: 'solid', pt: 1, color: P.border },
        });
        continue;
      }

      if (layout.kind === 'flow') {
        const n = layout.nodes.length;
        const arrowW = 0.4;
        const pad = 0.08;
        const nodeW = (8.9 - (n - 1) * (arrowW + 2 * pad)) / n;
        const y = 2.1;
        layout.nodes.forEach((node, i) => {
          const x = 0.55 + (isAr ? n - 1 - i : i) * (nodeW + arrowW + 2 * pad);
          s.addShape('roundRect', {
            x, y, w: nodeW, h: 1.4, fill: { color: P.card }, line: { color: accent, width: 2.25 }, rectRadius: 0.15,
          });
          s.addText(node, {
            x: x + 0.05, y, w: nodeW - 0.1, h: 1.4, align: 'center', valign: 'middle',
            fontSize: n > 4 ? 12 : 15, bold: true, color: P.text, fontFace: HEAD_FONT,
          });
          if (i < n - 1) {
            s.addShape(isAr ? 'leftArrow' : 'rightArrow', {
              x: isAr ? x - pad - arrowW : x + nodeW + pad, y: y + 0.45, w: arrowW, h: 0.5,
              fill: { color: accent }, line: { color: accent },
            });
          }
        });
        if (layout.cycle) {
          s.addText(`\u21BB  ${L('ثم تتكرر الدورة', 'then the cycle repeats')}`, {
            x: 2.5, y: 3.9, w: 5.0, h: 0.5, align: 'center', valign: 'middle',
            fontSize: 16, bold: true, color: accent, fontFace: HEAD_FONT,
          });
        }
        continue;
      }

      if (layout.kind === 'concepts') {
        // Cards in rows of three (two when there are four), the first on the
        // reading edge; the last row is centred so a short one does not hang to a side.
        const n = layout.items.length;
        const perRow = n === 4 ? 2 : 3;
        const rows = Math.ceil(n / perRow);
        const gap = 0.3;
        const cardW = (8.9 - gap * (perRow - 1)) / perRow;
        const cardH = rows === 1 ? 2.2 : 1.55;
        const top = rows === 1 ? 1.9 : 1.3;
        layout.items.forEach((item, i) => {
          const row = Math.floor(i / perRow);
          const inRow = row === rows - 1 ? n - row * perRow : perRow;
          const col = i - row * perRow;
          const x0 = 0.55 + (8.9 - (cardW * inRow + gap * (inRow - 1))) / 2;
          const x = x0 + (isAr ? inRow - 1 - col : col) * (cardW + gap);
          const y = top + row * (cardH + gap);
          s.addShape('roundRect', {
            x, y, w: cardW, h: cardH, fill: { color: P.card }, line: { color: P.border, width: 1 }, rectRadius: 0.2,
          });
          s.addShape('rect', { x: x + 0.25, y: y + 0.18, w: 0.5, h: 0.05, fill: { color: accent } });
          s.addText(item, {
            x: x + 0.15, y: y + 0.3, w: cardW - 0.3, h: cardH - 0.45, align: 'center', valign: 'middle',
            fontSize: rows === 1 ? 22 : 18, bold: true, color: P.text, fontFace: HEAD_FONT,
          });
        });
        continue;
      }

      if (layout.kind === 'quote') {
        s.addText('“', {
          x: 0.55, y: 1.0, w: 8.9, h: 1.0, align: rtlAlign, valign: 'bottom',
          fontSize: 66, color: accent, bold: true, fontFace: HEAD_FONT,
        });
        s.addText(layout.text, {
          x: 0.55, y: 2.0, w: 8.9, h: 2.1, align: rtlAlign, valign: 'top',
          fontSize: 26, color: P.text, bold: true, fontFace: HEAD_FONT,
        });
        if (layout.by) {
          s.addText(`— ${layout.by}`, {
            x: 0.55, y: 4.2, w: 8.9, h: 0.5, align: rtlAlign, valign: 'middle',
            fontSize: 16, color: accent, bold: true, fontFace: HEAD_FONT,
          });
        }
        continue;
      }

      // steps
      const STEP_TOP = 1.15;
      const STEP_GAP = 0.12;
      const n = Math.max(layout.steps.length, 1);
      // The gaps come out of the budget too: without them seven steps ended at
      // 5.77in on a 5.63in slide. The number badge shrinks with the row, and
      // the type steps down once rows get short.
      const STEP_H = Math.min(0.72, (3.9 - STEP_GAP * (n - 1)) / n);
      const BADGE = Math.min(0.5, STEP_H);
      const stepFont = STEP_H < 0.45 ? 12 : 16;
      layout.steps.forEach((step, i) => {
        const y = STEP_TOP + i * (STEP_H + STEP_GAP);
        const numX = isAr ? 9.35 - BADGE : 0.55;
        const badgeY = y + (STEP_H - BADGE) / 2;
        s.addShape('ellipse', {
          x: numX, y: badgeY, w: BADGE, h: BADGE, fill: { color: accent },
        });
        s.addText(String(i + 1), {
          x: numX, y: badgeY, w: BADGE, h: BADGE, align: 'center', valign: 'middle',
          fontSize: STEP_H < 0.45 ? 11 : 16, color: 'FFFFFF', bold: true, fontFace: HEAD_FONT,
        });
        s.addText(step, {
          x: isAr ? 0.55 : 1.2, y, w: 8.2, h: STEP_H, align: rtlAlign, valign: 'middle',
          fontSize: stepFont, color: P.text, fontFace: BODY_FONT,
        });
      });
      continue;
    }

    if (slide.type === 'graph') {
      const [context] = slide.content.split('\n\n');
      const commands = slide.graphCommands ?? [];
      // Until `addPlotChart` existed the slide printed the equation as text
      // beside a note saying the graph was interactive inside the app — an
      // apology where the mathematics should have been.
      const visual = visualForSlide(slide);
      if (visual?.kind === 'plot' && visual.series.length) {
        if (context) {
          s.addText(context, { x: 0.8, y: 1.25, w: 8.4, h: 0.5, align: 'center', fontSize: 13, color: P.text });
        }
        addPlotChart(s, visual, { x: 1.0, y: 1.85, w: 8.0, h: 3.2 });
        continue;
      }
      let y = 1.3;
      if (context) {
        s.addText(context, { x: 0.8, y, w: 8.4, h: 0.6, align: 'center', fontSize: 13, color: P.text });
        y += 0.8;
      }
      if (commands.length) {
        s.addText(commands.join('   •   '), {
          x: 0.8, y, w: 8.4, h: 0.5, align: 'center', fontSize: 16, color: accent, bold: true,
        });
        y += 0.7;
      }
      s.addText(
        L(
          'الرسم البياني تفاعلي داخل التطبيق — افتح الشرائح على الشاشة لتحريكه أمام الصف.',
          'The graph is interactive inside the app — open the deck on screen to move it live in front of the class.',
        ),
        { x: 1.2, y, w: 7.6, h: 0.8, align: 'center', fontSize: 10, color: P.muted },
      );
      continue;
    }

    // Any slide may carry a visual, not just graph slides. A chart attached to
    // a content slide reached neither export until this existed — the drawing
    // was only ever wired into the graph branch above.
    // `visualForExport`: ارسم's curve (`visualOnReveal`) is its answer, so it
    // is drawn only on a challenge slide that prints the answer beside it.
    const slideVisual = visualForExport(slide);
    // A plotted curve on a question or challenge slide: a check whose stem
    // says «في الرسم البياني الظاهر…» carries the commands for that figure
    // (see lessonSlides.ts), and those branches lay themselves out around it
    // below rather than falling through to the chart block here.
    // A chart on a check is drawn by that branch too: the chart block below
    // ends the slide, and took the options and the answer with it.
    const isCheck = slide.type === 'question' || slide.type === 'challenge';
    const slidePlot = (slideVisual?.kind === 'plot' && slideVisual.series.length)
      || (isCheck && slideVisual?.kind === 'chart' && slideVisual.categories.length)
      ? slideVisual
      : null;
    // A built-in drawing (number line, ten frame, hundred chart, fact triangle). The teacher's
    // copy prints a challenge's answer, so that slide draws the answer view; a question slide
    // asks, and keeps the question view (its answer is marked on the option row).
    const slideFigure = slideVisual?.kind === 'figure' && isEarlyFigure(slideVisual.figure)
      ? { figure: slideVisual.figure, mode: figureViewFor(slide, slide.type === 'challenge' && !!slide.answer) }
      : null;
    const addFigure = (box: { x: number; y: number; w: number; h: number }) => {
      if (slideFigure) drawPptxEarlyFigure(s, slideFigure.figure, { ...box, mode: slideFigure.mode, lang: isAr ? 'ar' : 'en', font: HEAD_FONT });
    };
    if (!isCheck && slideFigure) {
      const [context] = slide.content.split('\n\n');
      if (context) {
        s.addText(pptxLine(context, false), { x: 0.8, y: 1.1, w: 8.4, h: 0.8, align: 'center', valign: 'middle', fontSize: 15, color: P.text });
      }
      addFigure({ x: 1.4, y: 2.0, w: 7.2, h: 3.0 });
      continue;
    }
    if (!isCheck && slideVisual?.kind === 'chart' && slideVisual.categories.length) {
      const [context] = slide.content.split('\n\n');
      if (context) {
        s.addText(context, { x: 0.8, y: 1.25, w: 8.4, h: 0.5, align: 'center', fontSize: 13, color: P.text });
      }
      s.addChart(
        slideVisual.chartType === 'pie' ? 'pie' : 'bar',
        [{
          name: slide.title,
          labels: slideVisual.categories,
          values: slideVisual.values,
        }],
        {
          x: 1.4, y: 1.85, w: 7.2, h: 3.2,
          showLegend: slideVisual.chartType === 'pie',
          legendPos: 'r',
          showValue: slideVisual.chartType !== 'pie',
        },
      );
      continue;
    }

    if (slide.type === 'media' && slide.mediaKind === 'image' && slide.mediaUrl) {
      const dataUrl = await fetchAsDataUrl(slide.mediaUrl);
      if (dataUrl) {
        s.addImage({
          data: dataUrl, x: 2.0, y: 1.2, w: 6.0, h: 3.4, sizing: { type: 'cover', w: 6.0, h: 3.4 },
        });
      }
      if (slide.mediaCaption) {
        // Room for a figure note (14 pt, up to two lines) above its citation;
        // see addSideImage. Top-aligned so a one-line caption keeps its place.
        s.addText(figureCaptionRuns(slide.mediaCaption, undefined, 14, P.text), {
          x: 0.8, y: 4.66, w: 8.4, h: 0.88, align: 'center', valign: 'top', fit: 'shrink', fontSize: 10, color: P.muted,
        });
      }
      continue;
    }

    if (slide.type === 'media' && slide.mediaKind === 'video' && slide.mediaUrl) {
      // PowerPoint can embed an online video, but only via a player shim that
      // varies by PowerPoint version and often fails offline or on mobile —
      // an inert placeholder in front of a class. A real hyperlink always
      // works, in every version, and matches what the PDF export does.
      if (slide.mediaCaption) {
        s.addText(slide.mediaCaption, {
          x: 0.8, y: 1.5, w: 8.4, h: 1.2, align: 'center', valign: 'middle',
          fontSize: 15, color: P.text,
        });
      }
      s.addText(`▶ ${L('شاهد الفيديو', 'Watch the video')}`, {
        x: 3.0, y: 2.9, w: 4.0, h: 0.5, align: 'center', valign: 'middle',
        fontSize: 16, color: 'B45309', bold: true,
        hyperlink: { url: slide.mediaUrl },
      });
      s.addText(slide.mediaUrl, {
        x: 1.2, y: 3.6, w: 7.6, h: 0.4, align: 'center', fontSize: 9, color: P.muted,
      });
      if (slide.content) {
        s.addText(slide.content, {
          x: 1.2, y: 4.05, w: 7.6, h: 0.4, align: 'center', fontSize: 10, color: P.muted,
        });
      }
      continue;
    }

    if (slide.type === 'media' && slide.mediaKind === 'audio' && slide.mediaUrl) {
      // Same reasoning as the video branch: no reliable embedded player, so a
      // real hyperlink that always works beats an inert placeholder.
      if (slide.mediaCaption) {
        s.addText(slide.mediaCaption, {
          x: 0.8, y: 1.5, w: 8.4, h: 1.2, align: 'center', valign: 'middle',
          fontSize: 15, color: P.text,
        });
      }
      s.addText(`▶ ${L('استمع للتسجيل', 'Listen to the recording')}`, {
        x: 3.0, y: 2.9, w: 4.0, h: 0.5, align: 'center', valign: 'middle',
        fontSize: 16, color: 'B45309', bold: true,
        hyperlink: { url: slide.mediaUrl },
      });
      s.addText(slide.mediaUrl, {
        x: 1.2, y: 3.6, w: 7.6, h: 0.4, align: 'center', fontSize: 9, color: P.muted,
      });
      if (slide.content) {
        s.addText(slide.content, {
          x: 1.2, y: 4.05, w: 7.6, h: 0.4, align: 'center', fontSize: 10, color: P.muted,
        });
      }
      continue;
    }

    if (slide.type === 'media' && slide.mediaKind === 'document' && slide.mediaUrl) {
      // Same reasoning as video/audio: no reliable in-slide viewer for a PDF,
      // so a real hyperlink beats an inert placeholder.
      if (slide.mediaCaption) {
        s.addText(slide.mediaCaption, {
          x: 0.8, y: 1.5, w: 8.4, h: 1.2, align: 'center', valign: 'middle',
          fontSize: 15, color: P.text,
        });
      }
      s.addText(`📄 ${L('افتح المستند', 'Open the document')}`, {
        x: 3.0, y: 2.9, w: 4.0, h: 0.5, align: 'center', valign: 'middle',
        fontSize: 16, color: 'B45309', bold: true,
        hyperlink: { url: slide.mediaUrl },
      });
      s.addText(slide.mediaUrl, {
        x: 1.2, y: 3.6, w: 7.6, h: 0.4, align: 'center', fontSize: 9, color: P.muted,
      });
      if (slide.content) {
        s.addText(slide.content, {
          x: 1.2, y: 4.05, w: 7.6, h: 0.4, align: 'center', fontSize: 10, color: P.muted,
        });
      }
      continue;
    }

    if (slide.type === 'challenge') {
      // The stem gives up height to the curve when there is one — the figure
      // is part of the question, so a layout that pushed the answer card off
      // the bottom edge would be no better than not drawing it at all.
      s.addText(pptxLine(slide.content, true), {
        x: 0.6, y: slidePlot || slideFigure ? 1.05 : 1.2, w: 8.8, h: slidePlot || slideFigure ? 0.75 : 1.0,
        align: 'center', valign: 'middle',
        fontSize: slidePlot || slideFigure ? 18 : 22, color: P.text, bold: true,
      });
      if (slidePlot) addPlotChart(s, slidePlot, { x: 2.4, y: 1.85, w: 5.2, h: 1.7 });
      if (slideFigure) addFigure({ x: 2.4, y: 1.85, w: 5.2, h: 1.7 });
      const answerTop = slidePlot || slideFigure ? 3.65 : 2.4;
      if (slide.answer) {
        // The book's working-then-result chain, one numbered line per step
        // with the result beneath — see `workingSteps`. Not under a plot: the
        // card has no height to give once the curve has taken its share.
        const working = slidePlot || slideFigure ? null : workingSteps(slide.answer);
        const stepsH = working ? working.steps.length * 0.3 : 0;
        // Bottom of the result line; the card and the verified rows hang off it.
        const lineBottom = answerTop + 0.9 + stepsH;
        s.addShape('roundRect', {
          x: 2.0, y: answerTop, w: 6.0, h: lineBottom - answerTop + (slide.verified ? 0.7 : 0.2),
          fill: { color: P.card }, line: { color: accent, width: 1.5 }, rectRadius: 0.08,
        });
        s.addText(L('الإجابة', 'Answer'), {
          x: 2.0, y: answerTop + 0.1, w: 6.0, h: 0.3, align: 'center', fontSize: 9, color: accent, bold: true,
        });
        working?.steps.forEach((step, i) => {
          s.addText(`${i + 1}.  ${pptxLine(step, true)}`, {
            x: 2.0, y: answerTop + 0.4 + i * 0.3, w: 6.0, h: 0.3, align: 'center', fontSize: 13, color: P.text,
          });
        });
        s.addText(pptxLine(working ? working.final : slide.answer, true), {
          x: 2.0, y: answerTop + 0.4 + stepsH, w: 6.0, h: 0.5, align: 'center', fontSize: 16, color: P.text, bold: true,
        });
        if (slide.verified) {
          const verifiedColor = slide.verifiedBy === 'symbolic' ? '22C55E' : P.muted;
          const label = slide.verifiedBy === 'symbolic'
            ? L('تم التحقق من الإجابة رياضيًا (SymPy)', 'Answer symbolically verified (SymPy)')
            : L('من بنك الأسئلة المُراجَع', 'From the reviewed question bank');
          s.addText(label, {
            x: 2.0, y: lineBottom + 0.05, w: 6.0, h: 0.3, align: 'center', fontSize: 9, color: verifiedColor, bold: true,
          });
          if (slide.verifiedBy === 'symbolic' && slide.computedAnswer) {
            s.addText(
              `${L('حسبها المُحقِّق مستقلًّا', 'Verifier computed independently')}: ${mathLineToUnicode(prettifySymPy(slide.computedAnswer))}`,
              { x: 2.0, y: lineBottom + 0.32, w: 6.0, h: 0.3, align: 'center', fontSize: 8, color: P.muted },
            );
          }
        }
      }
      continue;
    }

    /**
     * Whole-class MCQ. Like the HTML export, this had no branch at all until
     * now: a question slide fell through to the generic content block below
     * and printed its stem with no options, so the deck asked the class to
     * answer by letter and then showed no letters to answer with.
     *
     * The correct option is marked, matching the challenge branch above —
     * the exported file is the teacher's copy.
     */
    if (slide.type === 'question') {
      const options = slide.options ?? [];
      const letters = isAr ? ['أ', 'ب', 'ج', 'د', 'هـ'] : ['A', 'B', 'C', 'D', 'E'];
      s.addText(pptxLine(slide.content, true), {
        x: 0.6, y: slidePlot || slideFigure ? 1.0 : 1.1, w: 8.8, h: slidePlot || slideFigure ? 0.7 : 0.9,
        align: 'center', valign: 'middle',
        fontSize: slidePlot || slideFigure ? 17 : 20, color: P.text, bold: true,
      });
      if (slidePlot) addPlotChart(s, slidePlot, { x: 2.6, y: 1.65, w: 4.8, h: 1.5 });
      if (slideFigure) addFigure({ x: 2.6, y: 1.65, w: 4.8, h: 1.5 });
      // Option rows shrink to make room for the curve. Five short rows still
      // clear the bottom edge; four is the usual case.
      const rowH = slidePlot || slideFigure ? (options.length > 4 ? 0.36 : 0.44) : 0.62;
      const rowGap = slidePlot || slideFigure ? 0.07 : 0.12;
      const top = slidePlot || slideFigure ? 3.3 : 2.15;
      options.forEach((opt, i) => {
        const correct = i === slide.correctIndex;
        const y = top + i * (rowH + rowGap);
        s.addShape('roundRect', {
          x: 2.0, y, w: 6.0, h: rowH,
          fill: { color: correct ? P.primary : P.card },
          line: { color: correct ? accent : P.border, width: correct ? 1.5 : 1 },
          rectRadius: 0.08,
        });
        // White on the correct row's fill: in the accent colour it sat on a
        // fill of nearly the same blue, and «أ» vanished.
        s.addText(`${letters[i] ?? String(i + 1)}`, {
          x: 2.15, y, w: 0.5, h: rowH, align: 'center', valign: 'middle',
          fontSize: 12, color: correct ? 'FFFFFF' : accent, bold: true,
        });
        s.addText(`${pptxLine(opt, true)}${correct ? '   ✓' : ''}`, {
          x: 2.65, y, w: 5.2, h: rowH, align: rtlAlign, valign: 'middle',
          fontSize: 13, color: correct ? 'FFFFFF' : P.text, bold: correct,
        });
      });
      if (slide.verified) {
        const verifiedColor = slide.verifiedBy === 'symbolic' ? '22C55E' : P.muted;
        s.addText(
          slide.verifiedBy === 'symbolic'
            ? L('تم التحقق من الإجابة رياضيًا (SymPy)', 'Answer symbolically verified (SymPy)')
            : L('من بنك الأسئلة المُراجَع', 'From the reviewed question bank'),
          {
            x: 2.0, y: top + options.length * (rowH + rowGap) + 0.08, w: 6.0, h: 0.3,
            align: 'center', fontSize: 9, color: verifiedColor, bold: true,
          },
        );
      }
      continue;
    }

    /**
     * Generic content slide. On screen (presentation.tsx `SlideView`) a bullet
     * is a bordered card with an accent bar and an equation sits in its own
     * box; this printed every line as one identical 14pt paragraph pinned to
     * the top of the slide, which is the bulk of "the exported deck doesn't
     * look like the projected one".
     *
     * Falls back to that plain block when the copy is too long to lay out as
     * cards — better a dense slide than one that runs off the bottom edge.
     */
    const lines = slide.content.split('\n').map(l => l.trim()).filter(Boolean);
    const BODY_TOP = 1.05;
    const BODY_BOTTOM = 5.2;
    /**
     * A figure the slide carries sits beside the text instead of under it.
     *
     * The whole block below positions with hard-coded inches against a 10in
     * canvas, so a second column is a matter of narrowing every x/w — hence
     * one factor rather than a rewrite. 0.56 leaves the text a little over
     * half and the picture a little under, which is the split the on-screen
     * and HTML renderers use too.
     *
     * `rowsFor`'s 64-character constant is calibrated to the FULL width, so
     * it has to narrow with the column or the overflow guard stops guarding —
     * it would under-count rows, under-estimate the stack, and lay out a
     * column that runs off the bottom edge. This file has no test (it imports
     * react-native at module scope, so `node --test` cannot load it), which
     * is exactly why the arithmetic is written down rather than inlined.
     */
    const hasSide = typeof slide.sideImageUrl === 'string' && slide.sideImageUrl.length > 0;
    const COL = hasSide ? 0.56 : 1;
    const CHARS_PER_ROW = Math.round(64 * COL);
    // The figure takes the far edge: the reading edge keeps the text, so a
    // right-to-left deck reads text-then-picture exactly as a left-to-right
    // one does.
    const sideX = isAr ? 0.8 : 0.8 + 8.4 * COL + 0.3;
    const sideW = 8.4 * (1 - COL) - 0.3;
    const textX0 = hasSide && isAr ? 0.8 + sideW + 0.3 : 0.8;
    // ponytail: character count, not text metrics — pptxgenjs exposes no way to
    // measure a run, and ~64 characters is what one 15pt line fits across a
    // card this wide. The overflow fallback below is what makes it safe.
    const rowsFor = (l: string) => Math.max(1, Math.ceil(l.length / CHARS_PER_ROW));
    const heightFor = (l: string) =>
      looksLikeEquation(l) ? 0.95 : isBulletLine(l) ? 0.3 + rowsFor(l) * 0.32 : rowsFor(l) * 0.34;
    const GAP = 0.14;
    const stackH = lines.reduce((sum, l) => sum + heightFor(l), 0)
      + GAP * Math.max(0, lines.length - 1);

    if (!lines.length || stackH > BODY_BOTTOM - BODY_TOP) {
      s.addText(
        lines.map(l => ({
          text: pptxLine(l, false),
          options: { fontSize: 14, color: P.text, breakLine: true, paraSpaceAfter: 10 },
        })),
        { x: textX0, y: 1.15, w: 8.4 * COL, h: 4.0, align: rtlAlign, valign: 'top' },
      );
      if (hasSide) await addSideImage(s, slide, sideX, sideW, P.muted, P.text);
      continue;
    }

    // Centred in the body area, like the on-screen slide, rather than hugging
    // the header with four inches of empty deck underneath.
    let y = BODY_TOP + (BODY_BOTTOM - BODY_TOP - stackH) / 2;
    for (const line of lines) {
      const h = heightFor(line);
      if (looksLikeEquation(line)) {
        const eqX = textX0 + 0.6 * COL;
        const eqW = 8.4 * COL - 1.2 * COL;
        s.addShape('roundRect', {
          x: eqX, y, w: eqW, h,
          fill: { color: P.card }, line: { color: P.border, width: 1 }, rectRadius: 0.1,
        });
        s.addText(pptxLine(line, true), {
          x: eqX, y, w: eqW, h, align: 'center', valign: 'middle',
          fontSize: hasSide ? 16 : 20, color: P.text, bold: true, fontFace: HEAD_FONT,
        });
      } else if (isBulletLine(line)) {
        const cardW = 8.4 * COL;
        s.addShape('roundRect', {
          x: textX0, y, w: cardW, h,
          fill: { color: P.card }, line: { color: P.border, width: 1 }, rectRadius: 0.08,
        });
        // Accent bar on the reading edge: right in Arabic, left in English.
        s.addShape('rect', {
          x: isAr ? textX0 + cardW - 0.13 : textX0 + 0.06,
          y: y + 0.07, w: 0.07, h: h - 0.14, fill: { color: accent },
        });
        s.addText(stripBullet(line), {
          x: textX0 + 0.25, y, w: cardW - 0.5, h, align: rtlAlign, valign: 'middle',
          fontSize: hasSide ? 13 : 15, color: P.text,
        });
      } else {
        s.addText(pptxLine(line, false), {
          x: textX0 + 0.1, y, w: 8.4 * COL - 0.2, h, align: rtlAlign, valign: 'middle',
          fontSize: hasSide ? 13 : 15, color: P.text,
        });
      }
      y += h + GAP;
    }
    if (hasSide) await addSideImage(s, slide, sideX, sideW, P.muted, P.text);
  }

  const outFilename = `${filename}.pptx`;

  if (Platform.OS === 'web') {
    // Same pattern as exportAsWord: generate a Blob and trigger a browser
    // download — expo-file-system/expo-sharing are unavailable on web.
    await saveBlob((await pptx.write({ outputType: 'blob' })) as Blob, outFilename);
    return;
  }

  const b64 = (await pptx.write({ outputType: 'base64' })) as string;
  const file = new File(Paths.cache, outFilename);
  file.write(b64, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    dialogTitle: filename,
  });
}
