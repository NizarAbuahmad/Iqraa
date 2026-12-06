import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { managerTourBlocker } from '@/services/tour';
import { beginTour } from '@/services/tourStore';
import { hasTarget } from '@/services/tourRegistry';
import { hasDoneManagerTour, isTourSuppressed, markManagerTourDone } from '@/services/tourStorage';
import { STABLE_MS, useTourLayout } from '@/hooks/useTour';

/**
 * The manager's tour on /manage-school: starts once per account per device when the
 * screen has held still, and a replay on demand (which ignores the flag and the
 * device switch). Neither starts until `ready` (the overview's data is in, or its
 * load failed): the teachers step needs the rows. Marked done when it STARTS, as the first-run tour is.
 */
export function useManagerTour(isManager: boolean, ready: boolean): { replay: () => void } {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const layout = useTourLayout();
  const userId = user?.id;
  const [done, setDone] = useState<boolean | null>(null);
  const [suppressed, setSuppressed] = useState<boolean | null>(null);

  useEffect(() => {
    setDone(null);
    if (!userId) return;
    let alive = true;
    void hasDoneManagerTour(userId).then(v => { if (alive) setDone(v); });
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => {
    let alive = true;
    void isTourSuppressed().then(v => { if (alive) setSuppressed(v); });
    return () => { alive = false; };
  }, []);

  const blocker = managerTourBlocker({ isLoading, hasUser: !!userId, isManager, pathname, done, suppressed, ready });
  useEffect(() => {
    if (blocker !== null || !userId) return;
    const timer = setTimeout(() => {
      setDone(true);
      void markManagerTourDone(userId);
      beginTour({ kind: 'manager', role: 'teacher', layout, source: 'auto', isAvailable: hasTarget });
    }, STABLE_MS);
    return () => clearTimeout(timer);
  }, [blocker, userId, layout]);

  const replay = useCallback(() => {
    // Until the overview has loaded its teacher rows, the tour would drop that step.
    if (!ready) return;
    beginTour({ kind: 'manager', role: 'teacher', layout, source: 'replay', isAvailable: hasTarget });
  }, [layout, ready]);
  return { replay };
}
