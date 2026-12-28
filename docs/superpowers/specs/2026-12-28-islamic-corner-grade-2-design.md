# Islamic education corner, slice 2: Grade 2, book sentences only

Slice 1 (`2026-12-27-islamic-corner-slice-1-design.md`, PR #1797) built the machinery and shipped Grade 1: a table
of hand-checked rows, a pure activity builder, thin React views, an ear-reviewed clip pipeline behind a gate.
This slice adds the Grade 2 lessons to the same corner with the same rule. Read the slice 1 spec first; this one
lists only what changes.

## The rule is unchanged

**Every sentence a child reads or hears is a contiguous piece of a lesson's printed main idea**
(`main_idea_ar` in `lib/curriculum/src/data/iqra_curriculum_g2_islamic_sem{1,2}.json`), with the book's own vowel
marks. No hadith, dua or verse wording is added. The four «الحديث الشريف» lessons are in scope because their
main idea is the book's own sentence *about* the hadith, not the hadith's wording. A child is never shown a false
religious statement: every wrong choice is a true clause of another Grade 2 lesson, or a single word shown only as
an option.

## Scope

In: the **17 non-surah lessons** of Grade 2 (24 lessons carry a main idea; 7 are surah lessons and stay with the
Quran corner), both semesters.

- Semester 1 (9): u1_l1 أركان الإيمان, u1_l2 فضل تلاوة القرآن الكريم, u2_l2 الصادق الأمين,
  u2_l3 الحديث الشريف: محبة الوالدين, u3_l2 الله الرزاق, u3_l3 أعمال الوضوء, u4_l1 أختي,
  u4_l2 الحديث الشريف: الصدق, u4_l3 نظافة منزلي.
- Semester 2 (8): u1_l1 من أسماء الله الحسنى: القادر, u1_l3 الصلوات الخمس, u2_l2 مهنة سيدنا محمد ﷺ قبل البعثة,
  u2_l3 الحديث الشريف: حسن الجوار, u3_l2 حسن الخلق, u3_l3 الصداقة, u4_l2 الحديث الشريف: إتقان العمل,
  u4_l3 احترام المعلم.

Out: Grade 3, the 7 surah lessons, hadith/dua text written by us, pictures. Lesson ids come from
`g2IslamicSem{1,2}LessonKbId(key)` (`lib/curriculum/src/catalogs/g2IslamicSem*.ts`), never from a title.

## What changes in the data

- Every row and activity carries its grade. `IslamicRow` gains `grade: 1 | 2` (Grade 1 rows are not edited
  beyond that field); activity ids for Grade 2 are `g2-isl-<key>-<kind>-N`, Grade 1 ids stay `g1-…`. Lesson ids,
  unit numbers and titles are looked up per grade. `ISLAMIC_LESSONS[].gradeId` becomes `'grade-1' | 'grade-2'`.
- Choices never cross grades: distractor titles and clauses come only from the same grade's lessons, and
  `CONFLICTS` is per grade (a pair is `['g2:s1:u2_l2', 'g2:s2:u3_l2']`; Grade 1 pairs are renamed to match).
- **Longer sentences, shorter cuts.** Grade 2 main ideas run to 180 characters. Each row is cut at the book's own
  commas, conjunctions (وَ), relative pronoun (الَّذي) and «؛» into clauses a child can hold, each an exact
  substring (the slice 1 test checks it). Nine of the 17 sentences have no comma or «؛» (55–117 characters,
  e.g. أعمال الوضوء, أختي, نظافة منزلي). Such a row is cut at a conjunction or relative pronoun only where both
  pieces still stand on their own as a phrase; otherwise it keeps the sentence **whole as its one clause** and the
  lesson repeats its prompt across kinds. That is the accepted limit from slice 1, now stated per lesson in the
  status log (the row-writing task counts them); a row is never cut mid-phrase just to make two pieces.
- **No `steps` in Grade 2.** No Grade 2 main idea names an ordered sequence (the Wudu lesson's main idea says only
  that wudu has actions), so every row takes the third `lesson-clause` and there are no order activities. The
  `order` kind and `steps` stay in the engine for later grades.
- `generic` and `cloze` work as before. A cloze word is a single word of the clause; its two wrong words come
  from other Grade 2 lessons and cannot complete the clause. Lessons whose sentences share a frame or a theme
  go in `CONFLICTS` so a wrong choice is never also right. Known candidates, to be confirmed by dumping all 102
  activities before the row task is called done: the «حَثَّنا / دَعانا سَيِّدُنا مُحَمَّدٌ … عَلى …» hadith
  lessons (s1:u4_l2, s2:u2_l3, s2:u4_l2), the الصدق/الأمانة pair (s1:u2_l2, s1:u4_l2), the parents/sister/teacher
  respect lessons (s1:u2_l3, s1:u4_l1, s2:u4_l3), and the two الخلق lessons (s2:u3_l2, s2:u3_l3). Slice 1's review
  found four such misses after the fact; this slice dumps and reads every choice set first.
- A transcription oddity in the book's own text («كَبيرٍ» without «دَوْرٍ» tanween in s2:u4_l3) is copied as
  printed and listed in the status log as a thing for the owner to check against the print; it is not corrected
  from memory.

17 rows × 6 = **102 activities**.

## Screens

The corner stays `/curriculum/islamic`. The hub gains a **Grade 1 / Grade 2** switch (the existing
`SegmentedControl`) above the unit groups; it shows the grade the child last opened (kept in the same
AsyncStorage as progress, default Grade 1). The lesson screen, the views, colours, stars and progress are
reused; progress is keyed by lesson id, so Grade 1 progress is untouched. New locale keys (ar/en parity, no
«اقرأ»): the two grade labels and one accessibility label for the switch. The page header keeps the neutral title
on clause-to-lesson questions (slice 1 fix).

## Audio

New clips only: every Grade 2 clause, lesson title and cloze word (about 70 after dedupe; the plan test prints the
exact number). Same voice «Mahmoud - Arabic Teacher», model `eleven_v3`, one take each, slowed 15%, same
processing and hash-bound ear review. The slug rule is unchanged (`'i'` + 8 hex FNV-1a of the exact text), so a
phrase identical to a Grade 1 one is the same clip and is not voiced twice. Grade 2 spells the formula
«صَلّى» (alef maqsura, six lessons) where Grade 1 wrote «صَلَّى», so those clips are new text and new clips.
**One clip containing the formula is voiced and listened to first**, before the rest are spent. The gate keeps both grades' approved slugs; nothing new plays until the owner
approves it. Clips over the 12 s ceiling are reported, not trimmed.

## Shipping

«ما الجديد» entry `islamic-corner-grade-2` (roles teacher and student, route `/curriculum/islamic`, dated the day
it merges), a status-log entry at the top of `docs/status-log.md`, draft PR, merge and the production OTA each on
the owner's go-ahead. No native change, no schema change, no API change, no `EXPO_PUBLIC_*` change.

## Testing

Curriculum: the slice 1 row rules for both grades (substring, cloze, generic), grade-isolated choices (no
Grade 1 text ever offered in Grade 2 and the reverse), per-grade `CONFLICTS`, 17 × 6 = 102 Grade 2 activities and
114 + 102 = 216 in all, unique ids, no activity whose choices repeat, every plan slug unique and the gate equal
to the plan. Mobile: hub grade switch (source-reading test), gate, the corner guards. A browser check of the hub
switch and one lesson per kind in each grade, with the gate open.

## Known limits

Not tested on a real phone. Clause cuts and cloze choices are mine and need the owner's or a teacher's eye against
the printed book; nine lessons keep one whole clause and repeat prompts; no pictures; no hadith or dua wording;
Grade 3 and the surah lessons are later slices.
