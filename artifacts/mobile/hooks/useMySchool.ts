import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getMySchool, type MySchool } from '@/services/school';

/**
 * /school/me, reloaded whenever the screen comes back into focus. `loading` is
 * true only while there is nothing to show yet: a refocus refetches quietly and
 * keeps the old data on screen. `error` is the thrown error itself, so a screen
 * can map it (see services/schoolErrors.ts).
 */
export function useMySchool(enabled = true) {
  const [data, setData] = useState<MySchool | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<unknown>(null);
  const hasData = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const reload = useCallback(async () => {
    if (!enabled) return;
    if (!hasData.current) setLoading(true);
    try {
      const next = await getMySchool();
      if (!alive.current) return;
      hasData.current = true;
      setData(next);
      setError(null);
    } catch (e) {
      if (!alive.current) return;
      setError(e);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, loading, error, reload };
}
