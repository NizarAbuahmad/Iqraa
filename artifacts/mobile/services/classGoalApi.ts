/**
 * Fetchers for «هدف الصف»: the teacher's read and write (`/classes/:id/homework-goal`) and the student's
 * list (`/student/class-goals`). Split from `classGoal.ts` because `apiClient` pulls in react-native and
 * expo-secure-store at module scope, which `node --test` cannot load.
 *
 * A non-ok answer (including the PUT's roster-consent 403; the GET is not gated) throws `ApiError` from `apiJson`, carrying `status` and
 * the server's `code`; the screen treats a failed load as "no card" and chooses its own wording for a failed save.
 */
import { apiJson } from './apiClient.ts';
import { normalizeStudentGoals, normalizeTeacherGoal, type StudentGoal, type TeacherGoal } from './classGoal.ts';

export async function getClassGoal(classId: string): Promise<TeacherGoal> {
  return normalizeTeacherGoal(await apiJson<unknown>(`/classes/${encodeURIComponent(classId)}/homework-goal`));
}

/** `null` turns the goal off. Resolves the server's fresh view so the card re-reads nothing. */
export async function setClassGoal(classId: string, percent: number | null): Promise<TeacherGoal> {
  // `apiFetch` already sends `Content-Type: application/json`, like every other JSON PUT in services/.
  const body = await apiJson<unknown>(`/classes/${encodeURIComponent(classId)}/homework-goal`, {
    method: 'PUT',
    body: JSON.stringify({ percent }),
  });
  return normalizeTeacherGoal(body);
}

export async function getMyClassGoals(): Promise<StudentGoal[]> {
  return normalizeStudentGoals(await apiJson<unknown>('/student/class-goals'));
}
