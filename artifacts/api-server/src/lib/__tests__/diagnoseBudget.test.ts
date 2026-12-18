/**
 * The flag and the daily cap for answer diagnosis. The gate itself is the site
 * assistant's, already tested; what is new here is the env reading and that the
 * gate is closed when the cap is 0 or the spend cannot be read.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createDiagnoseSpendGate,
  DIAGNOSE_DEFAULT_DAILY_CAP_USD,
  DIAGNOSE_KIND,
  getDiagnoseDailyCapUsd,
  isDiagnoseEnabled,
} from "../diagnoseBudget.ts";

describe("isDiagnoseEnabled", () => {
  it("is off unless the value is exactly 'true'", () => {
    assert.equal(isDiagnoseEnabled({}), false);
    assert.equal(isDiagnoseEnabled({ DIAGNOSE_ENABLED: "TRUE" }), false);
    assert.equal(isDiagnoseEnabled({ DIAGNOSE_ENABLED: "1" }), false);
    assert.equal(isDiagnoseEnabled({ DIAGNOSE_ENABLED: "true" }), true);
  });
});

describe("getDiagnoseDailyCapUsd", () => {
  it("defaults to $1, accepts a number, and treats 0 as a real value", () => {
    assert.equal(DIAGNOSE_DEFAULT_DAILY_CAP_USD, 1);
    assert.equal(getDiagnoseDailyCapUsd(undefined), 1);
    assert.equal(getDiagnoseDailyCapUsd(""), 1);
    assert.equal(getDiagnoseDailyCapUsd("0.25"), 0.25);
    assert.equal(getDiagnoseDailyCapUsd("0"), 0);
  });
  it("falls back to the default on garbage or a negative", () => {
    assert.equal(getDiagnoseDailyCapUsd("lots"), 1);
    assert.equal(getDiagnoseDailyCapUsd("-3"), 1);
  });
});

describe("createDiagnoseSpendGate", () => {
  it("is open under the cap and closed at it", async () => {
    const open = createDiagnoseSpendGate({ read: async () => 0.4, capUsd: () => 1 });
    assert.equal(await open.isOpen(), true);
    const shut = createDiagnoseSpendGate({ read: async () => 1, capUsd: () => 1 });
    assert.equal(await shut.isOpen(), false);
  });
  it("is closed when the spend cannot be read, and when the cap is 0", async () => {
    assert.equal(await createDiagnoseSpendGate({ read: async () => null, capUsd: () => 1 }).isOpen(), false);
    assert.equal(await createDiagnoseSpendGate({ read: async () => 0, capUsd: () => 0 }).isOpen(), false);
  });
  it("closes when its own answers use up what was left", async () => {
    const gate = createDiagnoseSpendGate({ read: async () => 0.9, capUsd: () => 1 });
    assert.equal(await gate.isOpen(), true);
    gate.add(0.2);
    assert.equal(await gate.isOpen(), false);
  });
  it("names its ledger kind", () => {
    assert.equal(DIAGNOSE_KIND, "diagnose");
  });
});
