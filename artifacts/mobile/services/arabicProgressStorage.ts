/**
 * AsyncStorage I/O for the Arabic corner's progress. The pure half — the key,
 * parsing, "a lower score never replaces a higher one" — is `arabic/progress.ts`
 * (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`,
 * the screen shows no stars, and `save` refuses, so a failed read can never be
 * written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { arabicProgressKey, parseProgress, type ArabicProgress } from './arabic/progress.ts';

export type LoadedArabicProgress = { progress: ArabicProgress; writable: boolean };

/** Accounts whose last read failed: `save` refuses them even if a caller forgets to check `writable`. */
const unreadable = new Set<string>();

// A fresh object each time: `parseProgress(null)` hands back a shared constant, which must never be mutated.
const fresh = (p: ArabicProgress): ArabicProgress => ({ ...p, stars: { ...p.stars } });

export async function loadArabicProgress(accountId: string): Promise<LoadedArabicProgress> {
  try {
    const parsed = parseProgress(await AsyncStorage.getItem(arabicProgressKey(accountId)));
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

export async function saveArabicProgress(accountId: string, progress: ArabicProgress): Promise<void> {
  if (unreadable.has(accountId)) return;
  try {
    await AsyncStorage.setItem(arabicProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}
