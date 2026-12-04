/**
 * A readiness check's `prior:` ids used to reach the insights panel, the class
 * mastery rollup and a student's recommendations with an empty title, because
 * only curriculum objectives were looked up.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getObjectivesForBook } from "@workspace/curriculum";
import { getPriorKnowledgeForUnit, priorObjectiveId } from "@workspace/curriculum/prior-knowledge";
import { objectiveTitles } from "../objectiveTitles.ts";

describe("objectiveTitles", () => {
  it("titles curriculum objectives and prior concepts, and leaves unknown ids out", () => {
    const objective = getObjectivesForBook("book-math-10")[0]!;
    const prior = priorObjectiveId("kbu-chem-s1-nccd-u1", 0);
    const titles = objectiveTitles([objective.id, prior, "prior:kbu-chem-s1-nccd-u1:99", "nope"]);
    assert.equal(titles.get(objective.id)?.titleAr, objective.descriptionAr || objective.description);
    assert.equal(titles.get(prior)?.titleAr, getPriorKnowledgeForUnit("kbu-chem-s1-nccd-u1")[0]);
    assert.equal(titles.size, 2);
  });
});
