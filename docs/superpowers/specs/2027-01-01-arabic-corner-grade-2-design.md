# The Arabic corner, slice 5: Grade 2 spelling and grammar rules (لغتي)

Status: design, approved in chat 2027-01-01 (scope and the "words are ours, not the book's" caveat were decided by the
owner). Follows the Islamic corner's Grade 2 slice (`2026-12-28-islamic-corner-grade-2-design.md`): the same
method (grade-aware table, a Grade 1 / Grade 2 switch on the hub, clips voiced later and shipped silent), applied to
the corner «لغتي».

## What this slice adds

The Grade 2 book اللغة العربية لغتي (catalogs `g2ArabicSem1.ts` / `g2ArabicSem2.ts`, JSON `data/iqra_curriculum_g2_arabic_sem1|2.json`)
is **title-only in the repo**: all 50 lessons have an empty `main_idea_ar`, `objectives` and `vocabulary`, and no unit
prints a general idea. There are no book sentences to copy, so the rule the Islamic slices used («every sentence is a
piece of the book's own main idea») cannot apply here.

What the titles do give is one **rule per «أَكْتُبُ» lesson**, five in each semester:

| Semester | Lesson | Rule (from the title) |
| --- | --- | --- |
| 1 | u1_l4 | اللام الشمسية واللام القمرية |
| 1 | u2_l4 | هذا، هذه |
| 1 | u3_l4 | همزة الوصل وهمزة القطع |
| 1 | u4_l4 | الألف في نهاية الكلمات |
| 1 | u5_l4 | التاء المربوطة والهاء في آخر الكلمة |
| 2 | u6_l4 | همزتا الوصل والقطع |
| 2 | u7_l4 | الألف التي تُلفظ ولا تُكتب (ذلك، لكن) |
| 2 | u8_l4 | التنوين |
| 2 | u9_l4 | الألف التي تُلفظ ولا تُكتب (الله، الرحمن، إله) |
| 2 | u10_l4 | الفاصلة وعلامة التعجب |

That is **10 lessons and 60 activities** (six each), built beside Grade 1's. The other 40 lessons (listening, speaking,
the story to read, «أَبْنِي لُغَتِي») are left to the book: their text is not in the repo, and the story lessons would
need the story. Grade 1 left its listening and speaking lessons out for the same reason.

Lesson ids are the catalogs' own (`g2ArabicSem1LessonKbId`, `g2ArabicSem2LessonKbId`), never derived from a title.

No schema, API, migration, native module or `EXPO_PUBLIC_*` key. Progress stays on the device. A web deploy plus an OTA
update, no `app.json` `version` bump.

## The honest limit

The example words, the sentences and the one-line reminder for each rule are **ours**. They are not the book's, and a
child may meet a different word in the book's own exercise. The tests check what a machine can check (below); the rest
is for a teacher to read before the corner is relied on, and the PR body and status log say so.

## Content: one table, activities built from it

A new row kind in `lib/curriculum/src/arabic/`: `RuleRow = { kind: 'rule', grade: 2, key, lessonId, family, reminder, items }`.
`family` names the rule, and `items` are explicit and hand-written (about eight per lesson, six are used):

| family | An item is | Machine check in the test |
| --- | --- | --- |
| `lam` | a word with «ال»; the child says شمسية or قمرية | the answer must equal the first letter after «ال» in the sun-letter set |
| `this` | a noun; the child picks هذا or هذه | the answer must match a hand table of nouns and their gender; a noun ending in ة takes هذه |
| `hamza` | a word; وصل or قطع | a وصل word starts with a bare ا, a قطع word with أ or إ; the two lists are disjoint |
| `alif-end` | a word; two spellings that differ only in the final ا / ى | the choices differ in the last letter only |
| `ta-ha` | a word; two spellings that differ only in the final ة / ه | the choices differ in the last letter only |
| `alif-silent` | a word; the spelling with and without the extra ا | the wrong choice is the right one with an ا inserted |
| `tanween` | a stem; the form carrying the asked tanween mark | the choice carries exactly the asked mark |
| `punct` | a sentence; the right mark (، or !) | hand-checked only (no machine check) |

Every family's **answer is fixed in the table, never inferred at run time**; the test derives it independently where it
can and fails on a disagreement. A word used as a right answer is fully vowelled, and the test rejects a wrong choice that
equals a right one anywhere in the same lesson.

**One activity kind, one view.** A new `rule-pick` activity: `{ kind: 'rule-pick', id, lessonId, family, prompt, choices, answer }`
(two or three choices), drawn by one `RuleView` on top of the existing `ChoiceFrame`. The lesson screen first shows the
rule's reminder («تَذَكَّرْ») once. Choice order is a pure function of the activity id (`orderFor`), as in Grade 1.
Activity ids are `g2-<key>-rule-pick-N`; Grade 1's stay `g1-…`.

**Grade 1 must not change.** A fingerprint test pins Grade 1's activities (ids, choices, answers) byte-identical before and
after, as in the Islamic slice.

## The hub

The hub (`app/curriculum/arabic/index.tsx`) gets a Grade 1 / Grade 2 `SegmentedControl` like the Islamic hub, with the three
lessons learned from its review built in from the start:

- the remembered grade (`@iqra_arabic_grade_v1:<accountId>`, a pure helper in `services/arabic/grade.ts`) never overwrites a
  tap made before it loads (`userPicked` ref), and the list is not drawn until the stored grade is known (no Grade 1 flash);
- the «sounds will be added» note follows the **selected grade** and the gate, not the whole gate;
- a choice speaker is drawn only when **every** choice of the activity has an approved clip, so a missing clip can never
  mark the answer.

`ARABIC_LESSONS` gains `gradeId`; the hub filters by it. Lesson titles come from the KB by lesson id, as today.

## Audio

The clip plan (`audioPlan.ts`) gains the spoken strings of Grade 2: the prompt word or sentence and each choice (kind
`word`, or `sentence` for the punctuation lesson; max speech 12 s). Slugs stay `a` + FNV-1a of the exact vowelled text.
Clips are **not** voiced in this slice's first PR: the gate `ARABIC_AUDIO_REVIEWED` is unchanged, so everything is silent,
and the voicing, ear review and gate update follow as the Islamic slice did (one take per clip, owner approves by ear).

## Tests

- `lib/curriculum`: 60 Grade 2 activities, ids unique; the Grade 1 fingerprint; every family's machine check; no wrong
  choice equals a right one in its lesson; every row's `lessonId` resolves in the KB and belongs to grade-2 Arabic.
- `artifacts/mobile/services/__tests__`: the grade helper (parse, key), the hub source (grade switch, `userPicked`, note per
  grade, no flash), the speaker rule (all-or-none), the lesson screen handles `rule-pick`, no `palette` import.
- A «ما الجديد» entry, dated the merge day, says Grade 2 is there; it names sound only once clips are approved.

## Out of scope

Recording the clips, the listening / speaking / reading / «أَبْنِي لُغَتِي» lessons, handwriting, pictures, Grade 3,
and any claim that the words match the book's own exercises.
