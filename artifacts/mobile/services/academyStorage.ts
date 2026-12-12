/**
 * What «أكاديمية إقرأ» remembers per account on this device: the lessons finished,
 * and whether the teacher closed the "next lesson" card on Today. The keys are built
 * in `academy.ts` (the file `node --test` can load); this is only the AsyncStorage I/O,
 * in the shape of `whatsNewStorage.ts`.
 *
 * Reads fail CLOSED: a broken store reads as `'all'` and "card closed", so a device
 * that cannot remember never nags (`useAcademy` then shows no progress at all, rather
 * than claim a finished course). The worst a failed write does is show a lesson as
 * unfinished once more on a later launch.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { academyCardOffKey, academyDoneKey, type AcademyDone } from './academy.ts';

export async function getAcademyDone(userId: string): Promise<AcademyDone> {
  try {
    const raw = await AsyncStorage.getItem(academyDoneKey(userId));
    if (raw === null) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : 'all';
  } catch {
    return 'all';
  }
}

/**
 * Adds `lessonId` and returns the new set. On a broken store it returns what it was given
 * plus the lesson, and writes nothing: writing a list it could not read would overwrite
 * the lessons already stored there.
 */
export async function markAcademyDone(userId: string, lessonId: string, known: ReadonlySet<string>): Promise<ReadonlySet<string>> {
  const merged = new Set(known);
  merged.add(lessonId);
  try {
    const before = await getAcademyDone(userId);
    if (before === 'all') return merged;
    before.forEach(id => merged.add(id));
    await AsyncStorage.setItem(academyDoneKey(userId), JSON.stringify([...merged]));
  } catch {
    // best-effort; see above
  }
  return merged;
}

export async function isAcademyCardOff(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(academyCardOffKey(userId))) !== null;
  } catch {
    return true;
  }
}

export async function setAcademyCardOff(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(academyCardOffKey(userId), '1');
  } catch {
    // best-effort
  }
}
