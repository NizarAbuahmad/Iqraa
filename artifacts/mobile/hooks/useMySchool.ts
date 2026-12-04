import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getMySchool, type MySchool } from '@/services/school';

/** /school/me, reloaded whenever the screen comes back into focus. */
export function useMySchool(enabled = true) {
  const [data, setData] = useState<MySchool | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      setData(await getMySchool());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, loading, error, reload };
}
