/**
 * AsyncStorage I/O for the art room's progress. The pure half — keys, parsing, "a lower score never replaces a higher
 * one" — is `art/progress.ts` (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`, the screen shows no stars, and `save`
 * refuses, so a failed read can never be written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { artProgressKey, cloneMade, emptyMade, parseArtProgress, type ArtProgress } from './art/progress.ts';

export type LoadedArtProgress = { progress: ArtProgress; writable: boolean };

/** Accounts whose last read failed: `save` refuses them even if a caller forgets to check `writable`. */
const unreadable = new Set<string>();

export async function loadArtProgress(accountId: string): Promise<LoadedArtProgress> {
  try {
    const parsed = parseArtProgress(await AsyncStorage.getItem(artProgressKey(accountId)));
    if (parsed === 'unreadable') {
      unreadable.add(accountId);
      return { progress: { stars: {}, made: emptyMade() }, writable: false };
    }
    unreadable.delete(accountId);
    // A fresh object each time: `parseArtProgress(null)` hands back a shared constant, which must never be mutated.
    return { progress: { stars: { ...parsed.stars }, made: cloneMade(parsed.made) }, writable: true };
  } catch {
    unreadable.add(accountId);
    return { progress: { stars: {}, made: emptyMade() }, writable: false };
  }
}

export async function saveArtProgress(accountId: string, progress: ArtProgress): Promise<void> {
  if (unreadable.has(accountId)) return;
  try {
    await AsyncStorage.setItem(artProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}
