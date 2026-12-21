/**
 * Loads the frozen ready-made sheets (`loadPremade`, a separate chunk on web —
 * see `lib/curriculum/src/premade.ts`) and says when `allPremade()` may be read.
 *
 * `ready` is false until the chunk has arrived, and stays false if it never
 * does (offline on first open): a caller then builds its catalog without the
 * sheets instead of throwing, exactly as a failed upload load already shows
 * the sheets without the uploads.
 */
import { useEffect, useState } from 'react';
import { loadPremade, premadeLoaded } from '@workspace/curriculum/premade';

export function usePremadeReady(): boolean {
  const [ready, setReady] = useState(premadeLoaded());
  useEffect(() => {
    if (ready) return;
    let live = true;
    loadPremade().then(
      () => { if (live) setReady(true); },
      () => { /* chunk failed: stay without the sheets */ },
    );
    return () => { live = false; };
  }, [ready]);
  return ready;
}

/** `allPremade()`'s sheets for a grade, or none while the chunk is loading. */
export function premadeOrEmpty<T>(ready: boolean, read: () => T[]): T[] {
  return ready ? read() : [];
}
