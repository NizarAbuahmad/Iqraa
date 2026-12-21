# «أكاديمية إقرأ» — the Iqrra Academy for teachers — design

2026-12-03. **Status: approved by the owner; being built on `claude/trusting-pascal-5kx9mh`.**

## Why

A teacher should have one place that teaches how to use Iqrra well: what each tool is for, the steps, and the
insights that decide whether the result is good. Examples: pick the exact lesson, read every answer key, and know
what «تم التحقق» and the live/demo badge mean. What exists today is scattered and only answers questions already
asked:

| Surface | What it does | Where |
| --- | --- | --- |
| Help center «كيف أستخدم إقرأ؟» | 18 Q&As and a video shelf that is still empty | `app/faq.tsx`, `services/faqContent.ts`, `services/helpVideos.ts` |
| First-run tour | *where* things are, once | `services/tour.ts` |
| «ما الجديد» | what changed recently | `services/whatsNew.ts` |
| Chat "how do I…" | one answer to one question | `services/appHelp.ts` (`how*` keys in `i18n.ts`) |

None of these is a course a teacher can work through from start to finish.

## Decisions taken with the owner

- **Audience:** teachers only. A student or parent never sees the Academy. `/academy` is not in
  `NON_TEACHER_ROUTES`, so the root layout bounces them.
- **Lesson form:** short read cards (a summary, 3–5 steps, 1–3 tips). Each ends with «جرّبها الآن», which
  opens the real tool on the teacher's current lesson. A help video plays where one exists.
- **Progress:** per account, on the device (AsyncStorage), like the tour and «ما الجديد». No schema, no API
  route. Progress does not follow a teacher to a new device; that was accepted.
- **Entry points:** a row in Profile, and a "next lesson" card on Today.

## Design

### Content: `artifacts/mobile/services/academy.ts` (pure, so `node --test` can load it)

`ACADEMY_TRACKS` (5) and `ACADEMY_LESSONS` (14). Each lesson has:
- a stable `id` (the progress key and the analytics key, never renamed)
- `track`
- `titleKey`, `summaryKey`, `stepKeys` (3–5) and `tipKeys` (1–3), all i18n keys in both languages
- a `concept` for its icon and colour (`CONCEPTS`)
- either a `toolId` (a **visible** catalog tool) or a `route`, for «جرّبها الآن»
- an optional `videoId` from `HELP_VIDEOS`
- `minutes` of reading

`academyProgress(done)` gives `{ done, total, next }`. `next` is the first unfinished lesson in catalog order.

Copy rules:
- Lesson copy speaks to the teacher in the second person, as the chat's `how*` answers do. Those answers are the
  checked source of each step.
- Every «»-quoted button name is the current i18n string.
- The brand is «إقرأ».
- No emoji.
- A tip says only what the code does. Each tip names its source in a comment next to its key.

### Curriculum v1

| Track | Lessons |
| --- | --- |
| ابدأ هنا | Today and the exact lesson · your classes and «رمز الربط» · saving, «ملفاتي» and exporting |
| حضّر درسك | lesson plan · slides · worksheet · class activity |
| قيّم طلابك | quiz paper · evaluations: publish and share · results: marking, «لوحة النتائج», releasing results |
| تواصل | homework · parent message and messaging |
| استخدم إقرأ بذكاء | the AI badges and «تم التحقق» · fix, regenerate, report · games and live challenges |

### Storage: `services/academyStorage.ts`

Shaped like `whatsNewStorage.ts`:
- `@iqra_academy_done_v1:<userId>` holds a JSON array of lesson ids.
- `@iqra_academy_card_off_v1:<userId>` is set when the Today card is dismissed.
- Reads fail **closed**: a broken store reads as `'all'` and "dismissed", so nothing nags. The screens then
  show no progress at all — no ticks, no «أنهيت الأكاديمية» — and a tick writes nothing, so it cannot overwrite a
  list it could not read.

### Screens

- `app/academy/index.tsx`: the header used by «ما الجديد» and the help center (back button, `IconTile`,
  title), a progress bar, and the tracks as sections. Lesson rows lead with `IconTile` and wear a filled
  `checkmark-circle` when done. *Change from the approved plan:* it uses that header, not a `Band`. Every help
  screen uses it, and a `Band` under the status bar would bring the `useLightStatusBar` contract in for no gain.
- `app/academy/[id].tsx`: the summary, numbered steps, and tip cards (`bulb` Ionicons). Then the video card if
  the lesson has one, «جرّبها الآن», and «تمّ، الدرس التالي». Pressing either button marks the lesson done.
- «جرّبها الآن» takes its params from `toolParamsFor(active, lang)`, a pure helper in
  `services/lessonPrep.ts` extracted from `useTodayLesson`. A tool is never opened with a bare `topic` (the
  subject-index trap). With no current lesson, the tool opens on its own pickers. Going home (`/(tabs)`) pops
  back to the tabs with `dismissTo` (`academyNavMode`); a push would mount a second Today.
- The two buttons act once per tap: a second tap while saving is ignored.
- Finishing the last lesson celebrates once, on the crossing (`academyCrossing` in `services/academy.ts`,
  decided before the write, false before the store is read). That makes a sixth moment in
  `celebrateMoments.test.ts`.

### Entry points

- **Profile:** «أكاديمية إقرأ» above «كيف أستخدم إقرأ؟», for teachers only.
- **Today** (phone): a dismissible card naming the next lesson. It is hidden when every lesson is done, when the
  card was dismissed, or when the store could not be read.
- **Help center:** a link row at the top for teachers.
- **«ما الجديد»:** an `academy` entry for teachers, dated the merge day.
- **Usage areas:** `academy` is appended to both lists, the mobile one and the API one.
- **Analytics:** `academy_lesson_opened`, `academy_try_it` and `academy_lesson_done`, each with `{ id }` only.

## Not in v1

- Server-side progress, or admin visibility of progress.
- Quizzes at the end of a lesson.
- Tracks for students or parents.
- Lessons that detect real usage to mark themselves done.
- Recorded videos. The `videoId` slot is there, and the shelf is still empty.

## Tests

`services/__tests__/academy.test.ts` checks that:
- every key exists in both languages, with 3–5 steps and 1–3 tips
- ids are unique, and every track has a lesson
- every `toolId` is a visible catalog tool and every `route` is a real `app/` screen
- every `videoId` is in `HELP_VIDEOS`
- `academyProgress` behaves at its edges
- the copy has no emoji and the brand spelling is «إقرأ»
- `/academy` stays teacher-only
- `toolParamsFor` carries the lesson's picker indices and id
