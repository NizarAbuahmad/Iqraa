# Skills Corner boards: something for the class to do

2026-12-25. **Status: design approved by the owner in chat; built on `claude/sharp-rubin-shpqlv`.** Follows
[`2026-12-04-skills-corner-design.md`](./2026-12-04-skills-corner-design.md), whose content rules still hold
(fixed hand-written text, no «تم التحقق», one planted mistake).

## Why

The owner opened the corner and could not tell what it was for. The shelf was twelve look-alike cards under two
rows of filters; a routine opened on a page of teacher notes; and the only thing anyone could tap was
«أظهر الإجابة».

## What changed

**Shelf.** The intro says what to do. «اكتشف خطأ الذكاء الاصطناعي» is a large card whose first example works right
there. The other eleven sit under «التعامل مع الذكاء الاصطناعي» and «مهارات لا يعوّضها» (`SKILL_FAMILIES`), and a
card says what the class does («صوّتوا ثم تحقّقوا»). The filter chips are gone. The subject one never removed a
card, because every routine must have an example in both subjects.

**Routine.** Opens on the board. Notes are behind «دليل المعلم». There is a countdown (`timerSeconds`), full screen
on wide web windows, and a subject choice that narrows the *examples*, where it does something.

**Boards.** Each example carries `aiSolution` or a `board` (`lib/curriculum/src/skills.ts`), one kind per routine:

| Kind | Routines | The class |
| --- | --- | --- |
| find (`aiSolution`) | find-ai-mistake | taps the wrong step |
| `vote` | does-it-make-sense, claim-evidence | raises hands; the teacher taps in the counts |
| `sort` | help-or-replace, share-and-cite | puts each item in a box |
| `pick` | odd-one-out | picks one and defends it |
| `ideas` | the other six | works on paper; the model answer appears a part at a time, with a tally where ideas are counted |

Rules worth keeping:
- A step *after* the planted mistake is never called right: «الخطأ بدأ قبل هذه الخطوة» (`stepVerdict`).
- A vote routine must have both answers among its examples, or a class learns to say no every time. Both did.
- An odd-one-out option with no reason of ours says «من يجد سببًا مقنعًا لهذا؟», not that it is wrong.
- The tap, vote and sort routines have at least four examples, two per subject. Ten were added.

## Out of scope

Students answering on their own phones (step 2: it would reuse the live game's join code), saving anything a class
did, more subjects or grades.
