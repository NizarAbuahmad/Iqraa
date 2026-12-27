# Local setup (Cursor / Windows)

This guide runs Iqraa **without Replit**. The product UI is the Expo app in `artifacts/mobile` (web + native). The API is `artifacts/api-server`.

> Use **pnpm**, not npm or yarn.

---

## Prerequisites

| Tool | Notes |
|------|--------|
| **Node.js 24+** | Matches the Replit Node 24 workspace (`node -v`) |
| **pnpm 9+** | `npm install -g pnpm` or Corepack: `corepack enable` |
| **PostgreSQL 16+** | Local install or Docker |
| **OpenAI API key** | The API server refuses to boot without *some* value set (`lib/integrations-openai-ai-server` builds its client at module scope) — a placeholder like `sk-local-dummy` is fine when `AI_LIVE_MODE` is off. A real key is only needed for live chat/generate; mobile falls back to mocks if the API/AI call fails |
| **Git** | Already required for the repo |

Optional for native device testing: Expo Go on a phone, Android Studio / Xcode.

---

## Installation

From the repository root:

```powershell
pnpm install
```

If pnpm reports ignored build scripts for `esbuild`, approve and reinstall once:

```powershell
pnpm approve-builds --all
pnpm install
```

Copy the env template and edit values:

```powershell
copy .env.example .env
```

For Expo (web + native), also ensure the mobile app can see the API URL (Expo loads `.env` from the mobile project root, not only the monorepo root):

```powershell
# artifacts/mobile/.env  (gitignored)
EXPO_PUBLIC_API_BASE_URL=http://localhost:8080/api
```

`pnpm run dev:mobile` / `dev:mobile:web` also inject this from the repo-root `.env` via `artifacts/mobile/scripts/dev.mjs`.

Provision the database schema (requires a valid `DATABASE_URL` in the repo-root `.env`):

```powershell
pnpm --filter @workspace/db run push
```

Then seed the assessment configuration — required before the **Evaluations** tool
can create anything. Without it, `POST /api/evaluations` 409s with "No level
scale is configured" on the very first attempt:

```powershell
pnpm --filter @workspace/db run seed:assessment
```

This is idempotent (matches on natural keys, safe to re-run) and is what the
hosted deploy runs on every boot — see `startCommand` in `render.yaml`.

This loads the root `.env` automatically. If push fails with password authentication errors, fix the password in `DATABASE_URL` and create the DB if needed:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -d postgres -c "CREATE DATABASE iqraa;"
```

---

## Environment variables

Create a root `.env` from `.env.example`. Local launchers load it automatically.

### Required (for full product features)

| Variable | Needed for | Notes |
|----------|------------|--------|
| `DATABASE_URL` | Auth, workspace, DB access | Postgres must be running |
| `SESSION_SECRET` | Auth (JWT) | Any long secret string locally |
| `OPENAI_API_KEY` | Live AI chat / generate | Or legacy `AI_INTEGRATIONS_OPENAI_API_KEY` |

Without Postgres, the API still **starts** and `/api/healthz` works; auth/workspace routes fail until DB is up.  
Without an OpenAI key, the API process will not start (AI client initializes at boot). Set a real or placeholder key in `.env`.

### Optional (local defaults apply)

| Variable | Default | Notes |
|----------|---------|--------|
| `PORT` | `8080` | API listen port |
| `MOBILE_PORT` | `8081` | Expo packager port |
| `NODE_ENV` | `development` | Set by API launcher |
| `LOG_LEVEL` | `info` | API logging |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Override for proxies/Azure |
| `EXPO_PUBLIC_API_BASE_URL` | `http://localhost:8080/api` | Frontend → API |
| `EXPO_PUBLIC_DOMAIN` | unset | Hosted-style host; prefer `EXPO_PUBLIC_API_BASE_URL` locally |
| `BASE_PATH` | `/` | Mobile static serve / mockup |
| `MOCKUP_PORT` | `8082` | Design sandbox only |
| `EXPO_PUBLIC_DEMO_MODE` | `true` (anything but literal `"false"`) | Set `false` to call the real API instead of mocked AI content — see "Testing against real AI" below |
| `EXPO_PUBLIC_AI_STRICT_LIVE` | `false` | Set `true` to make a failed live AI call surface as an error instead of silently serving mock content — use while verifying live mode is really wired up |
| `EXPO_PUBLIC_POSTHOG_API_KEY` | unset (analytics calls are no-ops) | PostHog project key for teacher-pilot usage tracking (screens, tool opens, saves/exports) |
| `EXPO_PUBLIC_POSTHOG_HOST` | `https://us.i.posthog.com` | PostHog Cloud region — use the EU host if the project is EU-hosted |
| `AI_LIVE_MODE` | `false` (anything but literal `"true"`) | Server-side counterpart to the above — must be exactly `true` to let chat/generate/derivativeVerified call OpenAI |
| `AI_BUDGET_USD` | `2` | Hard USD cap on estimated spend while `AI_LIVE_MODE=true`. Compared against this UTC month's spend: loaded from the `ai_generations` table at startup (so it survives restarts and covers other instances), refreshed from it at most once a minute, plus the process's own running spend. If the table cannot be read, the process counts from zero for itself only |
| `SITE_BOT_BUDGET_USD_DAILY` | `1` | Daily USD ceiling for the public iqrra.com bot (`POST /api/site/ask`), counted from `ai_generations` rows of kind `site-ask` over the last 24 hours. Bounds what visitors can add per day, but the spend still counts toward the shared month-to-date total that `AI_BUDGET_USD` caps (about $30 a month at the default), so size `AI_BUDGET_USD` with it in mind. `0` switches the AI path off (the fixed answers still work); an unreadable total also refuses, as does a failing `ai_generations` insert. The route also allows 20 questions an hour per IP and 100 an hour in total. The AI path needs `AI_LIVE_MODE=true` |
| `BOOK_ITEMS_LIVE` | unset (off; anything but literal `"true"`) | Lets the live model path add real NCCD maths book questions to an evaluation (at most half the requested count). Only meaningful with `AI_LIVE_MODE=true`. Leave off until the 28 `computed` served items (`lib/curriculum/src/data/book-items/`) have been compared with the printed books (the 5 `verified` ones were cross-checked against the book's own printed answers). A paper records what happened in `generationParams.bookItems` |
| `RLS_ENFORCE` | unset (off) | Exactly `on` makes the API run every statement as the `iqraa_app` Postgres role under row-level security. Leave it off locally unless you are testing it. The DB-backed suites (`pnpm --filter @workspace/db run test`) need `RLS_TEST_DATABASE_URL` pointing at a migrated, disposable Postgres 16 — see `docs/deploying.md` |
| `AI_MODEL` | `gpt-4o-mini` | Model for the live-AI routes; cheap by default. Sets both workloads below unless one overrides it |
| `AI_MODEL_GENERATE` | falls back to `AI_MODEL` | Lesson plans, worksheets, quizzes, activities — one long structured document per call |
| `AI_MODEL_CHAT` | falls back to `AI_MODEL` | Chat turns — many short calls where latency and cost dominate |
| `AI_MODEL_DOCUMENTS` | unset (documents use `AI_MODEL_GENERATE`) | Model for lesson plans, worksheets, quizzes and slide decks only. Set to `claude-sonnet-5-5` to have Claude write them; needs `ANTHROPIC_API_KEY`, otherwise it is ignored with one warning. Not `AI_MODEL_GENERATE`, which exam generation and grading send straight to OpenAI |
| `ANTHROPIC_API_KEY` | unset (no Claude calls) | Key for the Claude models above. Read when a call is made, never at start-up. On Cloud Run it is a Secret Manager reference — recipe in `docs/deploying.md`, «Claude for documents» |
| `AI_CLAUDE_EFFORT` | `medium` | `low`, `medium`, `high`, `xhigh` or `max` for Claude calls. `medium` is what the comparison measured; anything else is ignored |
| `ADMIN_DEBUG_KEY` | unset (endpoint 404s) | Set to read `GET /api/healthz/errors`, `/healthz/pool` and `/healthz/ai-budget` (header `x-admin-key`) |
| `UNSPLASH_ACCESS_KEY` | unset (Slides Maker skips the image slide) | Free Unsplash "Demo" key — Slides Maker fetches one topic photo per deck when set |
| `YOUTUBE_API_KEY` | unset (Slides Maker skips the video slide) | Free YouTube Data API key — Slides Maker searches for one real explainer video per lesson when set |
| `R2_ENDPOINT` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` | unset (R2 simply not used) | Cloudflare R2 (S3-compatible), `R2_BUCKET` defaults to `iqraa-media`. See "Hosting source PDFs on R2" below |
| `R2_PUBLIC_BUCKET` / `R2_PUBLIC_BASE_URL` | `R2_PUBLIC_BUCKET` defaults to `iqraa-public`; `R2_PUBLIC_BASE_URL` unset (public-bucket URLs come back null) | The anonymous-read bucket the API writes library uploads and generated images to, and where profile pictures stored before 2026-12-27 still live (new ones go to the private bucket) — same account/credentials as the three vars above, just a different bucket name. `R2_PUBLIC_BASE_URL` is that bucket's `https://pub-<hash>.r2.dev` origin, from the Cloudflare dashboard's R2 → bucket → Settings → Public Development URL |

### Testing against real AI (optional)

`DEMO_MODE`/`AI_LIVE_MODE` are **both** off by default — the app never calls
OpenAI unless you deliberately flip both switches:

1. Set a real `OPENAI_API_KEY` in `.env`.
2. Set `AI_LIVE_MODE=true` (server) and `EXPO_PUBLIC_DEMO_MODE=false`
   (mobile — copy into `artifacts/mobile/.env` too) and restart both dev
   servers.
3. Watch spend at any time: `GET http://localhost:8080/api/healthz/ai-budget`
   with the header `x-admin-key: $ADMIN_DEBUG_KEY` (set it in `.env`; without
   it the route answers 404) → `{ liveMode, generationModel, chatModel,
   spentUsd, limitUsd, remainingUsd, … }`.
4. Once `spentUsd` reaches `AI_BUDGET_USD`, the AI routes stop calling
   OpenAI and return `429`; the mobile client falls back to mocked content
   automatically (same path it uses for any AI-service error). It says so:
   the badge under the screen title turns amber and reads
   **تعذّر الاتصال · محتوى تجريبي**. A successful live call reads
   **ذكاء اصطناعي مباشر** instead — that badge is how you tell a real answer
   from a mock one, because the content itself looks the same either way.
   Set `EXPO_PUBLIC_AI_STRICT_LIVE=true` to have failures raise instead of
   falling back at all.
5. To go back to demo content, set `EXPO_PUBLIC_DEMO_MODE` back to unset/true
   (and `AI_LIVE_MODE` back to unset/false to stop the server from accepting
   real calls at all) and restart.

The budget counter is process-memory only — it resets on every server
restart. For a cap that survives that (and covers you if this guard has a
bug), also set a hard usage limit on the OpenAI account itself under
Settings → Billing → Usage limits.

### Family push notifications (optional)

Homework posted, exam dates, results and the day-before homework reminder are
pushed through `lib/familyPush.ts` (spec Part 4). Three variables touch them,
none needed for ordinary local work:

| Variable | Default | Notes |
|----------|---------|--------|
| `EXPO_PUSH_URL` | unset → `https://exp.host/--/api/v2/push/send` | A **test seam**, read on every send by `sendExpoPush` (`lib/pushNotifications.ts`). Point it at a local catcher to see the requests leave; the DB tests point the built server at an in-process stub (`test-support/pushStub.ts`) and `startServer.ts` sets it to a dead port by default, so a test can never reach Expo. Leave it unset in production. |
| `PUSH_QUIET_HOURS` | unset (quiet hours on) | Exactly `off` disables the 22:00–07:00 Amman window in which family pushes go to the silent `quiet` channel (`modules/notifications/quietHours.ts`). The DB tests set it so no assertion depends on the time of day. Chat and admin pushes ignore it. |
| `INTERNAL_CRON_KEY` | unset → the route answers 404 | The shared key Cloud Scheduler sends as `x-internal-key` to `POST /api/internal/homework-reminders` (`routes/internal.ts`). Unset, empty or wrong all look the same: 404. Locally, set any string and `curl -X POST -H "x-internal-key: <it>" localhost:8080/api/internal/homework-reminders` runs the reminder (it needs `STUDENT_ACCOUNTS=true` and a database). In production it is a Secret Manager secret attached by hand — `docs/deploying.md`, «The homework reminder». The same key is half of what opens `POST /api/internal/homework-submission-sweep`; the other half is `HOMEWORK_SUBMISSION_SWEEP` (next row). |
| `HOMEWORK_SUBMISSION_SWEEP` | unset → the sweep route answers 404, even with the right `INTERNAL_CRON_KEY` | Only exactly `on` turns on `POST /api/internal/homework-submission-sweep` (`routes/internal.ts`; `ON`, `true`, `1` are off). Not a secret; set by hand on `iqraa-api` alone (`docs/deploying.md`, «The submission sweep»). **Leave it unset locally.** The sweep DELETES photos from whatever R2 bucket the `R2_*` credentials in your `.env` point at, and with no query string it is a real run. Its known-homework and ratio guards catch a local database that does not know the production homework, but **not a copy or Neon branch of the production database**, which knows it; they are a backstop, not permission. Never hold real R2 credentials, `INTERNAL_CRON_KEY` and this switch together on anything but `iqraa-api`. The switch keeps the sweep off elsewhere; it does not cover `iqraa-api`'s own database being restored or repointed, which needs the switch removed and the job paused first (`docs/deploying.md`, «The submission sweep», "Before restoring or repointing"). |

Family pushes also need `STUDENT_ACCOUNTS=true`; with it off they send nothing.

### Legacy / Replit-only (not required locally)

| Variable | Status |
|----------|--------|
| `AI_INTEGRATIONS_OPENAI_API_KEY` / `AI_INTEGRATIONS_OPENAI_BASE_URL` | Still accepted as aliases of `OPENAI_*` |
| `REPLIT_DEV_DOMAIN`, `REPLIT_EXPO_DEV_DOMAIN`, `REPLIT_INTERNAL_APP_DOMAIN` | Unused by local launchers |
| `REPL_ID`, `EXPO_PUBLIC_REPL_ID`, `EXPO_PACKAGER_PROXY_URL`, `REACT_NATIVE_PACKAGER_HOSTNAME` | Unused by local launchers |

Original Replit mobile script (optional): `pnpm --filter @workspace/mobile run dev:replit`.

---

## Math verifier

Optional SymPy microservice used by verified derivative generation:

```powershell
cd artifacts\math-verifier
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8090
```

Done criterion (20 items, zero wrong keys): `python prove_slice.py`

Set `MATH_VERIFIER_URL=http://127.0.0.1:8090` in the repo-root `.env`. API routes:

- `POST /api/generate/verified-derivative/template`
- `POST /api/generate/verified-derivative/ai`
- `POST /api/generate/verified-derivative/batch`
- `POST /api/verify/derivative`

---

## Hosting source PDFs on R2

`lib/curriculum/scripts/extract-text.ts` reads source books from
`attached_assets/…` on disk when they are there, and from R2 when they are
not. Since 2026-09-16 no PDF under `attached_assets/` is committed (they cost
every clone 174 MB), so a fresh clone has none of them and R2 is the only
path. Getting a large or newly-found PDF onto that disk
used to mean fetching it through Drive's MCP tools, which has two hard
failure modes on this project's sources: a 10MB single-call ceiling, and two
distinct corruption bugs on the large-file fallback (reversed lines on some
documents; blank, OCR-less pages on scanned ones). Cloudflare R2 replaces
that fetch path with a plain S3 GET/PUT — reachable even from sandboxes that
block Drive and `nccd.gov.jo` — with zero egress cost, so repeated extraction
runs are free beyond the flat storage price.

**To add a new source:**

1. Drag the PDF into the `iqraa-media` R2 bucket via the [Cloudflare
   dashboard](https://dash.cloudflare.com) (Storage & databases → R2 Object
   Storage → `iqraa-media` → Objects → drag and drop), or via any S3 client
   for files over ~300MB.
2. **Name it `<sourceId>.pdf`** — the same `sourceId` key used in
   `lib/curriculum/scripts/localSources.ts`'s `LOCAL_FILES` map (e.g.
   `math-s1-teacher-guide.pdf`). This is the only naming rule; it's what lets
   extraction find it automatically.
3. Set `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` in `.env`
   (`R2_BUCKET` defaults to `iqraa-media`) — get these from the Cloudflare
   dashboard: Storage & databases → R2 Object Storage, or a user-scoped
   Account API Token with `Workers R2 Storage: Edit` (the Access Key ID is
   that token's Token ID; the Secret Access Key is the SHA-256 hash of the
   token value — `curl "https://api.cloudflare.com/client/v4/user/tokens/verify"
   -H "Authorization: Bearer <token>"` returns the Token ID as `result.id`).
4. Run `pnpm --filter @workspace/curriculum run extract-text` — any
   `LOCAL_FILES` entry missing on disk is now fetched from R2 automatically
   before extraction runs.

**To back up a source already on disk** (so a future run, in this sandbox or
anyone else's, no longer needs the original Drive link at all):

```powershell
pnpm --filter @workspace/curriculum run upload-r2 math-s1-teacher-guide
# or upload everything LOCAL_FILES points at that exists locally:
pnpm --filter @workspace/curriculum run upload-r2 -- --all
```

Both scripts no-op (not error) when R2 env vars are unset — a checkout
without R2 configured behaves exactly as it did before this existed.

---

## OCR fallback for scanned PDFs

`extract-text.ts` reads a source through `pdf-parse` first and checks the
result against four gates (no text layer, broken font cmap, unshaped
presentation forms, transposed definite article). A source that fails any of
them falls back to `lib/curriculum/scripts/ocr.ts`, which rasterizes each
page and reads it with Tesseract — all four gate failures are bugs in the
PDF's own embedded text, and none of them exist in a rendered page image.

This needs two tools this project didn't previously depend on. Both are
optional at the project level: `extract-text.ts` runs exactly as it always
did (rejects the source with the same message) when either is missing.

1. **Poppler**, for `pdftoppm` — already needed for `pdftotext` (see the
   poppler landmine in `CLAUDE.md`: install the winget build, not
   `/mingw64/bin/pdftotext`, which returns almost no Arabic from these PDFs).
   `ocr.ts` finds it on `PATH`, then globs the winget package directory, then
   `POPPLER_BIN` if set (the `pdftoppm(.exe)` binary itself, not a directory).
2. **Tesseract**, with the Arabic language model:
   ```powershell
   winget install --id tesseract-ocr.tesseract -e
   ```
   Windows' package ships English only. Fetch Arabic separately (Program
   Files is usually not writable without elevation, so this project keeps its
   own copy rather than the tesseract install's own `tessdata/`):
   ```powershell
   mkdir "$HOME\.config\tessdata" -Force
   curl.exe -L -o "$HOME\.config\tessdata\ara.traineddata" `
     https://github.com/tesseract-ocr/tessdata/raw/main/ara.traineddata
   ```
   `ocr.ts` finds `tesseract` on `PATH`, then the standard
   `C:\Program Files\Tesseract-OCR\tesseract.exe`, then `TESSERACT_BIN` if
   set. It reads the language model from `TESSDATA_DIR` (default
   `~/.config/tessdata`) — override either env var for a different setup.

**Cost, in wall-clock time, not money:** OCR is slow — roughly 15-20 seconds
per page at the default 300 DPI (`OCR_DPI`), so a 130-page scanned book takes
the better part of an hour. Run it scoped to just the sources that need it:

```powershell
pnpm --filter @workspace/curriculum run extract-text -- bio-s1-teacher-guide
```

**Quality is not verified character-for-character.** Spot-checked on a real
scanned NCCD teacher guide: coherent, on-topic Arabic came back (lab safety
instructions, teaching notes), with occasional garbled words around small
decorative page elements (unit-badge numerals, icons). Treat OCR'd text as
one notch below a clean digital extraction, and read anything a teacher will
see quoted before trusting it.

---

## Run the backend

```powershell
pnpm run dev:api
```

Equivalent:

```powershell
pnpm --filter @workspace/api-server run dev
```

- Builds with esbuild, then starts `dist/index.mjs`
- Defaults: `PORT=8080`, `NODE_ENV=development`
- Health check: [http://localhost:8080/api/healthz](http://localhost:8080/api/healthz)

Production-style start (after `pnpm --filter @workspace/api-server run build`):

```powershell
$env:PORT=8080
pnpm --filter @workspace/api-server run start
```

---

## DB-backed API tests

Some api-server tests (`*.db.test.ts`) run against a real Postgres: each test file
creates its own throwaway database (`iqraa_test_<hex>`), applies the repo's
migrations, seeds rows, boots the **built bundle** against it and calls the real
routes. They **skip** unless `TEST_DATABASE_URL` is set, and **fail** if
`REQUIRE_DB_TESTS=true` (CI sets both).

```bash
pnpm --filter @workspace/api-server run build      # the tests boot dist/index.mjs
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres \
  pnpm --filter @workspace/api-server run test
```

`TEST_DATABASE_URL` is an *admin* URL: the harness only ever `CREATE`s and
`DROP`s databases named `iqraa_test_` + 12 hex characters, and never stores data
in the database the URL names. It refuses any host except `localhost`,
`127.0.0.1` and `[::1]` unless `ALLOW_REMOTE_TEST_DB=1`. A URL with query parameters
(`?sslmode=…`, `?host=…`) is refused unless `ALLOW_REMOTE_TEST_DB=1` too, because
a `?host=` overrides the host the driver actually connects to. Postgres 13 or
newer is required (the harness uses `DROP DATABASE … WITH (FORCE)`). Never point
it at a real database.

**`localhost` can be an SSH tunnel or a Cloud SQL proxy to a real server.** The
host check cannot see that, and the harness would then create and drop its own
`iqraa_test_*` databases there. Never point `TEST_DATABASE_URL` through a tunnel
to a real server.

No Postgres handy? Start a throwaway one (Postgres refuses to run as root, hence
`runuser`; adjust the binary path for your install):

```bash
B=/usr/lib/postgresql/16/bin; D=/tmp/pgtest-iqraa
mkdir -p $D && chown postgres:postgres $D
runuser -u postgres -- $B/initdb -D $D/data -A trust -U postgres
runuser -u postgres -- $B/pg_ctl -D $D/data -o "-p 55432 -k $D -c listen_addresses=127.0.0.1" -l $D/log -w start
# TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres
# when done:
runuser -u postgres -- $B/pg_ctl -D $D/data stop && rm -rf $D
```

## Test accounts for every role

No account can be a teacher, a student and a parent at once (`users.role` is one
value, and the role switch locks once there is a class or a link), so this seeds
three that are linked to each other and already past every first-run screen:

```bash
pnpm --filter @workspace/api-server run seed:test-accounts
# or with addresses in your own inbox (you+teacher@, you+student@, you+parent@):
pnpm --filter @workspace/api-server run seed:test-accounts -- --email-base you@gmail.com
```

- **teacher**: grade 10 maths picked, owns «العاشر أ — رياضيات (تجريبي)» with three students.
- **student**: linked to the first of them, «طالب تجريبي».
- **parent**: that same child's guardian.

All three sign in with email and password `IqrraTest-2026` (change it with
`--password`), and are already verified, so no code is emailed. Re-running resets
the passwords and adds only what is missing. In the app, Settings → «إضافة حساب
آخر» keeps all three signed in on one device.

Like lib/db's scripts it uses the repo-root `.env`'s `DATABASE_URL`, or the
shell's with `--from-env`. It refuses a database that is not on this machine
unless you pass `--allow-remote`. The password is published, so on a shared
database pass your own `--password` too.

## Run the frontend

In a **second** terminal:

```powershell
pnpm run dev:mobile
```

For Expo **web** specifically:

```powershell
pnpm run dev:mobile:web
```

Equivalent:

```powershell
pnpm --filter @workspace/mobile run dev
pnpm --filter @workspace/mobile run dev -- --web
```

- Defaults to packager port **8081**
- Points at `http://localhost:8080/api` unless you override `EXPO_PUBLIC_API_BASE_URL`
- Press `w` in the Expo CLI for web, or use `--web` as above

---

## API environment flow

Resolution order in `artifacts/mobile/services/apiClient.ts` → `getApiBaseUrl()`:

1. `EXPO_PUBLIC_API_BASE_URL` (preferred)
2. `EXPO_PUBLIC_DOMAIN` → `https://{domain}/api` (or `{url}/api` if it already includes a scheme)
3. **Dev only** fallback → `http://localhost:8080/api` **with a console warning**
4. **Production** fallback → relative `/api` (same-origin reverse proxy) **with a console error/warning**

| Mode | How env is loaded | Expected API URL |
|------|-------------------|------------------|
| **Web (development)** | `dev.mjs` loads repo-root `.env` into Metro; Expo also reads `artifacts/mobile/.env` | `http://localhost:8080/api` — never the Expo origin `:8081` |
| **Mobile (development)** | Same as web via `pnpm run dev:mobile` | Simulator/emulator: `http://localhost:8080/api`. Physical device: set `EXPO_PUBLIC_API_BASE_URL=http://<LAN-IP>:8080/api` |
| **Production / static build** | `scripts/build.js` loads root + mobile `.env`; requires `EXPO_PUBLIC_API_BASE_URL` or `EXPO_PUBLIC_DOMAIN` | Public HTTPS API URL. **Localhost is rejected** unless `ALLOW_LOCALHOST_API=1` (local test builds only) |

Quick checks:

```powershell
# API up
Invoke-RestMethod http://localhost:8080/api/healthz

# Wrong (Expo HTML — do not use as API)
# http://localhost:8081/api/auth/login  → text/html
```

---

## Suggested local workflow

1. Start Postgres and ensure `.env` `DATABASE_URL` is correct  
2. `pnpm --filter @workspace/db run push` (once / when schema changes)  
3. Terminal A: `pnpm run dev:api`  
4. Terminal B: `pnpm run dev:mobile:web`  
5. Open the Expo web URL (usually `http://localhost:8081`)

---

## Portability notes

Local Cursor/Windows does **not** need any `REPLIT_*` variables.

| Was Replit-specific | Local equivalent |
|---------------------|------------------|
| `AI_INTEGRATIONS_OPENAI_*` | `OPENAI_API_KEY` + optional `OPENAI_BASE_URL` |
| `REPLIT_*` / `EXPO_PUBLIC_DOMAIN` for API host | `EXPO_PUBLIC_API_BASE_URL` |
| `expo-router` origin `https://replit.com/` | `http://localhost:8081` in `app.json` |
| Unused `@replit/connectors-sdk` | Removed from root `package.json` |
| Mobile `dev` Replit proxy script | `scripts/dev.mjs` (Replit kept as `dev:replit`) |
| Mockup required `PORT`/`BASE_PATH` with no defaults | Local launcher defaults (`8082`, `/`) |

Still present but unused locally: `.replit*`, `artifact.toml`, `@replit/vite-plugin-*` (mockup only; cartographer loads only if `REPL_ID` is set).

**Not the product app:** `artifacts/mockup-sandbox`. Skip unless you need that canvas.

---

## Why `npm run dev` at the repo root fails

1. Root `package.json` has **no** `dev` script (use `dev:api` / `dev:mobile`).  
2. The workspace **requires pnpm** (`preinstall` rejects npm/yarn).  

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Use pnpm instead` | Run `pnpm install`, not `npm install` |
| `PORT environment variable is required` | Set `PORT` or use `pnpm run dev:api` (defaults 8080) |
| `DATABASE_URL must be set` | Add it to root `.env` |
| `SESSION_SECRET not set` | Add it to root `.env` |
| `AI_INTEGRATIONS_OPENAI_* must be set` | Add both vars, or avoid chat/generate routes until set |
| Frontend cannot reach API | Confirm API on 8080 and `EXPO_PUBLIC_API_BASE_URL=http://localhost:8080/api` |
| Native device cannot use `localhost` | Use your PC LAN IP in `EXPO_PUBLIC_API_BASE_URL` (e.g. `http://192.168.x.x:8080/api`) |
| esbuild / native module errors on Windows | Re-run `pnpm install` after the workspace override fix (platform binaries must not be stripped) |
| `'C:\Program' is not recognized` when starting API | Fixed in `artifacts/api-server/scripts/dev.mjs` (do not shell-spawn `node.exe` on Windows) |
| Auth/login returns 500 / `ECONNREFUSED` | Postgres is not running or `DATABASE_URL` is wrong. Install/start PostgreSQL, create DB `iqraa`, then `pnpm --filter @workspace/db run push` |
| `expo-secure-store` version warning | Compatibility warning only; app still bundles. Align versions later if secure storage misbehaves |
