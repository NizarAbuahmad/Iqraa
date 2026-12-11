import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHARE_CODE_ALPHABET } from "../shareCodeAlphabet.ts";
import { SCHOOL_CODE_LENGTH, generateSchoolCode, normalizeSchoolCode } from "../schoolCode.ts";

describe("school codes", () => {
  it("are eight characters from the share-code alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateSchoolCode();
      assert.equal(code.length, SCHOOL_CODE_LENGTH);
      for (const ch of code) assert.ok(SHARE_CODE_ALPHABET.includes(ch), `${ch} is not in the alphabet`);
    }
  });

  it("normalise what a teacher typed: case, spaces and dashes", () => {
    assert.equal(normalizeSchoolCode(" abcd-efgh "), "ABCDEFGH");
    assert.equal(normalizeSchoolCode("abcd efgh"), "ABCDEFGH");
  });

  it("refuse anything that is not exactly a code", () => {
    assert.equal(normalizeSchoolCode("ABCDEFG"), null); // too short
    assert.equal(normalizeSchoolCode("ABCDEFGHJ"), null); // too long
    assert.equal(normalizeSchoolCode("ABCDEFGO"), null); // O is not in the alphabet
    assert.equal(normalizeSchoolCode(12345678), null);
    assert.equal(normalizeSchoolCode(undefined), null);
  });
});
