/**
 * What a ready-made sheet's printed document is headed with, and which way it
 * reads.
 *
 * A generated material is written in the language it was asked for, which
 * follows the UI (`contentLanguage.ts`), so its document can follow the UI as
 * well. A ready-made sheet cannot: it was generated once, offline, in Arabic
 * (`scripts/build-premade-sheets.ts` asks for `language: 'arabic'`), and
 * printing it in an English UI laid Arabic sentences out left to right. The
 * browser then placed every bracket and full stop as an LTR paragraph demands
 * — «(سهل)» came out «)سهل(» — and the PDF copied that page. So the sheet's
 * own language decides, title and labels included: an Arabic paper under an
 * English heading is not what a student is handed.
 *
 * `premadeDoc.test.ts` fails if a sheet that is not Arabic is ever frozen.
 */
import type { PremadeWorksheet } from '@workspace/curriculum/premade';
import { GRADES, SUBJECTS } from '@workspace/curriculum';

/** The language every frozen sheet is written in. */
export const PREMADE_LANG = 'ar' as const;

export function premadeDocument(
  sheet: Pick<PremadeWorksheet, 'gradeId' | 'subjectId' | 'titleAr'>,
): { isAr: true; title: string; subject: string; grade: string } {
  const grade = GRADES.find(g => g.id === sheet.gradeId);
  const subject = SUBJECTS.find(s => s.id === sheet.subjectId);
  return {
    isAr: true,
    title: sheet.titleAr,
    subject: subject?.nameAr ?? '',
    grade: grade?.nameAr ?? '',
  };
}
