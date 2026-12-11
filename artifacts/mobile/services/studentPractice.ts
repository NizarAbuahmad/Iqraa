/**
 * The signed-in student's best Math Corner score per maths lesson, for the markers
 * on «مسارك». Never throws: a failed read costs the markers, never the path.
 * Maths only, and only for a student with a class (scores are stored per class roster row).
 */
import { apiJson } from './apiClient.ts';
import { cleanPractice, type PracticeScore } from './studentPath.ts';

export async function getMyPractice(): Promise<PracticeScore[]> {
  try {
    const data = await apiJson<{ results?: unknown }>('/student/math-practice');
    return cleanPractice(data.results);
  } catch {
    return [];
  }
}
