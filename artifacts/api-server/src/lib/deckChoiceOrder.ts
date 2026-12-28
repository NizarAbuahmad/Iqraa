/**
 * Shuffle each multiple-choice slide's options on the way out of the two deck routes (`/generate/classroom-activity`, which
 * is where the Slides Maker's quick checks and exit tickets come from, and `/generate/prompt-slides`).
 *
 * Why: the auditor (2026-12-20) found the quick checks of the Grade 5 decks almost always had أ as the right answer. The
 * prompts' own JSON example says `"correctIndex": 0`, a model copies its example, and nothing reordered the result: the
 * exam path shuffles (`modules/assessment/choiceOrder.ts`) and the deck path did not. The app's offline quizzes were
 * already even (measured: 84 / 70 / 82 / 84 over 320 maths questions), so this is the live routes only.
 *
 * Deterministic per question (seeded from its own text), not `Math.random`: a deck served from the pool, or opened again,
 * must read the same to every teacher, and `teacher.expectedAnswer` and the key stay put on the text they name.
 *
 * Left alone, as the exam path leaves them: options that point at other options («جميع ما سبق», «أ و ب»), and a slide whose
 * stem or teacher notes name an option by its place («الخيار (ب)», "Option C"), which a shuffle would make wrong.
 */
import { hasPositionalOption } from "../modules/assessment/choiceOrder.ts";
import { mulberry32 } from "../modules/assessment/bookQuestions.ts";

/** «الخيار (ب)», «الخيار الأول», "option C", "choice 2": a note that points at a place in the list. */
const NAMES_A_PLACE = /(?:الخيار|الاختيار|option|choice)\s*[(\[]?\s*(?:[أبجد]|[A-Da-d]|الأول|الثاني|الثالث|الرابع|الأولى|الثانية|الثالثة|الرابعة|first|second|third|fourth|[1-4])(?![\p{L}\p{N}])/iu;

const isRec = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** FNV-1a: a small stable hash, so the same question always gets the same order. */
function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

function shuffleSlide(slide: unknown): unknown {
  if (!isRec(slide)) return slide;
  const { options, correctIndex } = slide;
  if (!Array.isArray(options) || options.length < 2 || !options.every(o => typeof o === "string")) return slide;
  if (typeof correctIndex !== "number" || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) return slide;
  const texts = options as string[];
  if (hasPositionalOption(texts)) return slide;
  const notes = `${typeof slide.content === "string" ? slide.content : ""} ${JSON.stringify(slide.teacher ?? "")}`;
  if (NAMES_A_PLACE.test(notes)) return slide;

  const rng = mulberry32(seedOf(`${String(slide.content ?? "")}\u0000${texts.join("\u0000")}`));
  const order = texts.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return { ...slide, options: order.map(i => texts[i]!), correctIndex: order.indexOf(correctIndex) };
}

/** The deck with every multiple-choice slide's options shuffled; anything that is not a deck comes back as it was. */
export function shuffleDeckChoices(content: unknown): unknown {
  if (!isRec(content) || !Array.isArray(content.slides)) return content;
  return { ...content, slides: content.slides.map(shuffleSlide) };
}
