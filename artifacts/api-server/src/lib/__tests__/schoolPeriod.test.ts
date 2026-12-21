import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePeriod, periodStartDay, periodWindow } from "../schoolPeriod.ts";

describe("follow-up periods", () => {
  it("a week starts on the Sunday before, in Amman", () => {
    // Saturday 5 December 2026, noon in Amman.
    assert.equal(periodStartDay("week", new Date("2026-12-05T09:00:00Z")), "2026-11-29");
    // 22:30 UTC on Saturday is 01:30 on Sunday in Amman: a new week.
    assert.equal(periodStartDay("week", new Date("2026-12-05T22:30:00Z")), "2026-12-06");
  });

  it("a month starts on its first Amman day", () => {
    assert.equal(periodStartDay("month", new Date("2026-12-05T09:00:00Z")), "2026-12-01");
    assert.equal(periodStartDay("month", new Date("2026-11-30T21:30:00Z")), "2026-12-01");
  });

  it("a semester is September–January or February–August", () => {
    assert.equal(periodStartDay("semester", new Date("2026-12-05T09:00:00Z")), "2026-09-01");
    assert.equal(periodStartDay("semester", new Date("2027-01-10T09:00:00Z")), "2026-09-01");
    assert.equal(periodStartDay("semester", new Date("2027-03-02T09:00:00Z")), "2027-02-01");
    assert.equal(periodStartDay("semester", new Date("2027-08-31T12:00:00Z")), "2027-02-01");
    assert.equal(periodStartDay("semester", new Date("2026-08-31T21:30:00Z")), "2026-09-01");
  });

  it("a window starts at that day's Amman midnight", () => {
    const w = periodWindow("month", new Date("2026-12-05T09:00:00Z"));
    assert.equal(w.fromDay, "2026-12-01");
    assert.equal(w.from.toISOString(), "2026-11-30T21:00:00.000Z");
  });

  it("reads ?period=: absent is the week, anything unknown is refused", () => {
    assert.equal(parsePeriod(undefined), "week");
    assert.equal(parsePeriod("semester"), "semester");
    assert.equal(parsePeriod("year"), null);
    assert.equal(parsePeriod(["week"]), null);
  });
});
