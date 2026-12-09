import { useEffect, useState } from 'react';

/**
 * Which beat is sounding, for the visual twin of every sound (a student who
 * cannot hear, or is in a silent room, still sees the beat). `startedAt` is the
 * `performance.now()` that `playEvents` returned, or null when nothing plays.
 * Returns -1 outside the phrase.
 */
export function useBeatPulse(startedAt: number | null, beatMs: number, beats: number): number {
  const [beat, setBeat] = useState(-1);
  useEffect(() => {
    if (startedAt === null) {
      setBeat(-1);
      return;
    }
    const id = setInterval(() => {
      const i = Math.floor((performance.now() - startedAt) / beatMs);
      setBeat(i >= 0 && i < beats ? i : -1);
    }, 30);
    return () => clearInterval(id);
  }, [startedAt, beatMs, beats]);
  return beat;
}
