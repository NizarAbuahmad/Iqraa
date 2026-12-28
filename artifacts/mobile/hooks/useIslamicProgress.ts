import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadIslamicProgress, saveIslamicProgress } from '@/services/islamicProgressStorage';
import { EMPTY_PROGRESS, recordStars, type IslamicProgress } from '@/services/islamic/progress';
import type { Stars } from '@/services/music/taps';

/** The signed-in account's Islamic-education-corner progress, and the way to change it. `ready` is false until the store has been read. */
export function useIslamicProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<IslamicProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<IslamicProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    writable.current = false;
    void loadIslamicProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  const commit = useCallback((next: IslamicProgress) => {
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveIslamicProgress(accountId, next);
  }, [accountId]);

  /** Read the store again (the hub does, each time it is focused, so a lesson just played shows its stars). */
  const reload = useCallback(async () => {
    const loaded = await loadIslamicProgress(accountId);
    writable.current = loaded.writable;
    latest.current = loaded.progress;
    setProgress(loaded.progress);
    setReady(true);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => commit(recordStars(latest.current, activityId, stars)), [commit]);

  return { progress, ready, reload, record };
}
