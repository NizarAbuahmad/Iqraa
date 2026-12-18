/**
 * The reads both live routers share. Plain `db` on purpose: the three live
 * tables are DEFERRED for row-level security (the join route has no identity),
 * so there is no policy for the owner connection to bypass.
 */
import { db, liveAnswers, livePlayers } from "@workspace/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Scored } from "./rules.ts";

/** Every player still in the game with their running total. */
export async function loadScoreboard(gameId: string): Promise<Scored[]> {
  const rows = await db
    .select({
      id: livePlayers.id,
      name: livePlayers.name,
      userId: livePlayers.userId,
      teamIndex: livePlayers.teamIndex,
      score: sql<number>`coalesce(sum(${liveAnswers.points}), 0)::int`,
    })
    .from(livePlayers)
    .leftJoin(liveAnswers, eq(liveAnswers.playerId, livePlayers.id))
    .where(and(eq(livePlayers.gameId, gameId), isNull(livePlayers.kickedAt)))
    .groupBy(livePlayers.id);
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    score: Number(r.score),
    signedIn: r.userId !== null,
    teamIndex: r.teamIndex,
  }));
}

/**
 * Every answer of a finished game, for the host's debrief. Question and choice
 * only: no player id leaves this function, so nothing built from it can name a
 * child. Kicked players are left out, as they are from the scoreboard.
 */
export async function loadAllAnswers(gameId: string): Promise<{ questionIndex: number; choice: number }[]> {
  return db
    .select({ questionIndex: liveAnswers.questionIndex, choice: liveAnswers.choice })
    .from(liveAnswers)
    .innerJoin(livePlayers, eq(livePlayers.id, liveAnswers.playerId))
    .where(and(eq(liveAnswers.gameId, gameId), isNull(livePlayers.kickedAt)));
}

/** Answers to one question, for the host's bar chart and the "answered" ticks. */
export async function loadAnswersFor(gameId: string, questionIndex: number) {
  return db
    .select({ playerId: liveAnswers.playerId, choice: liveAnswers.choice })
    .from(liveAnswers)
    .innerJoin(livePlayers, eq(livePlayers.id, liveAnswers.playerId))
    .where(
      and(
        eq(liveAnswers.gameId, gameId),
        eq(liveAnswers.questionIndex, questionIndex),
        isNull(livePlayers.kickedAt),
      ),
    );
}

/**
 * The team index of every player still in the game (null: not dealt). Used by the
 * start gate; names and scores never leave this function.
 */
export async function loadTeamIndexes(gameId: string): Promise<(number | null)[]> {
  const rows = await db
    .select({ teamIndex: livePlayers.teamIndex })
    .from(livePlayers)
    .where(and(eq(livePlayers.gameId, gameId), isNull(livePlayers.kickedAt)));
  return rows.map(r => r.teamIndex);
}
