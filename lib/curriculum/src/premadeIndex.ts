/**
 * What the app needs to LIST the pre-made sheets, without their questions.
 *
 * `premade.ts` carries every sheet's full content (`data/premade_worksheets.json`,
 * about 3.4 MB of the web bundle). The web build is one JavaScript file that
 * Cloudflare Pages refuses past 25 MiB, and with the full manifest imported by
 * every library screen it crossed that line on 2026-12-04 and the web stopped
 * deploying. So the screens that list sheets read this index instead, and the
 * two places that need a sheet's questions — the viewer and the print path —
 * load it with `loadPremadeSheet`, whose dynamic `import()` Metro puts in a
 * chunk of its own on web.
 *
 * `data/premade_index.json` is written by `scripts/build-premade-sheets.ts`
 * next to the manifest, from `summarizePremade`. A test
 * (`src/__tests__/premadeIndex.test.ts`) fails when the two disagree, so a
 * hand-edited manifest cannot leave the library listing a stale index.
 *
 * App code must not import `@workspace/curriculum/premade` for a value (a
 * type-only import is erased and costs nothing): one static import puts the
 * whole manifest back in the entry file. `premadeBundle.test.ts` in the mobile
 * app checks that.
 */
import raw from './data/premade_index.json' with { type: 'json' };
import type { PremadeLevel, PremadeWorksheet } from './premade.ts';

export interface PremadeSheetSummary {
  /** `pw-<lessonId>-<level>`, as in the manifest. */
  id: string;
  /** KB lesson id (`kbl-…`), never a title. */
  lessonId: string;
  gradeId: string;
  subjectId: string;
  level: PremadeLevel;
  titleAr: string;
  titleEn: string;
  /** ISO timestamp of the offline run that produced the sheet. */
  generatedAt: string;
  /** Questions across all sections, for «N questions with a key». */
  questionCount: number;
}

/** The index entry for one full sheet. The build script and the test use this. */
export function summarizePremade(sheet: PremadeWorksheet): PremadeSheetSummary {
  return {
    id: sheet.id,
    lessonId: sheet.lessonId,
    gradeId: sheet.gradeId,
    subjectId: sheet.subjectId,
    level: sheet.level,
    titleAr: sheet.titleAr,
    titleEn: sheet.titleEn,
    generatedAt: sheet.generatedAt,
    questionCount: sheet.content.sections.reduce((n, s) => n + s.questions.length, 0),
  };
}

const INDEX = (raw as { sheets: PremadeSheetSummary[] }).sheets;

/** Every sheet's summary, in the manifest's order (sorted by id). */
export function premadeIndex(): PremadeSheetSummary[] {
  return INDEX;
}

/**
 * One sheet with its questions. The first call fetches the full manifest's
 * chunk on web; later calls reuse it.
 */
export async function loadPremadeSheet(id: string): Promise<PremadeWorksheet | undefined> {
  const { allPremade } = await import('./premade.ts');
  return allPremade().find(sheet => sheet.id === id);
}
