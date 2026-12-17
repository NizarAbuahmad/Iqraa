import { bookCitation, bookStatusLabel, displayMath, type BookItem } from "@workspace/curriculum/bookItems";
import type { BankKeyBasis, BankQuestionInsert } from "@workspace/db";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";
import { stemHash } from "./stemHash.ts";

export type BankRowInput = Omit<BankQuestionInsert, "id" | "createdAt" | "updatedAt">;

const KEY_BASIS: Record<string, BankKeyBasis | undefined> = {
  verified: "verified",
  computed: "computed",
  "book-key": "book-key",
};
const DIFFICULTY = { easy: "basic", medium: "standard", hard: "advanced" } as const;

/** One book item as an approved catalog row, or null when it must not be served. */
export function bookItemToBankRow(item: BookItem): BankRowInput | null {
  const keyBasis = KEY_BASIS[item.status];
  if (!keyBasis) return null; // quarantined (or anything unknown) is never copied
  const prompt = displayMath(`${item.instruction}\n${item.stem}`);
  const visual = item.visual ? { visual: item.visual } : {};
  const verification = {
    bookItemId: item.id,
    bookStatus: item.status,
    verificationSource: item.verificationSource,
    citationAr: bookCitation(item, "ar"),
    citationEn: bookCitation(item, "en"),
    labelAr: bookStatusLabel(item, "ar"),
    labelEn: bookStatusLabel(item, "en"),
  };
  const common = {
    ownerId: null,
    visibility: "catalog" as const,
    lessonId: item.lessonId,
    difficulty: DIFFICULTY[item.tier],
    marks: "1",
    keyBasis,
    verification,
    status: "approved" as const,
    origin: "book" as const,
    originRef: item.id,
    stemHash: stemHash(prompt),
  };

  if (item.kind === "unit-test-mcq") {
    // Find the key among the RAW strings, then convert for display.
    const raw = item.options ?? [];
    const correct = raw.findIndex(o => o === item.computedAnswer);
    if (raw.length < 3 || correct < 0) return null;
    const options = raw.map((text, i) => ({ id: `o${i}`, text: displayMath(text) }));
    return {
      ...common,
      type: "multiple_choice",
      body: { stem: prompt, multiSelect: false, options, ...visual },
      expectedAnswer: { optionIds: [options[correct]!.id] },
      rubric: null,
      gradingMode: QUESTION_TYPES["multiple_choice"].defaultGradingMode,
    };
  }
  return {
    ...common,
    type: "short_answer",
    body: { prompt, ...visual },
    expectedAnswer: { modelAnswer: displayMath(item.computedAnswer), keyConcepts: [displayMath(item.computedAnswer)] },
    rubric: null,
    gradingMode: QUESTION_TYPES["short_answer"].defaultGradingMode,
  };
}
