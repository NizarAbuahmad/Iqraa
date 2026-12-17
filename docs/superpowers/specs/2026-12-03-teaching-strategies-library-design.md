# Teaching strategies library («دليل استراتيجيات التدريس») — design

2026-12-03, updated 2026-12-12. Status: built in the PR that adds this file.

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
  class management, and trends and digital tools. That is 21 articles (22 were written;
  see *Sources* for the one dropped), each with an Arabic and an English version.

### Added 2026-12-12, when the branch was brought up to date with `main`

`main` had gained «اقترح طريقة تدريس» (`app/ai-tools/teaching-methods.tsx`, spec
`2026-12-04-teaching-methods-advisor-design.md`) while this PR waited. It covers the same
ground from another side, so the product owner decided:

- **Keep both, linked.** The advisor picks one method for one lesson and builds it; the
  library is where a teacher reads how a strategy works. Each advisor method has «المزيد
  عنها في دليل الاستراتيجيات», which opens its article (`LIBRARY_ARTICLE` and
  `libraryTarget` in `services/teachingMethods.ts`: direct instruction → `gradual-release`,
  jigsaw → `jigsaw`, guided inquiry → `five-e`). The library's list ends with a card that
  opens the advisor. Help search sends «استراتيجيات التدريس» and «teaching strategies» to
  the library (its name) and «طريقة تدريس» / «teaching method» to the advisor.
- **Sources first, to the advisor's standard.** Every article cites a published source
  confirmed on an authoritative page, and an article no source could be confirmed for is
  dropped. See *Sources*.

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
  - The header is `ToolHeader` with the new concept `teaching-strategies` (deep plum
    `#4C1D3D`, `library-outline`). It was navy `#1E3A8A` with a bulb until the advisor
    arrived with indigo `#312E81` and the bulb: navy sat ΔE2000 5.6 from it on the light
    card (the Tools tab needs 8), and the greens sat within 7 of the audio shelf and the
    games hub. A wine `#6B1D3A` was tried next and sat 4.8 from the lesson game's spot
    accent `#831843` (`gameAmber.test.ts` needs 8). Plum: white text 13.5:1, ΔE2000 16.6
    (light) and 14.7 (dark) from its nearest neighbour, 12.9 from the game accents.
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

## Sources

Every article has `source: { cite, verifiedOn }`, and `validateStrategies` refuses one
without a cite, without a year in brackets, or without a `YYYY-MM-DD` check date. The
article page shows the cite under «المصدر», left to right as the advisor shows its own,
with a note: the source backs the strategy itself; the numbers and practical details are
suggestions from classroom practice, not research findings.

The references were confirmed on 2026-12-12 on ERIC (`eric.ed.gov`, by record) or Open
Library (books). Crossref, the BSCS site, UNESCO and the EEF site were not reachable from
where this was done, so nothing rests on them. The list, with the record that confirmed
each:

| Article | Source | Confirmed on |
| --- | --- | --- |
| gradual-release | Pearson & Gallagher (1983), *Contemporary Educational Psychology* 8(3) | ERIC EJ289063 |
| think-pair-share | Shih & Reynolds (2015), *RELC Journal* 46(3) (it credits Lyman, 1981) | ERIC EJ1082723 |
| jigsaw | Aronson et al. (1978), *The Jigsaw Classroom*, Sage | Open Library |
| gallery-walk | Francek (2006), *Journal of College Science Teaching* 36(1) | ERIC EJ752640 |
| five-e | Polanin et al. (2024), *AERA Open* 10(1), a meta-analysis of the 5E model | ERIC EJ1455319 |
| problem-based | Hmelo-Silver (2004), *Educational Psychology Review* 16(3) | ERIC EJ732415 |
| flipped-classroom | Bergmann & Sams (2012), *Flip Your Classroom*, ISTE/ASCD | Open Library |
| exit-tickets | Black & Wiliam (1998), *Phi Delta Kappan* 80(2) — the general principle only | ERIC EJ575146 |
| mini-whiteboards | Heward et al. (1996), *TEACHING Exceptional Children* 28(2), response cards | ERIC EJ513560 |
| questioning | Rowe (1986), *Journal of Teacher Education* 37(1), wait time | ERIC EJ333700 |
| success-criteria | Wiliam (2011), *Embedded Formative Assessment* | Open Library (2nd ed. ERIC ED591904) |
| peer-feedback | Double, McGrane & Hopfenbeck (2020), *Educational Psychology Review* 32(2) | ERIC EJ1255661 |
| tiered-tasks, flexible-grouping | Tomlinson (2001), *How to Differentiate Instruction in Mixed-Ability Classrooms*, ASCD | ERIC ED451902 |
| routines | Marzano, Marzano & Pickering (2003), *Classroom Management That Works*, ASCD | ERIC ED482825 |
| positive-behaviour | Rhodes & Long (2019), *Improving Behaviour in Schools*, EEF | ERIC ED612208 |
| ai-in-classroom | US Department of Education, Office of Educational Technology (2023) | ERIC ED631097 |
| gamification | Sailer & Homner (2020), *Educational Psychology Review* 32(1) | ERIC EJ1245270 |
| blended-learning | Means et al. (2013), *Teachers College Record* 115(3) | ERIC EJ1018090 |
| social-emotional-learning | Durlak et al. (2011), *Child Development* 82(1) | ERIC EJ927868 |
| steam | White & Delaney (2021), *LUMAT* 9(2) | ERIC EJ1290383 |

**Dropped:** `large-classes` («الصفوف المكتظة»). No source for its practices could be
confirmed on such a page, so it is not shipped and its id is not reused.

**Claims trimmed to what the sources say** (2026-12-12), in both languages:
- AI in the classroom no longer promises to "save preparation time" or "differentiation
  at no extra effort"; two versions of a worksheet are now "then check both".
- Gamification no longer promises "to raise motivation". Its pitfall is now "individual
  competition on rank alone; combine competition with collaboration", which is what
  Sailer & Homner report.
- SEL no longer says "learning improves with it". Its pitfall is now "scattered moments
  with no plan", since the programmes Durlak et al. found effective were sequenced and
  explicit.
- Routines no longer "save minutes every day", and the pitfall is no longer "forgotten in
  two days": it is "announcing a routine without practising it".

## Out of scope for v1

- favourites,
- progress or certificates,
- an AI coach,
- new lesson-plan styles,
- videos,
- a server or database.

## Adding a strategy

1. Find a published source for it and confirm the reference on an authoritative page
   (ERIC, the publisher, Open Library). No confirmed source, no article.
2. Add one entry to `teachingStrategiesContent.ts`, with a new slug that is never reused,
   its `source`, and claims that stay inside what that source supports.
3. `teachingStrategies.test.ts` runs `validateStrategies` over it.
4. If it explains an advisor method, point `LIBRARY_ARTICLE` (`teachingMethods.ts`) at it.
5. Publish the `production` channel by hand.

When a trend is re-read, move its `reviewedOn` date.
