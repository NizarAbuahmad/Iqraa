import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadArabicProgress, saveArabicProgress } from '@/services/arabicProgressStorage';
import { EMPTY_PROGRESS, recordStars, type ArabicProgress } from '@/services/arabic/progress';
import type { Stars } from '@/services/music/taps';

/** The signed-in account's Arabic-corner progress, and the way to change it. `ready` is false until the store has been read. */
export function useArabicProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<ArabicProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<ArabicProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    writable.current = false;
    void loadArabicProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  const commit = useCallback((next: ArabicProgress) => {
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveArabicProgress(accountId, next);
  }, [accountId]);

  /** Read the store again (the hub does, each time it is focused, so a lesson just played shows its stars). */
  const reload = useCallback(async () => {
    const loaded = await loadArabicProgress(accountId);
    writable.current = loaded.writable;
    latest.current = loaded.progress;
    setProgress(loaded.progress);
    setReady(true);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => commit(recordStars(latest.current, activityId, stars)), [commit]);

  return { progress, ready, reload, record };
}
