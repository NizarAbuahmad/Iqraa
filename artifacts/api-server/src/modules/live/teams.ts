/**
 * Team mode for a live game, as pure functions: dealing players into teams,
 * a team's score, the standings. No database and no clock; randomness is an
 * argument so a deal can be pinned by a test.
 *
 * A team is only its index (0 .. count - 1). Its name, colour and shape live
 * in the app (services/liveTeams.ts); the server never sends them.
 *
 * Integer arithmetic throughout: a team's score is the average of its
 * members' points rounded half up, so 3 points over 2 players is 2, never a
 * float that a rounding mode could move.
 */
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
/** A team of one child is not a team; the host cannot start with one. */
export const MIN_PER_TEAM = 2;

export function validTeamCount(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= MIN_TEAMS && v <= MAX_TEAMS;
}

/** The most teams `players` can make at two a team, or 0 when not even two fit. */
export function maxTeamsFor(players: number): number {
  const n = Math.min(MAX_TEAMS, Math.floor(players / MIN_PER_TEAM));
  return n >= MIN_TEAMS ? n : 0;
}

/**
 * Shuffle the players (Fisher-Yates) and give the i-th one team `i mod count`,
 * so team sizes differ by at most one. Does not touch its input.
 */
export function dealTeams(
  playerIds: readonly string[],
  count: number,
  random: () => number,
): { id: string; teamIndex: number }[] {
  const order = [...playerIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order.map((id, i) => ({ id, teamIndex: i % count }));
}

/** The average of a team's points, rounded half up. An empty team scores 0. */
export function teamScore(sum: number, size: number): number {
  if (size <= 0) return 0;
  return Math.floor((2 * sum + size) / (2 * size));
}

export interface TeamStanding {
  index: number;
  score: number;
  rank: number;
  size: number;
}

/**
 * The race: one entry per team that has a member, best first (score descending,
 * then team index). Equal scores share a rank and the next one skips, as the
 * individual rank always has. Players with no team are left out.
 */
export function teamStandings(players: readonly { score: number; teamIndex: number | null }[]): TeamStanding[] {
  const acc = new Map<number, { sum: number; size: number }>();
  for (const p of players) {
    if (p.teamIndex === null) continue;
    const t = acc.get(p.teamIndex) ?? { sum: 0, size: 0 };
    t.sum += p.score;
    t.size += 1;
    acc.set(p.teamIndex, t);
  }
  const rows = [...acc.entries()]
    .map(([index, t]) => ({ index, score: teamScore(t.sum, t.size), size: t.size }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return rows.map(r => ({ ...r, rank: 1 + rows.filter(o => o.score > r.score).length }));
}

/** Members per team 0 .. count - 1. A player with no team is not counted. */
export function teamSizes(teamIndexes: readonly (number | null)[], count: number): number[] {
  const sizes = Array.from({ length: count }, () => 0);
  for (const i of teamIndexes) if (i !== null && i >= 0 && i < count) sizes[i] = (sizes[i] ?? 0) + 1;
  return sizes;
}

/**
 * The team a late joiner goes to: the fewest members, the lowest index on a tie.
 *
 * In a running game a team a kick emptied is dead, and a child put there would
 * be a team of one, so `skipEmpty` passes over teams with no members. If every
 * team is empty there is nothing to skip to and the lowest index is used.
 */
export function smallestTeam(sizes: readonly number[], skipEmpty = false): number {
  let best = -1;
  sizes.forEach((n, i) => {
    if (skipEmpty && n === 0) return;
    if (best === -1 || n < sizes[best]!) best = i;
  });
  return best === -1 ? 0 : best;
}

/**
 * After a kick in a running game: a child left alone in a team joins the
 * smallest other team that has members (the lowest index on a tie), so no team
 * is shown with one child's own score as its score. Two children left alone
 * pair up with each other rather than piling onto a big team, because the
 * smallest team is chosen afresh after each move.
 *
 * `members` are the children still in the game. Returns only the moves, as the
 * team each moved child ends in; a child is never moved twice. When no other
 * team has members, the last child stays alone: there is nowhere to go. Does
 * not touch its input.
 */
export function rebalanceAfterKick(
  members: readonly { id: string; teamIndex: number | null }[],
  count: number,
): { id: string; teamIndex: number }[] {
  const team = new Map<string, number | null>(members.map(m => [m.id, m.teamIndex]));
  const moves = new Map<string, number>();
  for (;;) {
    const sizes = teamSizes([...team.values()], count);
    const lone = sizes.indexOf(1);
    if (lone === -1) break;
    let dest = -1;
    sizes.forEach((n, i) => {
      if (i === lone || n === 0) return;
      if (dest === -1 || n < sizes[dest]!) dest = i;
    });
    if (dest === -1) break;
    const id = [...team].find(([, t]) => t === lone)![0];
    team.set(id, dest);
    moves.set(id, dest);
  }
  return [...moves].map(([id, teamIndex]) => ({ id, teamIndex }));
}

/** Whether the game may start: at least one team, and every team has two members. */
export function teamsReady(sizes: readonly number[]): boolean {
  return sizes.length > 0 && sizes.every(n => n >= MIN_PER_TEAM);
}
