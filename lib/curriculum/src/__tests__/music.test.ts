// Pins the music room's content: every activity names a real music lesson of the
// right grade, every bar adds up to its time signature, and a listen-and-pick
// question never has two choices that sound the same. Computed checks only:
// they say the key is consistent with the activity, not that it matches the book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MUSIC_ACTIVITIES, MUSIC_LESSONS, barFits, soundKey, sounded, activitiesForLesson,
  SOLFEGE, STAFF_POSITIONS, solfegeAt, isLine, staffHz, UNIQUE_POSITIONS, CLEFS, strongBeats, isStrongStress, isDelayedStress,
} from '../music/index.ts';
import { findG1CreativeArtsLessonByKbId } from '../catalogs/g1CreativeArts.ts';
import { findG4CreativeArtsLessonByKbId } from '../catalogs/g4CreativeArts.ts';
import { findG5CreativeArtsLessonByKbId } from '../catalogs/g5CreativeArts.ts';

const FIND = { 'grade-1': findG1CreativeArtsLessonByKbId, 'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId } as const;

test('activity ids are unique and carry their grade and lesson', () => {
  const seen = new Set<string>();
  for (const a of MUSIC_ACTIVITIES) {
    assert.ok(!seen.has(a.id), `duplicate id ${a.id}`);
    seen.add(a.id);
    const m = /^kbl-g(\d+)-arts-s1-nccd-u2_l(\d+)$/.exec(a.lessonId);
    assert.ok(m, `${a.id}: lessonId ${a.lessonId} is not a creative-arts music lesson id`);
    assert.ok(a.id.startsWith(`g${m[1]}-l${m[2]}-`), `${a.id} does not say it is for ${a.lessonId}`);
  }
});

test('every lessonId is a real lesson in the music unit of its grade', () => {
  for (const lesson of MUSIC_LESSONS) {
    const hit = FIND[lesson.gradeId](lesson.lessonId);
    assert.ok(hit, `${lesson.lessonId} is not in the ${lesson.gradeId} creative-arts book`);
    assert.match(hit.id, /^u2_l/, `${lesson.lessonId} is outside unit 2 (music)`);
  }
});

test('every lesson with activities has at least two', () => {
  for (const lesson of MUSIC_LESSONS) assert.ok(lesson.activityIds.length >= 2, `${lesson.lessonId} has ${lesson.activityIds.length}`);
  assert.deepEqual(MUSIC_LESSONS.flatMap(l => l.activityIds), MUSIC_ACTIVITIES.map(a => a.id), 'lessons must be contiguous in the list');
});

test('tempo is slow enough for a child to tap', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'sound-contrast') continue; // nothing is tapped
    assert.ok(a.tempo >= 60 && a.tempo <= 100, `${a.id}: tempo ${a.tempo}`);
  }
});

test('every written bar adds up to its time signature', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'rhythm-echo') {
      assert.ok(barFits(a.bar, a.sig), `${a.id}: bar does not fill ${a.sig.beats}/${a.sig.unit}`);
      assert.ok(sounded(a.bar).length >= 1, `${a.id}: nothing to tap`);
    }
    if (a.kind === 'rhythm-read') {
      a.choices.forEach((c, i) => assert.ok(barFits(c, a.sig), `${a.id}: choice ${i} does not fill ${a.sig.beats}/${a.sig.unit}`));
    }
  }
});

test('a rhythm-read has three or four choices that all sound different, and a valid answer', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'rhythm-read') continue;
    assert.ok(a.choices.length === 3 || a.choices.length === 4, `${a.id}: ${a.choices.length} choices`);
    assert.ok(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < a.choices.length, `${a.id}: answer ${a.answer}`);
    const keys = a.choices.map(soundKey);
    assert.equal(new Set(keys).size, keys.length, `${a.id}: two choices sound the same`);
  }
});

test('a meter-id is for two, three or four beats', () => {
  for (const a of MUSIC_ACTIVITIES) if (a.kind === 'meter-id') assert.ok([2, 3, 4].includes(a.beats), `${a.id}`);
});

test('activitiesForLesson returns a lesson in list order', () => {
  const lesson = MUSIC_LESSONS[1]!;
  assert.deepEqual(activitiesForLesson(lesson.lessonId).map(a => a.id), lesson.activityIds);
});

import { CONTRAST_POLES } from '../music/index.ts';

const CONTRAST = MUSIC_ACTIVITIES.filter(a => a.kind === 'sound-contrast');
const G1_CONTRAST_LESSONS = ['u2_l4', 'u2_l5', 'u2_l6', 'u2_l7', 'u2_l8', 'u2_l9'].map(l => `kbl-g1-arts-s1-nccd-${l}`);

test('Grade 1 has four sound-contrast activities for each of the six contrast lessons', () => {
  assert.equal(CONTRAST.length, 24);
  for (const lessonId of G1_CONTRAST_LESSONS) {
    assert.equal(CONTRAST.filter(a => a.lessonId === lessonId).length, 4, lessonId);
  }
});

test('each contrast lesson teaches one contrast, asks both poles twice, and uses both card positions', () => {
  for (const lessonId of G1_CONTRAST_LESSONS) {
    const own = CONTRAST.filter(a => a.lessonId === lessonId);
    assert.equal(new Set(own.map(a => a.kind === 'sound-contrast' && a.contrast)).size, 1, `${lessonId}: more than one contrast`);
    const asks = own.map(a => a.kind === 'sound-contrast' && a.ask);
    assert.equal(asks.filter(x => x === 0).length, 2, `${lessonId}: pole 0 not asked twice`);
    assert.equal(asks.filter(x => x === 1).length, 2, `${lessonId}: pole 1 not asked twice`);
    const answers = own.map(a => a.kind === 'sound-contrast' && a.answer);
    assert.ok(answers.includes(0) && answers.includes(1), `${lessonId}: the right card is always the same one`);
    for (let i = 2; i < answers.length; i++) {
      assert.ok(!(answers[i] === answers[i - 1] && answers[i] === answers[i - 2]), `${lessonId}: the right card is the same three times running`);
    }
  }
});

test('every contrast names two poles and its ask/answer are 0 or 1', () => {
  for (const a of CONTRAST) {
    if (a.kind !== 'sound-contrast') continue;
    assert.equal(CONTRAST_POLES[a.contrast].length, 2, a.id);
    assert.ok(a.ask === 0 || a.ask === 1, `${a.id}: ask`);
    assert.ok(a.answer === 0 || a.answer === 1, `${a.id}: answer`);
  }
});

const STAFF = MUSIC_ACTIVITIES.filter(a => a.kind === 'staff-read');
const STRESS = MUSIC_ACTIVITIES.filter(a => a.kind === 'stress-id');
const TWO_LINE = MUSIC_ACTIVITIES.filter(a => a.kind === 'two-line-read');
const G4_STAFF = 'kbl-g4-arts-s1-nccd-u2_l5';
const G5_STRESS = 'kbl-g5-arts-s1-nccd-u2_l3';
const G5_TWO = 'kbl-g5-arts-s1-nccd-u2_l6';

test('the staff table: nine positions, the lesson’s names, lines and spaces', () => {
  assert.equal(STAFF_POSITIONS, 9);
  assert.deepEqual(SOLFEGE.map(s => s.ar), ['دو', 'ري', 'مي', 'فا', 'صول', 'لا', 'سي']);
  const names = Array.from({ length: 9 }, (_, p) => SOLFEGE[solfegeAt(p)]!.ar);
  assert.deepEqual(names, ['مي', 'فا', 'صول', 'لا', 'سي', 'دو', 'ري', 'مي', 'فا']);
  const lines = [0, 2, 4, 6, 8].map(p => SOLFEGE[solfegeAt(p)]!.ar);
  const spaces = [1, 3, 5, 7].map(p => SOLFEGE[solfegeAt(p)]!.ar);
  assert.deepEqual(lines, ['مي', 'صول', 'سي', 'ري', 'فا']);
  assert.deepEqual(spaces, ['فا', 'لا', 'دو', 'مي']);
  assert.ok([0, 2, 4, 6, 8].every(isLine) && [1, 3, 5, 7].every(p => !isLine(p)));
});

test('staff pitch rises with position, from E4 to F5', () => {
  const hz = Array.from({ length: 9 }, (_, p) => staffHz(p));
  assert.ok(hz.every((h, i) => i === 0 || h > hz[i - 1]!));
  assert.ok(Math.abs(hz[0]! - 329.63) < 0.01 && Math.abs(hz[8]! - 698.46) < 0.1);
});

test('UNIQUE_POSITIONS are exactly the positions whose name occurs once', () => {
  const names = Array.from({ length: 9 }, (_, p) => solfegeAt(p));
  const once = names.map((n, p) => (names.filter(x => x === n).length === 1 ? p : -1)).filter(p => p >= 0);
  assert.deepEqual([...UNIQUE_POSITIONS], once);
});

test('strong and delayed stress', () => {
  assert.deepEqual([...strongBeats(4)], [0]);
  assert.ok(isStrongStress([0], 3) && !isStrongStress([1], 3));
  assert.ok(isDelayedStress([1], 2) && isDelayedStress([2], 3) && isDelayedStress([3], 4));
  assert.ok(!isDelayedStress([0], 4) && !isDelayedStress([2], 4) && !isDelayedStress([2], 2), 'beat 2 of 4 is arguable; beat 2 of 2 does not exist');
  assert.ok(!isDelayedStress([1, 3], 4) && !isDelayedStress([], 4));
});

test('slice 3 has six activities in each of its three lessons, in the stated kinds', () => {
  assert.deepEqual(activitiesForLesson(G4_STAFF).map(a => a.kind), Array(6).fill('staff-read'));
  assert.deepEqual(activitiesForLesson(G5_STRESS).map(a => a.kind), Array(6).fill('stress-id'));
  assert.deepEqual(activitiesForLesson(G5_TWO).map(a => a.kind), Array(6).fill('two-line-read'));
  assert.equal(STAFF.length + STRESS.length + TWO_LINE.length, 18);
});

test('staff-read: modes per lesson, valid positions, choices distinct with a neighbour, place asks only unique names', () => {
  const modes = STAFF.map(a => a.mode);
  assert.deepEqual(modes, ['name', 'name', 'line-or-space', 'place', 'place', 'clef']);
  for (const a of STAFF) {
    assert.ok(Number.isInteger(a.pos) && a.pos >= 0 && a.pos < STAFF_POSITIONS, `${a.id}: pos`);
    if (a.mode === 'name') {
      const c = a.choices!;
      assert.equal(c.length, 4, `${a.id}`);
      assert.equal(new Set(c).size, 4, `${a.id}: choices repeat`);
      assert.ok(c.every(i => Number.isInteger(i) && i >= 0 && i < SOLFEGE.length), `${a.id}`);
      assert.equal(c[a.answer!], solfegeAt(a.pos), `${a.id}: answer is not the note's name`);
      const near = [a.pos - 1, a.pos + 1].filter(p => p >= 0 && p < STAFF_POSITIONS).map(solfegeAt);
      assert.ok(c.some((i, k) => k !== a.answer && near.includes(i)), `${a.id}: no line/space mix-up among the wrong names`);
    }
    if (a.mode === 'place') assert.ok(UNIQUE_POSITIONS.includes(a.pos), `${a.id}: asks a name that sits at two positions`);
  }
  assert.equal(new Set(STAFF.filter(a => a.mode === 'place').map(a => a.pos)).size, 2, 'the two place items ask different notes');
  assert.deepEqual([...CLEFS], ['treble', 'bass', 'reversed']);
});

test('stress-id: three hear and three read over 2, 3 and 4 beats, each key follows the accent rule', () => {
  assert.deepEqual(STRESS.map(a => a.mode), ['hear', 'hear', 'hear', 'read', 'read', 'read']);
  for (const a of STRESS) {
    assert.ok(a.beats === 2 || a.beats === 3 || a.beats === 4, a.id);
    assert.ok(a.tempo >= 60 && a.tempo <= 100, a.id);
    const ok = (acc: readonly number[]) => isStrongStress(acc, a.beats) || isDelayedStress(acc, a.beats);
    assert.ok(ok(a.accents), `${a.id}: accents are neither strong nor delayed`);
    if (a.mode === 'hear') {
      assert.ok(a.other && ok(a.other), `${a.id}: other`);
      const cards = [a.accents, a.other!];
      assert.notDeepEqual(cards[0], cards[1], `${a.id}: both cards stress the same beat`);
      assert.ok(isDelayedStress(cards[a.answer], a.beats), `${a.id}: the answer card is not the delayed one`);
      assert.ok(isStrongStress(cards[1 - a.answer], a.beats), `${a.id}: the other card is not the strong one`);
    } else {
      assert.equal(a.other, undefined, a.id);
      assert.equal(a.answer === 1, isDelayedStress(a.accents, a.beats), `${a.id}: key disagrees with the drawn accent`);
    }
  }
  const beats = (m: string) => STRESS.filter(a => a.mode === m).map(a => a.beats).sort();
  assert.deepEqual(beats('hear'), [2, 3, 4]);
  assert.equal(new Set(STRESS.filter(a => a.mode === 'hear').map(a => a.answer)).size, 2, 'hear answers use both cards');
  assert.ok(STRESS.some(a => a.mode === 'read' && a.answer === 0) && STRESS.some(a => a.mode === 'read' && a.answer === 1));
});

test('two-line-read: every bar fits, four choices that all sound different, a valid answer', () => {
  for (const a of TWO_LINE) {
    assert.ok(barFits(a.top, a.sig), `${a.id}: top does not fill the bar`);
    assert.ok(sounded(a.top).length >= 2, `${a.id}: top has too few notes to follow`);
    assert.equal(a.choices.length, 4, a.id);
    a.choices.forEach((c, i) => assert.ok(barFits(c, a.sig), `${a.id}: choice ${i} does not fill the bar`));
    assert.ok(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < 4, a.id);
    const keys = a.choices.map(soundKey);
    assert.equal(new Set(keys).size, 4, `${a.id}: two choices sound the same`);
    assert.ok(sounded(a.choices[a.answer]!).length >= 1, `${a.id}: the played line is silent`);
  }
  assert.deepEqual([...new Set(TWO_LINE.map(a => a.sig.beats))].sort(), [2, 3, 4]);
});
