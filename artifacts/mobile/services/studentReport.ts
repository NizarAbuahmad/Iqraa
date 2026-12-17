/**
 * The whole-student report's four calls. Teacher-only. The shapes are
 * `@workspace/student-report`'s, the same file the API builds them from.
 * Errors are `RosterError`, like the rest of the roster calls, so the student
 * page can tell a 404 and the roster-consent 403 apart.
 */
import type { Semester, SkillGrid, SkillKey, SkillLevel, StudentReport } from '@workspace/student-report';
import { apiFetch } from './apiClient.ts';
import { RosterError } from './roster.ts';

async function readJson<T>(res: Response, action: string): Promise<T> {
  if (!res.ok) {
    let detail = '';
    let code = '';
    try {
      const body = (await res.json()) as { error?: string; code?: string };
      detail = body.error ?? '';
      code = body.code ?? '';
    } catch {
      /* the status is all we have */
    }
    throw new RosterError(detail || `${action} failed (${res.status})`, res.status, code);
  }
  return (await res.json()) as T;
}

const send = (method: 'PUT', body: unknown) => ({ method, body: JSON.stringify(body) });

export async function getStudentReport(classId: string, studentId: string, semester: Semester): Promise<StudentReport> {
  const res = await apiFetch(`/classes/${classId}/students/${studentId}/report?semester=${semester}`);
  return readJson<StudentReport>(res, 'Loading the student report');
}

export async function getSkillGrid(classId: string, semester: Semester): Promise<SkillGrid> {
  const res = await apiFetch(`/classes/${classId}/skill-ratings?semester=${semester}`);
  return readJson<SkillGrid>(res, 'Loading the skill grid');
}

/** `level: null` returns the cell to unrated. */
export async function putSkillRating(
  classId: string,
  studentId: string,
  skill: SkillKey,
  semester: Semester,
  level: SkillLevel | null,
): Promise<void> {
  const res = await apiFetch(
    `/classes/${classId}/students/${studentId}/skill-ratings/${skill}`,
    send('PUT', { semester, level }),
  );
  await readJson<{ ok: true }>(res, 'Saving the rating');
}

export async function putReportNote(classId: string, studentId: string, semester: Semester, note: string): Promise<void> {
  const res = await apiFetch(`/classes/${classId}/students/${studentId}/report-note`, send('PUT', { semester, note }));
  await readJson<{ ok: true }>(res, 'Saving the note');
}
