/**
 * The device's one pending "try it" destination (pendingDestination.ts holds the
 * rules). Kept in memory for the screens and in AsyncStorage so it survives a
 * reload between sign-up and the verification code.
 *
 * An unreadable store reads as "nothing pending": the worst case is a teacher who
 * lands on Today instead of the tool, never one who is sent somewhere unasked.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PENDING_DEST_KEY, decodePending, encodePending } from './pendingDestination.ts';

let value: string | null | undefined = undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export function subscribePending(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function pendingSnapshot(): string | null | undefined {
  return value;
}

let loading: Promise<void> | null = null;

export function loadPending(): Promise<void> {
  if (value !== undefined) return Promise.resolve();
  loading ??= AsyncStorage.getItem(PENDING_DEST_KEY)
    .then(raw => decodePending(raw, Date.now()), () => null)
    .then(v => {
      if (value === undefined) {
        value = v;
        emit();
      }
    });
  return loading;
}

export async function savePending(path: string): Promise<void> {
  value = path;
  emit();
  try {
    await AsyncStorage.setItem(PENDING_DEST_KEY, encodePending(path, Date.now()));
  } catch {
    // memory still holds it for this session
  }
}

export async function clearPending(): Promise<void> {
  value = null;
  emit();
  try {
    await AsyncStorage.removeItem(PENDING_DEST_KEY);
  } catch {
    // a stale entry expires after PENDING_MAX_AGE_MS
  }
}
