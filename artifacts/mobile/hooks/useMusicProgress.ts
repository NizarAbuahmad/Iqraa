import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadMusicProgress, saveMusicProgress } from '@/services/musicProgressStorage';
import { EMPTY_PROGRESS, clearLatency as withoutLatency, recordStars, withLatency, type MusicProgress } from '@/services/music/progress';
import type { Stars } from '@/services/music/taps';

/** The signed-in account's progress, and the ways to change it. `ready` is false until the store has been read. */
export function useMusicProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<MusicProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<MusicProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    writable.current = false;
    void loadMusicProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  const commit = useCallback((next: MusicProgress) => {
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveMusicProgress(accountId, next);
  }, [accountId]);

  /** Read the store again (the hub does, each time it is focused, so a lesson just played shows its stars). */
  const reload = useCallback(async () => {
    const loaded = await loadMusicProgress(accountId);
    writable.current = loaded.writable;
    latest.current = loaded.progress;
    setProgress(loaded.progress);
    setReady(true);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => commit(recordStars(latest.current, activityId, stars)), [commit]);
  const setLatency = useCallback((ms: number) => commit(withLatency(latest.current, ms)), [commit]);

  const clearLatency = useCallback(() => commit(withoutLatency(latest.current)), [commit]);

  return { progress, ready, reload, record, setLatency, clearLatency };
}
