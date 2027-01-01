import { test } from "node:test";
import assert from "node:assert/strict";
import {
  APPRAISAL_CRITERIA_IDS, APPRAISAL_CRITERIA_VERSION, COMMENT_MAX, NOTE_MAX, RATING_MAX, RATING_MIN,
  averageRating, isCriterion, isRating,
} from "../appraisalCriteria.ts";

test("six criteria, version 1, in the spec's order", () => {
  assert.equal(APPRAISAL_CRITERIA_VERSION, 1);
  assert.deepEqual([...APPRAISAL_CRITERIA_IDS], ["planning", "methods", "assessment", "classroom", "tools", "conduct"]);
});

test("limits are the spec's", () => {
  assert.equal(RATING_MIN, 1);
  assert.equal(RATING_MAX, 4);
  assert.equal(NOTE_MAX, 500);
  assert.equal(COMMENT_MAX, 2000);
});

test("isCriterion accepts only the six ids", () => {
  for (const id of APPRAISAL_CRITERIA_IDS) assert.equal(isCriterion(id), true);
  for (const bad of ["", "Planning", "other", null, undefined, 1, {}]) assert.equal(isCriterion(bad), false);
});

test("isRating accepts whole numbers 1 to 4 only", () => {
  for (const ok of [1, 2, 3, 4]) assert.equal(isRating(ok), true);
  for (const bad of [0, 5, -1, 2.5, NaN, Infinity, "3", null, undefined]) assert.equal(isRating(bad), false);
});

test("averageRating is the mean to one decimal, and null for none", () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([3, 3, 3, 3, 3, 3]), 3);
  assert.equal(averageRating([4, 3, 3, 3, 3, 3]), 3.2);
  assert.equal(averageRating([1, 2]), 1.5);
  assert.equal(averageRating([3, 3, 3, 4]), 3.3);
});
