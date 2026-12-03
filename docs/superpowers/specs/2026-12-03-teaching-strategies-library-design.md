# Teaching strategies library («دليل استراتيجيات التدريس») — design

2026-12-03. Status: built in the PR that adds this file.

## Why

Teachers asked for a part of the app that helps them teach better: current trends,
tools and teaching styles. Until now, teaching style appeared only as a setting in the
lesson-plan generator (direct, inquiry, collaborative), with no explanation of what the
styles are or how to run them in class.

## What was decided (with the product owner, 2026-12-03)

- **Format: a curated library of strategies.** Not a course with progress tracking, not
  an AI coach (the chat is off, `IQRA_CHAT_ENABLED = false`, and AI spend is capped), and
  not a news feed that someone would have to keep writing.
- **Read, plus a link to the three existing styles.** A strategy that is a form of one of
  the lesson-plan styles offers «خطّط درسًا بهذه الاستراتيجية», which opens the lesson-plan
  screen with that style picked. A strategy does **not** become a new generator style:
  every style lives in two places (offline blueprints and the live prompt), and that is a
  separate decision.
- **Four areas in v1:** teaching strategies, assessment for learning, differentiation and
  class management, and trends and digital tools. That is 22 articles, each with an
  Arabic and an English version.

## Design

- **Data:** `artifacts/mobile/services/teachingStrategies.ts` holds the types, search,
  validator and lesson-plan link. `teachingStrategiesContent.ts` holds the text.
  - The text sits inline as `{ ar, en }` rather than as i18n keys. These are long
    articles; screen chrome stays in `services/i18n.ts`.
  - The library is pure TypeScript, so it ships over the air with no server, no
    database and no AI cost.
- **An article** has:
  - when to use it,
  - at least three steps,
  - an example from a real class: a Grade 10 maths or chemistry lesson named by its book
    title wherever one fits (most of them), otherwise a general one,
  - pitfalls,
  - time in minutes,
  - group size,
  - optionally `lessonStyle`,
  - `reviewedOn` if it is a trend (required there), shown as «آخر مراجعة» followed by the
    day in the app's list-date format (`formatListDate`), never the raw ISO string.
- **Screens:** `app/teaching-strategies/index.tsx` (search, area chips, cards) and
  `[id].tsx` (the article).
  - The route is teacher-only, because it is outside `NON_TEACHER_ROUTES`.
  - The header is `ToolHeader` with the new concept `teaching-strategies` (navy
    `#1E3A8A`, bulb icon). The greens sat within ΔE2000 7 of the audio shelf and the
    games hub.
- **Entry point:** the last card on the Tools tab (`toolCatalog.ts`, end of the
  after-class list). Today's quick tools are the first four non-prep tools, so placing it
  last leaves that row unchanged.
  - It has a «ما الجديد» entry with `toolId`, so the card wears «جديد».
  - Usage minutes count under the `tools` area, so the API needs no new area.
- **Lesson-plan link:** the button opens `/ai-tools/lesson-plan?styleIdx=N`, where `N` is
  the style's index in `LESSON_STYLE_IDS`. The test reads `lesson-plan.tsx` and checks
  that its `STYLE_IDS` list is the same, in the same order. No topic is carried, so the
  bare-topic trap (subject index 0 means maths) cannot occur.
- **Arabic display:**
  - Latin formulas inside Arabic prose are wrapped in a left-to-right override, with
    no-break spaces inside the formula (`ltrFormulas`).
  - Ranges in Arabic are written in words («من ١٥ إلى ٢٥ دقيقة»), because Arabic-Indic
    digits around a dash reorder on web. That covers the minutes label and the article
    text, and the validator rejects digit–dash–digit in any Arabic field. The minutes
    noun follows the count: «دقائق» for 3 to 10, otherwise «دقيقة».
  - Tanwīn is written «ًا». The validator rejects «اً».

## Out of scope for v1

- favourites,
- progress or certificates,
- an AI coach,
- new lesson-plan styles,
- videos,
- a server or database.

## Adding a strategy

1. Add one entry to `teachingStrategiesContent.ts`, with a new slug that is never reused.
2. `teachingStrategies.test.ts` runs `validateStrategies` over it.
3. Publish the `production` channel by hand.

When a trend is re-read, move its `reviewedOn` date.
