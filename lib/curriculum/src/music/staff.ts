/**
 * The treble staff of the music room (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md). The one table
 * of note names, positions and pitches: the drawing, the tests and the sound all read it.
 *
 * The names are solfège, taken from the Grade 4 lesson's own title «مفتاح (صول)»; the arts book's text is not in the
 * repo, so this is an assumption to confirm against the book (see the status log).
 *
 * A position is a place on the staff, 0 = the bottom line, 1 = the first space, … 8 = the top line. Even positions
 * are lines, odd are spaces.
 */
export const SOLFEGE = [
  { ar: 'دو', en: 'Do' },
  { ar: 'ري', en: 'Re' },
  { ar: 'مي', en: 'Mi' },
  { ar: 'فا', en: 'Fa' },
  { ar: 'صول', en: 'Sol' },
  { ar: 'لا', en: 'La' },
  { ar: 'سي', en: 'Si' },
] as const;

export const STAFF_POSITIONS = 9;

/** Index into SOLFEGE of the note at a staff position: the bottom line is مي (index 2), then up the scale. */
export const solfegeAt = (pos: number): number => (2 + pos) % 7;

export const isLine = (pos: number): boolean => pos % 2 === 0;

/** Semitones above the bottom line (E4) of each position: E F G A B C D E F. */
const STAFF_SEMITONES = [0, 1, 3, 5, 7, 8, 10, 12, 13] as const;
export const E4_HZ = 329.63;
export const staffHz = (pos: number): number => E4_HZ * 2 ** (STAFF_SEMITONES[pos]! / 12);

/** Positions whose name appears once in the range: مي and فا sit twice (a line and a space an octave up). */
export const UNIQUE_POSITIONS: readonly number[] = Array.from({ length: STAFF_POSITIONS }, (_, p) => p).filter(
  p => Array.from({ length: STAFF_POSITIONS }, (_, q) => solfegeAt(q)).filter(n => n === solfegeAt(p)).length === 1,
);

/** The three clef drawings of a `clef` item; the treble clef is the answer. `reversed` is the treble clef mirrored. */
export const CLEFS = ['treble', 'bass', 'reversed'] as const;
export type Clef = (typeof CLEFS)[number];
