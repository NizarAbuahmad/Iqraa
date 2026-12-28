# Replies to «اقترح ميزة» ideas — design

Workshop item 15 («صندوق المقترحات»). The box itself exists since 2026-10-03 (`app/suggest-feature.tsx`,
`POST /feedback` with rating `idea`, admin list and delete in `app/admin/dashboard.tsx`). What it lacks is the
answer: a teacher who sends an idea never hears back, and an admin's only status is deleting the row. This
closes that loop for **signed-in** ideas.

## Decisions (made with the user)

- Item 15 already exists; the work is "close the loop" (not discoverability, not a new box).
- The teacher gets a **status plus a short reply**, sees it under «اقتراحاتي», and is pushed when it changes.
- One additive migration on the existing `feedback` table; no new table.
- Signed-out ideas (`POST /site/ideas`, `site_signups`) are out of scope: no account to answer.

## Data (migration 0039, additive only — no DROP/RENAME/SET NOT NULL/type change)

On `feedback`, used only by `rating = 'idea'` rows (thumbs rows stay `received`, are never shown back):

| Column | Type | Meaning |
| --- | --- | --- |
| `status` | text not null default `'received'` | `received` · `planned` · `built` · `not_now` |
| `reply` | text not null default `''` | admin's one-line answer, trimmed, at most 300 characters |
| `answered_at` | timestamptz null | last time an admin changed status or reply |
| `answered_by` | uuid null → `users.id` on delete set null | which admin |
| `seen_by_author_at` | timestamptz null | when the author last opened «اقتراحاتي» after an answer |

`status` values live in one constant (`IDEA_STATUSES`) shared by the route and its tests; the DB column is plain
text like the existing `rating`, so adding a status later is not a migration.

## API (`routes/feedback.ts`, same router)

- `GET /feedback/mine` — any signed-in user; their own `idea` rows, newest first: `id, comment, status, reply,
  createdAt, answeredAt, unseen` (`unseen` = answered and `seen_by_author_at` is null or older than
  `answered_at`). `?summary=1` returns only `{ total, unseen }` for the Profile dot.
- `POST /feedback/mine/seen` — sets `seen_by_author_at = now()` on the caller's answered ideas. Idempotent.
- `PATCH /feedback/:id` — `school_admin` / `system_admin` (same roles as the existing list). Body `{ status?,
  reply? }`; at least one; UUID-guarded (404 on a malformed id, like DELETE). Only `idea` rows can be answered
  (400 otherwise). Stamps `answered_at` / `answered_by`. If neither the status nor the reply changed, answers 200
  `{ changed: false }`, writes nothing and sends no push.
- `GET /feedback` (admin list) gains `status` and `reply` on each item and an optional `status` filter.
- Order of routes: `/feedback/mine*` are declared before `/feedback/:id` so `mine` is never read as an id.
- `feedback` is on the row-level-security DEFERRED list (no policy yet), so the routes use `db` like the rest of
  the file. Only the push reads the author's device tokens through `systemDb` (the admin's request cannot see
  another user's rows once RLS is enforced), as `joinRequestNotify.ts` does.

## The push (`lib/ideaReplyNotify.ts`, pure text in `modules/notifications/ideaReplyText.ts`)

- Sent from `PATCH` only when the status or the reply changed, to the author's devices, awaited with
  `pushWithin` (Cloud Run throttles CPU after the response — CLAUDE.md).
- Title «ردّ فريق إقرأ على اقتراحك»; body is the status line («نفّذناها» / «مخطّط لها» / «ليس الآن»), then the
  reply if any, cut to fit. Data routes to `/my-suggestions`. The push text is Arabic only (the author's device
  language is not known server-side; this matches `joinRequestText` in `lib/joinRequestNotify`).
- Silent at night through the same quiet-hours helper as the other teacher pushes; dead tokens pruned.
- Never throws: the answer is already committed. Not governed by the family push switches (homework / exams /
  results): those are the family's, this is a teacher's.

## Teacher screen (`app/my-suggestions.tsx`, route in `_layout.tsx`)

- Entry: under «اقترح ميزة» on Profile, a row «اقتراحاتي» shown only when the user has sent at least one idea
  (`summary.total > 0`), with a dot when `summary.unseen > 0`. Also linked from the thank-you state of
  `suggest-feature.tsx`.
- One card per idea: the first lines of what they wrote, a status chip (labels below), and the reply under it.
  Opening the list calls `POST /feedback/mine/seen` once the list has loaded.
- Labels (ar / en): «وصلتنا» / Received · «مخطّط لها» / Planned · «نفّذناها» / Built · «ليس الآن» / Not now.
- Empty state: a line saying ideas appear here once sent. Error state with a retry, like the other lists.
- Chips take colours from `useColors()`; text on a fill is `primaryForeground`; state is declared with `aria-*`
  props (never `accessibilityState`, `ariaState.test.ts`).
- Reply text is the admin's own words and carries no verification badge.

## Admin (`app/admin/dashboard.tsx`)

- Ideas filter gains chips: «وصلتنا» (default for the ideas view, so the to-do is what is unanswered), planned,
  built, not now, all.
- Each idea card has «ردّ»: a sheet with the four status buttons and a reply box (300-character counter). Saving
  calls `PATCH /feedback/:id`; the card then shows the status and reply. The sheet holds a text input, so its
  body is wrapped in `KeyboardSafeView` (CLAUDE.md, Android keyboard).
- Delete stays for spam; its confirm text says the author is not told.

## Wording and validation (`lib/feedbackReply.ts`, pure)

- Status must be one of `IDEA_STATUSES`; reply trimmed; **over 300 characters is refused with a 400**, never cut; the repo's banned wording («طلاب»,
  exact «اقرأ», "Iqraa", …) in a reply is refused with a 400 naming the word, so the product voice stays
  consistent. The list in `i18nTerminology.test.ts` is local to that mobile test and cannot be imported by the
  API, so `feedbackReply.ts` keeps its own short list: «طلاب» (use «طلبة»), the exact «اقرأ» (use «اقرَأ»),
  "Iqraa" / "IQRA" (the product is "Iqrra"). A test refuses each term; the list can drift from the mobile one,
  which is a known limit (a reply is an admin's note, not app copy, so the mobile test does not cover it).
- "Changed?" is decided here: compares trimmed reply and status to the stored row.

## Tests

- `feedbackReply.test.ts` (pure): statuses, trim and cap, banned wording, unchanged detection.
- `ideaReplyText.test.ts` (pure): title/body per status, reply cut, no bare imperative (Arabic only).
- `feedbackRoute.test.ts` (source scan, as other routes): `mine` declared before `:id`, PATCH guarded by
  `requireRole`, push awaited with `pushWithin`, push reads tokens through `systemDb`.
- `ideaReplies.db.test.ts` (real Postgres, like `remedialPlan.db.test.ts`): a teacher sees only their own ideas;
  a non-admin gets 403 on PATCH; PATCH sets `answeredAt` / `answeredBy`; `unseen` and `seen` behave; an unchanged
  PATCH reports `changed: false`; a thumbs row cannot be answered; deleting an idea removes it from the author's
  list; `mountOrder.test.ts` gets a 401 for `/feedback/mine`.
- Mobile: `mySuggestionsScreen.test.ts` (labels in both languages, `aria-*`, no `palette`, `KeyboardSafeView` in
  the admin sheet), `whatsNew.test.ts` / `appHelp.test.ts` for the entries below.

## What ships

- One additive migration; CI's destructive-SQL gate does not trigger. A merge deploys the API (with its
  migration), the web bundle and the `preview` OTA channel; the Android `production` channel stays manual. No
  `app.json`, env or flag change.
- «ما الجديد» entry `idea-replies` (roles `['teacher']`, route `/my-suggestions`, no `toolId`, dated the day it
  merges) and a help answer («هل يرد فريق إقرأ على اقتراحاتي؟»).
- Status-log entry at the top of `docs/status-log.md`.

## Known limits (to state in the PR)

- Signed-out ideas get no reply (no account); only `site_signups` ideas with an email could be answered by hand.
- One reply per idea, editable; no thread.
- The reply is whatever language the admin writes; there is no translation.
- A push reaches only a device that registered a token; the list inside the app is the record.
- «ليس الآن» is a status, not a verdict on the idea; the wording is the admin's to choose.
- Existing ideas start at `received` with no `answered_at`, so nothing is pushed for them retroactively.
