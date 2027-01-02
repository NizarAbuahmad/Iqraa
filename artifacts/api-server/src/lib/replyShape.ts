/**
 * Puts a generated reply into the shape the app reads, before it is stored.
 *
 * `missingFields` only asks that the load-bearing fields are not empty, so «homework» as a list of lines or a question
 * `text` as an object passed it, was pooled, and was served to every teacher who asked for that lesson. The app shapes
 * replies too (`services/ai/aiShape.ts`), which covers rows stored before this.
 *
 * Only a value of the wrong type is changed: a sound reply comes out as it went in.
 */

/**
 * `text` and `number` are coerced; `list` is a list whose broken entries go; `only` is a list that is dropped unless a
 * list was sent (one «option» is not a choice); an object names only the keys to shape.
 */
type Spec = "text" | "number" | { list: Spec } | { only: Spec } | { [key: string]: Spec };

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function asText(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (!v || typeof v !== "object") return "";
  return Object.values(v).map(asText).filter(Boolean).join("\n");
}

function shapeList(v: unknown, item: Spec, note: () => void): unknown[] {
  // One word is a list of one; anything else that is not a list of items holds none.
  const list = Array.isArray(v) ? v : (note(), typeof item === "object" ? [] : [v]);
  const kept = typeof item === "object"
    ? list.filter(isRecord).map(x => shape(x, item, note))
    : list.map(x => shape(x, item, note)).filter(x => x !== "");
  if (kept.length !== list.length) note();
  return kept;
}

function shape(v: unknown, spec: Spec, note: () => void): unknown {
  if (spec === "text") {
    if (typeof v === "string") return v;
    note();
    return asText(v);
  }
  if (spec === "number") {
    if (typeof v === "number") return v;
    note();
    // Something that is not a number and not a container is left for the app to read.
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
    return isRecord(v) || Array.isArray(v) ? undefined : v;
  }
  if ("list" in spec) return shapeList(v, spec.list as Spec, note);
  if ("only" in spec) {
    if (Array.isArray(v)) return shapeList(v, spec.only as Spec, note);
    note();
    return undefined;
  }
  if (!isRecord(v)) return v;
  for (const [key, inner] of Object.entries(spec)) {
    // An absent key stays absent: what is required is `missingFields`' call.
    if (v[key] === undefined) continue;
    const shaped = shape(v[key], inner, note);
    if (shaped === undefined) delete v[key];
    else v[key] = shaped;
  }
  return v;
}

const texts: Spec = { list: "text" };

const SHEET: Spec = {
  title: "text", instructions: "text",
  sections: { list: { title: "text", questions: { list: { text: "text", answer: "text", options: { only: "text" }, points: "number" } } } },
  answerKey: { list: { num: "number", answer: "text", solution: texts } },
};

const DECK: Spec = {
  activityName: "text",
  slides: { list: { title: "text", content: "text", hint: "text", answer: "text", options: { only: "text" }, graphCommands: { only: "text" } } },
};

/** `priorReview` has its own reader (`normalizePriorReview`); solve and lesson-teaching are gated where they are read. */
const SPECS: Record<string, Spec> = {
  "lesson-plan": {
    title: "text", introduction: "text", mainActivity: "text", guidedPractice: "text", independentPractice: "text",
    closure: "text", assessment: "text", differentiation: "text", homework: "text", objectives: texts, materials: texts,
  },
  worksheet: SHEET,
  homework: SHEET,
  quiz: { title: "text", questions: { list: { text: "text", correctAnswer: "text", explanation: "text", options: { only: "text" }, points: "number" } } },
  activity: {
    title: "text", objective: "text", groupSize: "text", differentiation: "text", assessment: "text", materials: texts,
    teacherTips: texts, steps: { list: { title: "text", description: "text", stepNumber: "number", durationMin: "number" } },
  },
  infographic: {
    title: "text", subtitle: "text", takeaway: "text",
    keyFacts: { list: { label: "text", value: "text" } },
    sections: { list: { heading: "text", icon: "text", points: texts } },
  },
  "classroom-activity": DECK,
  "prompt-slides": DECK,
};

/** Shapes `parsed` in place; says whether anything had to change. */
export function shapeReply(kind: string, parsed: unknown): boolean {
  const spec = SPECS[kind];
  if (!spec) return false;
  let changed = false;
  shape(parsed, spec, () => { changed = true; });
  return changed;
}
