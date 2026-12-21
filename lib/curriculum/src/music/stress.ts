/**
 * Where a bar's accent falls (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md). The strong beat is
 * the first of the bar — the one `meterPhrase` already accents — so a bar with the accent on any later beat has
 * «النبر المتأخر». A `stress-id` bar carries exactly one accent. Beat index 2 of four is the secondary strong beat
 * of 4/4, so it is never used for a delayed accent: the key must not be arguable.
 */
export const strongBeats = (_beats: 2 | 3 | 4): readonly number[] => [0];

export const isStrongStress = (accents: readonly number[], beats: 2 | 3 | 4): boolean => {
  const strong = strongBeats(beats);
  return accents.length === strong.length && accents.every((a, i) => a === strong[i]);
};

export const isDelayedStress = (accents: readonly number[], beats: 2 | 3 | 4): boolean => {
  if (accents.length !== 1) return false;
  const a = accents[0]!;
  return Number.isInteger(a) && a >= 1 && a < beats && !(beats === 4 && a === 2);
};
