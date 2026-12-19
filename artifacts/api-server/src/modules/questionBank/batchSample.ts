/**
 * The review sample a `--go` run writes: a random handful of the drafts it inserted, laid out the
 * way a reviewer reads them. A person reads Arabic questions and keys before the bank flag is
 * ever turned on (CLAUDE.md: a model's Arabic reads fluently either way). Pure, seedable.
 */
export interface SampleRow {
  lessonId: string;
  lessonTitleAr: string;
  type: string;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  keyBasis: string;
  verification: Record<string, unknown>;
}

/** Fisher-Yates on a copy; the first `n`. `n` at or past the length returns every row, shuffled. */
export function pickSample<T>(rows: readonly T[], n: number, rng: () => number = Math.random): T[] {
  const copy = [...rows];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, Math.max(0, n));
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function stemLines(row: SampleRow): string[] {
  const b = row.body;
  const e = row.expectedAnswer;
  switch (row.type) {
    case "multiple_choice": {
      const keys = new Set(arr(e["optionIds"]).map(String));
      const lines = [`السؤال: ${str(b["stem"])}`];
      for (const o of arr(b["options"])) {
        const opt = obj(o);
        lines.push(`  ${keys.has(String(opt["id"])) ? "[x]" : "[ ]"} ${str(opt["text"])}`);
      }
      return lines;
    }
    case "true_false":
      return [`السؤال: ${str(b["statement"])}`, `  المفتاح: ${e["value"] === true ? "صح" : "خطأ"}`];
    case "fill_blank": {
      const blanks = arr(e["blanks"]).map(x => arr(obj(x)["accept"]).map(String).join(" / "));
      return [`السؤال: ${str(b["template"])}`, `  المفتاح: ${blanks.join(" ، ")}`];
    }
    default:
      return [`السؤال: ${str(b["prompt"])}`, `  المفتاح: ${str(e["modelAnswer"])}`];
  }
}

function checkLine(row: SampleRow): string {
  const key = obj(row.verification["key"]);
  const code = str(key["code"]) || "?";
  // The words «تم التحقق» appear only for a key a verifier confirmed.
  if (row.keyBasis === "verified") return `التدقيق: تم التحقق بالمدقّق الرياضي (${code})`;
  if (code === "no_key") return `التدقيق: لا يوجد مفتاح قابل للفحص (${code})`;
  return `التدقيق: لم يُتحقق من المفتاح (${code})`;
}

export function formatSample(rows: readonly SampleRow[], meta: { generatedAt: string; model: string }): string {
  const out: string[] = [
    `عينة مراجعة لأسئلة بنك الأسئلة — ${rows.length} سؤالًا`,
    `النموذج: ${meta.model} | وقت التوليد: ${meta.generatedAt}`,
    "هذه مسودات لم تُعتمد بعد. اقرأ الصياغة والمفتاح معًا.",
    "",
  ];
  rows.forEach((row, i) => {
    const grounding = obj(row.verification["grounding"]);
    out.push(
      `#${i + 1}  ${row.lessonTitleAr}  (${row.lessonId})`,
      `النوع: ${row.type}`,
      ...stemLines(row),
      `أساس المفتاح: ${row.keyBasis}`,
      checkLine(row),
      `الاستناد إلى الكتاب: ${str(grounding["status"]) || "?"}`,
      "",
    );
  });
  return out.join("\n");
}
