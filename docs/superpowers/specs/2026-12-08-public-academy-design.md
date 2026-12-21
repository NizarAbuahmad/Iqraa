# «أكاديمية إقرأ» on the website — videos, a clickable walkthrough, and "try it for real" — design

2026-12-08. **Status: design agreed with the owner in conversation; written spec awaiting review. Nothing is built.**

## Why

The in-app Academy (`artifacts/mobile/services/academy.ts`, #1583, #1636) teaches with text: a summary, 3–5
steps, 1–3 tips and a «جرّبها الآن» button. It lives behind sign-in at `app.iqrra.com/academy`, so a teacher who
has not signed up never sees it, and a teacher who has sees only words describing screens they have not opened.
The owner asked for teaching that shows rather than tells (video and something interactive) and for the Academy
to be live on the website.

## Decisions taken with the owner

- **Audience:** new teachers, i.e. people deciding whether to sign up. The pages are public, need no account, are
  indexed by search engines, and are linked from www.iqrra.com. The in-app Academy stays as it is for existing
  users.
- **Where:** www.iqrra.com, the separate `Site_Iqra` repository (static HTML on Vercel, generated pages
  committed, the same pattern as its blog and curriculum pages). Not a public route in the app: `app.iqrra.com` is
  a single-page app (no `web.output` in `app.json`), so a crawler sees an empty shell for every URL.
- **Video:** screen recordings of the real app with burned-in Arabic captions, no voice. Recorded by script, so a
  changed screen is re-recorded with one command rather than by hand.
- **Interactive:** (1) a clickable walkthrough of the same screens, and (3) a "try it for real" button that leads
  through sign-up into the tool. A check-yourself quiz (2) was offered and not chosen.
- **Approach A of three.** B (a public route inside the app) fails the search requirement. C (YouTube plus a
  hosted walkthrough tool such as Arcade or Storylane) costs a subscription, is re-recorded by hand, and handles
  right-to-left captions unevenly.
- **Pilot first:** three lessons end to end, reviewed by the owner, before the other thirteen.

## Not in scope

Videos inside the in-app Academy (the lesson type already has an unused `videoId?` for that, later); uploading to
YouTube; an English version of the site pages; a voiceover; a check-yourself quiz; analytics beyond what the site
already loads; any change to the in-app Academy's lessons, copy or progress.

## Design

### 1. Recording pipeline — Iqraa repo, `marketing/academy/`

The pipeline drives the **demo-mode web build** with Playwright, the way `e2e/screens.mjs` already does: a fake
teacher session and every `/api` call answered from fixtures. That gives:

- **no real data on camera** and no database, API server or secret needed to record;
- **the same video every run**, so a re-record changes only what changed on screen;
- **screens that need history** (a marked exam with a distractor pattern for the mistakes lesson, a class with a
  roster) can be shown, because the fixtures supply it.

The fake teacher is the one `screens.mjs` already uses («سارة الخطيب»). Viewport is a phone, 390×844 at
device scale 2: most visitors are on phones, and it matches the Android app. The demo badge «وضع العرض · محتوى
تجريبي» stays visible, as it does in the homepage hero video, because generated content in demo mode really is
sample content.

Files:

| File | What |
| --- | --- |
| `marketing/academy/lessons/<id>.mjs` | One script per lesson: an ordered list of scenes. A scene is a caption (Arabic) and the actions under it: `tap(locator)`, `type(locator, text)`, `wait(ms)`, `scroll(...)`. Lesson ids are the in-app ids (`quiz`, `lesson-plan`, `mistakes`, …). |
| `marketing/academy/fixtures/` | The API answers the scripts need, shared between lessons where they can be. |
| `marketing/academy/record.mjs` | Runs one lesson (`node record.mjs quiz`) or all of them. |
| `marketing/academy/export.mjs` | Writes `academy.json` for the site (section 3). |
| `marketing/academy/out/` | Output. **Gitignored**: media is committed only in `Site_Iqra`. |
| `marketing/academy/README.md` | How to build the web bundle, record, export and copy to the site; the rules below. |

**`tap()` is the one helper both outputs come from.** Before it clicks, it:

1. draws a visible ring at the element's centre and lets it pulse (a scripted browser shows no cursor, and a
   viewer must see where the tap lands);
2. takes the step's screenshot;
3. records the element's bounding box as percentages of the viewport, and the scene's caption.

Because the video frames and the walkthrough steps come from the same call, they cannot disagree.

**A changed screen fails the run.** Every locator is by role and visible text (the app's own strings), with a
short timeout. If a button was renamed or moved, the script stops with the lesson id and the scene; it never
records past a missing element.

**Captions are drawn by Chrome, never by ffmpeg** (`marketing/tutorial/README.md`: `drawtext` does no bidi or
shaping). Each caption is rendered to a transparent PNG by Chrome, its alpha checked, and overlaid by ffmpeg for
the scene's time range. Captions write no equation, for the same reason the Academy copy does not: Arabic-Indic
digits next to operators scramble.

Output per lesson, in `out/<id>/`:

- `video.mp4` — H.264, `+faststart`, no audio track, aiming for about 1.5 MB (30–90 s);
- `poster.jpg` — the first step's frame, also the page's share image;
- `steps.json` — `[{ image, caption, hotspot: { x, y, w, h } }]`, hotspot in percent of the screenshot;
- `step-N.webp` — the step screenshots.

**Risk tested first:** Playwright's `recordVideo` encodes VP8 at a modest bitrate and may soften Arabic UI text.
The first task of the plan records one lesson and compares it at 100% zoom against a screenshot. If it is soft,
the recorder switches to Chrome DevTools `Page.startScreencast` frames assembled by ffmpeg. `tap()`, the captions
and `steps.json` are unaffected either way.

### 2. Lesson text — one source

`export.mjs` reads `ACADEMY_LESSONS` and the Arabic strings (`services/i18n.ts`) and writes `academy.json`:

```json
{
  "generatedAt": "2026-12-08",
  "tracks": [{ "id": "prepare", "title": "…" }],
  "lessons": [{
    "id": "quiz", "track": "prepare", "minutes": 2,
    "title": "…", "summary": "…", "steps": ["…"], "tips": ["…"],
    "tryPath": "/ai-tools/quiz",
    "media": { "video": true, "steps": 6, "duration": "PT48S" }
  }]
}
```

`tryPath` is the lesson's `route`, or its `toolId`'s route in `toolCatalog.ts`, with route groups removed
(`/(tabs)` → `/`). `media` is filled from `out/<id>/` when present and `null` when the lesson has not been
recorded. A recorded lesson renders with its video and walkthrough. A lesson with `media: null` is not published
at all (no page, no sitemap entry, no index card), so the index never lists a page that is text only.

The site copy is therefore the app's own copy. A wording change in the app reaches the site on the next export,
and the in-app rules (the «اقرَأ» verb, no equations in Arabic) carry over.

### 3. Website — `Site_Iqra` repo

`tools-build-academy.mjs`, written like `tools-build-blog.mjs`: run by hand, reads `data/academy.json`, writes
committed HTML, no build on deploy.

- **`/academy`**: the five tracks in the app's order, a card per recorded lesson (poster, title, minutes).
- **`/academy/<id>`**: in this order —
  - title and summary;
  - the video: `<video controls playsinline preload="none" poster=…>`, never autoplay;
  - the clickable walkthrough;
  - the steps and tips as text;
  - «جرّبها الآن» (section 4);
  - previous and next lesson.
- **Media** in `academy/media/<id>/` (the files from section 1).
- **Search:** `VideoObject` (name, description, thumbnail, upload date, duration, content URL) and
  `BreadcrumbList` structured data on each lesson page, the poster as its Open Graph image. The sitemap and
  `llms.txt` stay owned by `tools-build-curriculum.mjs` (one writer): it reads `data/academy.json` and adds the
  published pages. The header nav gets «الأكاديمية».
- **Look:** `DESIGN.md` — IBM Plex Sans Arabic, `primary` teal ink, the existing button and card styles. The
  aqua `accent` is allowed for the hotspot ring (it is a highlight moment, never text).

**The walkthrough player (`academy.js`, vanilla JS, no dependency):**

- shows one step: its screenshot in a phone frame, a pulsing ring over the hotspot, the caption under it, and
  "step N of M";
- the ring is a real `<button>` positioned in percent, labelled with the caption; click or Enter moves on. Back and
  restart buttons; the last step offers «جرّبها الآن»;
- the caption region is `aria-live="polite"`;
- `prefers-reduced-motion` stops the pulse (the ring stays, static);
- **without JavaScript** the same steps are in the HTML as a numbered list of images with captions. The player
  enhances that list; it never builds content the crawler cannot see.

### 4. "Try it for real" — Iqraa app

The button links to `https://app.iqrra.com/register?next=<tryPath>`. The login screen accepts `next` too, for a
visitor who already has an account.

- **Allowlist, not a pattern.** `next` is accepted only if it is exactly one of the Academy lessons' `tryPath`s
  (computed in the app from `ACADEMY_LESSONS`, the same rule as the export). Anything else is dropped silently:
  no open redirect, no path into another role's screens.
- **It survives sign-up.** The accepted path is saved on the device (`@iqra_pending_dest_v1`) and consumed once,
  when the teacher first reaches the home route with no gate left (email verified, subjects set, profile done).
  The app then replaces Today with the tool. A non-teacher account discards it.
- **The first-run tour waits.** `tourBlocker` (`services/tour.ts`) only starts on the home route, but the teacher
  passes through the home route on the way to the tool, and the tour **marks itself done when it starts**. So the
  tour gets a new `pending-destination` blocker while a destination is stored; it starts the next time the
  teacher lands on Today.
- **Pure and tested** (`services/__tests__/`): accepting and rejecting `next` values, consuming once, the tour
  blocker.
- **No «ما الجديد» entry:** nothing changes for an existing account. The PR body says so.

The site works before this ships: until then the app ignores `next` and opens Today.

### 5. Rollout

1. **Iqraa PR:** the pipeline, fixtures, `export.mjs`, the `next` handling with its tests, and the **pilot
   lessons**: `quiz` (a generator), `lesson-plan` (the plan with its styles) and `mistakes` (results data, the
   hardest fixtures). Status-log entry, STATUS.md line if one becomes untrue.
2. **Site_Iqra PR:** the build script, the player, the pages and the three pilot lessons' media. Needs that
   repository attached with push access. A merge to its `main` deploys.
3. **Owner reviews the pilot** on the live site, on a phone.
4. **The other thirteen lessons**, in follow-up PRs to both repositories.

## Testing and verification

- **Iqraa:** unit tests for the `next` allowlist and the one-time consume, and for the tour blocker. A test that
  every `tryPath` the export produces is accepted by the app's allowlist, so a lesson can never link to a path the
  app drops.
- **Recording:** the run fails on a missing element; a check that each lesson's `steps.json` has at least one
  step, hotspots inside 0–100%, and a video under a size ceiling.
- **Site_Iqra:** `node --test` for the build: every published lesson has its video, poster and step images on
  disk; the JSON-LD parses; the sitemap lists exactly the published pages; no page links to a lesson that is not
  published.
- **By eye, before the site PR:** the three pilot pages in a phone and a desktop browser, the walkthrough by
  keyboard, and the caption text at full size in the video. And the "try it" path from a fresh account on a local
  build: register with `next`, verify, set up, land in the tool, tour not consumed.

## Open questions

- Whether to also upload the videos to YouTube for discovery. Deferred; the files are the same.
- Whether the in-app Academy should show the videos. Deferred; it would use the existing `videoId` field or a
  bundled URL to the site's media.
