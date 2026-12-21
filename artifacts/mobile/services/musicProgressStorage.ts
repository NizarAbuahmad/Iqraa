/**
 * AsyncStorage I/O for the music room's progress. The pure half — keys,
 * parsing, "a lower score never replaces a higher one" — is `music/progress.ts`
 * (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`,
 * the screen shows no stars, and `save` refuses, so a failed read can never be
 * written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { musicProgressKey, parseProgress, type MusicProgress } from './music/progress.ts';

export type LoadedProgress = { progress: MusicProgress; writable: boolean };

/** Accounts whose last read failed: `save` refuses them even if a caller forgets to check `writable`. */
const unreadable = new Set<string>();

// A fresh object each time: `parseProgress(null)` hands back a shared constant, which must never be mutated.
const fresh = (p: MusicProgress): MusicProgress => ({ ...p, stars: { ...p.stars } });

export async function loadMusicProgress(accountId: string): Promise<LoadedProgress> {
  try {
    const parsed = parseProgress(await AsyncStorage.getItem(musicProgressKey(accountId)));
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

export async function saveMusicProgress(accountId: string, progress: MusicProgress): Promise<void> {
  if (unreadable.has(accountId)) return;
  try {
    await AsyncStorage.setItem(musicProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}
