import { useCallback, useState } from 'react';
import type { BookFigureRef } from '@/services/exportHtml';
import { exportFilename } from '@/services/exportFilename';
import { bookFigureRefsForLesson } from '@/services/bookFigureUri';
import { resolveGeneratorGrounding } from '@/services/kbContext';
import { copyToClipboard, exportAsPDF, exportAsWord, exportBuiltWord, shareAsText } from '@/services/share';
import { shareToastKey } from '@/services/shareText';
import { shareMaterialLink } from '@/services/materialShareAction';
import type { Lang, TranslationKey } from '@/services/i18n';

export type GeneratorExportMeta = { subject: string; grade: string; duration?: number };

/**
 * Share/copy/PDF/Word/Slides export for one generated result.
 *
 * Lesson Plan, Worksheet, Quiz and Activity had each grown byte-for-byte
 * identical `getExportFigures` and structurally identical `handlePDF`/
 * `handleWord`/`handleSlides` — the same shape of risk `GeneratorResultActions`
 * fixed for the Save/Favourite/Export row: a fix (or a bug) in one copy has no
 * reason to reach the other three, and nothing before this caught that it
 * hadn't. The only real per-type difference is which `buildXHTML`/
 * `formatXText`/`buildXSlidesHTML` function to call — callers pass those in.
 *
 * Figures are re-resolved from `topic` at export time rather than carried in
 * state, matching the pattern already used elsewhere on these screens; the
 * appendix/panel is simply empty for an ungrounded topic.
 */
export function useGeneratorExport<TResult, TMeta extends GeneratorExportMeta>(config: {
  result: TResult | null;
  topic: string;
  /** The lesson the material was generated under; beats re-grounding `topic`. */
  lessonId?: string;
  /**
   * The material spans several lessons (a unit, semester or book paper), so it
   * has no figures of its own. Without this, an absent `lessonId` falls back to
   * re-grounding `topic` — and a wide paper's topic is a label, which can ground
   * to some other grade's lesson and attach ITS figures to the export.
   */
  noFigures?: boolean;
  lang: Lang;
  getTitle: () => string;
  getMeta: () => TMeta;
  formatText: (result: TResult, title: string, meta: TMeta, isAr: boolean) => string;
  buildHTML: (result: TResult, title: string, meta: TMeta, isAr: boolean, figures: readonly BookFigureRef[]) => string;
  /** Left out by a tool with no projector version: `handleSlides` then does nothing, and its menu shows no slides row. */
  buildSlidesHTML?: (result: TResult, title: string, meta: TMeta, isAr: boolean, figures: readonly BookFigureRef[]) => string;
  /** A laid-out Word document. Without it, Word gets `formatText`'s output. */
  buildWord?: (result: TResult, title: string, meta: TMeta, isAr: boolean, docx: typeof import('docx')) => import('docx').Document;
  onError: (key: TranslationKey) => void;
  onCopied: (key: TranslationKey) => void;
  /**
   * Saves what is on screen to the teacher's files and returns its id (or
   * nothing when there is no result). «مشاركة رابط» saves first, so the link
   * opens exactly the paper on screen, edits included. A tool with no Save
   * leaves it out and offers `handleShareText` instead of the link.
   */
  ensureSaved?: () => Promise<string | undefined>;
}) {
  const { result, topic, lessonId, noFigures, lang, getTitle, getMeta, formatText, buildHTML, buildSlidesHTML, buildWord, onError, onCopied, ensureSaved } = config;
  const [loadingPDF, setLoadingPDF] = useState(false);
  const [loadingWord, setLoadingWord] = useState(false);
  const [loadingSlides, setLoadingSlides] = useState(false);
  const isAr = lang === 'ar';

  const getExportFigures = useCallback((): BookFigureRef[] => {
    if (noFigures) return [];
    return bookFigureRefsForLesson(lessonId ?? resolveGeneratorGrounding(topic.trim(), lang).lesson?.id, isAr);
  }, [noFigures, lessonId, topic, lang, isAr]);

  const filenameOf = exportFilename;

  const handleShareText = useCallback(async () => {
    if (!result) return;
    const title = getTitle();
    const key = shareToastKey(await shareAsText(formatText(result, title, getMeta(), isAr), title));
    if (key) onCopied(key);
  }, [result, getTitle, getMeta, formatText, isAr, onCopied]);

  /** «مشاركة رابط»: save, then share a link a colleague opens as is (spec 2026-11-20-material-share-link). */
  const handleShareLink = useCallback(async () => {
    if (!result || !ensureSaved) return;
    let id: string | undefined;
    try {
      id = await ensureSaved();
    } catch {
      onError('shareLinkFailed');
      return;
    }
    const key = await shareMaterialLink(id ?? null, getTitle(), isAr);
    if (key) onCopied(key);
  }, [result, ensureSaved, getTitle, isAr, onCopied, onError]);

  const handleCopy = useCallback(async () => {
    if (!result) return;
    await copyToClipboard(formatText(result, getTitle(), getMeta(), isAr));
    onCopied('copiedToClipboard');
  }, [result, getTitle, getMeta, formatText, isAr, onCopied]);

  const handlePDF = useCallback(async () => {
    if (!result) return;
    setLoadingPDF(true);
    try {
      const title = getTitle();
      const html = buildHTML(result, title, getMeta(), isAr, getExportFigures());
      await exportAsPDF(html, filenameOf(title));
    } catch {
      onError('generationFailed');
    } finally {
      setLoadingPDF(false);
    }
  }, [result, getTitle, getMeta, buildHTML, isAr, getExportFigures, onError]);

  const handleWord = useCallback(async () => {
    if (!result) return;
    setLoadingWord(true);
    try {
      const title = getTitle();
      if (buildWord) {
        const meta = getMeta();
        await exportBuiltWord(docx => buildWord(result, title, meta, isAr, docx), filenameOf(title));
      } else {
        await exportAsWord(formatText(result, title, getMeta(), isAr), filenameOf(title), isAr);
      }
    } catch {
      onError('generationFailed');
    } finally {
      setLoadingWord(false);
    }
  }, [result, getTitle, getMeta, formatText, buildWord, isAr, onError]);

  const handleSlides = useCallback(async () => {
    if (!result || !buildSlidesHTML) return;
    setLoadingSlides(true);
    try {
      const title = getTitle();
      const html = buildSlidesHTML(result, title, getMeta(), isAr, getExportFigures());
      await exportAsPDF(html, filenameOf(title, '-slides'));
    } catch {
      onError('generationFailed');
    } finally {
      setLoadingSlides(false);
    }
  }, [result, getTitle, getMeta, buildSlidesHTML, isAr, getExportFigures, onError]);

  return {
    getExportFigures,
    handleShareText,
    handleShareLink,
    handleCopy,
    handlePDF,
    handleWord,
    handleSlides,
    loadingPDF,
    loadingWord,
    loadingSlides,
  };
}
