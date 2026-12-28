/**
 * AI service used by the app.
 *
 * Investor Demo Mode (DEMO_MODE=true): always uses MockAIService locally.
 * No OpenAI / network calls.
 *
 * With DEMO_MODE off it calls the API and falls back to the mock generator on
 * failure — but never silently. Every call records where its content came from
 * in `aiProvenance`, which the UI badge reads, because mock output is
 * indistinguishable from a real answer by inspection: it is a well-formed
 * Arabic lesson plan either way. A `console.warn` is not a disclosure to a
 * teacher holding the result.
 */
import type { BookLesson } from '@workspace/curriculum/book-lessons';
import { sanitizePlanValues } from '@workspace/curriculum/values';
import { bookActivity, bookContext, bookLessonFor, bookLessonPlan, bookQuiz, bookWorksheet, composeBookFirst, emptyQuiz, emptyWorksheet } from './bookFirst.ts';
import { plainActivity, plainLessonPlan } from './activityText';
import {
  ActivityOutput, AIRequest, AIService,
  ClassroomActivity, ClassroomActivityRequest,
  GenerateOptions, InfographicOutput,
  LessonPlanOutput, LessonTeachingOutput, PromptSlidesQuestion, PromptSlidesRequest, QuizOutput, WorksheetOutput,
} from './AIService';
import { DEMO_MODE } from './demoMode';
import { MockAIService } from './generators';
import { appendFormats, requestWithoutFormats, splitFormatTypes } from './worksheetFormats.ts';
import { applyClassroomSetup } from '@/services/classroomRouting';
import { ApiError, apiFetch } from '../apiClient';
import { reportRequestBody } from '../reportReason';
import { describeAiError, generateWithProvenance, recordGeneration } from './aiProvenance.ts';
import { streamChat, type ChatParams } from './chatStreamClient';
import type { BoardSolution } from '@workspace/math-verify';
import { acceptSolveResponse, type SolveRequest } from '../solve';
import { tagQuizLessons, tagWorksheetLessons } from '../wideScopeRequest';

// Routes under /generate/* and /chat require auth (routes/index.ts scopes
// authMiddleware to those prefixes) — go through apiFetch, not a bare fetch(),
// so the access token actually rides along and a 401 gets one refresh-and-retry
// instead of silently falling through to the mock generator below.
/**
 * The request ran out of time — deliberately NOT an `AbortError`.
 *
 * `iqraa-api` is a free Render service: it sleeps after ~15 minutes idle and
 * takes 30-60s to answer the first request after that (see render.yaml). The
 * old 18s ceiling was below that floor, so the first generation of any session
 * timed out — and, being an `AbortError`, was classified as a cancellation,
 * which is the one failure the fallback deliberately does not cover. Every
 * activity type failed identically with no sample content and no explanation.
 */
class TimeoutError extends Error {
  constructor(path: string, ms: number) {
    super(`Request to ${path} timed out after ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

/**
 * How long a lesson plan, worksheet, quiz or slide deck may take to come back.
 *
 * These are written by Claude Sonnet 5.5 once the API's `AI_MODEL_DOCUMENTS` is
 * set. Measured on identical prompts, a document takes 11-33 s (the OpenAI model
 * it replaces took 4-13 s) and a request that needs a top-up or a regenerate
 * retry makes a second call — so a deck can legitimately take a minute. The 45 s
 * default would end those requests on the teacher's screen while the server was
 * still working, and `prompt-slides` has no offline fallback to hide it. Only
 * these four calls get the longer wait; everything else keeps the default.
 *
 * The activity is the fifth (2026-11-20): two production requests in a row came
 * back as the offline template while the server allows the model 120 s per
 * attempt. A timeout there is not visible — the fallback hides it behind
 * sample content — so the wait has to cover what the server will.
 */
const DOCUMENT_TIMEOUT_MS = 90_000;

async function postJSON<T>(
  path: string,
  body: unknown,
  opts: GenerateOptions = {},
  timeoutMs = 45_000,
): Promise<T> {
  const controller = new AbortController();
  // Which of the two aborts fired. Both reach `fetch` through one controller
  // and both surface as `AbortError`, and the fallback policy reads that name
  // to mean "the teacher pressed Cancel" and refuses to substitute mock
  // content (see generateWithProvenance). A timeout is not a cancel: without
  // this flag every timeout was reported as a cancellation and the teacher got
  // «تعذر إتمام العملية» with no fallback and nothing on screen.
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  // Two things can end this request — the timeout above and the teacher
  // pressing Cancel — and `fetch` takes one signal. Forwarding the caller's
  // abort into the same controller keeps one signal on the wire without either
  // side having to know about the other.
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onAbort);
  if (opts.signal?.aborted) controller.abort();
  try {
    const res = await apiFetch(path, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      // ApiError, not Error: the server sends a `code` with every expected
      // failure (user_quota_exceeded, budget_exceeded, live_mode_off) precisely
      // so the client can tell them apart from a real fault. Throwing a plain
      // Error dropped it on the floor, which left the fallback policy in
      // generateWithProvenance unable to distinguish "this teacher is out of
      // allowance" from "the server broke" — and so it answered both with a
      // fabricated worksheet.
      throw new ApiError(
        (err as { error?: string }).error ?? `HTTP ${res.status}`,
        (err as { code?: string }).code,
      );
    }
    return res.json() as Promise<T>;
  } catch (e) {
    // A real cancel still wins: if the caller's signal is aborted the teacher
    // asked to stop, whatever the timer did afterwards.
    if (timedOut && !opts.signal?.aborted) {
      throw new TimeoutError(path, timeoutMs);
    }
    throw e;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Runs a generator, then puts the lesson's book material first and labels the
 * rest (`bookFirst.ts`). The live request also carries the pack, so the model
 * writes around it; the offline generator takes the request as it was.
 */
async function bookFirst<T>(
  req: AIRequest,
  compose: (out: T, pack: BookLesson | null, req: AIRequest) => T,
  generate: (live: AIRequest) => Promise<T>,
  empty?: (req: AIRequest) => T,
): Promise<T> {
  const pack = await bookLessonFor(req.lessonId);
  const live: AIRequest = pack
    ? {
      ...req,
      additionalContext: [req.additionalContext, bookContext(pack, req.language !== 'english')].filter(Boolean).join('\n\n'),
      contextSource: req.additionalContext ? req.contextSource : 'curriculum',
    }
    : req;
  return composeBookFirst(req, pack, compose, () => generate(live), empty);
}

export class RemoteAIService extends AIService {
  private fallback = new MockAIService();

  async generateLessonPlan(req: AIRequest, opts?: GenerateOptions): Promise<LessonPlanOutput> {
    // Candidates are Arabic-only; the reply is cut down to them, never trusted as written.
    const candidates = req.language === 'english' ? [] : req.lessonValues ?? [];
    const plan = async (live: AIRequest) => {
      const out = plainLessonPlan(await generateWithProvenance(
        'lesson-plan',
        () => postJSON<LessonPlanOutput>('/generate/lesson-plan', { ...live, ...(candidates.length ? { lessonValues: candidates } : {}) }, opts, DOCUMENT_TIMEOUT_MS),
        () => this.fallback.generateLessonPlan(req),
      ));
      const values = sanitizePlanValues(out.values, candidates);
      const { values: _drop, ...rest } = out;
      return values.length ? { ...rest, values } : rest;
    };
    // `plain`: the deck builder's connective tissue, which `bookDeck` labels itself.
    return opts?.plain ? plan(req) : bookFirst(req, bookLessonPlan, plan);
  }

  async generateWorksheet(req: AIRequest, opts?: GenerateOptions): Promise<WorksheetOutput> {
    return bookFirst(req, bookWorksheet, live => generateWithProvenance(
      'worksheet',
      // The model is asked for neither the format kinds nor their count; the
      // bank adds them afterwards. The fallback gets the ORIGINAL request —
      // the offline generator builds the formats itself.
      //
      // Lesson tags are mapped BEFORE the formats are appended: they are the
      // model's own codes for its own questions, and a bank-built format
      // question carries none. (On a wide scope no format is built anyway.)
      async () => appendFormats(
        tagWorksheetLessons(await postJSON<WorksheetOutput>('/generate/worksheet', requestWithoutFormats(live), opts, DOCUMENT_TIMEOUT_MS), req),
        req,
        splitFormatTypes(req.questionTypes ?? []).formats,
      ),
      () => this.fallback.generateWorksheet(req),
    ), emptyWorksheet);
  }

  async generateQuiz(req: AIRequest, opts?: GenerateOptions): Promise<QuizOutput> {
    return bookFirst(req, bookQuiz, live => generateWithProvenance(
      'quiz',
      async () => tagQuizLessons(await postJSON<QuizOutput>('/generate/quiz', live, opts, DOCUMENT_TIMEOUT_MS), req),
      () => this.fallback.generateQuiz(req),
    ), emptyQuiz);
  }

  async generateActivity(req: AIRequest, opts?: GenerateOptions): Promise<ActivityOutput> {
    // The model can echo the `**bold**` its prompt uses; no renderer here
    // reads markdown, so it would print as asterisks.
    return bookFirst(req, bookActivity, async live => plainActivity(await generateWithProvenance(
      'activity',
      () => postJSON<ActivityOutput>('/generate/activity', live, opts, DOCUMENT_TIMEOUT_MS),
      () => this.fallback.generateActivity(req),
    )));
  }

  async generateInfographic(req: AIRequest, opts?: GenerateOptions): Promise<InfographicOutput> {
    return generateWithProvenance(
      'infographic',
      () => postJSON<InfographicOutput>('/generate/infographic', req, opts),
      () => this.fallback.generateInfographic(req),
    );
  }

  async generateHomework(req: AIRequest, opts?: GenerateOptions): Promise<WorksheetOutput> {
    return bookFirst(req, bookWorksheet, live => generateWithProvenance(
      'homework',
      async () => tagWorksheetLessons(await postJSON<WorksheetOutput>('/generate/homework', live, opts), req),
      () => this.fallback.generateHomework(req),
    ), emptyWorksheet);
  }

  async generateClassroomActivity(req: ClassroomActivityRequest, opts?: GenerateOptions): Promise<ClassroomActivity> {
    const activity = await generateWithProvenance(
      'classroom-activity',
      () => postJSON<ClassroomActivity>('/generate/classroom-activity', req, opts),
      () => this.fallback.generateClassroomActivity(req),
    );
    // Applied here rather than inside the generators: the mock deck, the live
    // deck and any future source all pass through this method, and a model
    // that ignored the prompt's "there is a projector" line would otherwise
    // still tell the teacher to print the slides.
    return applyClassroomSetup(
      activity,
      req.classroomSetup ?? 'screen',
      req.language === 'arabic',
    );
  }

  /**
   * A deck built from the teacher's own free-text prompt — see
   * `PromptSlidesRequest`.
   *
   * Two deliberate overrides to `generateWithProvenance`'s defaults:
   *
   * `demoMode: false`, because the web build ships with `DEMO_MODE` on for
   * every AI button (`.github/workflows/deploy.yml` leaves
   * `EXPO_PUBLIC_DEMO_MODE` unset "as it always has"), and flipping that global
   * would turn on live spend across the whole app rather than this one tool.
   *
   * `strict: true`, because there is nothing left to fall back TO. The offline
   * template this used to substitute was a page of "edit this text" lines that
   * teachers reasonably read as a broken feature, so it was deleted. Refusing
   * loudly is the honest alternative — see CLAUDE.md on mock content being
   * indistinguishable from real content.
   */
  async generatePromptSlides(req: PromptSlidesRequest, opts?: GenerateOptions): Promise<ClassroomActivity> {
    const activity = await generateWithProvenance(
      'prompt-slides',
      () => postJSON<ClassroomActivity>('/generate/prompt-slides', req, opts, DOCUMENT_TIMEOUT_MS),
      () => { throw new Error('prompt-slides has no offline fallback'); },
      { demoMode: false, strict: true },
    );
    return applyClassroomSetup(
      activity,
      req.classroomSetup ?? 'screen',
      req.language === 'arabic',
    );
  }

  /**
   * The explanation section of a Slides Maker deck — see
   * `LessonTeachingOutput`.
   *
   * Same two overrides as `generatePromptSlides`, for the same reasons.
   * `demoMode: false`: this is the part of the deck the curriculum data cannot
   * supply, so a template standing in for it would be exactly the filler the
   * call exists to replace — and the web build, which runs every other AI
   * button in demo mode, is where most teachers first see a deck. The request
   * is curriculum-grounded, so the server pools it per lesson. `strict: true`:
   * with no offline twin there is nothing to fall back to, and the screen
   * builds the deck without this section rather than showing an error.
   */
  async generateLessonTeaching(req: AIRequest, opts?: GenerateOptions): Promise<LessonTeachingOutput> {
    return generateWithProvenance(
      'lesson-teaching',
      () => postJSON<LessonTeachingOutput>('/generate/lesson-teaching', req, opts),
      () => { throw new Error('lesson-teaching has no offline fallback'); },
      { demoMode: false, strict: true },
    );
  }

  /**
   * «حلّ مسألة» on the whiteboard.
   *
   * `demoMode: false`: a mock "solution" would be a fabricated worked answer on a
   * classroom wall, and the call is useless without the model. `strict: true`:
   * there is no offline twin to fall back to — a failure reaches the dialog,
   * which says what happened. The response is validated INSIDE the live call so
   * an unusable one is recorded as a failure, not as a live success.
   */
  async solveProblem(req: SolveRequest, opts?: GenerateOptions): Promise<BoardSolution> {
    return generateWithProvenance(
      'solve',
      async () => {
        const raw = await postJSON<unknown>('/generate/solve', req, opts, 60_000);
        const accepted = acceptSolveResponse(raw);
        if (!accepted) throw new ApiError('The solution was not usable.', 'no_solution');
        return accepted;
      },
      () => { throw new Error('solve has no offline fallback'); },
      { demoMode: false, strict: true },
    );
  }

  /**
   * The clarifying questions to ask before building, or `[]` when the
   * description is already specific enough.
   *
   * Never throws and never records provenance: these questions are an
   * enhancement on the way to a deck, so a failure here has to look exactly
   * like "no questions" to the caller. A teacher waiting on slides must not be
   * shown an error about a question they never asked for.
   */
  async fetchPromptSlidesQuestions(
    req: { prompt: string; grade?: string; subject?: string; language: 'arabic' | 'english' },
    opts?: GenerateOptions,
  ): Promise<PromptSlidesQuestion[]> {
    try {
      const out = await postJSON<{ questions?: PromptSlidesQuestion[] }>(
        '/generate/prompt-slides/questions', req, opts, 15_000,
      );
      return Array.isArray(out?.questions) ? out.questions : [];
    } catch {
      return [];
    }
  }

  /**
   * Report a pooled artifact as wrong. Does NOT retire it — a `system_admin`
   * has to approve that; this only queues the report and gets the reporting
   * teacher a fresh replacement via the caller's regenerate step.
   *
   * `false` means there was nothing in the pool under that id to report — no
   * such variant, or it was already retired by an earlier approval. Not an
   * error: both leave the caller where it wanted to be, and the screen goes
   * on to regenerate either way. A network or auth failure throws, because
   * that one did *not* leave the report queued and saying otherwise would be
   * a lie the teacher acts on.
   */
  async reportVariant(variantId: string, reason?: string): Promise<boolean> {
    const res = await apiFetch(`/generate/variants/${encodeURIComponent(variantId)}/retire`, {
      method: 'POST',
      body: reportRequestBody(reason),
    });
    if (res.status === 404) return false;
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
    }
    return true;
  }

  /**
   * Chat with iQra. In Demo Mode this throws so callers use local KB text.
   *
   * Streams: `onDelta` receives the reply so far, at most every 80 ms, and
   * `signal` ends the turn early — the result then says `cancelled` and
   * carries the text that had arrived. No mock fallback here — the chat
   * screen has its own local answer path and catches. It still records the
   * failure, so the badge reports it: a knowledge-base answer and a model
   * answer read alike to a teacher.
   */
  async chat(
    params: ChatParams,
    opts: { signal?: AbortSignal; onDelta?: (full: string) => void } = {},
  ): Promise<{ content: string; cancelled: boolean }> {
    if (DEMO_MODE) {
      recordGeneration({ kind: 'chat', source: 'mock', reason: 'demo-mode', at: Date.now() });
      // Prefer grounding text already built by the chat screen.
      if (params.context?.trim()) return { content: params.context.trim(), cancelled: false };
      throw new Error('Demo Mode: local KB only');
    }
    try {
      const out = await streamChat(params, {
        signal: opts.signal ?? new AbortController().signal,
        onDelta: opts.onDelta ?? (() => {}),
      });
      recordGeneration({ kind: 'chat', source: 'live', reason: 'live', at: Date.now() });
      return out;
    } catch (e) {
      recordGeneration({
        kind: 'chat', source: 'none', reason: 'failed',
        error: describeAiError(e), at: Date.now(),
      });
      throw e;
    }
  }
}

export const remoteAIService = new RemoteAIService();
