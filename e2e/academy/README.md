# Academy lessons: recorded by script, published to the website

The public «أكاديمية إقرأ» on the website (Site_Iqra) shows each lesson as a short
video plus a tap-by-tap walkthrough. Both come from one script per lesson in
`lessons/`, driven against the **demo-mode web build**, so a screen that changes
is re-recorded by one command instead of re-filmed by hand. Spec:
`docs/superpowers/specs/2026-12-08-public-academy-design.md`.

Recordings land in `out/` (gitignored). The site checkout is the only place they
are committed.

## Order of commands

All from the repo root unless a block says otherwise. Needs `ffmpeg` and `ffprobe`
on the PATH and a Playwright Chromium.

**1. The web build, in demo mode** (the recorded app uses
the fixtures in `e2e/fixtures/demoApi.mjs`; no live API is involved):

```bash
cd artifacts/mobile
EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web
```

**2. Serve it** (`dist/` on :8098, the way Cloudflare Pages does; `BASE` overrides the
address `record.mjs` opens):

```bash
cd e2e
node serve.mjs &
```

**3. Export the lesson copy** (what a lesson says, from the app's own strings, so the
site cannot drift from the app). The path must be absolute, because pnpm runs the
script from `artifacts/mobile`:

```bash
pnpm --filter @workspace/mobile run export:academy -- "$PWD/e2e/academy/out/academy.base.json"
```

(run from the repo root; `$PWD` is the root there)

**4. Record** one lesson or all of them (`LESSONS` in `record.mjs`: all 16 lessons,
`today`, `classes`, `files`, `quiz`, `lesson-plan`, `mistakes`, `worksheet`, `slides`, `activity`,
`evaluation`, `results`, `homework`, `parents`, `check-before-class`, `games`, `whiteboard`). It records, burns the captions, writes the poster and the
step images, and runs `check.mjs`; a lesson that fails a check is reported and exits 1:

```bash
cd e2e
node --import ../artifacts/mobile/scripts/registerTestAlias.mjs --experimental-strip-types academy/record.mjs all
```

**Voiceover.** If `voice/<id>.mp3` and `voice/<id>.json` exist for a lesson, step 4 holds each
scene for its narration and mixes it into the video; with no voice file the lesson is silent.
The json holds one `[start, end]` pair (seconds into the mp3) per scene, so its length must equal
the scene count. The narration is an ElevenLabs generation of the scene captions, so regenerating
one costs credits: change a caption and the cuts, not just the mp3.

**5. Publish into a Site_Iqra checkout** (it must contain `DESIGN.md`):

```bash
cd e2e
node academy/publish.mjs /path/to/Site_Iqra
```

This writes `<site>/data/academy.json` and copies each recorded lesson to
`<site>/academy/media/<id>/`: exactly `video.mp4`, `poster.jpg` and the steps'
`step-N.webp`, never the leftover `step-N.png` or `raw/`. A lesson with no recording
gets `media: null` and the site build does not publish it. Media paths in the JSON are
site-absolute (`/academy/media/quiz/video.mp4`), and each step's `image` is rewritten
the same way. Then rebuild the site.

`check-try.mjs` (from `e2e/`, with `serve.mjs` running) checks the «جرّبها» link
contract in a browser: a signed-in teacher opening `/register?next=/ai-tools/quiz` ends
on the quiz, a `next` outside the allowlist ends on Today, and the destination is
honoured once.

Tests that need no browser: `node --test e2e/academy/*.test.mjs`.

## Rules

- **Chrome renders captions, never ffmpeg.** `drawtext` does no shaping or bidi, so
  Arabic comes out disconnected and backwards (see `marketing/tutorial/README.md`).
  `assemble.mjs` renders each caption in Chrome and ffmpeg only overlays the PNGs.
- **No equations in captions.** Arabic-Indic digits beside operators scramble on
  web, and a caption is plain text with no way to guard it (see `CLAUDE.md`).
- **Scenes name controls with `t('key')`**, from the app's own strings, never typed
  by hand. `record.mjs` refuses a caption that quotes a missing string
  (`«someKey»`), and the recorder fails the lesson if a named control is not on screen.
- **The recording shows fixture data, and the lesson page says so.** The app is in demo
  mode on `e2e/fixtures/demoApi.mjs`; some lessons have the demo badge in frame, the
  `mistakes` lesson does not (invented class results, no badge). So the site builder puts
  a «recording shows demo data» note on every lesson page; do not rely on the frame to say it.
- **A video is at most 3 MB** (`MAX_VIDEO_BYTES` in `check.mjs`), 780x2024 (the 1688 px
  app frame, the 240 px caption band and a 96 px navy gutter), and a
  caption must fit the 240 px band: one longer than about four lines makes `assemble`
  throw, so shorten it.
- **The poster is step 1's screenshot, not a video frame.** `assemble.mjs` stacks
  `step-1.png` (taken before any tap ring is drawn) over caption 1 and the gutter, so the
  poster is the video's size and never shows a ring.

## Adding a lesson

1. Write `lessons/<id>.mjs`: a default export `{ id, startPath, scenes }`, modelled on
   `lessons/quiz.mjs`. Each scene is `{ caption, hold?, run(rec) }`. `rec.tap(target)` is
   one walkthrough step **and** a ringed tap in the video, so the two cannot disagree;
   `rec.show()` is a step with no tap. A plain `page.click()` inside a scene adds no step.
   Every `rec.tap` or `rec.show` in a scene makes a step that carries that scene's caption,
   so two steps that need two captions need two scenes.
2. Optional keys on the lesson object:
   - `overrides(path, method, url, request)`: fixture changes for this lesson, asked before
     the shared stubs. `url` is the parsed URL (for a query string); `request` is Playwright's
     request (`request.postData()` for a body, e.g. which student a sitting is started for).
     Return `undefined` to fall through to the shared stub.
   - `initScript`: JavaScript run before every page load. Use `seedRandom(seed)` from
     `seed.mjs` for a screen that draws at random (a generated paper, a game), so the frames
     are the same on every recording. A lesson without one is unseeded: the **worksheet**
     lesson is, so its questions change with each recording.
   - `prepare(page)`: set-up that must not be in the video (making a paper before the lesson
     starts). It runs after the app has loaded and before the recording clock starts.
3. A lesson that does not film every step of its site text ends with a **final `rec.show()`
   scene** whose caption says what is not in the video and points to the text steps below
   (`لم يُصوَّر هنا: «…». اقرَأ الخطوة N أدناه.`), on a clean frame. `check-before-class`,
   `games` and `whiteboard` are partial in this way.
4. Add the id to `LESSONS` in `record.mjs`.
5. The id must be a lesson id in `artifacts/mobile/services/academy.ts`, or `publish.mjs`
   has no lesson to attach it to.

## When a screen changes

Rebuild the web build (step 1), then `record.mjs <id>` for each lesson whose screens
changed, then `publish.mjs <site>` (step 5), then rebuild the site. If the lesson's
words changed, run step 3 again as well.

## The spike decision: why a screencast, not `recordVideo`

Playwright's `recordVideo` ignores the device scale factor: with `deviceScaleFactor: 2`
the app ends up in the top-left quarter of a grey 780x1688 frame at 1x. So
`recorder.mjs` does not use it. It starts a CDP `Page.startScreencast` and launches
Chromium with `--force-device-scale-factor=2`, which makes the *screen* 2x; the
context's `deviceScaleFactor` alone is an emulation and every screencast frame is then
390x844. The frames (780x1688 JPEGs, acked one by one or Chrome stops sending) are
encoded with ffmpeg `-vf fps=30` from their own timestamps, and the recorder **refuses
any output that is not 780x1688**, so a browser that ignored the flag fails the lesson
instead of publishing soft video. (`-vsync cfr -r 30` was measured to run about 0.7 s
long, which would put the scene times out of step with the file.)

The captions go in a 240 px navy band **below** the app frame, rendered by Chrome in
IBM Plex Sans Arabic (the weight the app itself ships, embedded as a data URI, so
every machine draws the same glyphs). The band sits under the
app so a caption never covers a button. Under it is a 96 px navy gutter
(`CONTROLS_GUTTER` in `dims.mjs`): the browser's native `<video controls>` bar floats over
the bottom ~90 px of a paused video and would otherwise hide the first caption. The
output is 780x2024.
