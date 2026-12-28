# Replies to «اقترح ميزة» ideas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher who sends an idea from «اقترح ميزة» gets a status and a short reply back, sees them under «اقتراحاتي», and is pushed when an admin answers.

**Architecture:** Five additive columns on the existing `feedback` table (migration 0039). New routes in `routes/feedback.ts` (`GET /feedback/mine`, `POST /feedback/mine/seen`, admin `PATCH /feedback/:id`). Pure validation and push text in two small modules. A push helper modelled on `lib/joinRequestNotify.ts`. A new mobile screen `app/my-suggestions.tsx`, a Profile row with an "unseen" dot, and an admin reply sheet on the dashboard's idea cards.

**Tech Stack:** Express + Drizzle (Postgres), Expo / React Native (web build too), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-27-idea-replies-design.md` (binding; this plan argues from it).

## Global Constraints

- One additive migration only: `ADD COLUMN` (no DROP / RENAME / SET NOT NULL / type change). Generate it with `pnpm --filter @workspace/db run generate`; never `push`, never hand-write DDL; commit `lib/db/migrations/` including `meta/`.
- Statuses are exactly `received`, `planned`, `built`, `not_now`; the default is `received`. A reply is at most 300 characters after trim.
- Only `rating = 'idea'` rows can be answered; thumbs rows are never shown back to their author.
- Admin roles for `PATCH` and the admin list are `school_admin` and `system_admin` (`ADMIN_ROLES` in `routes/feedback.ts`).
- `feedback` is on the RLS DEFERRED list: routes use `db`; only the push reads the author's device tokens through `systemDb`.
- The push is awaited with `pushWithin` (Cloud Run throttles CPU after the response) and never throws; it is sent only when the status or the reply actually changed; it is silent at night through the quiet-hours helper.
- Arabic is the product language. Latin product name is "Iqrra" (never "Iqraa"/"Iqra"); Arabic brand is «إقرأ». Banned in copy and in replies: «طلاب» (use «طلبة»), the exact «اقرأ» (use «اقرَأ»), "Iqraa", "IQRA". Never «تم التحقق» for anything unverified.
- Mobile: colours from `useColors()` (no hex, text on a primary fill is `primaryForeground`); state declared with `aria-*` props, never `accessibilityState`; icon sizes from the scale in `constants/icons.ts` (14/16/20/24; 32/40/48/64 for hero glyphs); a `<Modal>` or sheet holding a text input wraps its body in `KeyboardSafeView`; do not add a `KeyboardAvoidingView` inside a screen.
- Tools: no `sed -i` / `perl -pi` / replace scripts on source; use the Edit tool. Stage named paths only. Mobile test files outside `services/__tests__/` never run.
- Single-test commands. API (from `artifacts/api-server`): `OPENAI_API_KEY=dummy node --experimental-strip-types --test <path>`. Mobile (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`. DB tests need `TEST_DATABASE_URL` (a throwaway Postgres: `docs`/`LOCAL_SETUP.md` "No Postgres handy?") and a fresh `pnpm --filter @workspace/api-server run build`.
- Gate every commit on the test output you just saw. Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.

---

### Task 1: Pure core — validation and push text

**Files:**
- Create: `artifacts/api-server/src/lib/feedbackReply.ts`
- Create: `artifacts/api-server/src/lib/__tests__/feedbackReply.test.ts`
- Create: `artifacts/api-server/src/modules/notifications/ideaReplyText.ts`
- Create: `artifacts/api-server/src/modules/notifications/__tests__/ideaReplyText.test.ts`
- Modify: `docs/superpowers/specs/2026-12-27-idea-replies-design.md` (the "trimmed and capped" line, see Step 7)

**Interfaces:**
- Produces (`feedbackReply.ts`):
  - `IDEA_STATUSES: readonly ["received","planned","built","not_now"]`, `type IdeaStatus`, `IDEA_REPLY_MAX = 300`
  - `isIdeaStatus(v: unknown): v is IdeaStatus`
  - `parseIdeaReply(body: unknown): { ok: true; value: { status?: IdeaStatus; reply?: string } } | { ok: false; error: string }`
  - `ideaReplyChanged(existing: { status: string; reply: string }, v: { status?: IdeaStatus; reply?: string }): boolean`
- Produces (`ideaReplyText.ts`): `IDEA_REPLY_SCREEN = "my-suggestions"`, `ideaReplyText(i: { status: IdeaStatus; reply: string }): PushText`, `ideaReplyDelivery(now: Date, quietOn: boolean)`, `ideaReplyData(): { screen: string }`.
- Consumes: `clip`, `TITLE_MAX`, `PushText` from `modules/notifications/familyPushText.ts`; `PUSH_CHANNEL` from `lib/pushNotifications.ts`; `isQuietHour` from `modules/notifications/quietHours.ts`.

- [ ] **Step 1: Write the failing test for the validation**

`artifacts/api-server/src/lib/__tests__/feedbackReply.test.ts`:

```ts
/**
 * An admin's answer to a «اقترح ميزة» idea: a status and/or a short reply. Pure; routes/feedback.ts calls it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { IDEA_REPLY_MAX, IDEA_STATUSES, ideaReplyChanged, isIdeaStatus, parseIdeaReply } from "../feedbackReply.ts";

describe("parseIdeaReply", () => {
  it("knows exactly four statuses, received first", () => {
    assert.deepEqual([...IDEA_STATUSES], ["received", "planned", "built", "not_now"]);
    assert.equal(isIdeaStatus("built"), true);
    assert.equal(isIdeaStatus("done"), false);
  });

  it("needs a status or a reply", () => {
    assert.equal(parseIdeaReply({}).ok, false);
    assert.equal(parseIdeaReply(undefined).ok, false);
    assert.equal(parseIdeaReply({ status: "planned" }).ok, true);
    assert.equal(parseIdeaReply({ reply: "شكرًا" }).ok, true);
  });

  it("refuses an unknown status and a reply that is not text", () => {
    assert.equal(parseIdeaReply({ status: "done" }).ok, false);
    assert.equal(parseIdeaReply({ reply: 5 }).ok, false);
  });

  it("trims the reply, and lets an admin clear it with an empty one", () => {
    assert.deepEqual(parseIdeaReply({ reply: "  سنعمل عليها  " }), { ok: true, value: { reply: "سنعمل عليها" } });
    assert.deepEqual(parseIdeaReply({ reply: "   " }), { ok: true, value: { reply: "" } });
  });

  it("refuses a reply over the cap instead of silently cutting the admin's words", () => {
    assert.equal(parseIdeaReply({ reply: "ا".repeat(IDEA_REPLY_MAX) }).ok, true);
    const long = parseIdeaReply({ reply: "ا".repeat(IDEA_REPLY_MAX + 1) });
    assert.equal(long.ok, false);
  });

  it("refuses the banned wording and names it", () => {
    for (const term of ["طلاب", "اقرأ", "Iqraa", "IQRA"]) {
      const r = parseIdeaReply({ reply: `نعمل مع ${term} قريبًا` });
      assert.equal(r.ok, false, term);
      assert.ok(!r.ok && r.error.includes(term), `the error should name ${term}`);
    }
    assert.equal(parseIdeaReply({ reply: "للطلبة وللمعلمين، اقرَأ الدرس" }).ok, true);
  });
});

describe("ideaReplyChanged", () => {
  const row = { status: "received", reply: "" };
  it("is false when nothing differs, or when the field is absent", () => {
    assert.equal(ideaReplyChanged(row, { status: "received" }), false);
    assert.equal(ideaReplyChanged(row, { reply: "" }), false);
    assert.equal(ideaReplyChanged({ status: "built", reply: "تم" }, { status: "built", reply: "تم" }), false);
  });
  it("is true when the status or the reply differs", () => {
    assert.equal(ideaReplyChanged(row, { status: "planned" }), true);
    assert.equal(ideaReplyChanged(row, { reply: "شكرًا" }), true);
    assert.equal(ideaReplyChanged({ status: "built", reply: "تم" }, { reply: "" }), true);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run (from `artifacts/api-server`): `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/feedbackReply.test.ts`
Expected: FAIL, `Cannot find module '../feedbackReply.ts'`.

- [ ] **Step 3: Implement the validation**

`artifacts/api-server/src/lib/feedbackReply.ts`:

```ts
/**
 * An admin's answer to a «اقترح ميزة» idea (PATCH /feedback/:id), kept pure so it
 * can be tested without a database.
 *
 * Two things in one body: a status (`received` is where every idea starts) and a
 * short free-text reply. Either may be sent alone. A reply over the cap is refused
 * rather than cut: it is the admin's own words, and a cut sentence says something
 * they did not mean.
 *
 * The banned wording is the product's (CLAUDE.md «Product wording»). The list in
 * artifacts/mobile/services/__tests__/i18nTerminology.test.ts is local to that
 * test and cannot be imported here, so this is a short copy of the terms that matter
 * in a sentence an admin types. A reply is a note, not app copy, so that test does
 * not cover it; if the two lists drift, this one is the one that guards replies.
 */
export const IDEA_STATUSES = ["received", "planned", "built", "not_now"] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

export const IDEA_REPLY_MAX = 300;

/** Each term with what to write instead; the error names the term. */
const BANNED: ReadonlyArray<{ term: string; use: string }> = [
  { term: "طلاب", use: "طلبة" },
  { term: "اقرأ", use: "اقرَأ (the verb) or إقرأ (the brand)" },
  { term: "Iqraa", use: "Iqrra" },
  { term: "IQRA", use: "Iqrra" },
];

export function isIdeaStatus(v: unknown): v is IdeaStatus {
  return typeof v === "string" && (IDEA_STATUSES as readonly string[]).includes(v);
}

export function parseIdeaReply(
  body: unknown,
): { ok: true; value: { status?: IdeaStatus; reply?: string } } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const value: { status?: IdeaStatus; reply?: string } = {};
  if (b.status !== undefined) {
    if (!isIdeaStatus(b.status)) return { ok: false, error: `status must be one of ${IDEA_STATUSES.join(", ")}` };
    value.status = b.status;
  }
  if (b.reply !== undefined) {
    if (typeof b.reply !== "string") return { ok: false, error: "reply must be text" };
    const reply = b.reply.trim();
    if ([...reply].length > IDEA_REPLY_MAX) return { ok: false, error: `reply is longer than ${IDEA_REPLY_MAX} characters` };
    const hit = BANNED.find(({ term }) => reply.includes(term));
    if (hit) return { ok: false, error: `reply contains "${hit.term}"; write ${hit.use} instead` };
    value.reply = reply;
  }
  if (value.status === undefined && value.reply === undefined) {
    return { ok: false, error: "send a status or a reply" };
  }
  return { ok: true, value };
}

/** Whether applying `v` to the stored row would change anything; an unchanged PATCH writes nothing and pushes nothing. */
export function ideaReplyChanged(
  existing: { status: string; reply: string },
  v: { status?: IdeaStatus; reply?: string },
): boolean {
  return (v.status !== undefined && v.status !== existing.status) || (v.reply !== undefined && v.reply !== existing.reply);
}
```

- [ ] **Step 4: Run it and see it pass**

Run: same command as Step 2. Expected: 8 tests pass, 0 fail.

- [ ] **Step 5: Write the failing test for the push text**

`artifacts/api-server/src/modules/notifications/__tests__/ideaReplyText.test.ts`:

```ts
/**
 * What the push to a teacher whose idea was answered says, where it lands and when it is silent. Pure.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { IDEA_STATUSES } from "../../../lib/feedbackReply.ts";
import { PUSH_CHANNEL } from "../../../lib/pushNotifications.ts";
import { IDEA_REPLY_SCREEN, ideaReplyData, ideaReplyDelivery, ideaReplyText } from "../ideaReplyText.ts";
import { TITLE_MAX } from "../familyPushText.ts";

describe("ideaReplyText", () => {
  it("has a title within the limit and a body for every status", () => {
    for (const status of IDEA_STATUSES) {
      const t = ideaReplyText({ status, reply: "" });
      assert.ok([...t.title].length <= TITLE_MAX, status);
      assert.ok(t.body.length > 0, status);
    }
  });

  it("says something different for each status", () => {
    const bodies = IDEA_STATUSES.map(status => ideaReplyText({ status, reply: "" }).body);
    assert.equal(new Set(bodies).size, IDEA_STATUSES.length);
  });

  it("puts the admin's reply after the status line and cuts a long one", () => {
    const t = ideaReplyText({ status: "built", reply: "أضفناها في التحديث الأخير" });
    assert.ok(t.body.includes("أضفناها في التحديث الأخير"));
    assert.ok(t.body.indexOf("نفّذنا") < t.body.indexOf("أضفناها"));
    const long = ideaReplyText({ status: "planned", reply: "ا".repeat(300) });
    assert.ok([...long.body].length <= 160);
  });

  it("never uses the banned wording", () => {
    for (const status of IDEA_STATUSES) {
      const t = ideaReplyText({ status, reply: "" });
      for (const term of ["طلاب", "اقرأ", "Iqraa", "IQRA"]) {
        assert.ok(!t.title.includes(term) && !t.body.includes(term), `${term} in ${status}`);
      }
    }
  });
});

describe("ideaReplyDelivery and data", () => {
  it("rings on the messages channel by day and goes quiet 22:00 to 07:00 Amman", () => {
    const noon = new Date("2026-12-27T09:00:00Z"); // 12:00 Amman
    const midnight = new Date("2026-12-27T21:30:00Z"); // 00:30 Amman
    assert.deepEqual(ideaReplyDelivery(noon, true), { channelId: PUSH_CHANNEL.messages, sound: "default" });
    assert.deepEqual(ideaReplyDelivery(midnight, true), { channelId: PUSH_CHANNEL.quiet, sound: null });
    assert.deepEqual(ideaReplyDelivery(midnight, false), { channelId: PUSH_CHANNEL.messages, sound: "default" });
  });
  it("lands on the screen the app maps to /my-suggestions", () => {
    assert.deepEqual(ideaReplyData(), { screen: IDEA_REPLY_SCREEN });
    assert.equal(IDEA_REPLY_SCREEN, "my-suggestions");
  });
});
```

- [ ] **Step 6: Run it and see it fail; then implement**

Run: `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/modules/notifications/__tests__/ideaReplyText.test.ts`. Expected: FAIL, module not found.

`artifacts/api-server/src/modules/notifications/ideaReplyText.ts`:

```ts
/**
 * What the push to a teacher whose «اقترح ميزة» idea was answered says, where tapping it
 * lands, and when it is silent. Pure — lib/ideaReplyNotify.ts finds the devices and sends.
 *
 * Arabic only, like every push here (familyPushText.ts): it goes out from an admin's
 * request with no locale of the author in hand. The status line is fixed wording; the
 * admin's own reply follows it, cut to fit.
 */
import { PUSH_CHANNEL } from "../../lib/pushNotifications.ts";
import type { IdeaStatus } from "../../lib/feedbackReply.ts";
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";
import { isQuietHour } from "./quietHours.ts";

/** `data.screen` for this push — the app maps it to /my-suggestions (notificationDeepLink.ts). */
export const IDEA_REPLY_SCREEN = "my-suggestions";

const BODY_MAX = 160;

const STATUS_LINE: Record<IdeaStatus, string> = {
  received: "وصلنا اقتراحك.",
  planned: "اقتراحك ضمن خطتنا.",
  built: "نفّذنا اقتراحك.",
  not_now: "لا يمكننا تنفيذ اقتراحك الآن.",
};

export function ideaReplyText(i: { status: IdeaStatus; reply: string }): PushText {
  const line = STATUS_LINE[i.status];
  const reply = i.reply.trim();
  return {
    title: clip("ردّ فريق إقرأ على اقتراحك", TITLE_MAX),
    body: clip(reply ? `${line} ${reply}` : line, BODY_MAX),
  };
}

/** Silent between 22:00 and 07:00 Amman, as the other teacher pushes are (quietHours.ts). */
export function ideaReplyDelivery(now: Date, quietOn: boolean): {
  channelId: typeof PUSH_CHANNEL.messages | typeof PUSH_CHANNEL.quiet;
  sound: "default" | null;
} {
  return quietOn && isQuietHour(now)
    ? { channelId: PUSH_CHANNEL.quiet, sound: null }
    : { channelId: PUSH_CHANNEL.messages, sound: "default" };
}

export function ideaReplyData(): { screen: string } {
  return { screen: IDEA_REPLY_SCREEN };
}
```

Run the test again. Expected: 6 tests pass, 0 fail. If `PUSH_CHANNEL.quiet` or `.messages` does not exist, read `lib/pushNotifications.ts` (`PUSH_CHANNEL`) and use the existing quiet and ordinary-message channel names; do not add a channel (a new one needs the app's `pushPolicy.ts` too).

- [ ] **Step 7: Make the spec say what the code does**

In `docs/superpowers/specs/2026-12-27-idea-replies-design.md`, under "Wording and validation", the line "reply trimmed and capped at 300" reads as if a long reply is cut. Edit it with the Edit tool so it says: reply trimmed; **over 300 characters is refused with a 400**, never cut.

- [ ] **Step 8: Commit**

```bash
git add artifacts/api-server/src/lib/feedbackReply.ts artifacts/api-server/src/lib/__tests__/feedbackReply.test.ts \
  artifacts/api-server/src/modules/notifications/ideaReplyText.ts artifacts/api-server/src/modules/notifications/__tests__/ideaReplyText.test.ts \
  docs/superpowers/specs/2026-12-27-idea-replies-design.md
git diff --cached --stat
git commit -m "Idea replies: pure validation and push text

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 2: Schema, migration, and the read routes

**Files:**
- Modify: `lib/db/src/schema/feedback.ts`
- Create (generated): `lib/db/migrations/0039_*.sql` and the `meta/` snapshot and journal entry
- Modify: `artifacts/api-server/src/routes/feedback.ts` (add `GET /feedback/mine`, `POST /feedback/mine/seen`; add `status`/`reply` to the admin list)
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (401 for `/feedback/mine`)
- Create: `artifacts/api-server/src/routes/__tests__/ideaReplies.db.test.ts` (the read half; Task 3 extends it)

**Interfaces:**
- Consumes: `IDEA_STATUSES` from Task 1 (the schema column is plain `text`; the constant is for the routes' tests).
- Produces: columns `feedback.status`, `.reply`, `.answeredAt`, `.answeredBy`, `.seenByAuthorAt`; `GET /feedback/mine` → `{ items: [{ id, comment, status, reply, createdAt, answeredAt, unseen }] }`; `GET /feedback/mine?summary=1` → `{ total, unseen }`; `POST /feedback/mine/seen` → `{ ok: true }`; admin `GET /feedback` items gain `status` and `reply` and accept `?status=`.

- [ ] **Step 1: Edit the schema**

In `lib/db/src/schema/feedback.ts` add `uuid` is already imported; add the five columns after `comment`:

```ts
  /** An idea's answer: 'received' | 'planned' | 'built' | 'not_now'. Thumbs rows stay 'received' and are never shown back. */
  status: text("status").notNull().default("received"),
  /** The admin's one-line reply, at most 300 characters (enforced by the route, lib/feedbackReply.ts). */
  reply: text("reply").notNull().default(""),
  /** Last time an admin changed the status or the reply. */
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  answeredBy: uuid("answered_by").references(() => users.id, { onDelete: "set null" }),
  /** When the author last opened «اقتراحاتي» after an answer; older than answeredAt means an unseen reply. */
  seenByAuthorAt: timestamp("seen_by_author_at", { withTimezone: true }),
```

`insertFeedbackSchema` already `omit`s only `id` and `createdAt`; add the new columns to that `omit` object (`status`, `reply`, `answeredAt`, `answeredBy`, `seenByAuthorAt` all `true`) so a client can never set them through POST /feedback.

- [ ] **Step 2: Generate the migration and read it**

Run: `pnpm --filter @workspace/db run generate`
Expected: a new `lib/db/migrations/0039_<name>.sql` containing only five `ALTER TABLE "feedback" ADD COLUMN …` statements and one `ADD CONSTRAINT "feedback_answered_by_users_id_fk"`. Open it and confirm there is no DROP, RENAME, SET NOT NULL or type change (CI's destructive-SQL gate). If the generator wants to touch anything else, stop and report.

- [ ] **Step 3: Write the failing DB test (read half)**

`artifacts/api-server/src/routes/__tests__/ideaReplies.db.test.ts` (model it on `remedialPlan.db.test.ts` and `diagnose.db.test.ts`: `describeDb`, `setupTestDb`, `startServer`, `call`, `seedFamilyWorld`):

```ts
/**
 * What this guards: the idea-reply routes against a real database — a teacher sees only their own ideas,
 * the unseen count and the seen marker, and the admin list carrying status and reply.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";

describeDb("idea replies over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let t1Idea: string;
  let t1Answered: string;
  let t1Thumb: string;
  let t2Idea: string;

  const insert = async (userId: string, rating: string, comment: string) =>
    (await db.pool.query<{ id: string }>(
      `INSERT INTO feedback (user_id, material_type, tool_id, rating, comment)
       VALUES ($1, $2, '', $3, $4) RETURNING id`,
      [userId, rating === "idea" ? "feature_request" : "quiz", rating, comment],
    )).rows[0]!.id;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    t1Idea = await insert(w.users.t1, "idea", "idea one");
    t1Answered = await insert(w.users.t1, "idea", "idea two");
    await db.pool.query(`UPDATE feedback SET status = 'planned', reply = 'قريبًا', answered_at = now() WHERE id = $1`, [t1Answered]);
    t1Thumb = await insert(w.users.t1, "up", "nice");
    t2Idea = await insert(w.users.t2, "idea", "someone else's idea");
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  it("is refused without a session", async () => {
    assert.equal((await call(on, "GET", "/feedback/mine", undefined)).status, 401);
    assert.equal((await call(on, "POST", "/feedback/mine/seen", undefined)).status, 401);
  });

  it("lists only the caller's own ideas, never thumbs or someone else's", async () => {
    const r = await call(on, "GET", "/feedback/mine", w.users.t1);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    const ids = r.json.items.map((i: { id: string }) => i.id).sort();
    assert.deepEqual(ids, [t1Idea, t1Answered].sort());
    assert.ok(!ids.includes(t1Thumb) && !ids.includes(t2Idea));
    const answered = r.json.items.find((i: { id: string }) => i.id === t1Answered);
    assert.equal(answered.status, "planned");
    assert.equal(answered.reply, "قريبًا");
    assert.equal(answered.unseen, true);
    assert.equal(r.json.items.find((i: { id: string }) => i.id === t1Idea).unseen, false);
  });

  it("the summary counts ideas and unseen replies", async () => {
    const r = await call(on, "GET", "/feedback/mine?summary=1", w.users.t1);
    assert.deepEqual(r.json, { total: 2, unseen: 1 });
  });

  it("seen clears the unseen count, and a later answer makes it unseen again", async () => {
    assert.equal((await call(on, "POST", "/feedback/mine/seen", w.users.t1)).status, 200);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 0 });
    await db.pool.query(`UPDATE feedback SET answered_at = now() + interval '1 second' WHERE id = $1`, [t1Answered]);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 1 });
  });

  it("another teacher's seen call does not touch this one's ideas", async () => {
    await call(on, "POST", "/feedback/mine/seen", w.users.t2);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 1 });
  });
});
```

- [ ] **Step 4: Implement the routes**

In `routes/feedback.ts` add `isNull`, `or`, `isNotNull` to the drizzle import as needed, and add (before `GET /feedback`):

```ts
// "Unseen" = answered, and not opened since: the author's own marker is null or older than the answer.
const unseenSql = sql<boolean>`(${feedback.answeredAt} IS NOT NULL AND (${feedback.seenByAuthorAt} IS NULL OR ${feedback.seenByAuthorAt} < ${feedback.answeredAt}))`;

// GET /feedback/mine — the caller's own ideas (never thumbs), newest first; `?summary=1` is only the two numbers the Profile dot needs.
router.get("/feedback/mine", authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const mine = and(eq(feedback.userId, req.user!.id), eq(feedback.rating, "idea"));
    if (req.query["summary"] === "1") {
      const [row] = await db
        .select({ total: sql<number>`count(*)::int`, unseen: sql<number>`count(*) FILTER (WHERE ${unseenSql})::int` })
        .from(feedback)
        .where(mine);
      res.json({ total: row?.total ?? 0, unseen: row?.unseen ?? 0 });
      return;
    }
    const items = await db
      .select({
        id: feedback.id,
        comment: feedback.comment,
        status: feedback.status,
        reply: feedback.reply,
        createdAt: feedback.createdAt,
        answeredAt: feedback.answeredAt,
        unseen: unseenSql,
      })
      .from(feedback)
      .where(mine)
      .orderBy(desc(feedback.createdAt))
      .limit(100);
    res.json({ items });
  } catch (err) {
    logger.error({ err }, "list my ideas failed");
    res.status(500).json({ error: "Failed to fetch your ideas" });
  }
});

// POST /feedback/mine/seen — the author opened «اقتراحاتي»: every answered idea of theirs is now seen. Idempotent.
router.post("/feedback/mine/seen", authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(feedback)
      .set({ seenByAuthorAt: new Date() })
      .where(and(eq(feedback.userId, req.user!.id), eq(feedback.rating, "idea"), sql`${feedback.answeredAt} IS NOT NULL`));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "mark ideas seen failed");
    res.status(500).json({ error: "Failed to mark your ideas as seen" });
  }
});
```

In the admin `GET /feedback` select add `status: feedback.status, reply: feedback.reply, answeredAt: feedback.answeredAt`; read `status` from `req.query` and add `isIdeaStatus(status) ? eq(feedback.status, status) : undefined` to `conditions` (import `isIdeaStatus` from `../lib/feedbackReply.ts`; the file's other local imports end in `.js`, so match that style: `../lib/feedbackReply.js`).

- [ ] **Step 5: 401 in the mount-order test**

In `mountOrder.test.ts`, next to the other 401 assertions (after the remedial-plan one), add:

```ts
    // «اقتراحاتي» belongs to a signed-in author; unguarded it would list anyone's ideas.
    const mine = await fetch(`${base}/feedback/mine`);
    assert.equal(mine.status, 401, "my ideas must require a token");
```

- [ ] **Step 6: Run, typecheck, commit**

Start a throwaway Postgres as in `LOCAL_SETUP.md` ("No Postgres handy?", use a port other than 55432 and 55433 if those are taken), then from `artifacts/api-server`:

```bash
pnpm --filter @workspace/api-server run build
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:<port>/postgres OPENAI_API_KEY=dummy node --experimental-strip-types --test src/routes/__tests__/ideaReplies.db.test.ts src/routes/__tests__/mountOrder.test.ts
pnpm --filter @workspace/api-server run typecheck
```

Expected: the DB test 5/5 (not skipped), mountOrder passes, typecheck exit 0. Also `pnpm --filter @workspace/db run test` if it exists (rlsCoverage etc.). Stop the Postgres you started. Then commit `lib/db/src/schema/feedback.ts`, `lib/db/migrations/` (the new SQL and `meta/`), `routes/feedback.ts`, the two test files.

---

### Task 3: Answering an idea — PATCH, the push, tests

**Files:**
- Create: `artifacts/api-server/src/lib/ideaReplyNotify.ts`
- Modify: `artifacts/api-server/src/routes/feedback.ts` (add `PATCH /feedback/:id`)
- Modify: `artifacts/api-server/src/routes/__tests__/ideaReplies.db.test.ts` (answer half)
- Create: `artifacts/api-server/src/routes/__tests__/feedbackRoute.test.ts` (source scan)

**Interfaces:**
- Consumes: `parseIdeaReply`, `ideaReplyChanged` (Task 1); `ideaReplyText`, `ideaReplyDelivery`, `ideaReplyData` (Task 1); the schema columns (Task 2); `pushWithin` from `../lib/pushWithin.ts`.
- Produces: `notifyAuthorOfIdeaReply(input: { userId: string; status: IdeaStatus; reply: string; now?: Date }): Promise<void>`; `PATCH /feedback/:id` → `{ changed: boolean, status, reply, answeredAt }`.

- [ ] **Step 1: Write the failing source scan**

`artifacts/api-server/src/routes/__tests__/feedbackRoute.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "..", "feedback.ts"), "utf8");
const notify = readFileSync(join(here, "..", "..", "lib", "ideaReplyNotify.ts"), "utf8");
const patch = src.slice(src.indexOf('router.patch("/feedback/:id"'));

describe("PATCH /feedback/:id", () => {
  it("exists and is for admins only", () => {
    assert.ok(src.includes('router.patch("/feedback/:id"'), "route missing");
    assert.match(patch.slice(0, 200), /requireRole\(\.\.\.ADMIN_ROLES\)/);
  });
  it("guards the id, validates through the pure parser and only answers ideas", () => {
    assert.match(patch, /UUID\.test\(id\)/);
    assert.match(patch, /parseIdeaReply\(req\.body\)/);
    assert.match(patch, /rating !== "idea"/);
  });
  it("writes nothing and pushes nothing when nothing changed", () => {
    assert.match(patch, /ideaReplyChanged\(/);
    assert.match(patch, /changed: false/);
  });
  it("awaits the push with pushWithin, before answering", () => {
    assert.match(patch, /await pushWithin\(/);
    assert.ok(patch.indexOf("await pushWithin(") < patch.indexOf("res.json({ changed: true"));
  });
});

describe("the mine routes are declared before the :id routes", () => {
  it("so `mine` is never read as an id", () => {
    const mine = src.indexOf('router.get("/feedback/mine"');
    const del = src.indexOf('router.delete("/feedback/:id"');
    assert.ok(mine !== -1 && del !== -1 && mine < del);
  });
});

describe("lib/ideaReplyNotify.ts", () => {
  it("reads the author's device tokens through the owner connection and never throws", () => {
    assert.match(notify, /systemDb as db/);
    assert.match(notify, /devicePushTokens/);
    assert.match(notify, /catch \(err\)/);
  });
  it("goes quiet at night through the shared helper", () => {
    assert.match(notify, /ideaReplyDelivery\(/);
    assert.match(notify, /quietHoursEnabled\(\)/);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run (from `artifacts/api-server`): `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/routes/__tests__/feedbackRoute.test.ts`
Expected: FAIL (no PATCH route, no notify file).

- [ ] **Step 3: Implement the push helper**

`artifacts/api-server/src/lib/ideaReplyNotify.ts`:

```ts
/**
 * Pushes a teacher when an admin answers their «اقترح ميزة» idea (routes/feedback.ts,
 * `PATCH /feedback/:id`). The caller decides that something changed; this finds the
 * author's devices and sends. Never throws — the answer is already committed, and a
 * push that fails must not turn it into an error. The caller awaits it through
 * `pushWithin`, before answering, because Cloud Run throttles the CPU once a response
 * is sent (CLAUDE.md, «Work after `res.json` may never run on Cloud Run»).
 */
// systemDb: the caller is an admin, and the author's device tokens are the author's —
// under row-level security `db` would read none of them.
import { systemDb as db, devicePushTokens } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import type { IdeaStatus } from "./feedbackReply.ts";
import { ideaReplyData, ideaReplyDelivery, ideaReplyText } from "../modules/notifications/ideaReplyText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

export async function notifyAuthorOfIdeaReply(input: {
  userId: string;
  status: IdeaStatus;
  reply: string;
  now?: Date;
}): Promise<void> {
  try {
    const tokens = await db
      .select({ expoPushToken: devicePushTokens.expoPushToken })
      .from(devicePushTokens)
      .where(eq(devicePushTokens.userId, input.userId));
    if (tokens.length === 0) return;

    const text = ideaReplyText({ status: input.status, reply: input.reply });
    const delivery = ideaReplyDelivery(input.now ?? new Date(), quietHoursEnabled());
    const results = await sendExpoPush(
      tokens.map(t => ({ to: t.expoPushToken, ...text, data: ideaReplyData(), ...delivery })),
    );
    const dead = deadTokensFrom(results);
    if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
  } catch (err) {
    logger.error({ err, userId: input.userId }, "idea reply push failed");
  }
}
```

(The unused `eq` import is used; if `sendExpoPush`'s message type rejects `data` as an object, mirror exactly what `joinRequestNotify.ts` passes.)

- [ ] **Step 4: Implement `PATCH /feedback/:id`**

In `routes/feedback.ts`, after the `DELETE` route, add (imports: `parseIdeaReply`, `ideaReplyChanged` from `../lib/feedbackReply.js`, `pushWithin` from `../lib/pushWithin.js`, `notifyAuthorOfIdeaReply` from `../lib/ideaReplyNotify.js`):

```ts
// PATCH /feedback/:id — admin only. Answer an idea: a status and/or a one-line reply. Only an idea can be answered.
// Nothing changed → 200 { changed: false }, no write and no push. The author is pushed once per real change, awaited
// (Cloud Run throttles CPU after the response).
router.patch("/feedback/:id", authMiddleware, requireRole(...ADMIN_ROLES), async (req: AuthenticatedRequest, res) => {
  const id = req.params["id"] as string;
  if (!UUID.test(id)) {
    res.status(404).json({ error: "Feedback not found" });
    return;
  }
  const parsed = parseIdeaReply(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const [row] = await db.select().from(feedback).where(eq(feedback.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: "Feedback not found" });
      return;
    }
    if (row.rating !== "idea") {
      res.status(400).json({ error: "Only ideas can be answered" });
      return;
    }
    if (!ideaReplyChanged(row, parsed.value)) {
      res.json({ changed: false, status: row.status, reply: row.reply, answeredAt: row.answeredAt });
      return;
    }
    const status = parsed.value.status ?? (row.status as IdeaStatus);
    const reply = parsed.value.reply ?? row.reply;
    const [updated] = await db
      .update(feedback)
      .set({ status, reply, answeredAt: new Date(), answeredBy: req.user!.id })
      .where(eq(feedback.id, id))
      .returning();
    logger.info({ actorId: req.user!.id, feedbackId: id, status }, "admin answered an idea");
    await pushWithin("idea reply push", () => notifyAuthorOfIdeaReply({ userId: row.userId, status, reply }));
    res.json({ changed: true, status: updated!.status, reply: updated!.reply, answeredAt: updated!.answeredAt });
  } catch (err) {
    logger.error({ err }, "answer idea failed");
    res.status(500).json({ error: "Failed to answer the idea" });
  }
});
```

Add `import type { IdeaStatus } from "../lib/feedbackReply.js";` (merge with the import above).

- [ ] **Step 5: Add the answer half to the DB test**

Append to `ideaReplies.db.test.ts` (inside the same `describeDb`; the admin is `w.users.t1`'s role? — no: the seed has teachers `t1`/`t2` and a parent; admins are not seeded). Insert an admin user in `before` with the same SQL the seed helper uses for users (`INSERT INTO users (first_name, last_name, role, email, …)`; read `seedFamilies.ts` `user()` and copy its columns, role `system_admin`), and a thumbs-row id already exists (`t1Thumb`). Tests to add:

```ts
  it("refuses PATCH from a teacher, a bad id, a thumbs row and an empty body", async () => {
    assert.equal((await call(on, "PATCH", `/feedback/${t1Idea}`, w.users.t1, { status: "built" })).status, 403);
    assert.equal((await call(on, "PATCH", `/feedback/not-a-uuid`, admin, { status: "built" })).status, 404);
    assert.equal((await call(on, "PATCH", `/feedback/${t1Thumb}`, admin, { status: "built" })).status, 400);
    assert.equal((await call(on, "PATCH", `/feedback/${t1Idea}`, admin, {})).status, 400);
    assert.equal((await call(on, "PATCH", `/feedback/${t1Idea}`, admin, { reply: "للطلاب" })).status, 400);
  });

  it("answers an idea: stamps who and when, and the author sees it as unseen", async () => {
    const r = await call(on, "PATCH", `/feedback/${t1Idea}`, admin, { status: "planned", reply: "  سنعمل عليها  " });
    assert.equal(r.status, 200, on.logs().slice(-1500));
    assert.equal(r.json.changed, true);
    assert.equal(r.json.reply, "سنعمل عليها");
    const row = (await db.pool.query(`SELECT status, reply, answered_by FROM feedback WHERE id = $1`, [t1Idea])).rows[0];
    assert.equal(row.status, "planned");
    assert.equal(row.answered_by, admin);
    const mine = await call(on, "GET", "/feedback/mine", w.users.t1);
    assert.equal(mine.json.items.find((i: { id: string }) => i.id === t1Idea).unseen, true);
  });

  it("an unchanged PATCH reports changed: false and does not move answered_at", async () => {
    const before = (await db.pool.query(`SELECT answered_at FROM feedback WHERE id = $1`, [t1Idea])).rows[0].answered_at;
    const r = await call(on, "PATCH", `/feedback/${t1Idea}`, admin, { status: "planned", reply: "سنعمل عليها" });
    assert.equal(r.json.changed, false);
    const after = (await db.pool.query(`SELECT answered_at FROM feedback WHERE id = $1`, [t1Idea])).rows[0].answered_at;
    assert.equal(String(after), String(before));
  });

  it("the admin list carries status and reply, and filters by status", async () => {
    const r = await call(on, "GET", "/feedback?status=planned", admin);
    assert.equal(r.status, 200);
    assert.ok(r.json.items.every((i: { status: string }) => i.status === "planned"));
    assert.ok(r.json.items.some((i: { id: string; reply: string }) => i.id === t1Idea && i.reply === "سنعمل عليها"));
  });

  it("deleting an idea removes it from the author's list", async () => {
    assert.equal((await call(on, "DELETE", `/feedback/${t1Idea}`, admin)).status, 200);
    const mine = await call(on, "GET", "/feedback/mine", w.users.t1);
    assert.ok(!mine.json.items.some((i: { id: string }) => i.id === t1Idea));
  });
```

(No device token is seeded, so the push finds none and returns; that is the real path for an author with no registered device. The text, channel and quiet hours are covered by `ideaReplyText.test.ts`.)

- [ ] **Step 6: Run, typecheck, commit**

Run the scan (`feedbackRoute.test.ts`), then with a throwaway Postgres and a fresh `pnpm build`: `ideaReplies.db.test.ts`, `mountOrder.test.ts`, and `pnpm --filter @workspace/api-server run typecheck`. Expected: all pass, 0 skipped. Commit the five files named above, nothing else.

---

### Task 4: Teacher side — «اقتراحاتي»

**Files:**
- Create: `artifacts/mobile/services/ideaReplies.ts`
- Create: `artifacts/mobile/services/__tests__/ideaReplies.test.ts`
- Create: `artifacts/mobile/app/my-suggestions.tsx`
- Modify: `artifacts/mobile/app/_layout.tsx` (register the route)
- Modify: `artifacts/mobile/services/notificationDeepLink.ts` (+ its test) — map the push's screen
- Modify: `artifacts/mobile/app/(tabs)/profile.tsx` (the «اقتراحاتي» row and dot)
- Modify: `artifacts/mobile/app/suggest-feature.tsx` (a link on the thank-you state)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts` (keys below)
- Create: `artifacts/mobile/services/__tests__/mySuggestionsScreen.test.ts`

**Interfaces:**
- Consumes: the API from Tasks 2–3; `apiFetch` from `./apiClient.ts`.
- Produces (`services/ideaReplies.ts`): `type IdeaStatus`, `IDEA_STATUSES`, `ideaStatusLabel(status, lang)`, `type MyIdea`, `getMyIdeas()`, `getMyIdeasSummary()`, `markMyIdeasSeen()`, `MY_IDEAS_KEY`, `MY_IDEAS_SUMMARY_KEY`.

- [ ] **Step 1: Write the failing service test**

`artifacts/mobile/services/__tests__/ideaReplies.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IDEA_STATUSES, ideaStatusLabel } from '../ideaReplies.ts';

describe('idea statuses', () => {
  it('match the API exactly, in the same order', () => {
    const api = readFileSync(join(import.meta.dirname, '..', '..', '..', 'api-server', 'src', 'lib', 'feedbackReply.ts'), 'utf8');
    const m = api.match(/IDEA_STATUSES = \[([^\]]+)\] as const/);
    assert.ok(m, 'IDEA_STATUSES not found in the API');
    const apiList = m[1]!.split(',').map(s => s.trim().replace(/"/g, ''));
    assert.deepEqual([...IDEA_STATUSES], apiList);
  });

  it('have a label in both languages, all different, and no banned wording', () => {
    for (const lang of ['ar', 'en'] as const) {
      const labels = IDEA_STATUSES.map(s => ideaStatusLabel(s, lang));
      assert.ok(labels.every(l => l.length > 0));
      assert.equal(new Set(labels).size, IDEA_STATUSES.length);
      assert.ok(labels.every(l => !/طلاب|اقرأ|Iqraa/.test(l)));
    }
    assert.equal(ideaStatusLabel('built', 'ar'), 'نفّذناها');
    assert.equal(ideaStatusLabel('not_now', 'ar'), 'ليس الآن');
  });
});
```

- [ ] **Step 2: Run and see it fail; implement the service**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/ideaReplies.test.ts` → FAIL, module not found.

`artifacts/mobile/services/ideaReplies.ts`:

```ts
/**
 * «اقتراحاتي»: a teacher's own «اقترح ميزة» ideas with the status and reply an admin gave them
 * (api-server routes/feedback.ts `GET /feedback/mine`). The status list is the API's, pinned by
 * ideaReplies.test.ts, because this app cannot import the server's file.
 */
import { apiFetch } from './apiClient.ts';

export const IDEA_STATUSES = ['received', 'planned', 'built', 'not_now'] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

const LABELS: Record<IdeaStatus, { ar: string; en: string }> = {
  received: { ar: 'وصلتنا', en: 'Received' },
  planned: { ar: 'مخطّط لها', en: 'Planned' },
  built: { ar: 'نفّذناها', en: 'Built' },
  not_now: { ar: 'ليس الآن', en: 'Not now' },
};

export function ideaStatusLabel(status: IdeaStatus | string, lang: 'ar' | 'en'): string {
  const l = (LABELS as Record<string, { ar: string; en: string }>)[status];
  return l ? l[lang] : status;
}

export interface MyIdea {
  id: string;
  comment: string;
  status: IdeaStatus;
  reply: string;
  createdAt: string;
  answeredAt: string | null;
  unseen: boolean;
}

export const MY_IDEAS_KEY = ['my-ideas'] as const;
export const MY_IDEAS_SUMMARY_KEY = ['my-ideas-summary'] as const;

async function readOk<T>(res: Response, action: string): Promise<T> {
  if (!res.ok) throw new Error(`${action} failed: ${res.status}`);
  return (await res.json()) as T;
}

export async function getMyIdeas(): Promise<MyIdea[]> {
  const body = await readOk<{ items: MyIdea[] }>(await apiFetch('/feedback/mine'), 'Loading your ideas');
  return body.items;
}

export async function getMyIdeasSummary(): Promise<{ total: number; unseen: number }> {
  return readOk(await apiFetch('/feedback/mine?summary=1'), 'Loading your ideas');
}

export async function markMyIdeasSeen(): Promise<void> {
  await readOk(await apiFetch('/feedback/mine/seen', { method: 'POST' }), 'Marking your ideas as seen');
}
```

Run the test again → pass.

- [ ] **Step 3: Locale keys (both files, same position, after `suggestFeatureAnother`)**

`services/locales/ar.ts`:

```ts
  ideaRepliesTitle: 'اقتراحاتي',
  ideaRepliesSubtitle: 'ما أرسلته وما ردّ به فريق إقرأ.',
  ideaRepliesEmpty: 'ستظهر اقتراحاتك هنا بعد إرسالها.',
  ideaRepliesError: 'تعذّر تحميل اقتراحاتك.',
  ideaRepliesRetry: 'إعادة المحاولة',
  ideaRepliesFromTeam: 'ردّ فريق إقرأ',
  suggestFeatureSeeMine: 'شاهد ردود اقتراحاتك',
```

`services/locales/en.ts`:

```ts
  ideaRepliesTitle: 'My suggestions',
  ideaRepliesSubtitle: 'What you sent, and what the Iqrra team replied.',
  ideaRepliesEmpty: 'Your ideas appear here once you send them.',
  ideaRepliesError: "We couldn't load your ideas.",
  ideaRepliesRetry: 'Try again',
  ideaRepliesFromTeam: 'Reply from the Iqrra team',
  suggestFeatureSeeMine: 'See replies to your ideas',
```

(Find the neighbour with `Grep` for `suggestFeatureAnother`; add with the Edit tool. If a key with one of these names already exists, reuse it instead and say so.)

- [ ] **Step 4: Write the failing screen test**

`artifacts/mobile/services/__tests__/mySuggestionsScreen.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import translations from '../i18n.ts';

const root = join(import.meta.dirname, '..', '..');
const screen = readFileSync(join(root, 'app', 'my-suggestions.tsx'), 'utf8');
const profile = readFileSync(join(root, 'app', '(tabs)', 'profile.tsx'), 'utf8');
const suggest = readFileSync(join(root, 'app', 'suggest-feature.tsx'), 'utf8');
const layout = readFileSync(join(root, 'app', '_layout.tsx'), 'utf8');

describe('«اقتراحاتي»', () => {
  it('has its words in both languages', () => {
    for (const k of ['ideaRepliesTitle', 'ideaRepliesSubtitle', 'ideaRepliesEmpty', 'ideaRepliesError', 'ideaRepliesRetry', 'ideaRepliesFromTeam', 'suggestFeatureSeeMine']) {
      for (const lang of ['ar', 'en'] as const) {
        assert.ok((translations[lang] as unknown as Record<string, string>)[k], `${k} (${lang})`);
      }
    }
  });
  it('is a registered route', () => {
    assert.match(layout, /name="my-suggestions"/);
  });
  it('declares state with aria-* props, takes colours from useColors, and marks replies seen after loading', () => {
    assert.ok(!screen.includes('accessibilityState='));
    assert.ok(!/\bpalette\b/.test(screen), 'use useColors, not palette');
    assert.match(screen, /useColors\(\)/);
    assert.match(screen, /markMyIdeasSeen\(\)/);
  });
  it('is reached from Profile (with an unseen dot) and from the thank-you state', () => {
    assert.match(profile, /router\.push\('\/my-suggestions'/);
    assert.match(profile, /getMyIdeasSummary/);
    assert.match(suggest, /\/my-suggestions/);
  });
});
```

Run → FAIL (screen missing).

- [ ] **Step 5: Implement the screen**

`artifacts/mobile/app/my-suggestions.tsx`:

```tsx
/**
 * «اقتراحاتي» — the teacher's own «اقترح ميزة» ideas, each with the status and the one-line reply an
 * admin gave it (api-server `GET /feedback/mine`). Opening it marks the answered ones as seen, which
 * clears the dot on Profile. Read-only: a new idea is sent from «اقترح ميزة».
 */
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { useSurface } from '@/components/ui/Surface';
import { MY_IDEAS_KEY, MY_IDEAS_SUMMARY_KEY, getMyIdeas, ideaStatusLabel, markMyIdeasSeen } from '@/services/ideaReplies';

export default function MySuggestionsScreen() {
  const colors = useColors();
  const surface = useSurface();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const queryClient = useQueryClient();
  const align = isRTL ? 'right' : 'left';
  const language: 'ar' | 'en' = lang === 'ar' ? 'ar' : 'en';

  const { data, isLoading, isError, refetch } = useQuery({ queryKey: MY_IDEAS_KEY, queryFn: getMyIdeas, staleTime: 0 });

  // Once the list is on screen the answers have been seen: clear the Profile dot. Failure is silent (the dot stays).
  useEffect(() => {
    if (!data || !data.some(i => i.unseen)) return;
    void markMyIdeasSeen()
      .then(() => queryClient.invalidateQueries({ queryKey: MY_IDEAS_SUMMARY_KEY }))
      .catch(() => {});
  }, [data, queryClient]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + (insets.top === 0 ? 14 : 8), backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <BackButton color={colors.foreground} />
          <Text style={[styles.title, { color: colors.foreground, textAlign: align, flex: 1 }]}>{t('ideaRepliesTitle')}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedForeground, textAlign: align }]}>{t('ideaRepliesSubtitle')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 40 }]}>
        <View style={styles.column}>
          {isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : isError ? (
            <View style={styles.center}>
              <Text style={[styles.note, { color: colors.mutedForeground }]}>{t('ideaRepliesError')}</Text>
              <Pressable onPress={() => { void refetch(); }} accessibilityRole="button" style={[styles.retry, { borderColor: colors.border, borderRadius: colors.radius }]}>
                <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium' }}>{t('ideaRepliesRetry')}</Text>
              </Pressable>
            </View>
          ) : !data || data.length === 0 ? (
            <Text style={[styles.note, { color: colors.mutedForeground }]}>{t('ideaRepliesEmpty')}</Text>
          ) : (
            data.map(idea => (
              <View key={idea.id} style={[styles.card, surface]} aria-label={ideaStatusLabel(idea.status, language)}>
                <View style={[styles.cardTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.chip, { borderColor: colors.border }]}>
                    <Text style={[styles.chipText, { color: colors.foreground }]}>{ideaStatusLabel(idea.status, language)}</Text>
                  </View>
                  {idea.unseen ? <View aria-hidden style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
                </View>
                <Text style={[styles.idea, { color: colors.foreground, textAlign: align }]} numberOfLines={6}>{idea.comment}</Text>
                {idea.reply ? (
                  <View style={[styles.reply, { borderColor: colors.border, backgroundColor: colors.background }]}>
                    <Text style={[styles.replyLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('ideaRepliesFromTeam')}</Text>
                    <Text style={[styles.replyText, { color: colors.foreground, textAlign: align }]}>{idea.reply}</Text>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, gap: 4 },
  headerRow: { alignItems: 'center', gap: 8 },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: 20 },
  subtitle: { fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20 },
  body: { padding: 16, alignItems: 'center' },
  column: { width: '100%', maxWidth: 640, gap: 12 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22, textAlign: 'center' },
  retry: { borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  card: { padding: 14, gap: 10 },
  cardTop: { alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontFamily: 'ReadexPro_500Medium', fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  idea: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22 },
  reply: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  replyLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: 12 },
  replyText: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22 },
});
```

The card's `aria-label` is only the status; if a style test (`designScale.test.ts`, `generatorScreens`, `cornerTheme`) objects to anything here, fix the screen, not the test.

- [ ] **Step 6: Register the route, the deep link, Profile and the thank-you link**

- `app/_layout.tsx`: after `<Stack.Screen name="suggest-feature" options={{ headerShown: false }} />` add `<Stack.Screen name="my-suggestions" options={{ headerShown: false }} />`.
- `services/notificationDeepLink.ts`: add to `SCREEN_ROUTES`: `// An admin answered the teacher's «اقترح ميزة» idea (api-server lib/ideaReplyNotify.ts). 'my-suggestions': '/my-suggestions',`. Add a case to its test file (find it with `Grep` for `routeFromNotificationData`): `assert.equal(routeFromNotificationData({ screen: 'my-suggestions' }), '/my-suggestions')`.
- `app/(tabs)/profile.tsx`: import `useQuery` from `@tanstack/react-query`, `getMyIdeasSummary`, `MY_IDEAS_SUMMARY_KEY` from `@/services/ideaReplies`; in `ProfileScreen` add `const { data: ideas } = useQuery({ queryKey: MY_IDEAS_SUMMARY_KEY, queryFn: getMyIdeasSummary, enabled: !!user, staleTime: 30_000 });`. Extend `SettingRow` with an optional `dot?: boolean` prop that draws `<View aria-hidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />` before the chevron. After the «اقترح ميزة» row add:

```tsx
          {user && (ideas?.total ?? 0) > 0 ? (
            <SettingRow
              icon="chatbubble-ellipses-outline"
              label={t('ideaRepliesTitle')}
              onPress={() => router.push('/my-suggestions' as any)}
              dot={(ideas?.unseen ?? 0) > 0}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
```

- `app/suggest-feature.tsx`: in the thank-you card, for a signed-in user (`!signedOut`), add under the «another» button a second `Pressable` (same style as `secondaryBtn`) with label `t('suggestFeatureSeeMine')` that does `router.push('/my-suggestions' as never)` (import `router` from `expo-router` if not imported), and after a successful send call `void queryClient.invalidateQueries({ queryKey: MY_IDEAS_SUMMARY_KEY })` (get `useQueryClient`) so the Profile row appears.

- [ ] **Step 7: Run, typecheck, commit**

From `artifacts/mobile`: `ideaReplies.test.ts`, `mySuggestionsScreen.test.ts`, the deep-link test file, `ariaState`, `i18n`, `i18nTerminology`, `iconSystem`, `designScale`, `cornerTheme`, `statusBar`, `tourTargets`. Then root `pnpm run typecheck` (check its exit code, not a grep). Expected: all 0 fail. Commit the named files only.

---

### Task 5: Admin — reply sheet and status filter

**Files:**
- Create: `artifacts/mobile/components/admin/IdeaReplySheet.tsx`
- Modify: `artifacts/mobile/app/admin/dashboard.tsx` (`FeedbackItem`, filter chips, `FeedbackRow` button, delete wording)
- Modify: `artifacts/mobile/services/ideaReplies.ts` (add `answerIdea`)
- Create: `artifacts/mobile/services/__tests__/ideaReplySheet.test.ts`

**Interfaces:**
- Consumes: `IDEA_STATUSES`, `ideaStatusLabel` (Task 4); `PATCH /feedback/:id` (Task 3); the dashboard's `apiJson`, `confirm`, `FilterChip`, `FeedbackRow`.
- Produces: `answerIdea(id, body: { status?: IdeaStatus; reply?: string }): Promise<{ changed: boolean; status: IdeaStatus; reply: string }>`; `<IdeaReplySheet visible item onClose onSaved />`.

- [ ] **Step 1: Write the failing test**

`artifacts/mobile/services/__tests__/ideaReplySheet.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const sheet = readFileSync(join(root, 'components', 'admin', 'IdeaReplySheet.tsx'), 'utf8');
const dash = readFileSync(join(root, 'app', 'admin', 'dashboard.tsx'), 'utf8');
const svc = readFileSync(join(root, 'services', 'ideaReplies.ts'), 'utf8');

describe('the admin reply sheet', () => {
  it('wraps its body in KeyboardSafeView, because it holds a text input in a Modal', () => {
    assert.match(sheet, /<Modal\b/);
    assert.match(sheet, /<KeyboardSafeView\b/);
  });
  it('offers every status, caps the reply at 300 and shows a counter', () => {
    assert.match(sheet, /IDEA_STATUSES\.map/);
    assert.match(sheet, /maxLength=\{300\}/);
  });
  it('declares state with aria-* props', () => {
    assert.ok(!sheet.includes('accessibilityState='));
    assert.match(sheet, /aria-selected=/);
  });
  it('saves through PATCH /feedback/:id', () => {
    assert.match(svc, /\/feedback\/\$\{id\}/);
    assert.match(svc, /method: 'PATCH'/);
  });
});

describe('the dashboard idea list', () => {
  it('has a reply button on an idea, a status filter, and a delete that says the author is not told', () => {
    assert.match(dash, /IdeaReplySheet/);
    assert.match(dash, /statusFilter/);
    assert.match(dash, /not told|لن يُبلَّغ/);
  });
});
```

Run (from `artifacts/mobile`) → FAIL.

- [ ] **Step 2: Add `answerIdea` to the service**

Append to `services/ideaReplies.ts`:

```ts
/** Admin only: answer an idea with a status and/or a one-line reply (PATCH /feedback/:id). */
export async function answerIdea(
  id: string,
  body: { status?: IdeaStatus; reply?: string },
): Promise<{ changed: boolean; status: IdeaStatus; reply: string }> {
  const res = await apiFetch(`/feedback/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  if (!res.ok) {
    let detail = '';
    try { detail = ((await res.json()) as { error?: string }).error ?? ''; } catch { /* not JSON */ }
    throw new Error(detail || `Answering the idea failed: ${res.status}`);
  }
  return (await res.json()) as { changed: boolean; status: IdeaStatus; reply: string };
}
```

(The dashboard uses its own `apiJson`; use whichever the dashboard already uses inside `onSaved`'s caller, but the sheet itself calls `answerIdea` so it has one tested path.)

- [ ] **Step 3: Implement the sheet**

`artifacts/mobile/components/admin/IdeaReplySheet.tsx`:

```tsx
/**
 * An admin's answer to one «اقترح ميزة» idea: pick a status, optionally write one line. Saving calls
 * `answerIdea`; the author is pushed by the API if anything changed. The reply is the admin's own words:
 * the API refuses banned wording and anything over 300 characters, and the error shows under the box.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { IDEA_STATUSES, answerIdea, ideaStatusLabel, type IdeaStatus } from '@/services/ideaReplies';

export interface IdeaReplyTarget { id: string; comment: string; status: IdeaStatus; reply: string }

export function IdeaReplySheet({ item, ar, isRTL, onClose, onSaved }: {
  item: IdeaReplyTarget | null;
  ar: boolean;
  isRTL: boolean;
  onClose: () => void;
  onSaved: (next: { id: string; status: IdeaStatus; reply: string }) => void;
}) {
  const colors = useColors();
  const [status, setStatus] = useState<IdeaStatus>('received');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!item) return;
    setStatus(item.status); setReply(item.reply); setError(''); setBusy(false);
  }, [item]);
  if (!item) return null;
  const lang = ar ? 'ar' : 'en';
  const align = isRTL ? 'right' : 'left';

  const save = async () => {
    setBusy(true); setError('');
    try {
      const r = await answerIdea(item.id, { status, reply });
      onSaved({ id: item.id, status: r.status, reply: r.reply });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardSafeView style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <View style={{ backgroundColor: colors.card, borderRadius: colors.radius, padding: 16, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' }}>
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 16, textAlign: align }}>
            {ar ? 'الردّ على الاقتراح' : 'Reply to the idea'}
          </Text>
          <Text numberOfLines={4} style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20, textAlign: align }}>
            {item.comment}
          </Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
            {IDEA_STATUSES.map(s => {
              const on = s === status;
              return (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  accessibilityRole="button"
                  aria-selected={on}
                  style={{ borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
                    {ideaStatusLabel(s, lang)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={reply}
            onChangeText={v => { setReply(v); if (error) setError(''); }}
            placeholder={ar ? 'ردّ قصير (اختياري)' : 'A short reply (optional)'}
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={300}
            accessibilityLabel={ar ? 'ردّ' : 'Reply'}
            style={{ color: colors.foreground, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, padding: 10, minHeight: 80, textAlign: align, fontFamily: 'Almarai_400Regular', fontSize: 14 }}
          />
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 11, textAlign: align }}>{reply.length}/300</Text>
          {!!error && <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 12, textAlign: align }}>{error}</Text>}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, justifyContent: 'flex-end' }}>
            <Pressable onPress={onClose} accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium' }}>{ar ? 'إلغاء' : 'Cancel'}</Text>
            </Pressable>
            <Pressable
              onPress={() => { void save(); }}
              disabled={busy}
              accessibilityRole="button"
              aria-disabled={busy}
              style={{ backgroundColor: colors.primary, borderRadius: colors.radius, paddingHorizontal: 18, paddingVertical: 10, minHeight: 44, justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
            >
              {busy ? <ActivityIndicator color={colors.primaryForeground} /> : (
                <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold' }}>{ar ? 'حفظ' : 'Save'}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}
```

Check `components/ui/KeyboardSafeView` exports a named `KeyboardSafeView` that accepts `style`; read how another `<Modal>` with an input wraps its body and copy that exact usage. The scrim colour `rgba(0,0,0,0.45)` is a literal; if `designScale`/`generatorScreens` tests object to a hand-written colour, take the scrim from an existing modal's tokens instead.

- [ ] **Step 4: Wire the dashboard**

In `app/admin/dashboard.tsx`:
- Extend `FeedbackItem` with `status?: IdeaStatus; reply?: string;` (import the type and `IdeaReplySheet`).
- Add state `const [statusFilter, setStatusFilter] = useState<'all' | IdeaStatus>('received');` and, only while `filter === 'idea'`, add `&status=${statusFilter}` to the `/feedback?...` query when `statusFilter !== 'all'`; reload the list when it changes (mirror how `filter` triggers a reload). Render, only while `filter === 'idea'`, a second chip row: one `FilterChip` per `IDEA_STATUSES` entry (label `ideaStatusLabel(s, lang)`) plus «الكل» / "All".
- Add state `const [replyTo, setReplyTo] = useState<FeedbackItem | null>(null);`, render `<IdeaReplySheet item={replyTo ? { id: replyTo.id, comment: replyTo.comment, status: replyTo.status ?? 'received', reply: replyTo.reply ?? '' } : null} ar={lang === 'ar'} isRTL={isRTL} onClose={() => setReplyTo(null)} onSaved={n => setItems(cur => cur.map(i => i.id === n.id ? { ...i, status: n.status, reply: n.reply } : i))} />` once near the list.
- `FeedbackRow` gets an `onReply?: () => void` prop; for `item.rating === 'idea'` it renders a small «ردّ» / "Reply" `Pressable` (44-point target) next to the mailto link, and, under the comment, a line `ideaStatusLabel(item.status ?? 'received', lang) + (item.reply ? ' · ' + item.reply : '')` in the muted style. The existing email-reply `mailto` link stays: an admin can still write to someone by email.
- The delete confirm for an idea says the author is not told: title unchanged; add `message: lang === 'ar' ? 'لن يُبلَّغ صاحب الاقتراح بالحذف.' : 'The author is not told when an idea is deleted.'` if `confirm` takes a `message`, else append it to the title for ideas only.

- [ ] **Step 5: Run, typecheck, commit**

`ideaReplySheet.test.ts`, `ideaReplies.test.ts`, `ariaState`, `i18n`, `iconSystem`, `designScale`, `cornerTheme`, then root typecheck (exit code). Commit the sheet, dashboard, service and test.

---

### Task 6: Register the change, final verification, status log

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `services/locales/ar.ts`, `en.ts`
- Modify: `artifacts/mobile/services/appHelp.ts`, `appHelpRules.ts`, `services/__tests__/appHelp.test.ts`, locales (`howIdeaReplies`)
- Modify: `docs/status-log.md` (top)

- [ ] **Step 1: «ما الجديد»**

At the **top** of `WHATS_NEW` (newest first; date is the day it merges, `2026-12-27` unless merged later — `whatsNew.test.ts` fails an entry placed below an older one) add:

```ts
  {
    id: 'idea-replies',
    // The day it merges — re-date it if the merge is another day.
    date: '2026-12-27',
    roles: ['teacher'],
    titleKey: 'whatsNewIdeaRepliesTitle',
    bodyKey: 'whatsNewIdeaRepliesBody',
    route: '/my-suggestions',
  },
```

Locale keys (ar / en), next to the other `whatsNew*` keys:

```ts
  whatsNewIdeaRepliesTitle: 'نردّ على اقتراحاتك',
  whatsNewIdeaRepliesBody: 'صارت اقتراحاتك التي ترسلها من «اقترح ميزة» تصلها ردود: حالة الاقتراح وسطر من فريق إقرأ، وتجدها في «اقتراحاتي» داخل الملف الشخصي.',
```
```ts
  whatsNewIdeaRepliesTitle: 'We reply to your suggestions',
  whatsNewIdeaRepliesBody: 'Ideas you send from «Suggest a feature» now get an answer: a status and a line from the Iqrra team, under «My suggestions» in your profile.',
```

(`whatsNew.test.ts` requires the route to be one every named role may open: `/my-suggestions` is a plain signed-in screen; if `routeGating.ts` or the test's route list rejects it, add it where `/suggest-feature` is handled, not the other way round.)

- [ ] **Step 2: Help**

Add to `appHelp.ts` (same shape as the `remedial-plan` entry): `{ id: 'idea-replies', route: '/my-suggestions', labelKey: 'ideaRepliesTitle', pathKeys: ['tabProfile', 'suggestFeature'], isTool: false, keywords: ['اقتراحاتي', 'رد على اقتراح', 'ردود الاقتراحات', 'my suggestions'], howKey: 'howIdeaReplies' },`. Add the rule to `appHelpRules.ts` next to the `remedial-plan` rule:

```ts
  {
    id: 'idea-replies',
    res: [
      new RegExp(EN_RULE_LEAD + String.raw`(?:see|check|find|open|read|get)\s+(?:the\s+)?(?:replies|answers|responses)\s+(?:to|for|on)\s+(?:my\s+)?(?:suggestions?|ideas?|feature\s+requests?)` + EN_RULE_TAIL),
      new RegExp(AR_RULE_LEAD + String.raw`(?:اشوف|اطلع|افتح|اقرا|اعرف)\s+(?:ال)?رد(?:ود)?\s+(?:علي|على)\s+(?:ال)?اقتراح(?:ات)?(?:ي)?` + AR_RULE_TAIL),
    ],
  },
```

Answer text (ar / en) as `howIdeaReplies`:

```ts
  howIdeaReplies: 'افتح الملف الشخصي ثم «اقتراحاتي». يظهر هناك كل اقتراح أرسلته من «اقترح ميزة» مع حالته وردّ فريق إقرأ إن وُجد، وتصلك رسالة على جهازك حين نردّ. الصف يظهر بعد أن ترسل اقتراحك الأول.',
  howIdeaReplies: 'Open your profile, then «My suggestions». Every idea you sent from «Suggest a feature» is there with its status and the Iqrra team\'s reply when there is one, and you get a notification when we reply. The row appears after you send your first idea.',
```

Pins in `appHelp.test.ts` (same arrays as the remedial ones): `['كيف اشوف الرد على اقتراحي', 'howIdeaReplies']`, `['how do i see the replies to my suggestions', 'howIdeaReplies']`, plus `describe('howIdeaReplies answer')` asserting both languages name «اقتراحاتي» / "My suggestions". If a pin fails because of how the Arabic is normalised (hamza, ى→ي), adjust the regex in `appHelpRules.ts` until the test passes; the test is the spec.

- [ ] **Step 3: Status log**

At the **top** of `docs/status-log.md` (directly under the header block, above the newest entry, with a blank line after) add «Replies to «اقترح ميزة» ideas (2026-12-27)» with: what changed; what was verified (the commands and counts you actually ran); what was not (no device push to a real phone, no Word/PDF involved, Android not checked, no browser check unless you ran one); known limits copied from the spec's list.

- [ ] **Step 4: Verify everything CI runs for these surfaces**

```bash
pnpm run typecheck                                              # check the exit code
pnpm --filter @workspace/api-server run build && pnpm --filter @workspace/api-server run test   # with TEST_DATABASE_URL set to a throwaway Postgres so the DB tests run, not skip
cd artifacts/mobile && pnpm test                                # silent for ~10 minutes; not a hang
```

Expected: typecheck exit 0; api-server all pass, none skipped for the new DB test; mobile all pass. State the counts in the status log.

- [ ] **Step 5: Commit**

Stage the named files (`whatsNew.ts`, `locales/ar.ts`, `locales/en.ts`, `appHelp.ts`, `appHelpRules.ts`, `appHelp.test.ts`, `docs/status-log.md`), check `git diff --cached --stat` for anything unexpected and for `Bin N -> M bytes`, and commit.
