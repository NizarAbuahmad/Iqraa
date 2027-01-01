/**
 * AsyncStorage I/O for the Islamic education corner's progress. The pure half — the key,
 * parsing, "a lower score never replaces a higher one" — is `islamic/progress.ts`
 * (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`,
 * the screen shows no stars, and `save` refuses, so a failed read can never be
 * written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { islamicProgressKey, parseProgress, type IslamicProgress } from './islamic/progress.ts';
import { islamicGradeKey, parseGrade, type IslamicGradeChoice } from './islamic/grade.ts';

export type LoadedIslamicProgress = { progress: IslamicProgress; writable: boolean };

/** Accounts whose last read failed: `save` refuses them even if a caller forgets to check `writable`. */
const unreadable = new Set<string>();

// A fresh object each time: `parseProgress(null)` hands back a shared constant, which must never be mutated.
const fresh = (p: IslamicProgress): IslamicProgress => ({ ...p, stars: { ...p.stars } });

export async function loadIslamicProgress(accountId: string): Promise<LoadedIslamicProgress> {
  try {
    const parsed = parseProgress(await AsyncStorage.getItem(islamicProgressKey(accountId)));
    if (parsed === 'unreadable') {
      unreadable.add(accountId);
      return { progress: { stars: {} }, writable: false };
    }
    unreadable.delete(accountId);
    return { progress: fresh(parsed), writable: true };
  } catch {
    unreadable.add(accountId);
    return { progress: { stars: {} }, writable: false };
  }
}

export async function saveIslamicProgress(accountId: string, progress: IslamicProgress): Promise<void> {
  if (unreadable.has(accountId)) return;
  try {
    await AsyncStorage.setItem(islamicProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}

/** The grade the hub last showed; Grade 1 when nothing (or nothing readable) is stored. */
export async function loadIslamicGrade(accountId: string): Promise<IslamicGradeChoice> {
  try {
    return parseGrade(await AsyncStorage.getItem(islamicGradeKey(accountId)));
  } catch {
    return 1;
  }
}

export async function saveIslamicGrade(accountId: string, grade: IslamicGradeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(islamicGradeKey(accountId), String(grade));
  } catch {
    // A grade that cannot be remembered just opens on Grade 1 next time.
  }
}
