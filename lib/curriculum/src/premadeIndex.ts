/**
 * What a list of pre-made sheets needs to know about each one — without the
 * sheets.
 *
 * `premade.ts` holds whole worksheets (3.25 MiB of JSON on 2026-12-05) and
 * grows a sheet at a time. Imported statically by the app it sat in the web
 * entry bundle and pushed that one file past Cloudflare Pages' 25 MiB limit, so
 * every web deploy failed and the site stayed on an older commit. A list —
 * the library, the lesson picks, the class picker, the admin shelf — only
 * draws a row: title, lesson, grade, subject, and «N أسئلة». This module
 * carries exactly that (about 120 KB), and the app loads a sheet's content
 * only when it is opened or printed (`artifacts/mobile/services/premadeContent.ts`,
 * through `import()`, which Metro splits into a chunk of its own).
 *
 * `data/premade_index.json` is written by `scripts/build-premade-sheets.ts`
 * next to the manifest, from `summarizePremade`, and
 * `src/__tests__/premadeIndex.test.ts` fails if the two disagree.
 *
 *   import { premadeIndex } from '@workspace/curriculum/premade-index';
 */
import raw from './data/premade_index.json' with { type: 'json' };
import type { PremadeLevel, PremadeWorksheet } from './premade.ts';

export interface PremadeSheetSummary {
  /** `pw-<lessonId>-<level>`, the same id as the sheet in the manifest. */
  id: string;
  /** KB lesson id (`kbl-…`), never a title. */
  lessonId: string;
  gradeId: string;
  subjectId: string;
  level: PremadeLevel;
  titleAr: string;
  titleEn: string;
  /** Questions across every section, as the library row's note counts them. */
  questionCount: number;
}

interface PremadeIndexFile {
  note: string;
  sheets: PremadeSheetSummary[];
}

/** The one projection the index is built from and checked against. */
export function summarizePremade(sheet: PremadeWorksheet): PremadeSheetSummary {
  return {
    id: sheet.id,
    lessonId: sheet.lessonId,
    gradeId: sheet.gradeId,
    subjectId: sheet.subjectId,
    level: sheet.level,
    titleAr: sheet.titleAr,
    titleEn: sheet.titleEn,
    questionCount: sheet.content.sections.reduce((n, section) => n + section.questions.length, 0),
  };
}

const INDEX = raw as PremadeIndexFile;

/** Every sheet's summary, in the manifest's order (sorted by id). */
export function premadeIndex(): PremadeSheetSummary[] {
  return INDEX.sheets;
}
