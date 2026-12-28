import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadArtProgress, saveArtProgress } from '@/services/artProgressStorage';
import { EMPTY_ART_PROGRESS, recordArtStars, recordMade, type ArtProgress } from '@/services/art/progress';
import type { Stars } from '@/services/music/taps';
import type { MakeToy } from '@workspace/curriculum/art';

/** The signed-in account's art progress, and the way to change it. `ready` is false until the store has been read. */
export function useArtProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<ArtProgress>(EMPTY_ART_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<ArtProgress>(EMPTY_ART_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    writable.current = false;
    void loadArtProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  /** Read the store again (the hub does, each time it is focused, so a lesson just played shows its stars). */
  const reload = useCallback(async () => {
    const loaded = await loadArtProgress(accountId);
    writable.current = loaded.writable;
    latest.current = loaded.progress;
    setProgress(loaded.progress);
    setReady(true);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => {
    const next = recordArtStars(latest.current, activityId, stars);
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveArtProgress(accountId, next);
  }, [accountId]);

  const recordMake = useCallback((toy: MakeToy, firstTry: boolean) => {
    const next = recordMade(latest.current, toy, firstTry);
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveArtProgress(accountId, next);
  }, [accountId]);

  return { progress, ready, reload, record, recordMake };
}
