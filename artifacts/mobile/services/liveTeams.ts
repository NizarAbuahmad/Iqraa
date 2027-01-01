/**
 * Live game, team mode — the pure half. The server knows a team only as an
 * index; its name, colour and shape are here, like `liveOptionLook` for the
 * answer options. Colour is never the only cue: the names are colour names
 * and every team has its own shape, none of them an option's.
 *
 * No `react-native`, no `expo-*`: `node --test` loads this file.
 */
import { contrast, textOn } from './readableColor.ts';
import type { HostGame, LiveLang, PlayerState, TeamStanding } from './liveGame.ts';

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 6;
/** A team of one child is not a team; the server refuses to start with one. */
export const MIN_PER_TEAM = 2;

const FILLS = ['#C62828', '#1E4FB5', '#2E7D32', '#6A1B9A', '#F9C900', '#E65100'] as const;
// Not ▲ ◆ ● ■ ★ ✚: those are the answer options'.
const SHAPES = ['♥', '♣', '♠', '☾', '☀', '☂'] as const;
const NAMES_AR = ['الفريق الأحمر', 'الفريق الأزرق', 'الفريق الأخضر', 'الفريق البنفسجي', 'الفريق الأصفر', 'الفريق البرتقالي'] as const;
const NAMES_EN = ['Red team', 'Blue team', 'Green team', 'Purple team', 'Yellow team', 'Orange team'] as const;

export const LIVE_TEAM_FILLS: readonly string[] = FILLS;
export const LIVE_TEAM_SHAPES: readonly string[] = SHAPES;

export interface LiveTeamLook {
  index: number;
  name: string;
  shape: string;
  fill: string;
  /** The label colour on `fill`, chosen by `textOn`. */
  fg: string;
}

export function liveTeamLook(index: number, lang: LiveLang): LiveTeamLook {
  const i = ((index % FILLS.length) + FILLS.length) % FILLS.length;
  const fill = FILLS[i]!;
  return { index: i, name: (lang === 'ar' ? NAMES_AR : NAMES_EN)[i]!, shape: SHAPES[i]!, fill, fg: textOn(fill) };
}

/** Lowest label contrast over all team fills — a test hook, not a runtime one. */
export const liveTeamMinContrast = (): number =>
  Math.min(...FILLS.map(f => contrast(textOn(f), f)));

/** The most teams `players` can make at two a team; 0 when not even two fit. */
export function maxTeamsFor(players: number): number {
  const n = Math.min(MAX_TEAMS, Math.floor(players / MIN_PER_TEAM));
  return n >= MIN_TEAMS ? n : 0;
}

/** Members per team 0 .. count - 1 (a child with no team is not counted). */
export function teamSizesOf(players: readonly { teamIndex?: number | null }[], count: number): number[] {
  const sizes = Array.from({ length: count }, () => 0);
  for (const p of players) {
    const i = p.teamIndex;
    if (typeof i === 'number' && i >= 0 && i < count) sizes[i] = (sizes[i] ?? 0) + 1;
  }
  return sizes;
}

/**
 * The team count a replay lobby's stepper starts at: the finished game's, carried
 * in the route as `teams`. A whole number 2 to 6 (the first of a repeated param),
 * else 2. The lobby card still clamps it to what the players who have joined allow,
 * so a count of 4 waits until there are children enough.
 */
export function teamPickFromParam(raw: unknown): number {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== 'string' || !/^[0-9]+$/.test(v)) return MIN_TEAMS;
  const n = Number(v);
  return n >= MIN_TEAMS && n <= MAX_TEAMS ? n : MIN_TEAMS;
}

export interface TeamAnswered {
  index: number;
  answered: number;
  size: number;
  /** Every member has answered. */
  done: boolean;
}

/**
 * The host's "who has answered" row: per team that has a member, how many have
 * answered the open question. In TEAM order (index), never score order, so the
 * row says who is slow and cannot be read as a ranking. A team nobody is in (a
 * kick can empty one), a child with no team and an index outside `count` are
 * left out. Empty without teams.
 */
export function teamAnsweredOf(
  players: readonly { teamIndex?: number | null; answeredCurrent: boolean }[],
  count: number,
): TeamAnswered[] {
  const rows: TeamAnswered[] = [];
  for (let index = 0; index < count; index++) {
    const members = players.filter(p => p.teamIndex === index);
    if (members.length === 0) continue;
    const answered = members.filter(p => p.answeredCurrent).length;
    rows.push({ index, answered, size: members.length, done: answered === members.length });
  }
  return rows;
}

/** Whether the host may start: a game without teams always, a team game when every team has two. */
export function teamsReadyFor(game: Pick<HostGame, 'teamCount' | 'players'>): boolean {
  if (!game.teamCount) return true;
  return teamSizesOf(game.players, game.teamCount).every(n => n >= MIN_PER_TEAM);
}

/**
 * A player's view of the race, or null in a game without teams. `standing` is
 * their own team's line, or null if the server did not say which team that is
 * (a missing field is shown as nothing, never as a wrong team).
 */
export function playerTeam(
  game: Pick<PlayerState, 'team' | 'teams'>,
): { teams: TeamStanding[]; standing: TeamStanding | null } | null {
  if (!game.teams) return null;
  const index = game.team?.index;
  const standing = typeof index === 'number' ? game.teams.find(t => t.index === index) ?? null : null;
  return { teams: game.teams, standing };
}
