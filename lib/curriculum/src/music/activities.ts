/**
 * The music room's activities (docs/superpowers/specs/2026-12-04-music-room-design.md).
 *
 * Every activity names the lesson it practises by its knowledge-base id, never
 * by title. The ids are written out here and checked against the real catalogs
 * by `__tests__/music.test.ts`, so this file does not import the books (which
 * would put them in the app's bundle).
 *
 * These are hand-written from the notation each lesson teaches. A key here
 * means "consistent with the activity" (the bars add up, the choices sound
 * different), not "checked against the book's own exercises".
 */
import type { Bar, RhythmEvent, TimeSig } from './rhythm.ts';

type Base = {
  /** Never reused: progress is stored under it. `<grade>-<lesson>-<kind>-<n>`. */
  id: string;
  lessonId: string;
  /** Quarter notes per minute. */
  tempo: number;
};

/** Hear a count-in, then tap this bar back. */
export type RhythmEchoActivity = Base & { kind: 'rhythm-echo'; sig: TimeSig; bar: Bar };
/** Hear a bar, then pick which notation is the one played. */
export type RhythmReadActivity = Base & { kind: 'rhythm-read'; sig: TimeSig; choices: readonly Bar[]; answer: number };
/** Hear accented beats, then say how many beats are in a bar. */
export type MeterIdActivity = Base & { kind: 'meter-id'; beats: 2 | 3 | 4 };

export type Contrast = 'loudness' | 'tempo' | 'length' | 'regularity' | 'pitch' | 'direction';
/** The two poles of each contrast, in the order the book names them (قويّ/ضعيف, أسرع/أبطأ, …). */
export const CONTRAST_POLES: Record<Contrast, readonly [string, string]> = {
  loudness: ['loud', 'soft'],
  tempo: ['fast', 'slow'],
  length: ['long', 'short'],
  regularity: ['steady', 'unsteady'],
  pitch: ['high', 'low'],
  direction: ['rising', 'falling'],
};
/**
 * Hear two sounds that differ in one property and pick the one asked for. `ask` is the pole asked (index into
 * `CONTRAST_POLES[contrast]`); `answer` is the card, first (0) or second (1), that plays it. The sounds themselves are
 * made by the app from `contrast` alone (`services/music/contrast.ts`), so a key cannot disagree with its sound.
 * `tempo` is the beat of the sound's spacing, kept only because every activity has one; nothing is tapped.
 */
export type SoundContrastActivity = Base & { kind: 'sound-contrast'; contrast: Contrast; ask: 0 | 1; answer: 0 | 1 };

export type StaffMode = 'name' | 'line-or-space' | 'place' | 'clef';
/**
 * Grade 4's staff lesson. `pos` is the note's place on the staff (0 bottom line … 8 top line; `staff.ts`). `name` shows
 * the note and asks its name: `choices` are four SOLFEGE indices and `answer` is the index in `choices` of the right
 * one. `line-or-space` shows the note and asks which it sits on. `place` gives the name of the note at `pos` and asks
 * the child to tap it on the staff. `clef` asks for the treble clef among three drawings (`pos` is unused).
 */
export type StaffReadActivity = Base & {
  kind: 'staff-read';
  mode: StaffMode;
  pos: number;
  choices?: readonly number[];
  answer?: number;
};
/**
 * Grade 5's delayed stress. `accents` are the beat indices (0-based) accented in the bar that is played or drawn; every
 * bar has exactly one. `hear`: the first card plays `accents`, the second `other`, and `answer` (0 or 1) is the card
 * with the delayed stress. `read`: one bar is drawn with `accents` marked, and `answer` is 0 for «النبر على الضربة
 * القوية», 1 for «النبر متأخر».
 */
export type StressActivity = Base & {
  kind: 'stress-id';
  mode: 'hear' | 'read';
  beats: 2 | 3 | 4;
  accents: readonly number[];
  other?: readonly number[];
  answer: 0 | 1;
};
/** Hear a top line and a bottom line together, then pick the written bottom line. The played one is `choices[answer]`. */
export type TwoLineActivity = Base & { kind: 'two-line-read'; sig: TimeSig; top: Bar; choices: readonly Bar[]; answer: number };

export type MusicActivity = RhythmEchoActivity | RhythmReadActivity | MeterIdActivity | SoundContrastActivity | StaffReadActivity | StressActivity | TwoLineActivity;
export type MusicActivityKind = MusicActivity['kind'];

const note = (value: RhythmEvent['value']): RhythmEvent => ({ value });
const rest = (value: RhythmEvent['value']): RhythmEvent => ({ value, rest: true });
const w = note('whole');
const h = note('half');
const q = note('quarter');
const e = note('eighth');
const s = note('sixteenth');
const hr = rest('half');
const qr = rest('quarter');

const S44: TimeSig = { beats: 4, unit: 4 };
const S34: TimeSig = { beats: 3, unit: 4 };
const S24: TimeSig = { beats: 2, unit: 4 };

const G4 = (n: number) => `kbl-g4-arts-s1-nccd-u2_l${n}`;
const G5 = (n: number) => `kbl-g5-arts-s1-nccd-u2_l${n}`;
const G1 = (n: number) => `kbl-g1-arts-s1-nccd-u2_l${n}`;

// Every lesson asks each pole twice and uses both cards; the two patterns alternate so the right card is not a habit.
const PATTERN_A = [[0, 0], [1, 1], [0, 1], [1, 0]] as const;
const PATTERN_B = [[1, 1], [0, 0], [1, 0], [0, 1]] as const;
const contrast = (n: number, c: Contrast, pattern: typeof PATTERN_A | typeof PATTERN_B): SoundContrastActivity[] =>
  pattern.map(([ask, answer], i) => ({ kind: 'sound-contrast', id: `g1-l${n}-contrast-${i + 1}`, lessonId: G1(n), tempo: 120, contrast: c, ask, answer }));

const echo = (id: string, lessonId: string, tempo: number, sig: TimeSig, bar: Bar): RhythmEchoActivity =>
  ({ kind: 'rhythm-echo', id, lessonId, tempo, sig, bar });
const read = (id: string, lessonId: string, tempo: number, sig: TimeSig, choices: readonly Bar[], answer: number): RhythmReadActivity =>
  ({ kind: 'rhythm-read', id, lessonId, tempo, sig, choices, answer });
const meter = (id: string, lessonId: string, tempo: number, beats: 2 | 3 | 4): MeterIdActivity =>
  ({ kind: 'meter-id', id, lessonId, tempo, beats });
const staff = (n: number, mode: StaffMode, pos: number, choices?: readonly number[], answer?: number): StaffReadActivity =>
  ({ kind: 'staff-read', id: `g4-l5-staff-${n}`, lessonId: G4(5), tempo: 80, mode, pos, ...(choices ? { choices, answer } : {}) });
const stress = (n: number, mode: 'hear' | 'read', beats: 2 | 3 | 4, accents: readonly number[], answer: 0 | 1, other?: readonly number[]): StressActivity =>
  ({ kind: 'stress-id', id: `g5-l3-stress-${n}`, lessonId: G5(3), tempo: 80, mode, beats, accents, answer, ...(other ? { other } : {}) });
const twoLine = (n: number, sig: TimeSig, top: Bar, choices: readonly Bar[], answer: number): TwoLineActivity =>
  ({ kind: 'two-line-read', id: `g5-l6-twoline-${n}`, lessonId: G5(6), tempo: 76, sig, top, choices, answer });

/** In the order a student meets them: grade, then lesson. */
export const MUSIC_ACTIVITIES: readonly MusicActivity[] = [
  // Grade 4 — «الأشكال الإيقاعية: شكل السوداء» (quarter note)
  echo('g4-l1-echo-1', G4(1), 76, S44, [q, q, q, q]),
  echo('g4-l1-echo-2', G4(1), 76, S34, [q, q, q]),
  // «شكل البيضاء» (half note)
  echo('g4-l2-echo-1', G4(2), 76, S44, [h, h]),
  echo('g4-l2-echo-2', G4(2), 76, S44, [q, q, h]),
  read('g4-l2-read-1', G4(2), 76, S44, [[q, q, q, q], [q, q, h], [h, q, q], [h, h]], 1),
  read('g4-l2-read-2', G4(2), 76, S34, [[q, q, q], [h, q], [q, h]], 1),
  // «شكل ذات السن» (eighth note)
  echo('g4-l3-echo-1', G4(3), 72, S44, [e, e, q, h]),
  echo('g4-l3-echo-2', G4(3), 72, S44, [q, e, e, q, q]),
  read('g4-l3-read-1', G4(3), 72, S44, [[q, q, h], [q, e, e, h], [e, e, e, e, h], [e, e, q, h]], 1),
  // «شكل ذات السنين» (sixteenth note)
  echo('g4-l4-echo-1', G4(4), 66, S44, [s, s, s, s, q, h]),
  echo('g4-l4-echo-2', G4(4), 66, S44, [q, s, s, e, h]),
  read('g4-l4-read-1', G4(4), 66, S44, [[e, e, q, h], [s, s, s, s, q, h], [q, s, s, e, h], [e, e, e, e, h]], 1),
  // «الحقول والمقاييس: الثنائي والثلاثي والرباعي» (2, 3 and 4 beats)
  meter('g4-l6-meter-1', G4(6), 84, 2),
  meter('g4-l6-meter-2', G4(6), 84, 3),
  meter('g4-l6-meter-3', G4(6), 84, 4),
  // Grade 5 — «علامة صمت البيضاء» (half rest)
  echo('g5-l1-echo-1', G5(1), 76, S44, [q, q, hr]),
  echo('g5-l1-echo-2', G5(1), 76, S44, [h, hr]),
  read('g5-l1-read-1', G5(1), 76, S44, [[q, q, h], [q, q, hr], [hr, q, q], [q, hr, q]], 1),
  // «شكل المستديرة» (whole note)
  echo('g5-l2-echo-1', G5(2), 76, S44, [w]),
  echo('g5-l2-echo-2', G5(2), 76, S44, [h, q, q]),
  read('g5-l2-read-1', G5(2), 76, S44, [[w], [h, h], [q, q, q, q], [h, q, q]], 0),
  // Grade 1 — unit 2, the sound's properties. «الصَّوْتُ الْقَوِيُّ وَالضَّعيفُ»
  ...contrast(4, 'loudness', PATTERN_A),
  // «السُّرْعَةُ وَالْبُطْءُ»
  ...contrast(5, 'tempo', PATTERN_B),
  // «الصَّوْتُ الطَّويلُ وَالْقَصيرُ»
  ...contrast(6, 'length', PATTERN_A),
  // «الصَّوْتُ الْمُنْتَظِمُ وَغَيْرُ الْمُنْتَظِمِ»
  ...contrast(7, 'regularity', PATTERN_B),
  // «الصَّوْتُ الرَّفيعُ وَالصَّوْتُ الْغَليظُ»
  ...contrast(8, 'pitch', PATTERN_A),
  // «الصُّعودُ وَالْهُبوطُ في دَرَجَةِ الصَّوْتِ»
  ...contrast(9, 'direction', PATTERN_B),
  // Slice 3. Grade 4 — «المُدَرَّجُ الموسيقيُّ ومِفتاحُ (صول)»: name, line or space, place, clef.
  // SOLFEGE indices: 0 دو, 1 ري, 2 مي, 3 فا, 4 صول, 5 لا, 6 سي. Every `name` item has at least one wrong name that is a neighbour of the note.
  staff(1, 'name', 2, [4, 5, 3, 1], 0),
  staff(2, 'name', 4, [5, 6, 0, 2], 1),
  staff(3, 'line-or-space', 7),
  staff(4, 'place', 3),
  staff(5, 'place', 6),
  staff(6, 'clef', 0),
  // Grade 5 — «النَّبْرُ المُتَأَخِّرُ»: the accent is on the first beat, or it has moved to a later one.
  stress(1, 'hear', 2, [0], 1, [1]),
  stress(2, 'hear', 3, [2], 0, [0]),
  stress(3, 'hear', 4, [0], 1, [3]),
  stress(4, 'read', 2, [0], 0),
  stress(5, 'read', 3, [2], 1),
  stress(6, 'read', 4, [0], 0),
  // «قِراءةٌ إيقاعيَّةٌ مِنْ خَطَّيْنِ»: hear both lines, pick the written bottom line.
  twoLine(1, S44, [q, q, q, q], [[h, h], [q, q, h], [h, q, q], [q, e, e, h]], 0),
  twoLine(2, S44, [h, q, q], [[q, q, q, q], [h, h], [q, q, h], [e, e, e, e, h]], 2),
  twoLine(3, S34, [q, q, q], [[h, q], [q, h], [q, q, q], [e, e, q, q]], 1),
  twoLine(4, S34, [h, q], [[q, q, q], [q, e, e, q], [e, e, e, e, q], [q, hr]], 2),
  twoLine(5, S24, [q, q], [[h], [e, e, e, e], [q, e, e], [e, e, q]], 2),
  twoLine(6, S24, [q, e, e], [[h], [q, q], [e, e, q], [q, qr]], 1),
];

export const activitiesForLesson = (lessonId: string): MusicActivity[] =>
  MUSIC_ACTIVITIES.filter(a => a.lessonId === lessonId);

export const activityById = (id: string): MusicActivity | undefined => MUSIC_ACTIVITIES.find(a => a.id === id);

export type MusicLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-4' | 'grade-5'; activityIds: string[] };

/** The lessons that have activities, in the order their activities were added (not book order: the hub sorts), each with its activity ids. */
export const MUSIC_LESSONS: readonly MusicLesson[] = (() => {
  const order: string[] = [];
  for (const a of MUSIC_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: lessonId.startsWith('kbl-g1-') ? 'grade-1' : lessonId.startsWith('kbl-g5-') ? 'grade-5' : 'grade-4',
    activityIds: MUSIC_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
