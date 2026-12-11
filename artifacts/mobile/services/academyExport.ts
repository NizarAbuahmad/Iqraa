/**
 * «أكاديمية إقرأ» as data for www.iqrra.com/academy: the app's own strings, so the
 * site cannot drift from the app. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §2.
 * Pure; written to a file by scripts/exportAcademy.ts.
 */
import { ACADEMY_LESSONS, ACADEMY_TRACKS, type AcademyTrackId } from './academy.ts';
import { getT, type Lang } from './i18n.ts';
import { academyTryPath } from './pendingDestination.ts';

export type AcademyExportLesson = {
  id: string;
  track: AcademyTrackId;
  minutes: number;
  title: string;
  summary: string;
  steps: string[];
  tips: string[];
  tryPath: string;
};

export type AcademyExport = {
  tracks: { id: AcademyTrackId; title: string }[];
  lessons: AcademyExportLesson[];
};

export function academyExport(lang: Lang = 'ar'): AcademyExport {
  const t = getT(lang);
  return {
    tracks: ACADEMY_TRACKS.map(tr => ({ id: tr.id, title: t(tr.titleKey) })),
    lessons: ACADEMY_LESSONS.map(l => ({
      id: l.id,
      track: l.track,
      minutes: l.minutes,
      title: t(l.titleKey),
      summary: t(l.summaryKey),
      steps: l.stepKeys.map(k => t(k)),
      tips: l.tipKeys.map(k => t(k)),
      tryPath: academyTryPath(l),
    })),
  };
}
