import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  mediaUserKey,
  UNSPLASH_HOURLY,
  YOUTUBE_DAILY,
  YOUTUBE_HOURLY,
} from "../mediaLookupLimits.ts";

const HOUR = 60 * 60 * 1000;

describe("media lookup ceilings", () => {
  it("are per-user windows with distinct bucket names", () => {
    const names = [UNSPLASH_HOURLY, YOUTUBE_HOURLY, YOUTUBE_DAILY].map(s => s.name);
    assert.equal(new Set(names).size, 3);
    assert.equal(UNSPLASH_HOURLY.windowMs, HOUR);
    assert.equal(YOUTUBE_HOURLY.windowMs, HOUR);
    assert.equal(YOUTUBE_DAILY.windowMs, 24 * HOUR);
  });

  it("leave room for real deck building", () => {
    // A deck is about a dozen photo lookups (title, divider, each unit and
    // concept) plus one video search; the editor's «another photo» adds more.
    assert.ok(UNSPLASH_HOURLY.max >= 60, "an hour of building decks must not trip it");
    assert.ok(YOUTUBE_HOURLY.max >= 10);
    assert.ok(YOUTUBE_DAILY.max >= YOUTUBE_HOURLY.max, "the day is never tighter than the hour");
  });

  it("stop one account spending the app's YouTube quota", () => {
    // A search costs 100 units against a 10,000/day default: 100 searches for
    // the whole app. One account must not be able to take most of them.
    assert.ok(YOUTUBE_DAILY.max <= 40);
  });
});

describe("mediaUserKey", () => {
  it("keys on the signed-in user, not the address, so one school NAT is not one bucket", () => {
    assert.equal(mediaUserKey({ user: { id: "u1" }, ip: "10.0.0.1" } as never), "u1");
    assert.notEqual(
      mediaUserKey({ user: { id: "u1" }, ip: "10.0.0.1" } as never),
      mediaUserKey({ user: { id: "u2" }, ip: "10.0.0.1" } as never),
    );
  });

  it("falls back to the address when there is no user, rather than sharing one bucket", () => {
    const a = mediaUserKey({ ip: "203.0.113.5" } as never);
    const b = mediaUserKey({ ip: "203.0.113.9" } as never);
    assert.notEqual(a, b);
  });
});
