# Iqraa — Current Status

> Short on purpose: what is true **right now**, and what is open. The story of how
> each feature got here — what was built, what was and was not verified, the known
> limits — is in [`docs/status-log.md`](./docs/status-log.md). Older audits live in
> `docs/archive/` — historical snapshots, do not act on them.

_Last verified: 2026-10-22, **by command** against production and the repo — not carried
over from older text. Lines marked **(notes)** come from session notes and were not
re-checked that day._

## What Iqraa is

Arabic-native AI teaching assistant for the Jordanian national curriculum
(Grade 10 math + chemistry first). Teachers get a full lesson journey —
objectives → warmup → activity → practice → worksheet → exit ticket — not just
generated text. Differentiators: curriculum-anchored content, SymPy-verified
math answer keys (`artifacts/math-verifier`), RTL/Arabic-first UX.

## Production right now

Checked 2026-10-22:

- **API** `iqraa-api` and **web** `iqraa-web` (Cloud Run, europe-west1, project `iqraa-auth-507315`; Cloudflare
  Pages), as of 2026-12-06 18:43 UTC: commit `523286d` (#1622, the fishbowl activity), deployed by Deploy run
  1087, whose migrations, `iqraa-api` and `iqraa-web` jobs finished green. The verifier last shipped in 1073
  (`3c47a55`, #1609). Both change several times a day; the Deploy workflow's run list is the live answer. Read
  from the runs' job lists; not read from
  `/api/healthz/version` by hand, `app.iqrra.com` was not loaded to see the served commit, and the revision
  name and traffic split were not read. The web had stopped deploying: runs 1068 (#1597) and 1069 failed
  («Pages only supports files up to 25 MiB in size»). #1609 split the ready-made sheets out of the entry
  bundle (25.05 → 21.8 MiB), and `scripts/check-web-bundle-size.mjs` now fails a PR whose build has a file
  over 23 MiB. #1620 keeps the web export's Arabic as UTF-8 instead of `\u06xx` escapes (`metro.config.js`):
  the entry went from 21.99 to 14.99 MiB in run 1080, and #1621 (part of `appHelp` behind `import()`) took it
  to 14.60 MiB in run 1087 («The web bundle keeps
  Arabic as UTF-8» in the log).
- **Site assistant «اسأل إقرأ»** (checked 2026-10-26 by command): `POST /api/site/ask` is live
  and the widget is on `www.iqrra.com` (`Site_Iqra`). The three starter questions are answered from
  fixed answers (`source: "curated"`); anything else goes to the AI path, capped by
  `SITE_BOT_BUDGET_USD_DAILY` (unset until 2026-10-27, then set to `1` a day by the owner, revision
  `iqraa-api-00445-4fm`, read back as `1`; **`deploy.yml` sets it to `0.3` from 2026-11-03**, so it reads
  `0.3` once the first deploy after that merge has run) and counted in `AI_BUDGET_USD`. See «`اسأل إقرأ` is live on iqrra.com» in the log.
- **Math verifier** `iqraa-verifier`: `/api/healthz/verifier` answers `ok`, self-test `pass`.
- **Web app** `app.iqrra.com` (Cloudflare Pages): 200. **Landing** `iqrra.com` (separate repo
  `Site_Iqra`, Vercel) answers 308 to `www.iqrra.com`, which is 200.
- **Database:** Neon Postgres, **Launch plan since 2026-10-23** (was Free: 100 compute-hours a
  month, 30.92 used, after which Neon suspends the compute), autoscaling 0.25-0.5 CU, scale to
  zero on, $10 spend alert — see «Neon leaves the Free plan before launch» in the log and the
  first item under *Open*. The schema deploys as migrations (19 files in
  `lib/db/migrations`, `0018` applied by deploy run 801 on 2026-10-25); `verify-schema` runs before every API deploy.
- **Live config** (plain env on the service): `AI_LIVE_MODE=true`; models `gpt-5.4-mini`
  for generation and for chat; **`AI_MODEL_DOCUMENTS=claude-sonnet-5-5` is set** (read back by the
  owner on 2026-11-21, with `ANTHROPIC_API_KEY` attached from Secret Manager), so lesson plans,
  worksheets, quizzes, slide decks and student lesson explanations are written by Claude. Since
  2026-11-21 an expired key or empty balance on either provider switches the request to the other
  one, logged as an error: every pooled generation (`generateContent`), and — through
  `lib/aiComplete.ts` — chat (streamed or not), exam generation, worked steps, the photo-marking
  scans, prompt-slides questions, the whiteboard solver and the verified-derivative path. The
  backup of an OpenAI model is `AI_MODEL_DOCUMENTS` (Claude Sonnet 5.5), of a Claude model the
  OpenAI generation model; no new variable. Only the public site assistant (`siteAsk`) has none
  («A dead key now switches provider» in the log); budgets `AI_BUDGET_USD=100` (raised from 50 by the
  owner on 2026-11-20, revision `iqraa-api-00551-pzt`, read back as `limitUsd: 100` from `/api/healthz/ai-budget`; it is
  set on the service, not in `deploy.yml`, and deploys keep it), per user `1`, per
  student `0.20` (a system admin can give one account its own limit on the admin Users screen —
  `users.ai_budget_usd`, optionally ending after `ai_budget_until`; deploys do not reset it; two of the owner's
  accounts have $20 since 2026-11-20); `STUDENT_ACCOUNTS=true`; `MASTERY_GATE=true`. **These caps are the app's own
  tracking, not money:** the OpenAI account must hold the credit. On 2026-11-20 its balance ran out and every live
  call failed while the app showed sample content (see «OpenAI credit ran out» in the log). Since the
  2026-11-27 review fixes, a provider account error and spend at 80%/100% of `AI_BUDGET_USD` push and email
  every `system_admin` (deduplicated across instances); no real alert has been sent yet.
- **Credentials:** 11 are Secret Manager references, 18 are plain config. Rotation:
  [`docs/deploying.md`](./docs/deploying.md), «Rotating a secret».
- **Mobile:** `app.json` version `1.7.0` (bumped 2026-12-06 for `@react-native-firebase/analytics`'s native
  module, «Firebase Analytics in the Android app» in the log), so `main`'s OTA runtime is `1.7.0` and a phone
  on a 1.6.0 binary gets no OTA from `main` until it installs 1.7.0. **Latest production build (2026-12-11):
  1.7.0, versionCode 17**, EAS build `1a398f31-4a8e-4f77-8e65-7c44b5755da6`, from `main` at `9fca38af`, the first build with the
  Indigo and coral palette (Mobile Android build run 13, success); uploaded to Google Play as a draft release
  (Mobile Android submit run 7, «draft release», success) and **live on Google Play since 2026-12-13 11:53**, seen in Play
  Console («Available on Google Play», version code 17, Play submission 24, «Production, Store Listing», Published), with
  Arabic and English release notes and five new phone screenshots in both store listings. Managed publishing is off for the
  app, so saved Console changes are sent on their own once Play's quick checks pass, with no «send for review» click. The
  new Indigo and coral **feature graphic** (1024×500, both languages) was saved on 2026-12-18 and sent as Play submission 25
  («Store Listing», **In review** when last read); it is not confirmed live. It replaces versionCode 16 (2026-12-07,
  `1445a28c-d36c-4a21-8172-e852f2932740`, built before the palette change), which went to Play as a draft on 2026-12-08
  (submit run 5) and was **published through Play Console on 2026-12-09 20:10** (Play submission 23), not left as a draft;
  a «send for review» run for it (run 6) failed with «This version code was already uploaded», nothing was sent.
  Whether phones have updated is not known from here (Play showed 672 installs on the production track).
  Before that, `1.6.0` (bumped
  2026-10-29 for PostHog session replay's native module). **Previous production build (2026-11-21): 1.6.0, versionCode 15**, EAS build
  `735f7858-a355-486c-be10-5c4bf999b62c`, from `main` at `de31781` (Mobile Android build run 11), **sent
  to Google Play for review** (Mobile Android submit run 4, «send for review», success). Google's review
  outcome and the rollout were not checked. Earlier 1.6.0 production builds: versionCode 12 (2026-11-13)
  and two on 2026-11-14, submitted to Play (submit runs 2–3). Which version is on users' phones is not
  known from here: a phone still on 1.5.0 gets no OTA from `main`, whose runtime is 1.6.0 (CLAUDE.md,
  «`app.json`'s `version` is the OTA compatibility key»). OTAs reach the `production` channel only when
  published by hand (`mobile-update.yml`, `branch=production`); the latest is from `3b73416` (taps
  tracked on the library picks under a finished material, #1605, after #1604, the math-practice fix #1593 and
  homework instant feedback #1594), published by run 1267 on 2026-12-04; its log reads «Branch production», «Runtime
  version 1.6.0». `preview` is published by every merge to
  `main` on its own.
- **The AI chat «اسأل إقرأ» is hidden** (`IQRA_CHAT_ENABLED = false` in
  `artifacts/mobile/services/features.ts`, #1535): on the web since deploy run 1022 and on 1.6.0 phones since
  production OTA run 1207, both 2026-11-23. `/iqra` only hosts the change-lesson sheet; the chat's API route is
  untouched and still answers direct calls. Set the flag to `true` to bring it back («The AI chat «اسأل إقرأ» is
  hidden from the app» in the log).
- **Every shipped build uses live AI.** `EXPO_PUBLIC_DEMO_MODE=false` is set for Android
  (`eas.json`, `mobile-update.yml`) and, since 2026-10-16, for the web build (`deploy.yml`).
  The code default in `demoMode.ts` is still demo mode; do not flip it without a decision
  (see «Strategy» in the log, which describes the older demo-only setup).

## How a change reaches production

- `main` is merge-only and the only branch that deploys. A merge runs: production
  migrations → schema check → API and verifier → web, and the web job is skipped if an
  earlier one failed ([`docs/deploying.md`](./docs/deploying.md)).
- Required checks on `main` (read from GitHub 2026-11-01): `typecheck + tests`, `row-level security`
  and `teacher to student smoke test` (the browser test in `e2e/`: teacher → exam → student →
  results; made required 2026-11-01 after its last 100 runs on PRs and `main` all passed). Also run
  on every PR, not required: `migrations match schema`, `math verifier`,
  `destructive migrations acknowledged`.
- Workflows: ci, deploy, deploy-rerun-stalled, destructive-migration-ack, e2e, mobile-build,
  mobile-build-gradle, mobile-submit (Play upload, added 2026-11-13; needs the `PLAY_SERVICE_ACCOUNT_JSON`
  secret — `docs/deploying.md`, «Submitting to Google Play»), mobile-update, provider-eval, rls-neon-rehearsal, schema-check.

## Open

- 2026-11-27 — Grade 10 physics book figures have drafted explanations (S1 32, S2 64, one skipped) that show on no slide until a teacher approves them; next are the review page, the teacher's review, running `applyFigureReviews.ts`, then PR 2 with the approved notes, the PDF/PowerPoint caption fix (line break kept, taller caption boxes) and «ما الجديد» («Physics book figures can carry a teacher-approved explanation…» in the log)
- 2026-11-13 — Grade 3: Arabic S2, maths S2 and science S2 book pages corrected (re-pointed on `main` at the images already in the bucket); no Grade 3 book text is extracted, so live generation has no book passages for Grade 3; Grade 5 social S1/S2 and Grade 8 Arabic S2 lessons whose right pages sit inside another lesson's images were withdrawn and could be re-pointed the same way («Grade 3 review…» in the log)
- 2026-11-13 — Grade 10 checked against its books and corrected; history, civics and art text now grounds live prompts (it never did); vocational S1 added; what is left needs the PDFs or a book (PE S2, financial literacy S2, vocational S2, the «حل معادلات خاصة» figures to map and upload) and the same English word-list fix for Grade 9 («Grade 10 checked against its books, and corrected» in the log)
- 2026-11-13 — Grade 9 checked against its books and corrected; what is left needs the PDFs (nccd.gov.jo does not answer from cloud sessions): figures for 16 books, book pages for art / vocational / history S2, two missing download links, and a page check of the 11 books with no extracted text («Grade 9 checked against its books, and corrected» in the log)
- 2026-11-13 — Grade 10 audit: book pages and figures corrected against the page images; maths unit 1 follows an older edition than the book served (owner's call); still to render from the PDFs: history S2, geography S2 (7), biology S1 u1_l1, four opening labs, arts («Grade 10 audit…» in the log)
- 2026-11-13 — Grade 9 audit: book pages and figures corrected against the page images; still to render from the PDFs: Arabic S2 u8_l5/u9_l1/u10_l5, three English S2 lessons' first pages, PE S2 u7_l4, history S2 units 4–5 («Grade 9 audit…» in the log)
- 2026-11-13 — Grade 5 audit: book pages and science figures corrected against the page images; most of maths S2, science and social still need pages rendered from the PDFs («Grade 5 audit…» in the log). Since 2026-11-14 social S2 has u7_l4 «دول المغرب العربي» and all 52 maths lessons have offline questions («Grade 5 review…»); since 2026-11-20 seven of them ask about their own objective (millions, mixed numbers, thousandths, ×÷ 10/100/1000, the 24-hour clock — «Grade 5 review: seven maths lessons…»)
- 2026-11-13 — Grade 8 audit: no quotable extracted text, so live generation is ungrounded for all 358 lessons (needs the PDFs); 49 lessons still lack book pages (PE, maths S2, Arabic S2, social) («Grade 8 audit…» in the log). Its four maths lessons with no offline questions were served the same day («Grade 8 maths…»)
- 2026-11-13 — Grade 7 audit: Grade 7 has no extracted book text, so live generation is ungrounded for all 397 lessons (needs the PDFs); 24 creative-arts and social lessons still lack book pages; the English S2 figures p027/p043 wait for an upload and remap («Grade 7 audit…» in the log)
- 2026-11-13 — Grade 6 audit: 49 lessons have no book pages until their right pages are re-rendered from the PDFs (`knowledge-base/g6-book-pages-to-render.json`, command in the log; NCCD and the private bucket were unreachable from the sandbox), and social, vocational and Arabic grounding text is reversed or scrambled and needs `extract-text --force --ocr` («Grade 6 audit: every lesson's book pages…» in the log)
- 2026-11-14 — Grade 3 audit: unit-end pages trimmed and science figures checked; maths S1, science, most of social and some Arabic/arts pages still need rendering from the PDFs («Grade 3 audit…» in the log). Since 2026-11-14 the time, area, estimating-division, equivalent-fraction and place-value lessons ask about their own objective («Grade 3 review: six maths lessons…»)
- 2026-11-14 — Grade 2 audit: three PE page ranges trimmed and one PE title fixed; Grades 2–3 regrouping lessons get their own maths generators; only Islamic and PE have book pages, the rest need the PDFs («Grade 2 audit…» in the log). Since 2026-11-15 fifteen maths lessons (place value, comparing, ordering, subtracting, the number line, the four data lessons, the tables, unit fractions of a set, forming equal groups, telling time, centimetres) ask about their own objective («Grade 2 review: fifteen maths lessons…»)
- 2026-11-14 — Grade 1 audit: 22 page ranges end on their own last page, two Arabic titles fixed; Islamic S1 u2_l1 and four unmapped lessons need a re-render («Grade 1 audit…» in the log). Since 2026-11-20 all 66 maths lessons give a full offline quiz («Grade 1 review: the last three thin maths lessons…»)
- 2026-11-13 — Grade 4 audit: unit-end page spill fixed and figures checked against the page images; maths S2 u9_l4–l6, most of PE, vocational and social S2, and science/English/digital/arts still need pages rendered from the PDFs («Grade 4 audit…» in the log)
- 2026-11-13 — Grade 4 review: lessons complete in all 17 books; what needs the PDFs or a decision (re-OCR social/vocational text, PE has no book text, books with no figure crops — maths, Arabic, Islamic and PE have them now and vocational S2, social and arts gained some; English, digital and the science gaps still need the PDFs, book pages to re-render) is listed in «Grade 4 review: every book's lessons are in…» in the log
- 2026-10-31 — Homework submissions record their author (migration `0022`)
- 2026-10-31 — Homework project submission — teacher screens (phase 3: the switch, the handed-in list, one project, «حذف المشروع»; what is left open is the item «Homework projects: what the teacher's app still cannot do…» below)
- 2026-10-31 — Teacher can clear one student's project (the API; the app's button is the teacher-screens entry above)
- 2026-10-31 — Slides: cycle, tree, Venn and mind-map diagrams; curriculum slides gain shapes, icons, charts and photos (Prompt Slides still untested against a live model)
- 2026-11-03 — Student lesson explanations: 55 approved from the first two runs; the third run (50) was read blind, **25 fit, 25 not** (approval of the 25 given to the owner, not confirmed here); 11 lessons still have none. `lesson-teaching` now runs on Claude Sonnet 5.5 (2.3x the cost; a fourth run is the test) and the maths check lost two linking bugs («Lesson explanations: the third review…» in the log). `AI_USER_BUDGET_USD` is reset to `1` by every API deploy: raise it for a prefill run
- 2026-11-03 — Drawn figures (graphs, vectors) in exams and student lessons: the shared package `lib/figure` (PR 1) and exam questions (PR 2: a maths question can carry a drawn graph or vector, teacher preview and student sitting, maths papers only, `exam-gen-8`) are merged; student lesson cards are PR 3, which lets the lesson prompt ask a maths lesson for a drawing and the student screen draw it, but **no student sees one until an admin re-runs `pregenerate`, opens the SVGs it writes and approves** (the student «ما الجديد» entry waits for that day) (spec `docs/superpowers/specs/2026-11-03-drawn-figures-design.md`, plan `docs/superpowers/plans/2026-11-03-drawn-figures.md`; entries «lib/figure: a shared gate and geometry for drawn graphs and vectors» and «Exam questions can carry a drawn graph or vector» in the log). **No live model has ever written a drawing**: after the first live maths paper, read the `exam visuals` log line and read that paper's questions and answer keys by eye.
- **Screen recording of everyone is ON for the web app (since the 2026-10-29 re-run of Deploy
  #868) and not yet running on Android.** Web: the Contentsquare tag loads on `app.iqrra.com` (not
  the marketing website) because the `CONTENTSQUARE_TAG_ID` repository **variable** is set; delete
  it and re-run Deploy to switch it off. Contentsquare's own check reads «Installation
  successful» for the app (owner's screenshot). Two layers of masking, both unverified in a real
  replay: the project's *Data masking* is on «Full masking» with 0 page and 0 element rules
  (owner's screenshot; do not add rules, they unmask), and the code puts `data-cs-mask` on
  `<body>`. **Still to do: open one real recording under Replays and confirm it shows no names,
  marks or answers.** Web addresses are a separate path that masking does not cover: student names
  and emails were in query strings until the 2027-01-01 change, so older recordings can hold them
  («Names and emails out of web addresses» in the log). PostHog (usage events everywhere, session replay on Android): from the merge
  of the 2026-10-30 change the app reports to the owner's own **EU** project 326639, created
  2026-10-30 (key and `EXPO_PUBLIC_POSTHOG_HOST` change together in four files, pinned by
  `posthogProject.test.ts`); the older US project behind the previous key has no known owner and
  its history is out of reach. For Android replay that project needs "Record user sessions" on
  **and a 1.6.0 build made after that change merged** (see Mobile above); web events reach it
  once the site redeploys. Students, parents and exam pages are recorded; the parent consent page
  is not. The homework project screen (`/homework-project`, students' photos of their work) and the
  teacher's two screens that show the same photos (`/homework-submissions`) are left
  out of screen-view tracking (`shouldTrackScreen`), which does not stop a recording already
  running, and whether masking hides their photos is unverified, like every other screen. The
  teacher's screens are reached from the tracked class page, so on the web a Contentsquare
  recording is usually already running when they open and only the body-level mask protects the
  photos; Android replay has `maskAllImages` true. The policy (`LEGAL_VERSION` 2026-12-16 now; its image-metadata sentence (§1) from 2026-12-16; its recording text dates from 2026-10-30, its «time in the app» and optional-teacher-details lines from 2026-11-19, «Admin user insights» in the log) was written by a model and **not reviewed by a
  lawyer**; Contentsquare's data location was not checked (PostHog's settings say «EU Cloud»),
  and the Contentsquare plan shows a 200K sessions a month cap.
  Entry: «Screen recordings: Contentsquare on the web, PostHog replay on Android» in the log.
- **`GUARDIAN_APPROVAL` is built (server and app), merged and deployed (PR #1274, 2026-10-25), and
  off; do not set it** until the app has
  reached users, the parent-consent wording has been read by a native speaker and a lawyer, and
  `constants/legal.ts` and `LEGAL_VERSION` are updated. With it on, every email student with no
  teacher link is held (403 `guardian_approval_required`) until a parent approves by email, and
  existing email students are locked out until a parent acts. The owner's steps are numbered in
  the entry «Parent approval for email students — the app (PR B)» in the log; the server side is
  «Parent approval for email students — server (PR A)».
- **A student can sign up with an email and no teacher's code (PR #1226, merged 2026-10-24) — the
  legal wording still needs a person to read it.** The privacy policy §5 and terms §1
  (`constants/legal.ts`, since `LEGAL_VERSION` 2026-10-23; 2026-12-16 now) say a student may join with an email after
  confirming they are an adult or have a guardian's agreement. They were drafted, not reviewed by
  a lawyer, and nothing in the repo records a review since. Merging deploys, and from then new
  sign-ups record that version; existing accounts are not asked again (there is no re-acceptance
  flow, checked 2026-10-31: only the three sign-up calls in `context/AuthContext.tsx` send it). The code comment on the store declaration
  (`artifacts/api-server/src/lib/features.ts`) now describes both ways in; **the store declaration
  itself (Play Console) was not checked** and may still say accounts are made only through a class.
  Becoming a student by switching role asks for the same confirmation as signing up as one. Entry:
  «Students choose an email or a teacher's code» in the log.
- **Homework projects: what the teacher's app still cannot do (phase 3, the teacher's screens, is
  built; checked against a local stack with an S3 stub, never against real R2 or on a phone).** The
  teacher now turns a homework into a project with a switch, sees «سلّم X من Y» on its card, a list of
  who handed in, each handed-in project (photos, note, time), and deletes one with «حذف المشروع» (which
  also ends the mis-claim dead end: after unlinking, the teacher deletes the wrong child's project and
  the account linked now starts clean). Still open: (1) **a hidden draft with content locks the switch** —
  once any tick, or any project that holds a photo or a note, exists the switch is disabled (409
  `submission_locked`). A draft is never shown to the teacher and the app has no control to clear one;
  the way out is deleting the homework and posting it again (or the API's `DELETE
  /homework/:id/submissions/:studentId`). **Ruling that refines the owner's rule («any tick or any
  row»), which the owner can revert:** a draft whose student removed every photo and cleared the note
  holds nothing and no longer locks; revert by dropping `holdsWork` in `homeworkIdsWithWork`. The lock
  check is not atomic with the write.
  (2) **Parents have no view** of their child's project (the API route exists; no screen). (3) **No
  push to the teacher** when a project is handed in. (4) The privacy-policy text on projects
  (`constants/legal.ts` §1 and §6) was written by a model and **not reviewed by a lawyer**. Entries:
  «Homework project submission — teacher screens», «Teacher can clear one student's project» and
  «Homework submissions record their author» in the log.
- **An exam's read-aloud recordings outlive the exam's removal and the student's account.**
  Removing an exam (`DELETE /evaluations/:id`) archives it, and attempts reference the roster row, so
  neither that nor the student deleting their account deletes the recordings in R2 (privacy §6
  says so). They go only with a re-take, a quiz retake, the teacher deleting the attempt, or the
  teacher's account. To decide: purge them on archive and/or with the student's account.
- **The API strips EXIF/GPS, XMP, IPTC, comments and PNG text from JPEG, PNG and WebP uploads, and
  blanks the EXIF/XMP items of HEIC/HEIF ones, before storing them (`lib/imageMetadata.ts`, applied in
  `putObject` / `putPublicObject`).** The picture bytes are copied, not re-encoded; JPEG and WebP keep
  only an orientation tag, and HEIC's EXIF/XMP bytes are zeroed in place (its rotation is a property
  box, so it survives). **Not covered:** GIF is stored as received, and so is any file the stripper
  cannot walk to its end. Not checked against a real phone photo or R2. Privacy §1 says what is stripped
  and what is not (reworded 2026-12-16, in a draft PR until the owner has read it). Entries: «Uploaded photos
  lose their location metadata before they are stored» and «WebP and HEIC uploads lose their metadata
  too» in the log.
  The app also re-encodes JPEG/HEIC photos before upload (PR #1580, «Eight fixes from the
  2026-11-27 app review» in the log), except `pickTeachingImages` and the `image/*` option of
  `pickTeachingDocuments` (`services/documents/pick.ts`), which the server strip still covers.
- **Neon is on Launch (applied 2026-10-23 by the owner); two checks remain.** Autoscaling 0.25-0.5
  CU, scale to zero on: about $10 a month expected, about $39 at most (estimates; read Neon's
  Usage page weekly for a month). Check `pooled` on `GET /api/healthz/pool` (admin key) once this
  deploys: if `false`, production's `DATABASE_URL` is a direct connection (218 direct
  connections at the 0.5 CU maximum, fewer when scaled down); switch the secret to the pooled
  string. Details and what is unverified: the log entry named above.

Checked 2026-10-22:

- **Crash reporting in the app:** Firebase Crashlytics (PR #1115, 2026-10-19, `app.json` 1.5.0) is
  merged, a 1.5.0 production build ran on 2026-10-22 (the Mobile Android build workflow, success)
  and Crashlytics is enabled in the Firebase console (project `iqraa-95dd1`) **(notes — the owner
  said so; not checked)**. Not verified: which build is installed on a phone, that a crash
  actually appears in the console, and that the OTAs published since #1115 (all runtime 1.5.0)
  reach a device. **API errors:** since PR #1238 (2026-10-24) the API logs in Cloud Logging's
  shape (`severity`, `stack_trace`, `serviceContext`) and the Error Reporting API is enabled on
  `iqraa-auth-507315`. Checked 2026-10-30: production error entries carry `stack_trace`. Not
  checked: that the Error Reporting page groups them. `/healthz/errors` (admin key) and Cloud
  Run logs still work.
- **Row-level security is switched on in production** (`RLS_ENFORCE=on` on `iqraa-api`, set by the owner;
  PR #1048, migration `0008`). The last switch-on was 2026-10-27 about 21:16 on the owner's clock, revision
  `iqraa-api-00456-7md`; the owner reported the teacher inbox, a chat message, the parent's notification and
  reply, and the chat moving up the inbox all working, and the `permission denied` / `row-level security`
  log searches run that day printed nothing **(owner's report and log searches — not re-checked by me)**.
  It had been switched off and on by mistake more than once between 2026-10-24 and 2026-10-27, so there is
  no unbroken run of days to point to. The full 30-minute watch (`docs/rls-watch-checklist.md`, checklist D3)
  was run by the owner on 2026-10-29 and reported **clean** **(owner's report only — which readings they took
  and any numbers were not given to me)**. Rehearsed on 2026-10-23 on a separate empty Neon project: all migrations apply and the
  database suite passes 46/46 on both the direct and the pooled endpoint (workflow run
  39931238295). The connection ceiling checks out (20 instances, pooled endpoint, `max_connections` 225).
  **Latency (C1):** the first benchmark (2026-10-23) failed — +336 ms p95 on a 15-statement request, budget
  +100 ms — because each statement becomes three round trips of about 11 ms (europe-west1 to Frankfurt). The
  held connection (one read-only connection per request, inbox first; PR #1223, spec 2026-10-23) was measured on
  2026-10-24 from Cloud Shell against the rehearsal project's pooled endpoint: an 8-statement request adds
  **+20.8 ms at p95** held (budget +100 ms: passes), against +346 ms without it. Routes not on the held list
  still pay about 22 ms per statement, so each is known and accepted or added to the list
  (`artifacts/api-server/src/lib/heldReads.ts`). Not done: deciding which more routes to hold (read
  `held scope ended` at `LOG_LEVEL=debug` for real statement counts) — steps in
  `docs/rls-rollout-checklist.md`.
  To turn it off: `RLS_ENFORCE=off` with `--update-env-vars` (rollback, checklist D4).
- **Draft PR #730** (teacher visibility into English Corner practice) changes the schema,
  conflicts with `main`, and needs `pnpm --filter @workspace/db run generate` after it is updated.

From session notes **(notes)**:

- Several shipped features still await a **device check**: notifications, grade-setup
  undo, chat identity / leave, the student «اختباراتي» screen, the arch-review fixes.
- **Unsplash** is on the Demo tier (50 requests/hour, shared); it needs Production before launch.
- **Play Store:** `1.2.0` in Closed testing since 2026-10-01; production needs 12 testers
  for 14 days. Native-module changes since then (keyboard, photo shrinking) need a new
  Android build; until one is installed an installed app is unchanged.
- Render demo services are **suspended**, not deleted; if they are ever deleted, also remove
  `https://iqraa-web.onrender.com` from the Google web client's authorised origins.

## Recent changes

The 30 newest dated entries, titles only; the text of each is in the [log](./docs/status-log.md).

- 2027-01-02 — Grade 8 Semester 2 grammar: Build-order rows of u6_l1, u6_l4, u7_l1, u7_l4 and u8_l3 rewritten
- 2027-01-01 — Grade 8 grammar (Semester 2) in the English corner — built, shown to nobody yet
- 2026-12-29 — Grade 6 grammar (both semesters) in the English corner — built, shown to nobody yet
- 2026-12-27 — Profile photos are private (signed URLs); anonymous requests get a 1 MB body limit
- 2026-12-27 — Exams: a closed exam can be marked, and four other faults from the 2026-12-27 review
- 2026-12-26 — «تحقق سريع» is a card in Create → Tools
- 2026-12-26 — The classroom builder opens on today's lesson
- 2026-12-21 — «غلق الدرس» is a card in Create → Tools
- 2026-11-27 — Grade 8 grammar (Semester 1) in the English corner — built, shown to nobody yet
- 2026-11-01 — «جديد» on a new tool's card, from its «ما الجديد» entry
- 2026-11-01 — «ما الجديد»: existing users are told about new features, once, in the app
- 2026-11-01 — Grammar sheets stop mentioning pictures in the grades that have none
- 2026-11-01 — Admin daily activity — new vs returning
- 2026-11-01 — English audio check: a person listened to the 24 flagged words
- 2026-10-31 — Grade 6 unit word lists in the English corner
- 2026-10-30 — PostHog moves to the owner's own EU project
- 2026-10-29 — Screen recordings: Contentsquare on the web, PostHog replay on Android
- 2026-10-28 — Grade 8 semester 2 word lists in the English corner
- 2026-10-28 — extract-text judges an English book as English, so Grade 8 semester 2 can be extracted
- 2026-10-25 — Grade 8 semester 1 word lists in the English corner
- 2026-10-25 — English audio check: the first real run, and three kinds of false alarm removed
- 2026-10-25 — Lesson games: «ما معنى المصطلح؟» from the books' printed glossary, and a draft route that stays hidden
- 2026-10-25 — A parent signs up with an email or a teacher's code
- 2026-10-25 — Parent approval for email students: merged and deployed, flag still off
- 2026-10-30 — Slides: the class's turn, spot the mistake, and one point at a time (prompts untested against a live model)
- 2026-10-24 — Parent approval for email students: the app (off)
- 2026-10-24 — Parent approval for email students: the server (off)
- 2026-10-24 — English audio: a speech-to-text check of every recording
- 2026-10-24 — English corner: all ten grades, the official books, and free listening and reading sites
- 2026-10-24 — English audio on phones: clips are saved on the device and a lesson's clips are fetched ahead

## Finding older detail, and recording new work

- The log has 426 sections. Anything cited elsewhere as
  «see STATUS.md «X»» means the entry titled X in [`docs/status-log.md`](./docs/status-log.md).
- **A PR adds its write-up to the top of the log** and edits **this page only when a line above
  stops being true** (a flag flips, a service moves, an open item closes). Re-verify a line
  before you rely on it: CLAUDE.md's first rule applies here too.
- **A change users can see adds a «ما الجديد» entry** to `WHATS_NEW`
  (`artifacts/mobile/services/whatsNew.ts`), dated the day it merges, or says in the PR body
  why it needs none. An entry for a new tool sets `toolId`, so the tool's card wears «جديد».
