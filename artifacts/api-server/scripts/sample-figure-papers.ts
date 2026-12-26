/**
 * The real-model read for `docs/question-figures-live-checklist.md`, for the Grade 8 triangle and line-graph lessons.
 *
 * It builds the same prompt `/generate/worksheet` and `/generate/quiz` build (flag on, `figures: true`), asks the real model, runs the
 * same checks and the same gate, and writes one readable file per paper, with each drawing rendered as SVG, so a person can read them
 * against the checklist's seven checks. It never opens the database and never stores anything: nothing here can reach the shared pool.
 *
 *   cd artifacts/api-server
 *   node scripts/sample-figure-papers.mjs --env-file=<a .env with your REAL model key>                 # all 7 lessons, ar + en, worksheet + quiz
 *   node scripts/sample-figure-papers.mjs --env-file=<...> --only=بيانيًّا --langs=ar --kinds=quiz   # one paper first
 *   node scripts/sample-figure-papers.mjs --dry                                                       # no model call: prints what each prompt offers
 *
 * The `.mjs` wrapper bundles this file with esbuild first (the model client's package needs it) and runs the bundle. `--env-file` hands the
 * model key to the process; the script never reads or prints it, and a placeholder key fails with a 401. 28 papers is 28 model calls (the real cost);
 * use `--only` / `--langs` / `--kinds` to start smaller. Output goes to `.figure-samples/<time>/` (index.md first).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { completeAi } from "../src/lib/aiComplete.ts";
import { chartModesFor, figureKindsFor, wantsFigures } from "../src/lib/figurePrompt.ts";
import { assertUsableGeneration, extractJSON, sanitizeWorksheetExtras } from "../src/lib/generationShape.ts";
import { withGrounding } from "../src/lib/grounding.ts";
import { quizPromptAr, quizPromptEn, systemPrompt, worksheetPromptAr, worksheetPromptEn } from "../src/lib/prompts.ts";
import { figureSvg, resolveFigure } from "@workspace/figure";

process.env["QUESTION_FIGURES_LIVE"] = "true"; // the point of the read; per-request in the server, process-wide here

type Lesson = { key: string; ar: string; en: string; draws: "function-graph" | "triangles" };
const LESSONS: Lesson[] = [
  { key: "g8-system-graphing", ar: "حلّ نظام من معادلتين خطّيّتين بيانيًّا", en: "Solving a System of Two Linear Equations by Graphing", draws: "function-graph" },
  { key: "g8-slope", ar: "ميل المستقيم", en: "Slope of a Line", draws: "function-graph" },
  { key: "g8-slope-intercept", ar: "معادلة المستقيم بصيغة الميل والمقطع", en: "Equation of a Line in Slope-Intercept Form", draws: "function-graph" },
  { key: "g8-point-slope", ar: "معادلة المستقيم بصيغة الميل ونقطة", en: "Equation of a Line in Point-Slope Form", draws: "function-graph" },
  { key: "g8-parallel-perp", ar: "المستقيمات المتوازية والمتعامدة", en: "Parallel and Perpendicular Lines", draws: "function-graph" },
  { key: "g8-congruent-sss", ar: "تطابق المثلثات (SSS, SAS, HL)", en: "Congruent Triangles (SSS, SAS, HL)", draws: "triangles" },
  { key: "g8-congruent-asa", ar: "تطابق المثلثات (ASA, AAS)", en: "Congruent Triangles (ASA, AAS)", draws: "triangles" },
];

const arg = (name: string): string | undefined => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const DRY = process.argv.includes("--dry");
const ONLY = arg("only");
const LANGS = (arg("langs") ?? "ar,en").split(",") as ("ar" | "en")[];
const KINDS = (arg("kinds") ?? "worksheet,quiz").split(",") as ("worksheet" | "quiz")[];
const N = Number(arg("n") ?? 10);
const MODEL = process.env["AI_MODEL_GENERATE"] || process.env["AI_MODEL"] || "gpt-4o-mini"; // the order `getGenerationModel` reads

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const OUT = `.figure-samples/${stamp}`;

const bodyFor = (l: Lesson, lang: "ar" | "en", kind: "worksheet" | "quiz"): Record<string, unknown> => ({
  grade: lang === "ar" ? "الصف الثامن" : "Grade 8",
  subject: "Mathematics",
  topic: lang === "ar" ? l.ar : l.en,
  language: lang === "ar" ? "arabic" : "english",
  difficulty: "medium",
  numQuestions: N,
  questionTypes: kind === "quiz" ? ["multiple_choice", "true_false", "short_answer"] : ["multiple_choice", "short_answer"],
  ...(kind === "quiz" ? { duration: 20, totalMarks: 20 } : {}),
  contextSource: "curriculum",
  figures: true,
});

/** The two lines a reader checks first, found by machine so they are not missed in ten questions. */
function warnings(kind: Lesson["draws"], text: string, figure: any): string[] {
  const out: string[] = [];
  if (kind === "function-graph") {
    if (/[سص]/.test(text.replace(/[\u0621-\u064A]{2,}/g, ""))) out.push("stem writes س/ص (should be Latin x and y)");
    if (figure && !/y\s*=|x\s*=|f\(x\)/.test(text)) out.push("stem does not write the equation the drawing shows");
    if (figure?.functions?.length === 2 && figure?.points?.length) out.push("system drawing carries a marked point (check it is a GIVEN point, not the answer)");
  }
  if (kind === "triangles" && /مثلث\s+[أ-ي]\s?[أ-ي]\s?[أ-ي]\b/.test(text)) out.push("stem names a triangle with Arabic letters (should be Latin A B C)");
  return out;
}

async function one(l: Lesson, lang: "ar" | "en", kind: "worksheet" | "quiz"): Promise<string> {
  const isAr = lang === "ar";
  const raw = bodyFor(l, lang, kind);
  const { body, grounding } = withGrounding(raw, isAr);
  const offered = figureKindsFor(body);
  const prompt = kind === "quiz" ? (isAr ? quizPromptAr(body) : quizPromptEn(body)) : isAr ? worksheetPromptAr(body) : worksheetPromptEn(body);
  const name = `${l.key}.${kind}.${lang}`;
  const head = [`# ${name}`, "", `- lesson: ${isAr ? l.ar : l.en}`, `- offered drawing kinds: ${offered.join(", ") || "NONE (check the flag and the title rule)"}`, `- model: ${MODEL}`, `- grounded on a book lesson: ${grounding ? "yes" : "no"}`];
  if (DRY) {
    const has = prompt.includes(`"kind":"${l.draws}"`);
    writeFileSync(`${OUT}/${name}.md`, [...head, `- prompt names "${l.draws}": ${has ? "yes" : "NO"}`, "", "```", prompt, "```"].join("\n"));
    return `| ${name} | ${offered.join(", ") || "none"} | dry | ${has ? "yes" : "NO"} |`;
  }
  const res = await completeAi({
    model: MODEL,
    messages: [{ role: "system", content: systemPrompt(isAr) }, { role: "user", content: prompt }],
    maxTokens: Math.min(24000, 3000 + 900 * N),
  });
  const parsed: any = extractJSON(res.text ?? "{}");
  assertUsableGeneration(kind, parsed, body);
  const kept: any = sanitizeWorksheetExtras(kind, structuredClone(parsed), { figures: wantsFigures(body), chartModes: chartModesFor(body["topic"]) });
  const qsOf = (p: any): any[] => (kind === "quiz" ? p.questions ?? [] : (p.sections ?? []).flatMap((s: any) => s.questions ?? []));
  const before = qsOf(parsed), after = qsOf(kept);
  const key: any[] = kind === "quiz" ? [] : kept.answerKey ?? [];
  const drawnByModel = before.filter(q => q.visual).length;
  const drawnKept = after.filter(q => q.visual).length;
  const lines: string[] = [...head, `- questions: ${after.length}; drawings the model wrote: ${drawnByModel}; drawings that passed the gate: ${drawnKept}`, ""];
  let flagged = 0;
  after.forEach((q, i) => {
    const text = String(q.question ?? q.text ?? "");
    const fig = q.visual ? resolveFigure(q.visual) : null;
    const warn = warnings(l.draws, text, fig);
    flagged += warn.length;
    let svgNote = "";
    if (fig) {
      mkdirSync(`${OUT}/figures`, { recursive: true });
      writeFileSync(`${OUT}/figures/${name}.q${i + 1}.svg`, figureSvg(fig, { lang }));
      svgNote = `drawing: figures/${name}.q${i + 1}.svg`;
    }
    const ans = kind === "quiz" ? q.correctAnswer : key.find(k => k?.num === i + 1)?.answer;
    lines.push(`## ${i + 1}`, text, ...(Array.isArray(q.options) ? q.options.map((o: string, j: number) => `   ${"abcd"[j] ?? j}) ${o}`) : []), `**key:** ${ans ?? "(none)"}`, ...(fig ? [svgNote, "```json", JSON.stringify(q.visual), "```"] : q.visual ? ["drawing DROPPED by the gate"] : ["no drawing"]), ...warn.map(w => `**WARNING:** ${w}`), "");
  });
  writeFileSync(`${OUT}/${name}.md`, lines.join("\n"));
  return `| ${name} | ${offered.join(", ") || "none"} | ${drawnKept}/${after.length} (model wrote ${drawnByModel}) | ${flagged} |`;
}

mkdirSync(OUT, { recursive: true });
const rows: string[] = [];
for (const l of LESSONS.filter(x => !ONLY || x.ar.includes(ONLY) || x.en.includes(ONLY) || x.key.includes(ONLY))) {
  for (const kind of KINDS) {
    for (const lang of LANGS) {
      try { rows.push(await one(l, lang, kind)); console.log(rows[rows.length - 1]); }
      catch (e) { rows.push(`| ${l.key}.${kind}.${lang} | | FAILED: ${String((e as Error).message).slice(0, 80)} | |`); console.log(rows[rows.length - 1]); }
    }
  }
}
writeFileSync(`${OUT}/index.md`, ["# Figure samples", "", `model ${MODEL}, ${N} questions, ${DRY ? "DRY RUN (no model call)" : "real model"}`, "", "| paper | offered | drawings kept | warnings / prompt ok |", "| --- | --- | --- | --- |", ...rows, "", "Read each paper against the seven checks in docs/question-figures-live-checklist.md, then fill the sign-off rows."].join("\n"));
console.log(`\nWritten to artifacts/api-server/${OUT}/index.md`);
