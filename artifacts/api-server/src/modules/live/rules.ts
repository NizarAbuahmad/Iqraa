/**
 * The rules of a live game, as pure functions — no database, no clock of their
 * own (every one takes `now`), so each can be pinned by a unit test.
 *
 * Three properties matter more than the rest:
 *
 * 1. **The server clock decides.** An answer's points come from
 *    `now − questionStartedAt`, never from anything a device sends.
 * 2. **A player never sees the key early.** `playerView` is the only projection
 *    a player's route returns, and it only mentions `correctIndex` in `reveal`
 *    (and `ended`'s leaderboard carries names and scores, nothing else).
 *    `liveRules.test.ts` serialises the whole view in lobby/question and asserts
 *    the key is not in it.
 * 3. **In a team game nobody is ranked as a person.** When `teamCount` is set,
 *    `playerView` sends the player their name, their team and the team standings
 *    — no personal score or rank, and no `top` list of names — and `hostView`
 *    drops every player's `score` and lists players in name order (a list in
 *    score order would rank the children anyway). A player's own points for the
 *    question they just answered (`reveal.myPoints`) are still sent. A game
 *    without teams is projected with the same fields and values as before.
 */
import type { LiveGameState, LiveQuestion } from "@workspace/db";
import { teamStandings, type TeamStanding } from "./teams.ts";

export const GAME_TTL_MS = 6 * 60 * 60 * 1000;
export const ANSWER_GRACE_SECONDS = 2;
export const DEFAULT_SECONDS = 20;

export type Invalid = { ok: false; error: string };
type Ok<T> = { ok: true; value: T };

export interface CreateInput {
  title: string;
  lang: "ar" | "en";
  seconds: number;
  questions: LiveQuestion[];
}

const bad = (error: string): Invalid => ({ ok: false, error });
const len = (s: string): number => [...s].length;

export function validateCreate(body: unknown): Ok<CreateInput> | Invalid {
  if (!body || typeof body !== "object") return bad("body must be an object");
  const b = body as Record<string, unknown>;

  if (typeof b["title"] !== "string") return bad("title is required");
  const title = b["title"].trim();
  if (len(title) < 1 || len(title) > 120) return bad("title must be 1 to 120 characters");

  if (b["lang"] !== "ar" && b["lang"] !== "en") return bad("lang must be 'ar' or 'en'");

  let seconds = DEFAULT_SECONDS;
  if (b["seconds"] !== undefined) {
    const s = b["seconds"];
    if (typeof s !== "number" || !Number.isInteger(s) || s < 10 || s > 60) return bad("seconds must be an integer from 10 to 60");
    seconds = s;
  }

  const qs = b["questions"];
  if (!Array.isArray(qs) || qs.length < MIN_QUESTIONS || qs.length > 30) return bad("questions must be 3 to 30 items");
  const questions: LiveQuestion[] = [];
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i] as Record<string, unknown> | null;
    const at = `question ${i + 1}`;
    if (!q || typeof q !== "object") return bad(`${at} must be an object`);
    if (typeof q["content"] !== "string") return bad(`${at}: content is required`);
    const content = q["content"].trim();
    if (len(content) < 1 || len(content) > 500) return bad(`${at}: content must be 1 to 500 characters`);
    const opts = q["options"];
    if (!Array.isArray(opts) || opts.length < 2 || opts.length > 6) return bad(`${at}: options must be 2 to 6 items`);
    const options: string[] = [];
    for (const o of opts) {
      if (typeof o !== "string") return bad(`${at}: every option must be text`);
      const t = o.trim();
      if (len(t) < 1 || len(t) > 200) return bad(`${at}: each option must be 1 to 200 characters`);
      options.push(t);
    }
    const ci = q["correctIndex"];
    if (typeof ci !== "number" || !Number.isInteger(ci) || ci < 0 || ci >= options.length) {
      return bad(`${at}: correctIndex must point at an option`);
    }
    questions.push({ content, options, correctIndex: ci });
  }
  return { ok: true, value: { title, lang: b["lang"], seconds, questions } };
}

// C0/C1 controls, plus invisible, bidi and "blank-looking" characters that
// would let a name spoof the projector or render empty: zero-width, bidi
// marks/overrides/isolates, soft hyphen, Arabic letter mark, Hangul fillers,
// braille blank, Mongolian vowel separator.
// eslint-disable-next-line no-control-regex
const FORBIDDEN_IN_NAME = /[\u0000-\u001F\u007F-\u009F­؜ᅟᅠ᠎​‎‏⁠‪-‮⁦-⁩⠀ㅤ﻿]/;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
// Stacked combining marks ("zalgo") spill over neighbouring projector rows.
const MARK_STACK = /\p{M}{4,}/u;

export const MAX_PLAYERS = 100;

/** Whether a game with `count` non-kicked players can take one more. */
export function hasRoom(count: number, max: number = MAX_PLAYERS): boolean {
  return count < max;
}

export function normalizeName(raw: unknown): { name: string; key: string } | null {
  if (typeof raw !== "string") return null;
  if (FORBIDDEN_IN_NAME.test(raw)) return null;
  const name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (len(name) < 1 || len(name) > 24) return null;
  // Marks are counted decomposed: in NFC the first one folds into its base letter.
  if (!HAS_LETTER_OR_DIGIT.test(name) || MARK_STACK.test(name.normalize("NFD"))) return null;
  // NFKC folds look-alikes (full-width letters, ligatures) so they cannot dodge
  // the uniqueness key; the name shown stays as typed.
  return { name, key: name.normalize("NFKC").toLowerCase() };
}

/** Past this age a game is gone for players, whatever its state. */
export function isExpired(game: { createdAt: Date }, now: Date): boolean {
  return now.getTime() - game.createdAt.getTime() > GAME_TTL_MS;
}

/** Over, for joining and for the host: ended on purpose, or simply too old. */
export function isEnded(game: { endedAt: Date | null; createdAt: Date }, now: Date): boolean {
  return game.endedAt !== null || isExpired(game, now);
}

export function pointsFor(seconds: number, elapsedMs: number): number {
  const left = Math.max(0, seconds - Math.max(0, elapsedMs) / 1000);
  return Math.round(500 + (500 * left) / seconds);
}

export interface AnswerInput {
  state: LiveGameState;
  currentIndex: number;
  questionStartedAt: Date | null;
  seconds: number;
  questions: LiveQuestion[];
  questionIndex: number;
  choice: number;
}

export type AnswerOutcome =
  | { ok: true; correct: boolean; points: number }
  | { ok: false; status: 400 | 409; code: "invalid" | "too_late" };

export function scoreAnswer(a: AnswerInput, now: Date): AnswerOutcome {
  if (
    a.state !== "question" ||
    a.questionIndex !== a.currentIndex ||
    !a.questionStartedAt
  ) {
    return { ok: false, status: 409, code: "too_late" };
  }
  const elapsedMs = now.getTime() - a.questionStartedAt.getTime();
  if (elapsedMs > (a.seconds + ANSWER_GRACE_SECONDS) * 1000) {
    return { ok: false, status: 409, code: "too_late" };
  }
  const q = a.questions[a.currentIndex];
  if (!q || !Number.isInteger(a.choice) || a.choice < 0 || a.choice >= q.options.length) {
    return { ok: false, status: 400, code: "invalid" };
  }
  const correct = a.choice === q.correctIndex;
  return { ok: true, correct, points: correct ? pointsFor(a.seconds, elapsedMs) : 0 };
}

export type Action = "start" | "reveal" | "next" | "end";
export const ACTIONS: readonly Action[] = ["start", "reveal", "next", "end"];

export function nextState(
  game: { state: LiveGameState; currentIndex: number },
  questionCount: number,
  action: unknown,
): { state: LiveGameState; currentIndex: number } | null {
  switch (action) {
    case "start":
      return game.state === "lobby" ? { state: "question", currentIndex: 0 } : null;
    case "reveal":
      return game.state === "question" ? { state: "reveal", currentIndex: game.currentIndex } : null;
    case "next":
      if (game.state !== "reveal") return null;
      return game.currentIndex + 1 >= questionCount
        ? { state: "ended", currentIndex: game.currentIndex }
        : { state: "question", currentIndex: game.currentIndex + 1 };
    case "end":
      return { state: "ended", currentIndex: game.currentIndex };
    default:
      return null;
  }
}

// ---- projections -----------------------------------------------------------

export interface GameRow {
  id: string;
  code: string;
  title: string;
  lang: string;
  questions: LiveQuestion[];
  seconds: number;
  state: LiveGameState;
  currentIndex: number;
  questionStartedAt: Date | null;
  createdAt: Date;
  endedAt: Date | null;
  /** Set (2 to 6) in a team game; null for a game of individuals. */
  teamCount: number | null;
}

export interface Scored {
  id: string;
  name: string;
  score: number;
  signedIn: boolean;
  /** The player's team, or null when not dealt (or the game has no teams). */
  teamIndex: number | null;
}

/** Score desc, then name — one order for the host list, rank and top five. */
export function rankPlayers<T extends { name: string; score: number }>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The state a viewer sees: an expired game is over whatever its row says. */
function effectiveState(game: GameRow, now: Date): LiveGameState {
  return isEnded(game, now) ? "ended" : game.state;
}

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

/** One player as the host's screen gets them. `score` is absent in team mode, `teamIndex` absent without teams. */
export interface HostPlayerView {
  id: string;
  name: string;
  score?: number;
  teamIndex?: number | null;
  answeredCurrent: boolean;
  signedIn: boolean;
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

export function hostView(
  game: GameRow,
  players: readonly Scored[],
  currentAnswers: readonly { playerId: string; choice: number }[],
  now: Date,
  /** Every answer of the game, passed only when it has ended; see `buildDebrief`. */
  allAnswers?: readonly { questionIndex: number; choice: number }[],
) {
  const state = effectiveState(game, now);
  const teamMode = game.teamCount !== null;
  const open = state === "question" || state === "reveal";
  const q = open ? game.questions[game.currentIndex] : undefined;
  const counts = q ? q.options.map(() => 0) : [];
  const answered = new Set<string>();
  if (q) {
    for (const a of currentAnswers) {
      if (a.choice >= 0 && a.choice < counts.length) counts[a.choice] = (counts[a.choice] ?? 0) + 1;
      answered.add(a.playerId);
    }
  }
  return {
    id: game.id,
    code: game.code,
    title: game.title,
    lang: game.lang,
    state,
    currentIndex: game.currentIndex,
    questionCount: game.questions.length,
    seconds: game.seconds,
    questionStartedAt: iso(game.questionStartedAt),
    serverNow: now.toISOString(),
    current: q ? { content: q.content, options: q.options, correctIndex: q.correctIndex } : null,
    answerCounts: counts,
    answeredCount: players.filter(p => answered.has(p.id)).length,
    debrief: state === "ended" && allAnswers ? buildDebrief(game.questions, allAnswers) : null,
    // Team mode: no individual score is sent, and the list is in name order, because a list in score order
    // would rank the children anyway. The host needs the names to remove a child and the team to show them.
    players: teamMode
      ? [...players]
          .sort(byName)
          .map((p): HostPlayerView => ({
            id: p.id,
            name: p.name,
            teamIndex: p.teamIndex,
            answeredCurrent: answered.has(p.id),
            signedIn: p.signedIn,
          }))
      : rankPlayers(players).map((p): HostPlayerView => ({
          id: p.id,
          name: p.name,
          score: p.score,
          answeredCurrent: answered.has(p.id),
          signedIn: p.signedIn,
        })),
    ...(teamMode ? { teamCount: game.teamCount, teams: teamStandings(players) } : {}),
  };
}

// ---- the debrief -----------------------------------------------------------

/**
 * A question is a gap for the class when under this share of the people who
 * answered it got it right. The same 60 as the app's other class views
 * (`STUDENT_GAP_PERCENT`, modules/assessment/classInsights.ts). It is a copy,
 * not an import: the live game must not depend on the assessment module.
 */
export const DEBRIEF_GAP_PERCENT = 60;
/** Fewer answers than this and one child's guess would read as "the class". */
export const DEBRIEF_MIN_ANSWERS = 3;
export const DEBRIEF_MAX = 3;

export interface DebriefQuestion {
  index: number;
  content: string;
  options: string[];
  correctIndex: number;
  /** How many chose each option. */
  counts: number[];
  /** Players who answered this question — not players in the game. */
  answered: number;
  correct: number;
  /** The wrong option most chosen (lowest index on a tie), or null if nobody chose a wrong one. */
  topWrong: number | null;
}

export interface Debrief {
  /** Up to DEBRIEF_MAX questions the class got mostly wrong, worst first. */
  hardest: DebriefQuestion[];
  /** Questions with enough answers to judge. Zero means "not enough to say", not "all fine". */
  judged: number;
  /** Whether `replayQuestions` can make a game from this one: at least one gap and a game's worth of judged questions. */
  canReplay: boolean;
}

/** A game needs this many questions (validateCreate); the replay is held to it too. */
export const MIN_QUESTIONS = 3;

interface Judged {
  index: number;
  counts: number[];
  answered: number;
  correct: number;
  gap: boolean;
}

/** Worst share first, by cross-multiplying (no float), then question order. */
const worstFirst = (a: Judged, b: Judged): number => a.correct * b.answered - b.correct * a.answered || a.index - b.index;

/**
 * The one place that decides which questions have enough answers to judge and
 * which of those the class mostly got wrong. The debrief card and the replay
 * both read it, so "missed" can never mean two things.
 */
function judge(
  questions: readonly LiveQuestion[],
  answers: readonly { questionIndex: number; choice: number }[],
): Judged[] {
  const counts = questions.map(q => q.options.map(() => 0));
  for (const a of answers) {
    const row = counts[a.questionIndex];
    if (!row || !Number.isInteger(a.choice) || a.choice < 0 || a.choice >= row.length) continue;
    row[a.choice] = (row[a.choice] ?? 0) + 1;
  }
  const out: Judged[] = [];
  questions.forEach((q, index) => {
    const c = counts[index]!;
    const answered = c.reduce((s, n) => s + n, 0);
    if (answered < DEBRIEF_MIN_ANSWERS) return;
    const correct = c[q.correctIndex] ?? 0;
    // Integer arithmetic: 3 of 5 is exactly 60% and is not a gap.
    out.push({ index, counts: c, answered, correct, gap: correct * 100 < DEBRIEF_GAP_PERCENT * answered });
  });
  return out;
}

/** Original question numbers for a replay, ascending, or null when no game can be made. */
function replayIndexes(judged: readonly Judged[]): number[] | null {
  const gaps = judged.filter(j => j.gap);
  if (gaps.length === 0 || judged.length < MIN_QUESTIONS) return null;
  const picked = [...gaps];
  if (picked.length < MIN_QUESTIONS) {
    // Top up with the next hardest questions that had enough answers, never an unjudged one.
    const rest = judged.filter(j => !j.gap).sort(worstFirst);
    picked.push(...rest.slice(0, MIN_QUESTIONS - picked.length));
  }
  return picked.map(j => j.index).sort((a, b) => a - b);
}

/**
 * What the class got wrong in this game, from the answers alone. Aggregates
 * only: no player id or name goes in, so it is safe on a projector. It is about
 * this game — it is not a mark and never feeds mastery (see liveGames.ts).
 */
export function buildDebrief(
  questions: readonly LiveQuestion[],
  answers: readonly { questionIndex: number; choice: number }[],
): Debrief {
  const judged = judge(questions, answers);
  const hardest = judged
    .filter(j => j.gap)
    .sort(worstFirst)
    .slice(0, DEBRIEF_MAX)
    .map((j): DebriefQuestion => {
      const q = questions[j.index]!;
      let topWrong: number | null = null;
      j.counts.forEach((n, i) => {
        if (i === q.correctIndex || n === 0) return;
        if (topWrong === null || n > j.counts[topWrong]!) topWrong = i;
      });
      return {
        index: j.index, content: q.content, options: q.options, correctIndex: q.correctIndex,
        counts: j.counts, answered: j.answered, correct: j.correct, topWrong,
      };
    });
  return { hardest, judged: judged.length, canReplay: replayIndexes(judged) !== null };
}

/**
 * The questions for a replay game: every one the class mostly got wrong (not
 * only the three the card shows), topped up with the next hardest judged ones
 * to reach a game's minimum, in the game's own order. Null when there is no gap
 * or too few judged questions to make a game. Questions come from the stored
 * game, never from a client, and carry no player data.
 */
export function replayQuestions(
  questions: readonly LiveQuestion[],
  answers: readonly { questionIndex: number; choice: number }[],
): LiveQuestion[] | null {
  const picks = replayIndexes(judge(questions, answers));
  if (!picks) return null;
  return picks.map(i => {
    const q = questions[i]!;
    return { content: q.content, options: [...q.options], correctIndex: q.correctIndex };
  });
}

export interface MyAnswer {
  choice: number;
  correct: boolean;
  points: number;
}

/** `score` and `rank` are absent in team mode: a child sees their team's rank, never their own. */
export interface PlayerViewMe {
  name: string;
  score?: number;
  rank?: number;
}
export interface PlayerViewTop {
  name: string;
  score: number;
}

export interface PlayerViewBase {
  state: LiveGameState;
  title: string;
  lang: string;
  currentIndex: number;
  questionCount: number;
  seconds: number;
  questionStartedAt: string | null;
  serverNow: string;
  question: { content: string; options: string[] } | null;
  answered: boolean;
  reveal: { correctIndex: number; myChoice: number | null; myCorrect: boolean; myPoints: number } | null;
  playerCount: number;
}

/** `team` and `teams` are present only in a team game. */
export type PlayerViewResult = PlayerViewBase & {
  me: PlayerViewMe;
  top: PlayerViewTop[];
  team?: { index: number | null };
  teams?: TeamStanding[];
};

export function playerView(
  game: GameRow,
  me: { id: string; name: string },
  players: readonly Scored[],
  myAnswer: MyAnswer | null,
  now: Date,
): PlayerViewResult {
  const state = effectiveState(game, now);
  const ranked = rankPlayers(players);
  const mine = ranked.find(p => p.id === me.id);
  const score = mine?.score ?? 0;
  const rank = 1 + ranked.filter(p => p.score > score).length;
  const open = state === "question" || state === "reveal";
  const q = open ? game.questions[game.currentIndex] : undefined;

  const base: PlayerViewBase = {
    state,
    title: game.title,
    lang: game.lang,
    currentIndex: game.currentIndex,
    questionCount: game.questions.length,
    seconds: game.seconds,
    questionStartedAt: iso(game.questionStartedAt),
    serverNow: now.toISOString(),
    // The key is not in this object: `options` only. See the file header.
    question: q ? { content: q.content, options: q.options } : null,
    answered: open && myAnswer !== null,
    reveal:
      state === "reveal" && q
        ? {
            correctIndex: q.correctIndex,
            myChoice: myAnswer ? myAnswer.choice : null,
            myCorrect: myAnswer ? myAnswer.correct : false,
            myPoints: myAnswer ? myAnswer.points : 0,
          }
        : null,
    // `players` is the scoreboard, which already leaves out kicked players.
    playerCount: players.length,
  };

  if (game.teamCount !== null) {
    // Team mode: the standings and the player's team, never a personal score, rank or list of names.
    return {
      ...base,
      me: { name: me.name },
      top: [],
      team: { index: mine?.teamIndex ?? null },
      teams: teamStandings(players),
    };
  }
  return {
    ...base,
    me: { name: me.name, score, rank },
    top: state === "reveal" || state === "ended" ? ranked.slice(0, 5).map(p => ({ name: p.name, score: p.score })) : [],
  };
}
