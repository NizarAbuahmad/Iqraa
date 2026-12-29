/**
 * Every HTML document the app exports — worksheet, quiz, lesson plan, activity,
 * the projector-handout slide decks, and the all-in-one lesson-flow PDF.
 *
 * Split out of `share.ts` because that file imports `react-native` at module
 * scope for Platform/Share, which `node:test` cannot parse — so nothing in it
 * could be tested. That is not a hypothetical cost. In August 2026 every
 * Arabic PDF laid its option letters out left-to-right, and lettered them
 * A/B/C/D on an Arabic paper, for an unknown length of time; the bug reached a
 * teacher's printer because no test could see the markup. Same reason
 * `deckSlidesHtml.ts` was split out before this.
 *
 * Everything here is a pure string builder: same inputs, same HTML, no IO. The
 * IO — expo-print, the share sheet, the clipboard — stays in `share.ts`, which
 * re-exports these so no caller had to change.
 *
 * The RTL rule these builders live by, learned the hard way: `<body>` sets
 * `direction`, which already lays flex items right-to-left in Arabic. Adding
 * `flex-direction: row-reverse` on top reverses a reversal and lands the row
 * back on the left. Never re-reverse a row inside an already-RTL document —
 * and note this is the opposite of the rule in React Native components, where
 * `row-reverse` is correct because RN has no document direction to inherit.
 */
import { isNumericOnlyOption, labelAnswerParts, labelOption, labelOptionLine } from './optionLabels.ts';
import { drawingLabel } from './ai/bookFirst.ts';
import { keyWorkingNote, workingProvenance } from './worksheetWorking.ts';
import { arCountPhrase } from './arCount.ts';
import { CONCEPTS } from '../constants/icons.ts';
import { dateLocale } from './dateLabels.ts';
import { quizBlockPoints, quizBlocks, quizInstructions, quizMarkRows, quizMarksTotal, quizStudentFields, quizTypeLabel } from './quizPaper.ts';
import { isolateForeignRuns, normalizeExponents } from './mathRender.ts';
import { resolveFigure } from '@workspace/figure';
import { esc, escAttr, escLine, escLines } from './htmlEscape.ts';
import { buildMissingLetters, buildWordSearch, gridLetters, type SheetWord } from './vocabSheet.ts';
import { PDF_LOCKUP_WIDTH, brandLockupSvg } from './brandLockup.ts';
import { labQrSvg } from './labQr.ts';
import { printStyleCss, type PrintStyle } from './printStyle.ts';
import { FORMAT_CSS, figureBoxHTML, formatBodyHTML, formatKeyExtraHTML, holdsKeyFigure, keyFigureHTML } from './formatPrintHtml.ts';
import { blankLine, hasOwnBlanks, optionColumns, unattachedFigures, worksheetInstructions, worksheetPointsTotal } from './worksheetPaper.ts';
import { displayObjective } from './objectiveDisplay.ts';
import { COMPETENCY_LABELS, SKILL_KEYS, type LevelName, type StudentReport } from '@workspace/student-report';
import { LEVEL_LABEL } from './exportText.ts';
import { toArabicDigits } from './labFormat.ts';
import {
  cellLabel,
  lessonEvidenceLine,
  marksLine,
  percentText,
  responsibilityHintText,
  skillLabel,
  supportingLine,
} from './studentReportView.ts';
import type { PlanModel } from './remedialPlan.ts';
import type {
  ActivityOutput,
  LessonFlowOutput,
  LessonPlanOutput,
  QuizOutput,
  WorksheetOutput,
} from './ai/AIService.ts';

/**
 * Every export below sets `direction` on `<body>`, which already lays flex
 * items right-to-left in Arabic. Adding `flex-direction: row-reverse` on top of
 * that reverses a reversal: main-start moves back to the left edge, so the row
 * packs against the left of a right-aligned page. That is what put the option
 * letter on the wrong side of its own option, and the school block opposite the
 * date, in every Arabic PDF. Rows are plain `row` now and let `direction` do
 * the work — never re-reverse a row inside an already-RTL document.
 */
/**
 * The accent a printed document is built around.
 *
 * The same four colours the projector slides use (`buildWorksheetSlidesHTML`
 * et al read them from here) and the app shows for each material
 * (`MATERIAL_FILL` in constants/materialKind.ts, which this file can't import:
 * it pulls in react-native). Both read `CONCEPTS` (constants/icons.ts, pure
 * data), so a worksheet printed, projected, opened in موادي and offered on the
 * Tools tab is one colour. Each carries white at 4.5:1 and is that ratio as
 * text on white. The old worksheet brown (`#8A5A00`) sat in the amber family
 * that means "now" and nothing else.
 */
export const DOC_ACCENT = {
  lesson: CONCEPTS['lesson-plan'].color,
  worksheet: CONCEPTS.worksheet.color,
  quiz: CONCEPTS.quiz.color,
  activity: CONCEPTS.activity.color,
} as const;

/** Where the name-and-date block gets its rule, and every section its tint. */
type DocKind = keyof typeof DOC_ACCENT;

/**
 * A tinted section band with an icon — the one shape this stylesheet is
 * built around.
 *
 * Lifted from `buildLessonFlowHTML`'s `secHeader`, which was the only builder
 * in this file that looked designed: an 8%-alpha tint of the accent
 * (`${color}15` is 8-digit hex, not a typo) behind an emoji and a bold label,
 * with a 4px bar on the inline-start edge. Everything else here printed a
 * grey hairline and 13px uppercase letter-spaced caps.
 *
 * The bar is branched rather than written with `border-inline-start` because
 * this document's other physical properties already are, and expo-print's
 * WebKit is the older of the two engines it has to satisfy. Note it must not
 * become a flex row with `row-reverse` — see this file's header.
 */
function sectionBand(label: string, icon: string, color: string, isRTL: boolean): string {
  const bar = isRTL
    ? `border-right:4px solid ${color}`
    : `border-left:4px solid ${color}`;
  return `<div class="sec-band" style="background:${color}15;${bar}">
      <span class="sec-icon">${icon}</span>
      <span class="sec-label" style="color:${color}">${esc(label)}</span>
    </div>`;
}

function htmlBase(
  content: string,
  isRTL: boolean,
  title: string,
  kind: DocKind = 'lesson',
  style: PrintStyle = 'colour',
): string {
  const dir = isRTL ? 'rtl' : 'ltr';
  const align = isRTL ? 'right' : 'left';
  const accent = DOC_ACCENT[kind];
  // The app's own typefaces. The stack here has always NAMED Amiri and never
  // loaded it, and Amiri ships on no phone or desktop we target — so every
  // worksheet a teacher has ever printed fell through to system Arial while
  // the projector deck rendered in Cairo/Almarai. Same product, two
  // typographies. Linked rather than embedded for the reason
  // `deckSlidesHtml.ts` documents at length: ~440KB of faces would sit in
  // every bundle including those that never export, this path already assumes
  // network for images, and with none the stack falls back to Arial — exactly
  // what it printed before, so offline is no worse than today. `share.ts`'s
  // `waitForFonts` (2.5s ceiling) exists for precisely this.
  return `<!DOCTYPE html>
<html lang="${isRTL ? 'ar' : 'en'}" dir="${dir}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escAttr(isolateForeignRuns(normalizeExponents(title)))}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Almarai:wght@400;700&family=Cairo:wght@500;600;700&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${isRTL ? "'Almarai', 'Noto Naskh Arabic', Arial" : "'Inter', 'Helvetica Neue', Arial"}, sans-serif;
      font-size: 13px; line-height: 1.7; color: #1f2937;
      padding: 0; direction: ${dir}; text-align: ${align};
      background: #fff;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    /* A4 portrait minus the 12mm side margins above is ~186mm ≈ 703px at
       96dpi. 800px (what the lesson-flow document uses, which declares no
       @page and so inherits the engine's own wider default) would clip on
       the inline-end edge once a page size is declared. */
    .page { max-width: 700px; margin: 0 auto; padding: 8px 4px 0; }
    h1, h2, h3, .doc-title, .sec-label, .school-placeholder {
      font-family: ${isRTL ? "'Cairo', 'Almarai', Arial" : "'Inter', 'Helvetica Neue', Arial"}, sans-serif;
    }
    /* Masthead — an accent band, not a hairline. */
    .school-header {
      display: flex; justify-content: space-between; align-items: center;
      flex-direction: row; gap: 12px;
      background: ${accent}0F; border-radius: 10px;
      padding: 12px 16px; margin-bottom: 18px;
    }
    .school-name { font-size: 12px; color: #6b7280; }
    .school-fill { display: flex; flex-direction: row; gap: 6px; align-items: flex-end; min-width: 200px; }
    .exam-score { flex: 0 0 auto; white-space: nowrap; }
    .callout p + p, .callout p + ul { margin-top: 4px; }
    .school-placeholder { font-weight: 700; color: ${accent}; font-size: 14px; }
    /* The logo, centred on its own line with space under it — as in the Word header. */
    .brand-top { display: flex; justify-content: center; margin-bottom: 16px; }
    .brand-top svg { display: block; }
    .doc-title { font-size: 23px; font-weight: 700; color: #111827; margin-bottom: 6px; line-height: 1.35; }
    .doc-meta { font-size: 12px; color: #6b7280; margin-bottom: 20px; }
    /* Sections */
    .section { margin-bottom: 18px; break-inside: avoid; }
    /* A worksheet section is many cards: held on one page it left the first one blank. */
    .ws-section { break-inside: auto; }
    .ws-section .sec-band { break-after: avoid; }
    .sec-band {
      display: flex; align-items: center; gap: 8px; flex-direction: row;
      padding: 7px 12px; border-radius: 6px; margin-bottom: 10px;
    }
    .sec-icon { font-size: 15px; }
    .sec-label { font-size: 13.5px; font-weight: 700; }
    .section-title {
      font-size: 13px; font-weight: 700; color: ${accent};
      padding-bottom: 4px; margin-bottom: 8px;
      border-bottom: 1px solid ${accent}33;
    }
    .body-text { font-size: 12.5px; line-height: 1.8; color: #374151; white-space: pre-line; }
    ul { padding-${isRTL ? 'right' : 'left'}: 18px; }
    li { margin-bottom: 5px; font-size: 12.5px; color: #374151; line-height: 1.6; }
    /* Question cards — a numbered badge instead of a bold full stop. */
    .q-card {
      background: #f9fafb; border: 1px solid #eef0f3; border-radius: 8px;
      padding: 9px 12px; margin-bottom: 7px; break-inside: avoid;
    }
    /* flex-start: a question written on several lines (a half-solved one, a
       true/false with its proposed answer) kept its number in the middle of
       the text; it belongs beside the first line. */
    .q-head { display: flex; align-items: flex-start; gap: 8px; flex-direction: row; margin-bottom: 5px; }
    .q-num {
      background: ${accent}; color: #fff;
      min-width: 22px; height: 22px; border-radius: 50%;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 11px; font-weight: 700; flex-shrink: 0;
    }
    .q-text { font-size: 12.5px; color: #111827; line-height: 1.6; flex: 1; }
    /* A worksheet question that was written on several lines — a half-solved
       one, steps given then blanks — keeps them. Opt-in per element: quizzes
       share \`.q-text\` and are laid out as they always were. */
    .q-break { white-space: pre-line; }
    /* A book figure the teacher attached to this question. */
    .q-fig { margin: 6px 0 4px; text-align: center; break-inside: avoid; }
    .q-fig img { max-width: 75%; max-height: 62mm; object-fit: contain; }
    .q-fig figcaption { font-size: 10.5px; color: #6b7280; margin-top: 3px; }
    /* A drawing the question carries (an angles figure): inline SVG, scaled to its box. */
    .q-visual { margin: 8px 0; text-align: center; break-inside: avoid; }
    .q-visual svg { max-width: 100%; height: auto; }
    /* A numbered blank in a half-solved question, ruled across the card. */
    .q-blank { display: flex; flex-direction: row; gap: 6px; align-items: flex-end; height: 24px; }
    .q-option {
      display: flex; flex-direction: row; gap: 8px; align-items: flex-start;
      margin-top: 5px; font-size: 12px; color: #4b5563;
      padding-${isRTL ? 'right' : 'left'}: 12px;
    }
    /* Short options side by side (worksheet builder; see optionColumns). */
    .q-options-2, .q-options-4 { display: grid; column-gap: 14px; }
    .q-options-2 { grid-template-columns: repeat(2, 1fr); }
    .q-options-4 { grid-template-columns: repeat(4, 1fr); }
    .q-pts { font-size: 10.5px; color: #9ca3af; margin-top: 5px; }
    /* A raised exponent must not push its line apart. */
    sup { font-size: 0.72em; line-height: 0; }
    .q-type {
      font-size: 10px; background: #fef3c7; color: #92400e;
      padding: 2px 8px; border-radius: 9px; white-space: nowrap; flex-shrink: 0;
      align-self: flex-start;
    }
    /* Writing room: a worksheet a student answers ON needs ruled space. */
    .q-lines { margin-top: 8px; }
    .q-rule { border-bottom: 1px solid #d1d5db; height: 20px; }${FORMAT_CSS}
    /* Answer key stays green — it is the one block that is not about the
       document's own accent but about being obviously the teacher's half. */
    .answer-key {
      background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px;
      padding: 14px; margin-top: 22px; break-inside: avoid;
    }
    .answer-key .section-title { color: #15803d; border-color: #bbf7d0; }
    .answer-row { display: flex; flex-direction: row; gap: 8px; margin-bottom: 5px; font-size: 12px; }
    .answer-num { font-weight: 700; color: #15803d; min-width: 24px; }
    .answer-body { flex: 1; }
    /* A question's working, under its answer — teacher's half only. */
    .solution { margin-top: 3px; padding-${isRTL ? 'right' : 'left'}: 18px; color: #4b5563; }
    .solution li { font-size: 11.5px; margin-bottom: 2px; }
    /* The key starts a fresh page so the paper can be printed without it, and
       may then run to a second page: with working under every answer it is no
       longer a block that fits on the end of the last one. */
    .key-page { break-before: page; page-break-before: always; }
    .working-note { margin: 0 0 10px; padding: 6px 10px; border: 1px solid #b45309; border-radius: 6px; color: #92400e; font-size: 11.5px; }
    .key-page .answer-key { margin-top: 0; break-inside: auto; }
    /* A worked example: studied, not answered — a tinted card, no number badge. */
    .worked {
      background: ${accent}0A; border: 1px solid ${accent}33; border-radius: 8px;
      padding: 12px 14px; margin-bottom: 16px; break-inside: avoid;
    }
    .worked-label { font-family: ${isRTL ? "'Cairo', 'Almarai', Arial" : "'Inter', 'Helvetica Neue', Arial"}, sans-serif; font-weight: 700; font-size: 13px; color: ${accent}; margin-bottom: 6px; }
    .worked-problem { font-size: 12.5px; color: #111827; margin-bottom: 6px; }
    .worked-steps { padding-${isRTL ? 'right' : 'left'}: 20px; }
    .worked-steps li { font-size: 12.5px; margin-bottom: 3px; }
    .worked-self { font-size: 12px; color: #374151; margin-top: 8px; }
    /* A virtual lab: the link as text (a photocopy still carries it) beside a QR of it. */
    .lab-box { border: 1px solid ${accent}55; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; break-inside: avoid; }
    .lab-head { display: flex; flex-direction: row; gap: 12px; align-items: center; }
    .lab-text { flex: 1; }
    .lab-url { direction: ltr; text-align: left; font-family: monospace; font-size: 11px; color: #1d4ed8; word-break: break-all; margin: 4px 0; }
    /* The credit is Latin prose: laid out LTR so its words keep their order on an RTL page. */
    .lab-credit { direction: ltr; text-align: ${isRTL ? 'right' : 'left'}; font-size: 10.5px; color: #6b7280; }
    .lab-qr { width: 84px; height: 84px; flex-shrink: 0; }
    .lab-qr svg { width: 100%; height: 100%; }
    .lab-steps { padding-${isRTL ? 'right' : 'left'}: 20px; margin-top: 8px; }
    .lab-steps li { font-size: 12.5px; margin-bottom: 3px; }
    /* Step cards, for the activity's numbered run-sheet. */
    .step-card {
      display: flex; flex-direction: row; gap: 10px; align-items: flex-start;
      background: #f9fafb; border-radius: 8px; padding: 10px 12px;
      margin-bottom: 8px; break-inside: avoid;
    }
    .step-num {
      min-width: 24px; height: 24px; border-radius: 50%;
      background: ${accent}; color: #fff; font-size: 11px; font-weight: 700;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .step-body { flex: 1; }
    .step-title { font-size: 12.5px; font-weight: 700; color: #111827; margin-bottom: 3px; }
    .step-desc { font-size: 11.5px; color: #6b7280; line-height: 1.55; white-space: pre-line; }
    /* The exam paper's head: the lines a student writes on, and the table the
       teacher totals the paper in. */
    .exam-fields { display: flex; flex-direction: row; gap: 18px; margin-bottom: 14px; font-size: 12.5px; color: #111827; }
    .exam-field { flex: 1; display: flex; flex-direction: row; gap: 6px; align-items: flex-end; }
    .exam-blank { flex: 1; border-bottom: 1px solid #9ca3af; height: 18px; }
    .callout ul { margin: 0; }
    .callout li { margin-bottom: 2px; }
    .marks-wrap { margin-bottom: 16px; break-inside: avoid; }
    .marks-table { width: 65%; border-collapse: collapse; font-size: 12px; }
    .marks-table th, .marks-table td { border: 1px solid #d1d5db; padding: 5px 8px; text-align: start; }
    .marks-table th { background: #f3f4f6; font-weight: 700; color: #374151; }
    .plan-done { width: 22mm; }
    .marks-score { white-space: nowrap; }
    .marks-total td { font-weight: 700; }
    /* A tinted callout for the one line that matters most on the page. */
    .callout {
      background: ${accent}0F; border-radius: 8px; padding: 12px 14px;
      margin-bottom: 16px; font-size: 12.5px; color: #374151; line-height: 1.7;
      ${isRTL ? `border-right:4px solid ${accent}` : `border-left:4px solid ${accent}`};
    }
    .footer {
      margin-top: 28px; padding-top: 12px; border-top: 1px solid #e5e7eb;
      font-size: 10.5px; color: #9ca3af; text-align: center;
    }${printStyleCss(style)}
  </style>
</head>
<body>
  <div class="page">
  <div class="brand-top">${brandLockupSvg(PDF_LOCKUP_WIDTH)}</div>
  <div class="school-header">
    <div>
      <div class="school-placeholder">${isRTL ? 'مساعد التدريس الذكي' : 'AI Teaching Assistant'}</div>
      <div class="school-name school-fill"><span>${isRTL ? 'المدرسة:' : 'School:'}</span><span class="exam-blank"></span></div>
    </div>
    <div class="school-name">${new Date().toLocaleDateString(dateLocale(isRTL ? 'ar' : 'en'))}</div>
  </div>
  ${content}
  <div class="footer">${isRTL ? 'أُنشئ بواسطة إقرأ — مساعد التدريس الذكي' : 'Generated by Iqrra — AI Teaching Assistant'}</div>
  </div>
</body>
</html>`;
}

/** Re-exported so existing importers of `esc` from here are unchanged. */
export { esc };

/**
 * A book figure ready to print — already resolved to a loadable URI and
 * already captioned. Kept separate from `BookFigure` in `bookFigures.ts`:
 * this file is pure and pulled into `node --test` (see the header note), and
 * resolving a figure to a URI needs `bookFigureUri.ts`, which imports
 * react-native to do it. The caller resolves both and hands over a plain
 * object — the same dependency-injection shape `lessonSlides.ts` already uses
 * for `opts.figureUri`, so this file still never touches react-native.
 */
export interface BookFigureRef {
  uri: string;
  /** 1-based page in the source PDF — the citation a teacher can check. */
  page: number;
  caption: string;
}

/**
 * Cap on how many of a lesson's figures print in a document's appendix.
 *
 * Unlike a slide deck (`BOOK_FIGURE_MAX = 4`, one per beat), this is one
 * static page: the circle-geometry lesson alone has 25 figures, and printing
 * all of them before the answer key would bury it. Six is generous for "the
 * diagrams this lesson's exercises reference" while keeping the appendix a
 * page, not a photocopy of the chapter.
 */
export const EXPORT_FIGURE_MAX = 6;

/**
 * The "from the textbook" appendix a worksheet, quiz, lesson plan or activity
 * can carry — lesson-level, never per-question.
 *
 * A generated question can say «انظر الشكل المجاور» because that is how the
 * book itself writes such a question, and a teacher reading it expects a
 * picture. But the model that wrote the question never saw the book's
 * figures, so it cannot know which one goes with which item — letting it
 * choose would be the same fabrication `demoExtractFromName`'s fence exists
 * to stop, in a new place. What is safe without a vision model is showing
 * every diagram the book prints for this lesson, cited by page, and trusting
 * the teacher to match it to a question by eye, exactly as a student does
 * from the printed book itself.
 *
 * Self-contained inline styles rather than the `.section`/`.section-title`
 * classes `htmlBase` defines: `buildActivityHTML` builds its own document
 * with no such classes, and this function is called from both.
 */
function figuresSectionHTML(figures: readonly BookFigureRef[], isAr: boolean): string {
  if (!figures.length) return '';
  const shown = figures.slice(0, EXPORT_FIGURE_MAX);
  const cards = shown.map(f => `
      <div style="break-inside:avoid;page-break-inside:avoid;border:1px solid #e5e7eb;border-radius:6px;padding:10px;text-align:center;background:#fafafa">
        <img src="${escAttr(f.uri)}" alt="${escAttr(f.caption)}" style="max-width:100%;max-height:260px;object-fit:contain" />
        <div style="font-size:11px;color:#666;margin-top:6px">${esc(f.caption)}</div>
      </div>`).join('');
  const note = isAr
    ? 'أشكالٌ من الكتاب المدرسي لهذا الدرس، ليطابقها المعلّم بعينه مع أيّ سؤال يشير إلى شكل.'
    : "Figures from this lesson's student book, for the teacher to match by eye against any question that refers to one.";
  return `
    <div style="margin-top:24px;break-inside:avoid">
      <div style="font-size:13px;font-weight:700;color:#1B6B62;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #e5e7eb;padding-bottom:4px;margin-bottom:6px">${isAr ? 'من الكتاب المدرسي' : 'From the Student Book'}</div>
      <div style="font-size:11px;color:#888;margin-bottom:10px;font-style:italic">${esc(note)}</div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px">${cards}</div>
    </div>`;
}

/**
 * One `.q-option` row. Shared by the worksheet and quiz builders, which had
 * byte-identical copies of this line — the kind of duplication that lets one
 * export get fixed and the other keep printing A/B/C/D.
 */
/**
 * The «من الكتاب المدرسي» appendix as a *projector* slide, for the four
 * `*SlidesHTML` builders.
 *
 * `figuresSectionHTML` above is the A4-portrait version those same four
 * documents print. This is the landscape one, because the slide builders lay
 * out 297×210mm pages with their own `.slide` / `.slide-header` /
 * `.slide-body` chrome, and a figure grid sized for a printed page overflows
 * a projected one.
 *
 * Why this exists at all: the print and project paths of the same worksheet
 * disagreed. `buildWorksheetHTML` ended with the figure appendix while
 * `buildWorksheetSlidesHTML` was marked "Text only in this builder" and took
 * no figures argument — so a teacher who printed the paper got the book's
 * diagrams and the same teacher projecting the same worksheet got none, with
 * nothing to say why. The two call sites sit two lines apart in
 * `useGeneratorExport.ts`.
 *
 * Returns '' for no figures, so a builder can interpolate it unconditionally
 * and a lesson without figures renders exactly as it did before.
 */
function figureGridHTML(figures: readonly BookFigureRef[]): string {
  const shown = figures.slice(0, EXPORT_FIGURE_MAX);
  // Three across at most: beyond that each crop is too small to read from the
  // back row, which is the only reason to put one on a projector at all. Four
  // is the exception — three across leaves one figure alone on a second row,
  // so it goes 2×2. (The portrait appendix always uses two columns; it can
  // spend as many rows as it likes on a page that scrolls.)
  const cols = shown.length === 4 ? 2 : Math.min(shown.length, 3);
  const cards = shown.map(f => `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;min-width:0">
          <img src="${escAttr(f.uri)}" alt="${escAttr(f.caption)}" style="max-width:100%;max-height:110mm;object-fit:contain" />
          <div style="font-size:10px;color:#6b7280;text-align:center">${esc(f.caption)}</div>
        </div>`).join('');
  return `<div class="slide-body">
      <div style="height:100%;display:grid;grid-template-columns:repeat(${cols},1fr);gap:14px;align-items:end">${cards}</div>
    </div>`;
}

/**
 * The whole slide, for the three builders that emit `<div class="slide">`
 * blocks themselves and number their own footers. `buildLessonPlanSlidesHTML`
 * assembles an array and numbers it afterwards, so that one takes
 * `figureGridHTML` directly and lets the loop supply the footer.
 */
function figuresSlideHTML(
  figures: readonly BookFigureRef[],
  isAr: boolean,
  header: (sub: string) => string,
  footerHTML: string,
): string {
  if (!figures.length) return '';
  return `<div class="slide">
    ${header(isAr ? 'من الكتاب المدرسي' : 'From the Student Book')}
    ${figureGridHTML(figures)}
    ${footerHTML}</div>`;
}

/**
 * Ruled lines under a question with no options, for the student to write on.
 *
 * Three: enough for a worked short answer, few enough that four questions
 * still fit a page. An array rather than a count so the caller reads as
 * markup rather than arithmetic.
 */
const ANSWER_RULES = [0, 1, 2];

/**
 * Section glyphs, cycled. A worksheet's sections are generated and named by
 * difficulty ("القسم الأول"), so there is nothing to map an icon to
 * semantically the way the lesson plan's fixed phases allow — cycling keeps
 * consecutive bands visually distinct without claiming meaning they lack.
 */
const SECTION_GLYPHS = ['📝', '🧩', '📐', '🔎', '🧠'];

/**
 * An option or key that is only a number or a range («15–19», a histogram class label) is printed in
 * its own left-to-right isolate: in a right-to-left page the en dash is neutral and the label
 * reorders to «19–15». Anything else goes through `esc` exactly as before.
 */
function optionTextHTML(body: string): string {
  return isNumericOnlyOption(body) ? `<bdi dir="ltr">${esc(body)}</bdi>` : esc(body);
}

/** A worksheet key line: a bare number or range is isolated like an option, anything else is `escLines`. */
function keyAnswerHTML(answer: string): string {
  return isNumericOnlyOption(answer) ? `<bdi dir="ltr">${esc(answer)}</bdi>` : escLines(answer);
}

/** A slide's option line: the letter and the text as one isolated line, or, for a bare number or range, the text in its own left-to-right isolate. */
function slideOptionHTML(text: string, index: number, isAr: boolean): string {
  const { letter, text: body } = labelOption(text, index, isAr);
  return isNumericOnlyOption(body) ? `${esc(letter)} ${optionTextHTML(body)}` : esc(labelOptionLine(text, index, isAr));
}

function optionRowHTML(text: string, index: number, isAr: boolean): string {
  const { letter, text: body } = labelOption(text, index, isAr);
  return `<div class="q-option"><span>${esc(letter)}</span> <span>${optionTextHTML(body)}</span></div>`;
}

export function buildLessonPlanHTML(
  plan: LessonPlanOutput,
  title: string,
  meta: { subject: string; grade: string; duration?: number },
  isAr: boolean,
  figures: readonly BookFigureRef[] = [],
): string {
  const L = (ar: string, en: string) => isAr ? ar : en;
  const A = DOC_ACCENT.lesson;
  // One icon per phase of the lesson, in the order a teacher walks it. The
  // colours are not decorative: they are the same per-phase palette
  // `buildLessonFlowHTML` prints, so the plan and the all-in-one flow read as
  // the same document family rather than two unrelated PDFs of one lesson.
  const section = (label: string, icon: string, color: string, body: string) =>
    `<div class="section">${sectionBand(label, icon, color, isAr)}<div class="body-text">${esc(body)}</div></div>`;

  const bullets = (label: string, icon: string, color: string, items: string[]) =>
    `<div class="section">${sectionBand(label, icon, color, isAr)}<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`;

  const content = `
    <div class="doc-title">${esc(title)}</div>
    <div class="doc-meta">${esc(meta.subject)} • ${esc(meta.grade)}${meta.duration ? ` • ${L(arCountPhrase(meta.duration, 'دقيقة', 'دقيقتان', 'دقائق'), `${meta.duration} min`)}` : ''}</div>
    ${bullets(L('الأهداف', 'Objectives'), '🎯', '#081B3A', plan.objectives.map(displayObjective))}
    ${bullets(L('المواد اللازمة', 'Materials Needed'), '🧰', '#6B7280', plan.materials)}
    ${plan.priorReview?.trim() ? section(L('مراجعة سابقة', 'Prior Knowledge Review'), '🔁', '#0EA5E9', plan.priorReview) : ''}
    ${section(L('التمهيد', 'Introduction'), '🔥', '#E67E22', plan.introduction)}
    ${section(L('النشاط الرئيسي', 'Main Activity'), '⚡', '#4F46E5', plan.mainActivity)}
    ${section(L('التدريب الموجّه', 'Guided Practice'), '✏️', A, plan.guidedPractice)}
    ${section(L('التدريب المستقل', 'Independent Practice'), '🧑', A, plan.independentPractice)}
    ${section(L('الختام', 'Closure'), '⏹', '#8B5CF6', plan.closure)}
    ${section(L('التقييم', 'Assessment'), '✅', '#16A34A', plan.assessment)}
    ${section(L('فروق فردية', 'Differentiation'), '🔀', '#0891B2', plan.differentiation)}
    ${section(L('الواجب البيتي', 'Homework'), '🏠', '#F59E0B', plan.homework)}
    ${(plan.bookVisuals ?? []).map((f, i) => `<div style="text-align:center;font-weight:700">${drawingLabel(i, isAr)}</div>${questionVisualHTML(f, isAr)}`).join('')}${figuresSectionHTML(figures, isAr)}
  `;
  return htmlBase(content, isAr, title, 'lesson');
}

/**
 * A question's text as the worksheet prints it.
 *
 * `generateWorksheet` appends «الإجابة:» and two lines of underscores to every
 * open question so the SCREEN and the shared text have somewhere to write. The
 * printed page draws its own ruled lines under the question, so the suffix
 * printed on top of them — and once `.q-break` honours line breaks it would
 * print as three more lines. Only that exact suffix is removed: the numbered
 * blanks of a half-solved question are the student's work space, not a suffix.
 */
function printableQuestionText(text: string): string {
  return text.replace(/\n+(?:الإجابة|Answer):\n_{10,}(?:\n_{10,})*\s*$/u, '');
}

/**
 * A book figure the teacher attached to this question, printed inside its card
 * with the book's own citation. `escAttr` for the URL and alt: `esc` adds bidi
 * isolates (and `<sup>`), which belong in text, never in an attribute.
 */
function questionFigureHTML(figure: WorksheetOutput['sections'][number]['questions'][number]['figure']): string {
  if (!figure) return '';
  return `<figure class="q-fig"><img src="${escAttr(figure.uri)}" alt="${escAttr(figure.caption)}" />`
    + `<figcaption>${esc(figure.caption)}</figcaption></figure>`;
}

/**
 * A drawing a question carries, as a standalone SVG: gated again here, because a saved paper is read
 * directly. The size is a print size; the SVG scales with its box (`.q-visual svg`).
 */
export function questionVisualHTML(visual: unknown, isAr: boolean): string {
  const figure = resolveFigure(visual);
  return figure ? figureBoxHTML(figure, isAr) : '';
}

/**
 * A worksheet question's text, its blank lines drawn as full-width lines to
 * write on. «3) __________» is ten underscores — too short for one step of
 * working on paper. The newline on either side of a blank goes with it: the
 * line is a block of its own, and under `.q-break` a kept newline would add an
 * empty line above and below it.
 */
function questionBodyHTML(text: string): string {
  const out: string[] = [];
  let prose: string[] = [];
  const flush = () => {
    if (prose.length) out.push(prose.map(escLine).join('\n'));
    prose = [];
  };
  for (const line of text.split('\n')) {
    const label = blankLine(line);
    if (label === null) {
      prose.push(line);
      continue;
    }
    flush();
    out.push(`<span class="q-blank"><span>${esc(label)}</span><span class="exam-blank"></span></span>`);
  }
  flush();
  return out.join('');
}

export function buildWorksheetHTML(
  ws: WorksheetOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  figures: readonly BookFigureRef[] = [],
  includeAnswers = true,
  style: PrintStyle = 'colour',
): string {
  const L = (ar: string, en: string) => isAr ? ar : en;
  // A figure a question already shows is not repeated in the appendix.
  figures = unattachedFigures(ws, figures);
  let qNum = 1;
  const sections = ws.sections.map((sec, si) => {
    const questions = sec.questions.map(q => {
      const cols = q.options?.length ? optionColumns(q.options) : 1;
      const options = q.options
        ? `<div class="q-options${cols > 1 ? ` q-options-${cols}` : ''}">${q.options.map((o, oi) => optionRowHTML(o, oi, isAr)).join('')}</div>`
        : '';
      // A structured format brings its own body and its own writing space, and
      // its head is the stem alone: `q.text` is the whole question in plain
      // text, which would print the steps or pairs a second time.
      const fmt = q.format;
      const text = printableQuestionText(fmt ? fmt.stem : q.text);
      // Somewhere to write. A worksheet is the one document a student fills
      // in, and this printed multiple-choice options or nothing at all — so
      // every short-answer question arrived as a sentence floating above the
      // next sentence, and the teacher's copier did the ruling by hand.
      // Options mean the answer goes in the margin, so the rules are only for
      // questions that have none.
      // A half-solved question already has its numbered blanks to write on.
      const room = fmt || q.options || hasOwnBlanks(text) ? '' : `<div class="q-lines">${ANSWER_RULES.map(() => '<div class="q-rule"></div>').join('')}</div>`;
      const html = `<div class="q-card">`
        + `<div class="q-head"><span class="q-num">${qNum}</span><span class="q-text q-break">${questionBodyHTML(text)}</span></div>`
        + `${questionFigureHTML(q.figure)}${questionVisualHTML(q.visual, isAr)}${fmt ? formatBodyHTML(fmt, isAr) : options}${room}`
        + `<div class="q-pts">${L(arCountPhrase(q.points, 'نقطة', 'نقطتان', 'نقاط'), `${q.points} pts`)}</div>`
        + `</div>`;
      qNum++;
      return html;
    }).join('');
    return `<div class="section ws-section">${sectionBand(sec.title, SECTION_GLYPHS[si % SECTION_GLYPHS.length]!, DOC_ACCENT.worksheet, isAr)}${questions}</div>`;
  }).join('');

  // Key rows map to questions by flat position, as `buildDeckFromWorksheet` does.
  const flat = ws.sections.flatMap(sec => sec.questions);
  const akRows = includeAnswers
    ? ws.answerKey?.map(item => {
      // A graph or a draw's finished figure, and the question's own drawing with its answer written in (only a hundred chart
      // with a blank and a fact triangle have one: `hasAnswerView`).
      const extra = formatKeyExtraHTML(flat[item.num - 1]?.format ?? null, isAr) + keyFigureHTML(flat[item.num - 1]?.visual, isAr);
      // A row carrying a drawn graph is one unbreakable block, so the web PDF
      // never cuts the graph across two pages.
      const row = extra ? 'answer-row ak-graph' : 'answer-row';
      // A book row's lines say where the question is from; they are not steps.
      if (item.fromBook && item.solution?.length) {
        return `<div class="${row}"><span class="answer-num">${item.num}.</span><div class="answer-body"><span>${keyAnswerHTML(item.answer)}</span>`
          + `<div class="solution">${item.solution.map(line => `<div>${esc(line)}</div>`).join('')}</div>${extra}</div></div>`;
      }
      return item.solution?.length
        ? `<div class="${row}"><span class="answer-num">${item.num}.</span><div class="answer-body"><span>${keyAnswerHTML(item.answer)}</span>`
          + `<ol class="solution">${item.solution.map(line => `<li>${esc(line)}</li>`).join('')}</ol>${extra}</div></div>`
        : extra
          ? `<div class="${row}"><span class="answer-num">${item.num}.</span><div class="answer-body"><span>${keyAnswerHTML(item.answer)}</span>${extra}</div></div>`
          : `<div class="answer-row"><span class="answer-num">${item.num}.</span><span>${keyAnswerHTML(item.answer)}</span></div>`;
    }).join('') ?? ''
    : '';

  // Working a model wrote is not working a person checked. The key is the
  // teacher's page, so the warning goes here and never on the student copy.
  const aiWorkingNote = akRows && workingProvenance(ws).unreviewedKeyLines > 0
    ? `<div class="working-note">${esc(keyWorkingNote(isAr))}</div>`
    : '';
  const answerKey = akRows
    ? `<div class="key-page"><div class="answer-key"><div class="section-title">${L('مفتاح الإجابات', 'Answer Key')}</div>${aiWorkingNote}${akRows}</div></div>`
    : '';

  // Studied, not answered: it is on the student copy too. Only the lines for
  // the student to write their own explanation are ruled.
  const ex = ws.workedExample;
  const worked = ex
    ? `<div class="worked"><div class="worked-label">${L('مثال محلول', 'Worked example')}</div>`
      + `<div class="worked-problem">${esc(ex.problem)}</div>`
      + questionVisualHTML(ex.visual, isAr)
      + `<ol class="worked-steps">${ex.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>`
      + (ex.selfExplain
        ? `<div class="worked-self">${esc(ex.selfExplain)}</div><div class="q-lines">${ANSWER_RULES.slice(0, 2).map(() => '<div class="q-rule"></div>').join('')}</div>`
        : '')
      + `</div>`
    : '';

  // The link is printed as text and as a QR. The text goes through `escAttr`,
  // not `esc`: `esc` adds bidi isolates, which would corrupt a copied link.
  const lab = ws.lab
    ? `<div class="lab-box"><div class="lab-head"><div class="lab-text">`
      + `<div class="worked-label">${L('المحاكاة', 'Simulation')}: ${esc(ws.lab.simName)}</div>`
      + `<div class="lab-url">${escAttr(ws.lab.url)}</div>`
      + `<div class="lab-credit">${esc(ws.lab.attribution)}</div></div>`
      + `<div class="lab-qr">${labQrSvg(ws.lab.url)}</div></div>`
      + `<ol class="lab-steps">${ws.lab.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>`
    : '';

  const total = worksheetPointsTotal(ws);
  const fields = quizStudentFields(isAr)
    .map(f => `<div class="exam-field"><span>${esc(f)}:</span><span class="exam-blank"></span></div>`)
    .join('')
    + (total > 0
      ? `<div class="exam-field exam-score"><span>${L('الدرجة', 'Score')}:</span><bdi dir="ltr">____ / ${total}</bdi></div>`
      : '');
  const { intro, bullets } = worksheetInstructions(ws.instructions);
  const instructions = intro.length || bullets.length
    ? `<div class="callout">${intro.map(p => `<p>${esc(p)}</p>`).join('')}`
      + (bullets.length ? `<ul>${bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '')
      + `</div>`
    : '';

  const content = `
    <div class="doc-title">${esc(title)}</div>
    <div class="doc-meta">${esc(meta.subject)} • ${esc(meta.grade)}</div>
    <div class="exam-fields">${fields}</div>
    ${instructions}
    ${lab}
    ${worked}
    ${sections}
    ${answerKey}
    ${figuresSectionHTML(figures, isAr)}
  `;
  return htmlBase(content, isAr, title, 'worksheet', style);
}

/** «ورقة المفردات»: one student page, then the key on its own page. */
export function buildVocabSheetHTML(
  words: readonly SheetWord[],
  { kind, diagonal, seed }: { kind: 'search' | 'letters'; diagonal: boolean; seed: number },
  title: string,
  isAr: boolean,
): string {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const ltr = (s: string) => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const meaning = (ar: string) => (ar ? `<span class="vs-ar" dir="rtl">${esc(ar)}</span>` : '');
  let body: string;
  let key: string;
  if (kind === 'search') {
    const { grid, placements } = buildWordSearch(words, { diagonal, seed });
    const hit = new Set(placements.flatMap(p =>
      Array.from({ length: gridLetters(p.en).length }, (_, i) => `${p.row + p.dr * i},${p.col + p.dc * i}`)));
    const table = (marked: boolean) => `<table class="vs-grid" dir="ltr">${grid.map((row, r) =>
      `<tr>${row.map((ch, c) => `<td${marked && hit.has(`${r},${c}`) ? ' class="vs-hit"' : ''}>${ch}</td>`).join('')}</tr>`).join('')}</table>`;
    body = `<div class="callout">${esc(diagonal
      ? L('ابحث عن الكلمات في الشبكة: أفقيًا أو عموديًا أو قطريًا، ثم ضع دائرة حولها.', 'Find the words across, down or diagonally, and circle them.')
      : L('ابحث عن الكلمات في الشبكة: أفقيًا أو عموديًا، ثم ضع دائرة حولها.', 'Find the words across or down, and circle them.'))}</div>`
      + table(false)
      + `<div class="vs-list">${placements.map(p => `<div><span class="vs-box"></span>${ltr(p.en)} ${meaning(p.ar)}</div>`).join('')}</div>`;
    key = table(true);
  } else {
    const items = buildMissingLetters(words, seed);
    // Without a meaning for every word a gap can have two answers, so the words are listed (in ABC order).
    const bank = items.every(i => i.ar) ? '' : `<div class="vs-bank" dir="ltr">${items.map(i => esc(i.en)).sort().join(' &nbsp;•&nbsp; ')}</div>`;
    body = `<div class="callout">${esc(L('أكمل الحروف الناقصة في كل كلمة.', 'Fill in the missing letters.'))}</div>`
      + bank
      + `<ol class="vs-gaps">${items.map(i => `<li><bdi dir="ltr" class="vs-word">${esc(i.masked)}</bdi>${meaning(i.ar)}</li>`).join('')}</ol>`;
    key = `<ol class="vs-gaps">${items.map(i => `<li><bdi dir="ltr" class="vs-word">${esc(i.en)}</bdi>${meaning(i.ar)}</li>`).join('')}</ol>`;
  }
  const fields = quizStudentFields(isAr)
    .map(f => `<div class="exam-field"><span>${esc(f)}:</span><span class="exam-blank"></span></div>`)
    .join('');
  const content = `
    <style>
      .vs-grid { margin: 0 auto 16px; border-collapse: collapse; break-inside: avoid; }
      .vs-grid td { width: 30px; height: 30px; border: 1px solid #9ca3af; text-align: center; font: 700 16px 'Inter', Arial, sans-serif; }
      .vs-grid td.vs-hit { background: #111827; color: #fff; }
      .vs-list { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; font-size: 15px; }
      .vs-box { display: inline-block; width: 12px; height: 12px; border: 1.5px solid #374151; margin-inline-end: 8px; }
      .vs-gaps { padding-inline-start: 24px; }
      .vs-gaps li { margin-bottom: 16px; font-size: 15px; }
      .vs-word { display: inline-block; min-width: 220px; font: 700 20px 'Inter', Arial, sans-serif; letter-spacing: 3px; white-space: pre; }
      .vs-ar { color: #4b5563; margin-inline-start: 8px; }
      .vs-bank { border: 1px dashed #6b7280; border-radius: 8px; padding: 10px; margin-bottom: 16px; text-align: center; font-size: 15px; }
      .vs-key { break-before: page; padding-top: 8px; }
    </style>
    <div class="doc-title">${esc(title)}</div>
    <div class="exam-fields">${fields}</div>
    ${body}
    <div class="vs-key"><div class="doc-title">${esc(L('مفتاح الإجابة', 'Answer key'))}</div>${key}</div>
  `;
  return htmlBase(content, isAr, title, 'worksheet');
}

/**
 * What makes the printed quiz an exam paper rather than a list of questions:
 * the student's name/class/date lines, the instructions, and the marks table
 * the teacher totals it in. On both copies — the teacher marks the student's.
 */
function examPaperHTML(quiz: QuizOutput, isAr: boolean): string {
  const L = (ar: string, en: string) => isAr ? ar : en;
  const fields = quizStudentFields(isAr)
    .map(f => `<div class="exam-field"><span>${esc(f)}:</span><span class="exam-blank"></span></div>`)
    .join('');
  const instructions = quizInstructions(quiz.questions, isAr).map(l => `<li>${esc(l)}</li>`).join('');
  const rows = quizMarkRows(quiz.questions, isAr);
  const markRows = rows
    .map(r => `<tr><td>${esc(r.label)}</td><td>${r.count}</td><td class="marks-score"><bdi dir="ltr">____ / ${r.points}</bdi></td></tr>`)
    .join('');
  return `<div class="exam-fields">${fields}</div>`
    + `<div class="callout"><div class="section-title">${L('التعليمات', 'Instructions')}</div><ul>${instructions}</ul></div>`
    + `<div class="marks-wrap"><div class="section-title">${L('جدول العلامات (للمصحّح)', 'Marks (for the marker)')}</div>`
    + `<table class="marks-table"><thead><tr><th>${L('الأسئلة', 'Questions')}</th><th>${L('العدد', 'Count')}</th><th>${L('العلامة', 'Score')}</th></tr></thead>`
    + `<tbody>${markRows}<tr class="marks-total"><td>${L('المجموع', 'Total')}</td><td>${quiz.questions.length}</td><td class="marks-score"><bdi dir="ltr">____ / ${quizMarksTotal(rows)}</bdi></td></tr></tbody></table></div>`;
}

/** «خطة العلاج» printed: one block per weak objective, kept whole across pages. Names appear on the teacher's own copy only. */
export function buildPlanHTML(model: PlanModel, isRTL: boolean, style: PrintStyle = 'colour'): string {
  const L = (ar: string, en: string) => (isRTL ? ar : en);
  const blocks = model.empty
    ? `<div class="section"><p class="body-text">${esc(model.emptyLine)}</p></div>`
    : model.cards.map((c, i) => `
      <div class="section plan-card" style="break-inside:avoid;page-break-inside:avoid">
        <div class="section-title">${i + 1}. ${esc(c.title)}</div>
        ${c.lessonTitle ? `<div class="doc-meta">${esc(c.lessonTitle)}</div>` : ''}
        <p class="body-text"><strong>${esc(c.percentLine)}</strong> · ${esc(c.gapLine)}</p>
        ${c.names.length ? `<p class="body-text">${L('الطلبة', 'Students')}: ${c.names.map(n => `${esc(n.name)} (${esc(n.percent)})`).join(isRTL ? '، ' : ', ')}</p>` : ''}
        <ul>${c.reteach.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="body-text">${esc(c.recheck)}</p>
        <table class="marks-table plan-table"><thead><tr><th>${L('الخطوة', 'Step')}</th><th class="plan-done">${L('تم', 'Done')}</th></tr></thead>
          <tbody>
          <tr><td>${L('إعادة الشرح', 'Reteach')}</td><td class="plan-done">&nbsp;</td></tr>
          <tr><td>${L('الورقة العلاجية', 'Remedial worksheet')}</td><td class="plan-done">&nbsp;</td></tr>
          <tr><td>${L('التحقق', 'Check')}</td><td class="plan-done">&nbsp;</td></tr>
          </tbody>
        </table>
      </div>`).join('');
  const content = `
    <div class="doc-title">${esc(model.title)}</div>
    <div class="doc-meta">${esc(model.examTitle)} · ${esc(model.paperLine)}</div>
    ${model.leftOutLine ? `<div class="doc-meta">${esc(model.leftOutLine)}</div>` : ''}
    ${blocks}`;
  return htmlBase(content, isRTL, `${model.title} — ${model.examTitle}`, 'quiz', style);
}

export function buildQuizHTML(
  quiz: QuizOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  figures: readonly BookFigureRef[] = [],
  includeAnswers = true,
  style: PrintStyle = 'colour',
): string {
  const L = (ar: string, en: string) => isAr ? ar : en;
  const typeLabel = (t: QuizOutput['questions'][number]['type']) => quizTypeLabel(t, isAr);

  // One band per run of the same type — «السؤال الأول: اختر…», «السؤال
  // الثاني: ضع إشارة…» — as a ministry paper prints it. Numbering stays flat.
  const questions = quizBlocks(quiz.questions, isAr).map(block => {
    const cards = block.questions.map((q, bi) => {
      const i = block.start + bi;
      const options = q.options
        ? q.options.map((o, oi) => optionRowHTML(o, oi, isAr)).join('')
        : '';
      // A short-answer question on a quiz needs writing room for the same
      // reason it does on a worksheet — this is the paper a student sits. A
      // fill-blank has its blanks in the sentence, so it needs none.
      const room = q.options || q.type === 'fill_blank' ? '' : `<div class="q-lines">${ANSWER_RULES.map(() => '<div class="q-rule"></div>').join('')}</div>`;
      return `<div class="q-card">
      <div class="q-head">
        <span class="q-num">${i + 1}</span>
        <span class="q-text">${escLines(q.text)}</span>
        <span class="q-type">${typeLabel(q.type)}</span>
      </div>
      ${questionVisualHTML(q.visual, isAr)}
      ${options}${room}
      <div class="q-pts">${L(arCountPhrase(q.points, 'نقطة', 'نقطتان', 'نقاط'), `${q.points} pts`)}</div>
    </div>`;
    }).join('');
    const pts = quizBlockPoints(block);
    const heading = `${block.heading} (${L(arCountPhrase(pts, 'علامة', 'علامتان', 'علامات'), `${pts} marks`)})`;
    return `<div class="exam-block">${sectionBand(heading, '📋', DOC_ACCENT.quiz, isAr)}${cards}</div>`;
  }).join('');

  // The key goes on its own page, and only on the teacher's copy: it used to
  // sit under the last question on every print, so a student copy meant
  // cutting it off by hand.
  const akRows = quiz.questions.map((q, i) => {
    const { letter, text } = labelAnswerParts(q.options, q.correctAnswer, isAr);
    const answer = `<span>${letter ? `${letter} ` : ''}${optionTextHTML(text)}</span>`;
    // A hundred chart's blanks or a fact triangle's corner, filled in: the key redraws only these two kinds.
    const drawn = keyFigureHTML(q.visual, isAr);
    return drawn
      ? `<div class="answer-row ak-graph"><span class="answer-num">${i + 1}.</span><div class="answer-body">${answer}${drawn}</div></div>`
      : `<div class="answer-row"><span class="answer-num">${i + 1}.</span>${answer}</div>`;
  }).join('');
  const answerKey = includeAnswers
    ? `<div class="key-page"><div class="answer-key"><div class="section-title">${L('مفتاح الإجابات', 'Answer Key')}</div>${akRows}</div></div>`
    : '';

  const content = `
    <div class="doc-title">${esc(title)}</div>
    <div class="doc-meta">${esc(meta.subject)} • ${esc(meta.grade)} • ${L(arCountPhrase(quiz.duration, 'دقيقة', 'دقيقتان', 'دقائق'), `${quiz.duration} min`)} • ${L(arCountPhrase(quiz.totalPoints, 'نقطة', 'نقطتان', 'نقاط'), `${quiz.totalPoints} pts`)}</div>
    ${examPaperHTML(quiz, isAr)}
    ${questions}
    ${answerKey}
    ${figuresSectionHTML(figures, isAr)}
  `;
  return htmlBase(content, isAr, title, 'quiz', style);
}
export function buildActivityHTML(
  activity: ActivityOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  figures: readonly BookFigureRef[] = [],
): string {
  const L = (ar: string, en: string) => isAr ? ar : en;
  const A = DOC_ACCENT.activity;

  // This builder used to write its own `<!DOCTYPE html>` with a five-rule
  // stylesheet and inline styles on every element — which is why
  // `figuresSectionHTML` is inline-styled too (it is shared with the three
  // builders that DO have classes, and a class-based version rendered
  // unstyled here). Moving it onto `htmlBase` closes that: the activity now
  // gets the same fonts, the same section bands and the same question
  // vocabulary as the other three, and the appendix's inline styles are no
  // longer load-bearing — left alone here only because nothing forces the
  // change and a shared function is the wrong place to take a risk.
  const stepsHtml = activity.steps.map(s => `
    <div class="step-card">
      <span class="step-num">${s.stepNumber}</span>
      <div class="step-body">
        <div class="step-title">${esc(s.title)}<span class="q-pts" style="margin-${isAr ? 'right' : 'left'}:8px;display:inline">${s.durationMin ? `${s.durationMin} ${L('د', 'min')}` : ''}</span></div>
        <div class="step-desc">${esc(s.description)}</div>
      </div>
    </div>`).join('');

  const section = (label: string, icon: string, color: string, body: string) =>
    `<div class="section">${sectionBand(label, icon, color, isAr)}${body}</div>`;

  const content = `
    <div class="doc-title">${esc(title)}</div>
    <div class="doc-meta">${esc(meta.subject)} • ${esc(meta.grade)} • ${L(arCountPhrase(activity.totalDuration, 'دقيقة', 'دقيقتان', 'دقائق'), `${activity.totalDuration} min`)}</div>
    <div class="callout"><strong>${L('الهدف:', 'Objective:')}</strong> ${esc(activity.objective)}</div>
    <div class="doc-meta"><strong>${L('حجم المجموعة:', 'Group size:')}</strong> ${esc(activity.groupSize)}</div>
    ${section(L('المواد اللازمة', 'Materials Needed'), '🧰', '#6B7280', `<ul>${activity.materials.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`)}
    ${section(L('خطوات النشاط', 'Activity Steps'), '⚡', A, stepsHtml)}
    ${section(L('نصائح للمعلم', 'Teacher Tips'), '💡', '#F59E0B', `<ul>${activity.teacherTips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`)}
    ${section(L('فروق فردية', 'Differentiation'), '🔀', '#0891B2', `<div class="body-text">${esc(activity.differentiation)}</div>`)}
    ${section(L('التقييم', 'Assessment'), '✅', '#16A34A', `<div class="body-text">${esc(activity.assessment)}</div>`)}
    ${(activity.bookVisuals ?? []).map((f, i) => `<div style="text-align:center;font-weight:700">${drawingLabel(i, isAr)}</div>${questionVisualHTML(f, isAr)}`).join('')}${figuresSectionHTML(figures, isAr)}
  `;
  return htmlBase(content, isAr, title, 'activity');
}

// ─── Slides HTML (lesson plan) ────────────────────────────────────────────────

export function buildLessonPlanSlidesHTML(
  plan: LessonPlanOutput,
  title: string,
  meta: { subject: string; grade: string; duration?: number },
  isAr: boolean,
  /**
   * The lesson's book figures, appended as a final slide. Optional so
   * existing four-argument callers keep working; passing none renders
   * exactly what this builder rendered before.
   */
  figures: readonly BookFigureRef[] = [],
): string {
  const dir = isAr ? 'rtl' : 'ltr';
  const ACCENT = DOC_ACCENT.lesson;
  const bullets = (items: string[]) => items.map(i => `<li>${esc(i)}</li>`).join('');
  const L = (ar: string, en: string) => isAr ? ar : en;

  const footer = (num: number, total: number) => `
    <div class="slide-footer">
      <span>${L('أُنشئ بواسطة إقرأ', 'Generated by Iqrra')}</span>
      <span>${num} / ${total}</span>
    </div>`;

  const slideOpen = (extraClass = '') =>
    `<div class="slide${extraClass ? ' ' + extraClass : ''}">`;

  const header = (sub: string) =>
    `<div class="slide-header"><div class="header-accent"></div><div class="header-content">
      <div class="slide-eyebrow">${esc(sub)}</div>
      <div class="slide-topic">${esc(title)}</div>
    </div></div>`;

  const sectionBlock = (icon: string, label: string, content: string) =>
    `<div class="section-block">
      <div class="section-label"><span class="section-icon">${icon}</span>${label}</div>
      <div class="section-body">${content}</div>
    </div>`;

  const slide1 = `${slideOpen('title-slide')}
    <div class="title-content">
      <div class="title-badge">${L('خطة درس', 'Lesson Plan')}</div>
      <h1 class="title-main">${esc(title)}</h1>
      <div class="title-meta">${esc(meta.subject)} &nbsp;•&nbsp; ${esc(meta.grade)}${meta.duration ? ` &nbsp;•&nbsp; ${L(arCountPhrase(meta.duration, 'دقيقة', 'دقيقتان', 'دقائق'), `${meta.duration} min`)}` : ''}</div>
      <div class="title-brand">${L('إقرأ — مساعد التدريس الذكي', 'Iqra — AI Teaching Assistant')}</div>
    </div>`;

  // Optional: present only when the teacher asked for a warm-up review of
  // prior material. One block, not two-col — there is nothing to pair it with.
  const priorReviewSlide = plan.priorReview?.trim() ? `${slideOpen()}
    ${header(L('مراجعة سابقة', 'Prior Knowledge Review'))}
    <div class="slide-body">
      ${sectionBlock('🔄', L('مراجعة المعارف السابقة', 'Prior Knowledge Review'),
        // One <p> per line: the review is a routine per concept, on its own lines.
        plan.priorReview.split('\n').map(l => l.trim()).filter(Boolean).map(l => `<p>${esc(l)}</p>`).join(''))}
    </div>` : null;

  const slide2 = `${slideOpen()}
    ${header(L('الأهداف والمواد', 'Objectives & Materials'))}
    <div class="slide-body two-col">
      ${sectionBlock('🎯', L('الأهداف التعليمية', 'Learning Objectives'), `<ul>${bullets(plan.objectives.map(displayObjective))}</ul>`)}
      ${sectionBlock('🎒', L('المواد اللازمة', 'Materials'), `<ul>${bullets(plan.materials)}</ul>`)}
    </div>`;

  const slide3 = `${slideOpen()}
    ${header(L('التمهيد والنشاط الرئيسي', 'Introduction & Main Activity'))}
    <div class="slide-body two-col">
      ${sectionBlock('▶', L('التمهيد', 'Introduction'), `<p>${esc(plan.introduction)}</p>`)}
      ${sectionBlock('👥', L('النشاط الرئيسي', 'Main Activity'), `<p>${esc(plan.mainActivity)}</p>`)}
    </div>`;

  const slide4 = `${slideOpen()}
    ${header(L('التدريب الموجّه والمستقل', 'Guided & Independent Practice'))}
    <div class="slide-body two-col">
      ${sectionBlock('✋', L('التدريب الموجّه', 'Guided Practice'), `<p>${esc(plan.guidedPractice)}</p>`)}
      ${sectionBlock('🧑', L('التدريب المستقل', 'Independent Practice'), `<p>${esc(plan.independentPractice)}</p>`)}
    </div>`;

  const slide5 = `${slideOpen()}
    ${header(L('الختام والتقييم', 'Closure & Assessment'))}
    <div class="slide-body two-col">
      ${sectionBlock('⏹', L('الختام', 'Closure'), `<p>${esc(plan.closure)}</p>`)}
      ${sectionBlock('✅', L('التقييم', 'Assessment'), `<p>${esc(plan.assessment)}</p>`)}
    </div>`;

  const slide6 = `${slideOpen()}
    ${header(L('فروق فردية والواجب البيتي', 'Differentiation & Homework'))}
    <div class="slide-body two-col">
      ${sectionBlock('📚', L('فروق فردية', 'Differentiation'), `<p>${esc(plan.differentiation)}</p>`)}
      ${sectionBlock('🏠', L('الواجب البيتي', 'Homework'), `<p>${esc(plan.homework)}</p>`)}
    </div>`;

  // Numbered after assembly so an optional slide never desyncs the footer
  // count from how many slides actually render.
  const figuresSlide = figures.length
    ? `${slideOpen()}
    ${header(L('من الكتاب المدرسي', 'From the Student Book'))}
    ${figureGridHTML(figures)}`
    : null;

  // Numbered after assembly so an optional slide never desyncs the footer
  // count from how many slides actually render.
  const slides = [
    slide1, priorReviewSlide, slide2, slide3, slide4, slide5, slide6, figuresSlide,
  ].filter((s): s is string => s !== null);
  const total = slides.length;
  const body = slides.map((s, i) => `${s}\n    ${footer(i + 1, total)}</div>`).join('\n');

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isAr ? 'ar' : 'en'}">
<head>
<meta charset="utf-8"/>
<style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${isAr ? "'Arial','Tahoma',sans-serif" : "'Helvetica Neue','Arial',sans-serif"}; background:#f0f0f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.slide {
  width: 297mm; height: 210mm; background: #fff; position: relative;
  overflow: hidden; page-break-after: always; display: flex; flex-direction: column;
}
/* Title slide */
.title-slide { background: linear-gradient(135deg, ${ACCENT} 0%, #004C46 100%); }
.title-content { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 40px; text-align: center; }
.title-badge { background: rgba(255,255,255,0.2); color:#fff; font-size:11px; letter-spacing:2px; text-transform:uppercase; padding:4px 16px; border-radius:20px; margin-bottom:20px; }
.title-main { font-size:36px; font-weight:700; color:#fff; line-height:1.3; margin-bottom:16px; max-width:500px; }
.title-meta { font-size:15px; color:rgba(255,255,255,0.8); margin-bottom:10px; }
.title-brand { font-size:11px; color:rgba(255,255,255,0.5); margin-top:8px; }
/* Header bar */
.slide-header { display:flex; align-items:stretch; height:64px; flex-shrink:0; }
.header-accent { width:8px; background:${ACCENT}; flex-shrink:0; }
.header-content { flex:1; background:#f8faf9; padding:10px 24px; display:flex; flex-direction:column; justify-content:center; border-bottom:1px solid #e5e7eb; }
.slide-eyebrow { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:${ACCENT}; font-weight:600; margin-bottom:3px; }
.slide-topic { font-size:14px; font-weight:700; color:#111827; }
/* Body */
.slide-body { flex:1; padding:20px 28px; overflow:hidden; }
.two-col { display:flex; gap:20px; }
.section-block { flex:1; }
.section-label { display:flex; align-items:center; gap:7px; font-size:12px; font-weight:700; color:${ACCENT}; margin-bottom:8px; padding-bottom:5px; border-bottom:1.5px solid ${ACCENT}33; }
.section-icon { font-size:14px; }
.section-body { font-size:11.5px; color:#374151; line-height:1.7; }
.section-body ul { padding-${isAr ? 'right' : 'left'}:14px; }
.section-body li { margin-bottom:4px; }
.section-body p { margin:0; }
/* Footer */
.slide-footer { height:28px; border-top:1px solid #f3f4f6; display:flex; align-items:center; justify-content:space-between; padding:0 28px; flex-shrink:0; }
.slide-footer span { font-size:9px; color:#9ca3af; }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

// ─── Slides HTML (activity) ───────────────────────────────────────────────────

export function buildActivitySlidesHTML(
  activity: ActivityOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  /**
   * The lesson's book figures, appended as a final slide. Optional so
   * existing four-argument callers keep working; passing none renders
   * exactly what this builder rendered before.
   */
  figures: readonly BookFigureRef[] = [],
): string {
  const dir = isAr ? 'rtl' : 'ltr';
  const ACCENT = DOC_ACCENT.activity;
  const L = (ar: string, en: string) => isAr ? ar : en;

  const TOTAL = 3 + Math.ceil(activity.steps.length / 2) + (figures.length ? 1 : 0);

  const footer = (num: number) => `
    <div class="slide-footer">
      <span>${L('أُنشئ بواسطة إقرأ', 'Generated by Iqrra')}</span>
      <span>${num} / ${TOTAL}</span>
    </div>`;

  const header = (sub: string) =>
    `<div class="slide-header"><div class="header-accent"></div><div class="header-content">
      <div class="slide-eyebrow">${esc(sub)}</div>
      <div class="slide-topic">${esc(title)}</div>
    </div></div>`;

  const sBlock = (icon: string, label: string, content: string) =>
    `<div class="section-block">
      <div class="section-label"><span class="section-icon">${icon}</span>${label}</div>
      <div class="section-body">${content}</div>
    </div>`;

  const slide1 = `<div class="slide title-slide">
    <div class="title-content">
      <div class="title-badge">${L('نشاط تعليمي', 'Classroom Activity')}</div>
      <h1 class="title-main">${esc(title)}</h1>
      <div class="title-meta">${esc(meta.subject)} &nbsp;•&nbsp; ${esc(meta.grade)} &nbsp;•&nbsp; ${L(arCountPhrase(activity.totalDuration, 'دقيقة', 'دقيقتان', 'دقائق'), `${activity.totalDuration} min`)}</div>
      <div class="title-obj">${esc(activity.objective)}</div>
    </div>
    ${footer(1)}</div>`;

  const slide2 = `<div class="slide">
    ${header(L('نظرة عامة', 'Overview'))}
    <div class="slide-body two-col">
      ${sBlock('🎯', L('الهدف', 'Objective'), `<p>${esc(activity.objective)}</p>`)}
      <div class="section-block">
        ${sBlock('👥', L('حجم المجموعة', 'Group Size'), `<p>${esc(activity.groupSize)}</p>`)}
        ${sBlock('🎒', L('المواد اللازمة', 'Materials'), `<ul>${activity.materials.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`)}
      </div>
    </div>
    ${footer(2)}</div>`;

  // Pair up steps, two per slide
  const stepSlides = [];
  for (let i = 0; i < activity.steps.length; i += 2) {
    const pair = activity.steps.slice(i, i + 2);
    const slideNum = 3 + Math.floor(i / 2);
    const stepsHtml = pair.map(s => `
      <div class="step-card">
        <div class="step-head">
          <span class="step-num">${s.stepNumber}</span>
          <span class="step-title">${esc(s.title)}</span>
          ${s.durationMin ? `<span class="step-dur">${s.durationMin} ${L('د', 'min')}</span>` : ''}
        </div>
        <p class="step-desc">${esc(s.description)}</p>
      </div>`).join('');
    stepSlides.push(`<div class="slide">
      ${header(L('خطوات النشاط', 'Activity Steps'))}
      <div class="slide-body">${stepsHtml}</div>
      ${footer(slideNum)}</div>`);
  }

  const lastSlide = `<div class="slide">
    ${header(L('نصائح للمعلم والتقييم', 'Teacher Tips & Assessment'))}
    <div class="slide-body two-col">
      ${sBlock('💡', L('نصائح للمعلم', 'Teacher Tips'), `<ul>${activity.teacherTips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`)}
      <div class="section-block">
        ${sBlock('📊', L('التقييم', 'Assessment'), `<p>${esc(activity.assessment)}</p>`)}
        ${sBlock('🔀', L('فروق فردية', 'Differentiation'), `<p>${esc(activity.differentiation)}</p>`)}
      </div>
    </div>
    ${footer(TOTAL)}</div>`;

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isAr ? 'ar' : 'en'}">
<head>
<meta charset="utf-8"/>
<style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${isAr ? "'Arial','Tahoma',sans-serif" : "'Helvetica Neue','Arial',sans-serif"}; background:#f0f0f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.slide { width:297mm; height:210mm; background:#fff; position:relative; overflow:hidden; page-break-after:always; display:flex; flex-direction:column; }
.title-slide { background:linear-gradient(135deg,${ACCENT} 0%,#2A5414 100%); }
.title-content { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:40px; text-align:center; }
.title-badge { background:rgba(255,255,255,0.2); color:#fff; font-size:11px; letter-spacing:2px; text-transform:uppercase; padding:4px 16px; border-radius:20px; margin-bottom:20px; }
.title-main { font-size:34px; font-weight:700; color:#fff; line-height:1.3; margin-bottom:14px; max-width:520px; }
.title-meta { font-size:14px; color:rgba(255,255,255,0.8); margin-bottom:10px; }
.title-obj { font-size:12px; color:rgba(255,255,255,0.7); max-width:480px; line-height:1.5; }
.slide-header { display:flex; align-items:stretch; height:60px; flex-shrink:0; }
.header-accent { width:8px; background:${ACCENT}; flex-shrink:0; }
.header-content { flex:1; background:#F2F7EE; padding:10px 24px; display:flex; flex-direction:column; justify-content:center; border-bottom:1px solid #e5e7eb; }
.slide-eyebrow { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:${ACCENT}; font-weight:600; margin-bottom:3px; }
.slide-topic { font-size:13px; font-weight:700; color:#111827; }
.slide-body { flex:1; padding:18px 26px; overflow:hidden; }
.two-col { display:flex; gap:20px; }
.section-block { flex:1; margin-bottom:12px; }
.section-label { display:flex; align-items:center; gap:7px; font-size:12px; font-weight:700; color:${ACCENT}; margin-bottom:7px; padding-bottom:5px; border-bottom:1.5px solid ${ACCENT}33; }
.section-icon { font-size:13px; }
.section-body { font-size:11.5px; color:#374151; line-height:1.7; }
.section-body ul { padding-${isAr ? 'right' : 'left'}:14px; }
.section-body li { margin-bottom:4px; }
.section-body p { margin:0; }
.step-card { border:1px solid #e5e7eb; border-radius:8px; padding:12px 16px; margin-bottom:10px; }
.step-head { display:flex; align-items:center; gap:10px; margin-bottom:7px; }
.step-num { background:${ACCENT}; color:#fff; width:22px; height:22px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; flex-shrink:0; }
.step-title { font-weight:600; font-size:12px; flex:1; color:#111827; }
.step-dur { font-size:10px; color:#9ca3af; }
.step-desc { font-size:11.5px; color:#374151; line-height:1.6; white-space: pre-line; }
.slide-footer { height:26px; border-top:1px solid #f3f4f6; display:flex; align-items:center; justify-content:space-between; padding:0 26px; flex-shrink:0; }
.slide-footer span { font-size:9px; color:#9ca3af; }
</style>
</head>
<body>
${slide1}
${slide2}
${stepSlides.join('\n')}
${lastSlide}
${figuresSlideHTML(figures, isAr, header, footer(TOTAL))}
</body>
</html>`;
}

// ─── Slides HTML (worksheet) ─────────────────────────────────────────────────

export function buildWorksheetSlidesHTML(
  ws: WorksheetOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  /**
   * The lesson's book figures, appended as a final slide. Optional so
   * existing four-argument callers keep working; passing none renders
   * exactly what this builder rendered before.
   */
  figures: readonly BookFigureRef[] = [],
  includeAnswers = true,
): string {
  // As on paper: a figure a question already shows is not repeated at the end.
  figures = unattachedFigures(ws, figures);
  const dir = isAr ? 'rtl' : 'ltr';
  const ACCENT = DOC_ACCENT.worksheet;
  // Text only in this builder — no attribute or URL goes through `e`, so it
  // is the isolating `esc` under a shorter name.
  const e = esc;
  const L = (ar: string, en: string) => isAr ? ar : en;

  // Total: title + (instructions if present: 1) + sections + answer key
  const hasInstructions = !!ws.instructions;
  const showAnswerKey = includeAnswers && !!ws.answerKey && ws.answerKey.length > 0;
  const keyPages = showAnswerKey ? planKeySlides(ws) : [];
  // A section is one slide unless a drawing in it would push its last question off the page.
  const sectionPages = ws.sections.map(sec => planQuestionSlides(sec.questions));
  const TOTAL = 1 + (hasInstructions ? 1 : 0) + (ws.workedExample ? 1 : 0) + sectionPages.reduce((n, pages) => n + pages.length, 0)
    + keyPages.length + (figures.length ? 1 : 0);

  const footer = (num: number) => `
    <div class="slide-footer">
      <span>${L('أُنشئ بواسطة إقرأ', 'Generated by Iqrra')}</span>
      <span>${num} / ${TOTAL}</span>
    </div>`;

  const header = (sub: string) =>
    `<div class="slide-header"><div class="header-accent"></div><div class="header-content">
      <div class="slide-eyebrow">${e(sub)}</div>
      <div class="slide-topic">${e(title)}</div>
    </div></div>`;

  const sBlock = (icon: string, label: string, content: string) =>
    `<div class="section-block">
      <div class="section-label"><span class="section-icon">${icon}</span>${label}</div>
      <div class="section-body">${content}</div>
    </div>`;

  let slideNum = 1;

  // Slide 1: Title
  const slide1 = `<div class="slide title-slide">
    <div class="title-content">
      <div class="title-badge">${L('ورقة عمل', 'Worksheet')}</div>
      <h1 class="title-main">${e(title)}</h1>
      <div class="title-meta">${e(meta.subject)} &nbsp;•&nbsp; ${e(meta.grade)}</div>
      <div class="title-brand">${L('إقرأ — مساعد التدريس الذكي', 'Iqra — AI Teaching Assistant')}</div>
    </div>
    ${footer(slideNum++)}</div>`;

  // Slide 2 (optional): Instructions
  const instrSlide = hasInstructions ? `<div class="slide">
    ${header(L('التعليمات', 'Instructions'))}
    <div class="slide-body">
      ${sBlock('📋', L('التعليمات', 'Instructions'), `<p>${e(ws.instructions!)}</p>`)}
    </div>
    ${footer(slideNum++)}</div>` : '';

  // The worked example, studied before anything is asked. The key slide below
  // stays answers-only: a slide is a fixed A4 page and per-question working
  // does not fit ten answers on it.
  const workedSlide = ws.workedExample ? `<div class="slide">
    ${header(L('مثال محلول', 'Worked example'))}
    <div class="slide-body">
      ${sBlock('✍️', L('مثال محلول', 'Worked example'),
        `<p>${e(ws.workedExample.problem)}</p>${questionVisualHTML(ws.workedExample.visual, isAr)}<ol>${ws.workedExample.steps.map(step => `<li>${e(step)}</li>`).join('')}</ol>`
        + (ws.workedExample.selfExplain ? `<p>${e(ws.workedExample.selfExplain)}</p>` : ''))}
    </div>
    ${footer(slideNum++)}</div>` : '';

  // One slide per section (more only when its drawings would not fit one)
  let qCounter = 1;
  const sectionSlides = ws.sections.flatMap((sec, si) => sectionPages[si]!.map(pageQuestions => {
    const questionsHtml = pageQuestions.map(q => {
      // As on paper: a structured format prints its stem and its own empty
      // body (never `pairs`, `order`, `fix`, `why` or a curve), and its options
      // are not drawn.
      const fmt = q.format;
      const opts = fmt
        ? formatBodyHTML(fmt, isAr)
        : q.options
          ? `<div class="q-opts">${q.options.map((o, oi) => `<div class="q-opt">${slideOptionHTML(o, oi, isAr)}</div>`).join('')}</div>`
          : '';
      const html = `<div class="q-card"><span class="q-num">${qCounter}.</span> <span class="q-text q-break">${printableQuestionText(fmt ? fmt.stem : q.text).split('\n').map(escLine).join('\n')}</span>${questionFigureHTML(q.figure)}${questionVisualHTML(q.visual, isAr)}${opts}<span class="q-pts">${L(arCountPhrase(q.points, 'نقطة', 'نقطتان', 'نقاط'), `${q.points} pts`)}</span></div>`;
      qCounter++;
      return html;
    }).join('');

    const slide = `<div class="slide">
      ${header(e(sec.title))}
      <div class="slide-body">
        ${sBlock('📝', e(sec.title), questionsHtml)}
      </div>
      ${footer(slideNum++)}</div>`;
    return slide;
  }));

  // Answer key slide. Key rows map to questions by flat position, as on paper;
  // the drawn curve is only ever built here, and only when answers are shown.
  const flat = ws.sections.flatMap(sec => sec.questions);
  const akRow = (item: { num: number; answer: string; solution?: string[] }) => {
    const extra = formatKeyExtraHTML(flat[item.num - 1]?.format ?? null, isAr) + keyFigureHTML(flat[item.num - 1]?.visual, isAr);
    // The working, as print renders it: an order's steps, a spot-the-error's
    // reason and corrected solution.
    const working = item.solution?.length
      ? `<ol class="solution">${item.solution.map(line => `<li>${e(line)}</li>`).join('')}</ol>`
      : '';
    return `<div class="ak-row${extra || working ? ' ak-wide' : ''}"><span class="ak-num">${item.num}.</span><span class="ak-ans">${escLines(item.answer)}${working}${extra}</span></div>`;
  };
  // As many key slides as the rows need: a slide is a fixed page with
  // `overflow: hidden`, and one slide for the whole key silently cut off the
  // working and the drawn graph of the last questions (driven 2026-10-11).
  // Working a model wrote is not working a person checked: the note rides the
  // first key slide (the teacher's), never the question slides.
  const aiWorkingNote = workingProvenance(ws).unreviewedKeyLines > 0
    ? `<div class="working-note">${keyWorkingNote(isAr)}</div>`
    : '';
  const akSlide = keyPages.map((page, pi) => `<div class="slide">
    ${header(L('مفتاح الإجابات', 'Answer Key'))}
    <div class="slide-body">
      ${pi === 0 ? aiWorkingNote : ''}
      <div class="ak-grid">
        ${page.map(akRow).join('')}
      </div>
    </div>
    ${footer(slideNum++)}</div>`).join('\n');

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isAr ? 'ar' : 'en'}">
<head>
<meta charset="utf-8"/>
<style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${isAr ? "'Arial','Tahoma',sans-serif" : "'Helvetica Neue','Arial',sans-serif"}; background:#f0f0f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.slide { width:297mm; height:210mm; background:#fff; position:relative; overflow:hidden; page-break-after:always; display:flex; flex-direction:column; }
.title-slide { background:linear-gradient(135deg,${ACCENT} 0%,#5E3D00 100%); }
.title-content { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:40px; text-align:center; }
.title-badge { background:rgba(255,255,255,0.2); color:#fff; font-size:11px; letter-spacing:2px; text-transform:uppercase; padding:4px 16px; border-radius:20px; margin-bottom:20px; }
.title-main { font-size:34px; font-weight:700; color:#fff; line-height:1.3; margin-bottom:14px; max-width:520px; }
.title-meta { font-size:14px; color:rgba(255,255,255,0.8); margin-bottom:10px; }
.title-brand { font-size:11px; color:rgba(255,255,255,0.5); margin-top:8px; }
.slide-header { display:flex; align-items:stretch; height:60px; flex-shrink:0; }
.header-accent { width:8px; background:${ACCENT}; flex-shrink:0; }
.header-content { flex:1; background:#FBF6EC; padding:10px 24px; display:flex; flex-direction:column; justify-content:center; border-bottom:1px solid #e5e7eb; }
.slide-eyebrow { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:${ACCENT}; font-weight:600; margin-bottom:3px; }
.slide-topic { font-size:13px; font-weight:700; color:#111827; }
.slide-body { flex:1; padding:18px 26px; overflow:hidden; }
.working-note { margin:0 0 10px; padding:6px 10px; border:1px solid #b45309; border-radius:6px; color:#92400e; font-size:11.5px; }
.section-block { margin-bottom:12px; }
.section-label { display:flex; align-items:center; gap:7px; font-size:12px; font-weight:700; color:${ACCENT}; margin-bottom:8px; padding-bottom:5px; border-bottom:1.5px solid ${ACCENT}33; }
.section-icon { font-size:13px; }
.section-body { font-size:11.5px; color:#374151; line-height:1.6; }
.q-card { display:flex; flex-wrap:wrap; gap:4px; align-items:baseline; border:1px solid #e5e7eb; border-radius:6px; padding:8px 12px; margin-bottom:7px; font-size:11.5px; }
.q-num { font-weight:700; color:${ACCENT}; flex-shrink:0; }
.q-text { flex:1; color:#111827; }
.q-break { white-space:pre-line; }
.q-opts { display:flex; gap:10px; flex-wrap:wrap; margin-top:4px; width:100%; padding-${isAr ? 'right' : 'left'}:12px; font-size:10.5px; color:#6b7280; }
.q-opt { white-space:nowrap; }
.q-fig { width:100%; margin:4px 0; text-align:center; }
.q-fig img { max-height:70mm; max-width:60%; object-fit:contain; }
.q-fig figcaption { font-size:9px; color:#6b7280; }
.q-visual { width:100%; margin:4px 0; text-align:center; }
.q-visual svg { max-height:42mm; max-width:60%; width:auto; height:auto; }
.q-pts { font-size:10px; color:#9ca3af; margin-${isAr ? 'right' : 'left'}:auto; }
.ak-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:8px; }
.ak-row { display:flex; gap:6px; align-items:baseline; background:#FBF6EC; border:1px solid ${ACCENT}22; border-radius:6px; padding:6px 10px; font-size:11.5px; }
.ak-num { font-weight:700; color:${ACCENT}; flex-shrink:0; }
.ak-ans { color:#374151; }
.ak-wide { grid-column:1 / -1; }
.ak-wide .solution { margin-top:3px; padding-${isAr ? 'right' : 'left'}:18px; color:#4b5563; }
.ak-wide .solution li { font-size:10.5px; margin-bottom:1px; }
.ak-wide .fmt-grid-wrap { width:300px !important; margin:6px 0; }
${FORMAT_CSS}
.q-card .fmt-match, .q-card .fmt-order, .q-card .fmt-steps, .q-card .fmt-line, .q-card .fmt-label, .q-card .q-lines { width:100%; }
/* On a slide the empty grid is the question: its own row, at projector size. */
.q-card .fmt-grid-row { width:100%; }
.q-card .fmt-grid-wrap { width:400px !important; }
.q-card .g-lbl { font-size:13px; line-height:14px; width:34px; }
.q-card .g-lbl-middle { margin-left:-17px; }
.q-card .g-lbl-end { margin-left:-34px; }
.q-card .fmt-steps li, .q-card .fmt-card, .q-card .fmt-match, .q-card .fmt-line, .q-card .fmt-label { font-size:11px; }
.q-rule { border-bottom:1px solid #d1d5db; height:16px; }
.exam-blank { flex:1; border-bottom:1px solid #9ca3af; height:16px; }
.slide-footer { height:26px; border-top:1px solid #f3f4f6; display:flex; align-items:center; justify-content:space-between; padding:0 26px; flex-shrink:0; }
.slide-footer span { font-size:9px; color:#9ca3af; }
</style>
</head>
<body>
${slide1}
${instrSlide}
${workedSlide}
${sectionSlides.join('\n')}
${akSlide}
${figuresSlideHTML(figures, isAr, header, footer(TOTAL))}
</body>
</html>`;
}

/**
 * The worksheet slides' answer key, cut into slides. Layout cannot be measured
 * in a string builder, so rows are costed in CSS px of the key slide (rendered
 * and checked in Chromium for the formats' worst cases): a row with working or
 * a graph spans the slide (`ak-wide`) and grows with its lines; plain rows
 * share grid lines, `KEY_COLS` to a line. A row that alone exceeds the budget
 * still gets a slide of its own rather than being dropped.
 */
const KEY_BUDGET = 620;
const KEY_COLS = 6;
const KEY_LINE = 17;

/**
 * A handout slide is a fixed page with `overflow: hidden`, and a question's drawing (42 mm) takes about
 * a third of its body: a section of five questions with four drawings used to lose its last question off
 * the bottom with nothing to say so (16 of 20 ten-question angle worksheets, driven 2026-12-06). Costs
 * are CSS pixels measured on the rendered slide: a card's frame 25 and 18 per line of its stem, its
 * options 45, a drawing 197, against a body of about 660. A section with no drawing is one slide whatever
 * its length, as it always was; a question that alone exceeds the budget still gets a slide of its own,
 * never dropped.
 */
const SLIDE_BUDGET = 640;

type SlideQuestion = { text: string; options?: readonly unknown[]; format?: { kind?: string; stem: string } | null; visual?: unknown };

/** Does the card hold a drawing: a question's `visual`, or a draw format's blank (its own SVG, same size)? */
const holdsDrawing = (q: SlideQuestion): boolean => q.format?.kind === 'draw' || !!resolveFigure(q.visual);

function slideCost(q: SlideQuestion): number {
  const stem = printableQuestionText(q.format ? q.format.stem : q.text);
  const lines = stem.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 110)), 0);
  return 25 + 18 * lines + (q.options?.length || q.format ? 45 : 0) + (holdsDrawing(q) ? 197 : 0);
}

export function planQuestionSlides<Q extends SlideQuestion>(questions: Q[]): Q[][] {
  if (!questions.some(holdsDrawing)) return [questions];
  const pages: Q[][] = [];
  let page: Q[] = [];
  let used = 0;
  for (const q of questions) {
    const cost = slideCost(q);
    if (page.length && used + cost > SLIDE_BUDGET) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(q);
    used += cost;
  }
  if (page.length) pages.push(page);
  return pages;
}

export function planKeySlides(ws: WorksheetOutput): WorksheetOutput['answerKey'][] {
  const flat = ws.sections.flatMap(sec => sec.questions);
  const pages: WorksheetOutput['answerKey'][] = [];
  let page: WorksheetOutput['answerKey'] = [];
  let used = 0;
  let compactRun = 0; // plain rows on the current, unfinished grid line
  for (const item of ws.answerKey ?? []) {
    // A draw's finished figure is a drawing on the key slide, as tall as a graph.
    const kind = flat[item.num - 1]?.format?.kind;
    // A hundred chart's or a fact triangle's key drawing is as tall as a graph on the key slide.
    const graph = kind === 'graph' || kind === 'draw' || holdsKeyFigure(flat[item.num - 1]?.visual);
    const lines = (item.solution?.length ?? 0) + item.answer.split('\n').length - 1;
    const wide = graph || lines > 0;
    const cost = wide
      ? 30 + KEY_LINE * lines + (graph ? 340 : 0)
      : compactRun % KEY_COLS === 0 ? 42 : 0;
    if (page.length && used + cost > KEY_BUDGET) {
      pages.push(page);
      page = [];
      used = 0;
      compactRun = 0;
      // A plain row opening a slide starts a grid line of its own.
      used += wide ? 30 + KEY_LINE * lines + (graph ? 340 : 0) : 42;
    } else {
      used += cost;
    }
    compactRun = wide ? 0 : compactRun + 1;
    page.push(item);
  }
  if (page.length) pages.push(page);
  return pages;
}

// ─── Slides HTML (quiz) ───────────────────────────────────────────────────────

export function buildQuizSlidesHTML(
  quiz: QuizOutput,
  title: string,
  meta: { subject: string; grade: string },
  isAr: boolean,
  /**
   * The lesson's book figures, appended as a final slide. Optional so
   * existing four-argument callers keep working; passing none renders
   * exactly what this builder rendered before.
   */
  figures: readonly BookFigureRef[] = [],
  includeAnswers = true,
): string {
  const dir = isAr ? 'rtl' : 'ltr';
  const ACCENT = DOC_ACCENT.quiz;
  // Text only in this builder — no attribute or URL goes through `e`, so it
  // is the isolating `esc` under a shorter name.
  const e = esc;
  const L = (ar: string, en: string) => isAr ? ar : en;
  const typeLabel = (t: string) =>
    t === 'multiple_choice' ? L('اختيار متعدد', 'MCQ')
      : t === 'true_false' ? L('صح/خطأ', 'T/F')
        : t === 'fill_blank' ? L('أكمل الفراغ', 'Fill in')
          : L('إجابة قصيرة', 'Short');

  const GROUP_SIZE = 3;
  const questionGroups: typeof quiz.questions[] = [];
  for (let i = 0; i < quiz.questions.length; i += GROUP_SIZE) {
    questionGroups.push(quiz.questions.slice(i, i + GROUP_SIZE));
  }

  // title + groups + the answer key (teacher's copy only) + the optional
  // book-figures slide
  // A group of three stays one slide unless its drawings would not fit (the worksheet handout's planner).
  const groupPages = questionGroups.map(group => planQuestionSlides(group));
  const TOTAL = 1 + groupPages.reduce((n, pages) => n + pages.length, 0) + (includeAnswers ? 1 : 0) + (figures.length ? 1 : 0);
  let slideNum = 1;

  const footer = (num: number) => `
    <div class="slide-footer">
      <span>${L('أُنشئ بواسطة إقرأ', 'Generated by Iqrra')}</span>
      <span>${num} / ${TOTAL}</span>
    </div>`;

  const header = (sub: string) =>
    `<div class="slide-header"><div class="header-accent"></div><div class="header-content">
      <div class="slide-eyebrow">${e(sub)}</div>
      <div class="slide-topic">${e(title)}</div>
    </div></div>`;

  // Slide 1: Title
  const slide1 = `<div class="slide title-slide">
    <div class="title-content">
      <div class="title-badge">${L('اختبار', 'Quiz')}</div>
      <h1 class="title-main">${e(title)}</h1>
      <div class="title-meta">${e(meta.subject)} &nbsp;•&nbsp; ${e(meta.grade)}</div>
      <div class="title-meta">${L(arCountPhrase(quiz.duration, 'دقيقة', 'دقيقتان', 'دقائق'), `${quiz.duration} min`)} &nbsp;•&nbsp; ${L(arCountPhrase(quiz.totalPoints, 'نقطة', 'نقطتان', 'نقاط'), `${quiz.totalPoints} pts`)}</div>
      <div class="title-brand">${L('إقرأ — مساعد التدريس الذكي', 'Iqra — AI Teaching Assistant')}</div>
    </div>
    ${footer(slideNum++)}</div>`;

  // Question group slides
  let quizQ = 0;
  const qSlides = groupPages.flatMap(pages => pages.map(group => {
    const startIdx = quizQ;
    quizQ += group.length;
    const questionsHtml = group.map((q, qi) => {
      const idx = startIdx + qi + 1;
      const opts = q.options
        ? `<div class="q-opts">${q.options.map((o, oi) => `<div class="q-opt">${slideOptionHTML(o, oi, isAr)}</div>`).join('')}</div>`
        : '';
      return `<div class="q-card">
        <div class="q-top">
          <span class="q-num">${idx}</span>
          <span class="type-badge">${typeLabel(q.type)}</span>
          <span class="q-pts">${L(arCountPhrase(q.points, 'نقطة', 'نقطتان', 'نقاط'), `${q.points} pts`)}</span>
        </div>
        <div class="q-text">${escLines(q.text)}</div>
        ${questionVisualHTML(q.visual, isAr)}
        ${opts}
      </div>`;
    }).join('');

    return `<div class="slide">
      ${header(L(`الأسئلة ${startIdx + 1}–${startIdx + group.length}`, `Questions ${startIdx + 1}–${startIdx + group.length}`))}
      <div class="slide-body">${questionsHtml}</div>
      ${footer(slideNum++)}</div>`;
  }));

  // Answer key slide
  const akSlide = includeAnswers ? `<div class="slide">
    ${header(L('مفتاح الإجابات', 'Answer Key'))}
    <div class="slide-body">
      <div class="ak-grid">
        ${quiz.questions.map((q, i) => `<div class="ak-row"><span class="ak-num">${i + 1}.</span><span class="ak-ans">${e(q.correctAnswer)}</span></div>`).join('')}
      </div>
    </div>
    ${footer(slideNum++)}</div>` : '';

  return `<!DOCTYPE html>
<html dir="${dir}" lang="${isAr ? 'ar' : 'en'}">
<head>
<meta charset="utf-8"/>
<style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${isAr ? "'Arial','Tahoma',sans-serif" : "'Helvetica Neue','Arial',sans-serif"}; background:#f0f0f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.slide { width:297mm; height:210mm; background:#fff; position:relative; overflow:hidden; page-break-after:always; display:flex; flex-direction:column; }
.title-slide { background:linear-gradient(135deg,${ACCENT} 0%,#7E1C38 100%); }
.title-content { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:40px; text-align:center; }
.title-badge { background:rgba(255,255,255,0.2); color:#fff; font-size:11px; letter-spacing:2px; text-transform:uppercase; padding:4px 16px; border-radius:20px; margin-bottom:20px; }
.title-main { font-size:34px; font-weight:700; color:#fff; line-height:1.3; margin-bottom:14px; max-width:520px; }
.title-meta { font-size:14px; color:rgba(255,255,255,0.8); margin-bottom:6px; }
.title-brand { font-size:11px; color:rgba(255,255,255,0.5); margin-top:8px; }
.slide-header { display:flex; align-items:stretch; height:60px; flex-shrink:0; }
.header-accent { width:8px; background:${ACCENT}; flex-shrink:0; }
.header-content { flex:1; background:#FCF1F4; padding:10px 24px; display:flex; flex-direction:column; justify-content:center; border-bottom:1px solid #e5e7eb; }
.slide-eyebrow { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:${ACCENT}; font-weight:600; margin-bottom:3px; }
.slide-topic { font-size:13px; font-weight:700; color:#111827; }
.slide-body { flex:1; padding:16px 26px; overflow:hidden; display:flex; flex-direction:column; gap:8px; }
.q-card { border:1px solid #e5e7eb; border-radius:8px; padding:10px 14px; flex-shrink:0; }
.q-top { display:flex; align-items:center; gap:8px; margin-bottom:6px; }
.q-num { background:${ACCENT}; color:#fff; width:22px; height:22px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; flex-shrink:0; }
.type-badge { font-size:10px; background:#F9DDE5; color:#7E1C38; padding:2px 8px; border-radius:10px; }
.q-pts { font-size:10px; color:#9ca3af; margin-${isAr ? 'right' : 'left'}:auto; }
.q-text { font-size:12px; color:#111827; line-height:1.5; }
.q-opts { display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-top:6px; padding-${isAr ? 'right' : 'left'}:12px; font-size:10.5px; color:#6b7280; }
.q-opt { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.q-visual { margin:4px 0; text-align:center; }
.q-visual svg { max-height:34mm; max-width:60%; width:auto; height:auto; }
.ak-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; }
.ak-row { display:flex; gap:6px; align-items:baseline; background:#FCF1F4; border:1px solid ${ACCENT}33; border-radius:6px; padding:6px 10px; font-size:11.5px; }
.ak-num { font-weight:700; color:${ACCENT}; flex-shrink:0; }
.ak-ans { color:#374151; }
.slide-footer { height:26px; border-top:1px solid #f3f4f6; display:flex; align-items:center; justify-content:space-between; padding:0 26px; flex-shrink:0; }
.slide-footer span { font-size:9px; color:#9ca3af; }
</style>
</head>
<body>
${slide1}
${qSlides.join('\n')}
${akSlide}
${figuresSlideHTML(figures, isAr, header, footer(TOTAL))}
</body>
</html>`;
}

// ─── Lesson Flow HTML (all-in-one PDF) ───────────────────────────────────────

export function buildLessonFlowHTML(
  flow: LessonFlowOutput,
  isAr: boolean,
  /**
   * The lesson's book figures. Optional so the existing two-argument callers
   * keep working; passing none prints no appendix, exactly as before.
   *
   * The flow PDF is the one document that bundles a worksheet and an exit
   * ticket into a single hand-out, so it was the odd one out among the five:
   * printing the same worksheet on its own carried «من الكتاب المدرسي» and
   * printing it inside the flow did not.
   */
  figures: readonly BookFigureRef[] = [],
  /**
   * `revision`: the flow was built for a unit, a semester or the whole book, so
   * the cover and the last section say «مراجعة» / "Revision" where a lesson's
   * flow says «الدرس» / "Lesson". Omitted, the document is exactly what it was.
   */
  opts: { revision?: boolean } = {},
): string {
  const dir = isAr ? 'rtl' : 'ltr';
  const font = isAr ? `'Amiri', 'Noto Naskh Arabic', serif` : `'Inter', 'Helvetica Neue', sans-serif`;
  const TEAL = '#00A99D';
  const NAVY = '#081B3A';

  const meta = `${flow.grade} · ${flow.subject} · ${isAr ? arCountPhrase(flow.duration, 'دقيقة', 'دقيقتان', 'دقائق') : `${flow.duration} min`}`;

  /* ── Helpers ── */
  const secHeader = (label: string, icon: string, color: string) =>
    `<div class="sec-header" style="background:${color}15;border-left:4px solid ${color};${isAr ? 'border-left:none;border-right:4px solid ' + color : ''}">
       <span class="sec-icon">${icon}</span>
       <span class="sec-label" style="color:${color}">${label}</span>
     </div>`;

  const bulletList = (items: string[]) =>
    `<ul class="bullets">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;

  const stepCard = (step: { title: string; description: string }, idx: number) =>
    `<div class="step-card">
       <div class="step-num" style="background:${TEAL}">${idx + 1}</div>
       <div class="step-body">
         <div class="step-title">${esc(step.title)}</div>
         <div class="step-desc">${esc(step.description)}</div>
       </div>
     </div>`;

  const questionBlock = (q: { text: string; options?: string[]; correctAnswer?: string; points: number; visual?: unknown }, idx: number) =>
    `<div class="q-block">
       <div class="q-top"><span class="q-num">${idx + 1}</span><span class="q-pts">${isAr ? arCountPhrase(q.points, 'نقطة', 'نقطتان', 'نقاط') : `${q.points} pts`}</span></div>
       <div class="q-text">${esc(q.text)}</div>
       ${questionVisualHTML(q.visual, isAr)}
       ${q.options ? `<div class="q-opts">${q.options.map(o => `<span class="q-opt">○ ${esc(o)}</span>`).join('')}</div>` : ''}
     </div>`;

  /* ── Activity section body ── */
  const activityBody = (act: ActivityOutput) =>
    `${act.steps.map((s, i) => stepCard(s, i)).join('')}`;

  /* ── Worksheet: the worked example, then the questions ── */
  const flowExample = flow.worksheet.workedExample;
  const wsExample = flowExample
    ? `<div class="q-block">
         <div class="q-text"><strong>${isAr ? 'مثال محلول' : 'Worked example'}</strong></div>
         <div class="q-text">${esc(flowExample.problem)}</div>
         <ol class="bullets">${flowExample.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
         ${flowExample.selfExplain ? `<div class="q-text">${esc(flowExample.selfExplain)}</div>` : ''}
       </div>`
    : '';
  const wsBody = wsExample + flow.worksheet.sections.flatMap(s =>
    s.questions.map((q, i) => questionBlock(q, i))
  ).join('');

  /* ── Exit ticket questions ── */
  const etBody = flow.exitTicket.questions.map((q, i) => questionBlock(q, i)).join('');

  return `<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${dir}">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Amiri:wght@400;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: ${font}; font-size: 13px; color: #1f2937; background: #fff; direction: ${dir}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { padding: 28px 32px; max-width: 800px; margin: 0 auto; }
  /* Cover */
  .cover { text-align: center; padding: 40px 0 32px; border-bottom: 2px solid ${NAVY}; margin-bottom: 28px; }
  .cover-icon { font-size: 40px; }
  .cover-title { font-size: 22px; font-weight: 700; color: ${NAVY}; margin-top: 10px; }
  .cover-topic { font-size: 16px; color: ${TEAL}; font-weight: 600; margin-top: 6px; }
  .cover-meta { font-size: 12px; color: #6b7280; margin-top: 8px; }
  /* Section headers */
  .sec-header { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 6px; margin: 22px 0 12px; }
  .sec-icon { font-size: 16px; }
  .sec-label { font-size: 14px; font-weight: 700; }
  /* Objectives */
  .bullets { padding-${isAr ? 'right' : 'left'}: 18px; display: flex; flex-direction: column; gap: 5px; }
  .bullets li { font-size: 12.5px; color: #374151; line-height: 1.5; }
  /* Step cards */
  .step-card { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; background: #f9fafb; border-radius: 8px; margin-bottom: 8px; }
  .step-num { min-width: 24px; height: 24px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .step-body { flex: 1; }
  .step-title { font-size: 12.5px; font-weight: 600; color: #111827; margin-bottom: 3px; }
  .step-desc { font-size: 11.5px; color: #6b7280; line-height: 1.5; white-space: pre-line; }
  /* Guided practice */
  .guided-text { font-size: 12.5px; color: #374151; line-height: 1.7; background: #f0fdf9; border-radius: 8px; padding: 14px; border: 1px solid ${TEAL}30; }
  /* Questions */
  .q-block { padding: 10px 12px; background: #f9fafb; border-radius: 8px; margin-bottom: 8px; }
  .q-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .q-num { background: ${NAVY}; color: #fff; width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex-shrink: 0; }
  .q-pts { font-size: 10px; color: #9ca3af; margin-${isAr ? 'right' : 'left'}: auto; }
  .q-text { font-size: 12px; color: #111827; line-height: 1.5; }
  .q-opts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 6px; padding-${isAr ? 'right' : 'left'}: 12px; font-size: 10.5px; color: #6b7280; }
  .q-opt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Page break between sections */
  .page-break { page-break-before: always; padding-top: 24px; }
  /* Footer */
  .footer { text-align: center; padding: 20px 0 8px; border-top: 1px solid #e5e7eb; margin-top: 24px; font-size: 10px; color: #9ca3af; }
</style>
</head>
<body>
<div class="page">

  <!-- Cover -->
  <div class="cover">
    <div class="cover-icon">🎯</div>
    <div class="cover-title">${opts.revision ? (isAr ? 'مسار المراجعة الكامل' : 'Complete Revision Flow') : isAr ? 'مسار الدرس الكامل' : 'Complete Lesson Flow'}</div>
    <div class="cover-topic">${esc(flow.topic)}</div>
    <div class="cover-meta">${esc(meta)}</div>
  </div>

  <!-- 1. Objectives -->
  ${secHeader(isAr ? 'الأهداف التعليمية' : 'Learning Objectives', '🎯', NAVY)}
  ${bulletList(flow.objectives)}

  <!-- 2. Warm-up -->
  ${secHeader(isAr ? 'النشاط التمهيدي' : 'Warm-up Activity', '🔥', '#E67E22')}
  <div style="font-weight:600;font-size:12.5px;color:#1f2937;margin-bottom:6px">${esc(flow.warmup.title)}</div>
  ${activityBody(flow.warmup)}

  <!-- 3. Interactive Activity -->
  <div class="page-break">
  ${secHeader(isAr ? 'النشاط التفاعلي' : 'Interactive Activity', '⚡', '#4F46E5')}
  <div style="font-weight:600;font-size:12.5px;color:#1f2937;margin-bottom:6px">${esc(flow.activity.title)}</div>
  ${activityBody(flow.activity)}
  </div>

  <!-- 4. Guided Practice -->
  ${secHeader(isAr ? 'التدريب الموجّه' : 'Guided Practice', '✏️', TEAL)}
  <div class="guided-text">${esc(flow.guidedPractice)}</div>

  <!-- 5. Worksheet -->
  <div class="page-break">
  ${secHeader(isAr ? 'ورقة العمل' : 'Student Worksheet', '📄', '#8B5CF6')}
  ${wsBody}
  </div>

  <!-- 6. Exit Ticket -->
  ${secHeader(isAr ? (opts.revision ? 'غلق الحصة' : 'غلق الدرس') : 'Exit Ticket', '🎫', '#F59E0B')}
  ${etBody}

  ${figuresSectionHTML(figures, isAr)}

  <div class="footer">${isAr ? 'إقرأ — رفيقك في تحضير الحصص' : 'Iqrra — your lesson-prep companion'} · ${esc(flow.topic)} · ${new Date().toLocaleDateString(dateLocale(isAr ? 'ar' : 'en'))}</div>
</div>
</body>
</html>`;
}

/**
 * One student's whole-student report on A4: marks, understanding per lesson and
 * the five teacher-rated skills, as three separate sections in that order, then
 * the teacher's note. Pure string building (see the header note); the share
 * sheet is `exportAsPDF`.
 *
 * Rules a parent reading a printout depends on:
 * - the three lenses stay apart: nothing here adds them up, averages them or
 *   turns a skill rating into a number;
 * - an unrated skill prints «لم يُقيَّم بعد» and its row is never dropped, so
 *   "not rated" cannot be read as "left out";
 * - a competency or lesson without enough evidence says so instead of showing
 *   0%, and a teacher override still prints what the evidence computed;
 * - numbers go Arabic only here, with words between them (`marksLine`), never a
 *   slash the bidi algorithm can flip;
 * - every name, title and the teacher's note go through `esc`.
 */
export function buildStudentReportHTML(
  report: StudentReport,
  meta: { className: string },
  isAr: boolean,
  dateLabel: (iso: string) => string,
  style: PrintStyle = 'colour',
): string {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const lang = isAr ? 'ar' : 'en';
  const levelWord = (k: LevelName | null) => (k ? LEVEL_LABEL[k][lang] : '—');
  const { marks, understanding, skills } = report;
  // A full-width table for the long lists; `.marks-table` alone is 65% wide.
  const wide = 'style="width:100%"';
  // A long lesson list may run onto a second page; a single row never splits.
  const rowStyle = 'style="break-inside:avoid;page-break-inside:avoid"';

  const competencyRows = marks.competencies
    .map(c => {
      const name = COMPETENCY_LABELS[c.key as keyof typeof COMPETENCY_LABELS]?.[lang] ?? c.key;
      const value = c.percent === null ? L('غير كافٍ', 'Not enough evidence') : percentText(c.percent, isAr);
      return `<tr><td>${esc(name)}</td><td class="marks-score">${esc(value)}</td></tr>`;
    })
    .join('');

  const heldBack =
    marks.heldBackProvisional > 0
      ? `<div class="doc-meta">${esc(L(
          `أوراق مؤقتة لم تُحتسب بعد: ${toArabicDigits(String(marks.heldBackProvisional))}`,
          `Provisional papers not counted yet: ${marks.heldBackProvisional}`,
        ))}</div>`
      : '';

  const examList =
    marks.exams.length > 0
      ? `<div class="doc-meta">${marks.exams
          .map(e => `<bdi>${esc(e.title)}</bdi> (${esc(marksLine(e, isAr))})`)
          .join(' • ')}</div>`
      : '';

  const marksBlock =
    marks.percent === null
      ? `<p>${L('لا أوراق مصحّحة في هذا الفصل بعد.', 'No marked papers this semester yet.')}</p>${heldBack}`
      : `<div class="callout"><strong>${esc(marksLine({ earned: marks.earned, total: marks.total, percent: marks.percent }, isAr))} · ${esc(levelWord(marks.levelKey))}</strong></div>
    <div class="marks-wrap"><table class="marks-table"><thead><tr><th>${L('الكفاية', 'Competency')}</th><th>${L('النسبة', 'Score')}</th></tr></thead><tbody>${competencyRows}</tbody></table></div>
    ${examList}${heldBack}`;

  const lessonRows = understanding.lessons
    .map(l => {
      const state =
        l.state === 'override'
          ? `${L('تجاوز المعلّم', 'Teacher override')}<div class="doc-meta" style="margin-bottom:0">${esc(L('ما تقوله الأدلة: ', 'Evidence says: ') + (l.computedLevelKey ? levelWord(l.computedLevelKey) : L('أدلة غير كافية', 'Not enough evidence')))}</div>`
          : esc(l.state === 'insufficient' ? L('أدلة غير كافية', 'Not enough evidence') : levelWord(l.levelKey));
      const evidence = [lessonEvidenceLine(l, isAr, dateLabel), supportingLine(l.supporting, isAr)].filter(Boolean).join(' · ');
      // The API sends only the Arabic title, so an English (LTR) report holds an
      // Arabic run here: isolate it so it cannot reorder what sits beside it.
      return `<tr ${rowStyle}><td><bdi>${esc(l.titleAr)}</bdi><div class="doc-meta" style="margin-bottom:0">${esc(evidence)}</div></td><td class="marks-score">${state}</td></tr>`;
    })
    .join('');
  const lessonsBlock =
    understanding.lessons.length === 0
      ? `<p>${L('تظهر الدروس هنا حين تُصحَّح أوراق الطالب.', "Lessons appear here once the student's papers are marked.")}</p>`
      : `<div style="margin-bottom:16px"><table class="marks-table" ${wide}><thead><tr><th>${L('الدرس', 'Lesson')}</th><th>${L('المستوى', 'Level')}</th></tr></thead><tbody>${lessonRows}</tbody></table></div>`;

  const skillRows = SKILL_KEYS.map(k => {
    const hint = k === 'responsibility' ? responsibilityHintText(skills.responsibility, isAr) : '';
    return `<tr ${rowStyle}><td>${esc(skillLabel(k, isAr))}${hint ? `<div class="doc-meta" style="margin-bottom:0">${esc(hint)}</div>` : ''}</td><td class="marks-score">${esc(cellLabel(skills.ratings[k] ?? null, isAr))}</td></tr>`;
  }).join('');

  const noteBlock = report.note
    ? `<div class="callout" style="break-inside:avoid"><strong>${L('ملاحظة المعلّم', "Teacher's note")}</strong><div dir="auto" style="text-align:start">${escLines(report.note)}</div></div>`
    : '';

  const semester = report.semester === 1 ? L('الفصل الأول', 'Semester 1') : L('الفصل الثاني', 'Semester 2');
  const content = `
    <div class="doc-title">${esc(report.student.displayName)}</div>
    <div class="doc-meta">${L('التقرير الشامل', 'Student report')} • <bdi>${esc(meta.className)}</bdi> • ${semester}</div>
    <div class="section-title">${L('التحصيل', 'Marks')}</div>
    ${marksBlock}
    <div class="section-title">${L('الإتقان', 'Understanding')}</div>
    ${lessonsBlock}
    <div class="section-title" style="break-after:avoid">${L('المهارات', 'Skills')}</div>
    <div class="marks-wrap"><table class="marks-table" ${wide}><thead><tr><th>${L('المهارة', 'Skill')}</th><th>${L('تقدير المعلّم', "Teacher's rating")}</th></tr></thead><tbody>${skillRows}</tbody></table></div>
    ${noteBlock}
  `;
  return htmlBase(content, isAr, `${L('التقرير الشامل', 'Student report')}: ${report.student.displayName}`, 'lesson', style);
}
