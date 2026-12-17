import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getMyReviews, type ReviewSummary } from '@/services/school';

/**
 * The teacher's own reviews (/school/reviews/mine), reloaded whenever the screen
 * comes back into focus. `enabled` is false for a teacher who is not in a school, so
 * they never call the endpoint. A refocus refetches quietly and keeps the old list; a
 * failed read keeps what was there (the badge simply does not appear, never a wrong one).
 */
export function useMyReviews(enabled: boolean): { reviews: ReviewSummary[]; loading: boolean; error: boolean; reload: () => Promise<void> } {
  const [items, setItems] = useState<ReviewSummary[] | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(false);
  const hasData = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const reload = useCallback(async () => {
    if (!enabled) { if (alive.current) setLoading(false); return; }
    if (!hasData.current) setLoading(true);
    try {
      const next = await getMyReviews();
      if (!alive.current) return;
      hasData.current = true;
      setItems(next.items);
      setError(false);
    } catch {
      // Keep the old list; `error` is set only while nothing has loaded yet.
      if (alive.current && !hasData.current) setError(true);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { reviews: enabled ? items ?? [] : [], loading, error, reload };
}
