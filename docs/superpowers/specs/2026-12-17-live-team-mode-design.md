# Live game, team mode — the class plays as teams, and only teams are ranked

Date: 2026-12-17. Status: design, approved in chat on 2026-12-17, awaiting review of this written
spec. One additive migration (two nullable columns and one check), one new host route, one pure
rules module, changes to the two existing views, and two screens' worth of mobile UI.

## What this is, in one paragraph

A teacher hosting a live game («العب مباشرة على الأجهزة») can turn on teams. In the lobby they pick
2 to 6 teams and press «وزّع الفرق»; the server deals the players who have joined into balanced
teams at random (pressing again reshuffles). Each team has a fixed colour, shape and name. The
questions, the timer, the answer key and every player's points per question work exactly as they do
today. What changes is what is **ranked and shown**: a team's score is the average of its members'
points, the projector shows the team race and a team podium, and a player sees their team and its
rank, never a personal rank or an individual list. Nobody is singled out as last. Like every live
game it never touches marks, mastery or a student's record.

## Decisions this spec rests on

Chosen with the owner on 2026-12-17:

| Question | Decision |
| --- | --- |
| How do players end up on teams? | The teacher picks the number of teams; **the server deals** the joined players out at random, with a reshuffle button before starting. Students join as today (code + name), with no extra step. |
| How is a team's score worked out? | **Average per member.** Not the sum (it would favour a team with one extra child), and not a shared team answer (a different game). |
| What is ranked and shown? | **Teams only.** No personal rank, no individual list, on the projector or on a player's screen. |

Settled in design, not asked:

- **Approach A:** two nullable columns on the existing tables; teams are fixed identities by index.
  No `live_teams` table (custom team names are not asked for), and no grouping on the device (the
  server owns scores and the key, and a player gets their team from `/state`).
- **Late joiners** go to the smallest team; **a kick** removes the child from the average.
- **The replay button** makes a game without teams in this version.
- **No celebration, no streaks, no history.** Nothing is stored beyond the two columns.

## What a team is

- `live_games.team_count`: null means a game without teams (every existing game). 2 to 6 once dealt.
  A game with a non-null `team_count` is **in team mode**, and has been dealt: there is no
  "team mode on but nobody dealt" state, so the views have only two cases.
- `live_players.team_index`: null, or `0 .. team_count − 1`. Set by dealing and by a late join.
- A team is its index. Its **look** (name, colour, shape) is a fixed table of six in the app,
  `services/liveTeams.ts`, like `liveOptionLook` for options: the names are colour names
  («الفريق الأحمر», «Red team»…), so colour is never the only cue, and each team also has a shape
  that is not one of the option shapes. Every fill carries white text at 4.5:1 (the same pin as the
  option colours, `liveOptionMinContrast`). The server knows only the index.

## Dealing

`POST /live-host/games/:id/teams`, body `{ "count": 2..6 }` or `{ "count": null }` to turn teams off.
Host only (the same `hostedGame` check, so another teacher gets the same 404), **lobby only**
(otherwise 409 `bad_transition`), and rate-limited per teacher (30 a minute).

- It runs in one transaction under the same row lock the join route takes
  (`SELECT … FOR UPDATE` on the game), so a join and a deal cannot interleave.
- `count: n` needs at least `2 × n` non-kicked players, else 409 `too_few_players`. It sets
  `team_count = n` and deals again from scratch: shuffle the non-kicked players, then give the
  *i*-th player team `i mod n`. Team sizes differ by at most 1. Pressing it again is the reshuffle.
- `count: null` clears `team_count` and every `team_index` (the game is back to individual).
- Dealing is `dealTeams(playerIds, count, random)` in the pure module; the route passes
  `Math.random`-backed randomness, the tests pass a fixed one. The answer is a permutation of the
  input and balanced for every `n` and player count.
- The answer is the host view (as `advance` does), so the screen needs no second request.

**A join after dealing** (the join route, already under the lock) takes the team with the fewest
non-kicked members, the lowest index on a tie. So a late child can never unbalance the teams by more
than the arrival order does, and the 100-player cap is unchanged.

**A kick** does what it does today. The player leaves the average at once (the scoreboard already
leaves out kicked players), and their team index stays on the row.

**Start gate.** `advance` with `start`, in team mode, needs every team to have at least 2
non-kicked members; else 409 `teams_not_ready` (a kick in the lobby can break it). A game without
teams starts as before.

## Scoring

A player's points per question are untouched (`scoreAnswer`, the server clock, one answer per
question). Only the aggregation is new, and it is pure, in `modules/live/teams.ts`:

- **Team score** = the sum of its non-kicked members' points ÷ their number, rounded half up in
  integers: `floor((2 × sum + size) / (2 × size))`. A member who never answers counts as 0, which
  is the point of a team.
- **Team rank** = 1 + the number of teams with a strictly higher score, so equal scores share a
  rank, as the individual rank does today. Teams are listed by score descending, then by index.
- A team with no live members is left out.

## What each screen is told

The views are the privacy boundary, so the change is in `hostView` and `playerView`
(`modules/live/rules.ts`), and **the server leaves the fields out**, never the screen:

**Player (`playerView`), in team mode**
- Adds `team: { index }` and `teams: [{ index, score, rank, size }]`, best first. Team mode means a
  deal exists, and every join after it is placed, so `team` is never null; a game without teams has
  no `team` key at all.
- `me` is `{ name }` only: no `score`, no `rank`. `top` is empty. `reveal.myPoints` stays (the
  child's own points for the question, which is theirs to see). `playerCount` stays.
- A game without teams returns the same fields and values it returns today (only the JSON key order of `me` and `top` changed).

**Host (`hostView`), in team mode**
- Adds `teamCount` and `teams: [{ index, score, rank, size }]`, best first.
- `players` entries carry `teamIndex` and drop `score`, and the list is in **name order**, not score order (a list
  sorted by score would rank the children anyway). `answeredCurrent`, `signedIn`, `id` and `name` stay: the host
  needs the names to remove a child, and "answered" is not a ranking.
- `debrief` is unchanged: it was already aggregates only.
- A game without teams is unchanged.

The invariant is pinned the way the answer key is: a test serialises the whole player view and the
whole host view of a team game in every state and asserts that no player's score or personal rank
is in them, and that the player view of a game without teams has no team field.

## The screens

- **Lobby (host).** A «فرق» control under the player list: a stepper from 2 to
  `floor(players ÷ 2)` capped at 6 (disabled with a hint under 4 players), the «وزّع الفرق» button,
  and once dealt the players grouped under their team's colour, with «أعد التوزيع» and «بلا فرق».
  «ابدأ» is disabled until the teams are ready, with the reason.
- **Lobby (player).** After the deal, the waiting screen turns into the team's colour with its name
  and shape: «أنت في الفريق الأحمر».
- **Question (host and player).** Unchanged, except that a player's screen keeps a thin strip in
  the team's colour.
- **Reveal.** Replaces the individual top five and the child's rank with the team standings (colour,
  name, average) and the child's own team highlighted. The child still sees ✓/✗ and «+٩٣٥ نقطة».
- **End.** A team podium on the projector and on each player's screen; the debrief card and the
  replay button below it are untouched.
- Arabic digits go through the existing `liveNum`; nothing here puts an operator next to a digit.
- **Old clients.** The new fields are additive, and `deploy.yml` ships the API before the web bundle.
  The risk is a player's browser tab opened before the deploy, which reads `me.rank` and `top`: the
  client must tolerate their absence (a missing rank shows nothing), and a test pins that. A
  teacher cannot be in team mode on an old bundle, since the button does not exist there.

## Data and migration

- `live_games.team_count integer` and `live_players.team_index integer`, both nullable, plus
  `CHECK (team_count IS NULL OR team_count BETWEEN 2 AND 6)`. Additive: no `DROP`, `RENAME`,
  `SET NOT NULL` or type change, so the destructive-migration gate stays shut. The three live
  tables are already classified in `rlsCoverage.test.ts`; two columns on them change nothing there.
- Retention is untouched: the 7-day sweep deletes the game and, by cascade, its players.
- `loadScoreboard` (`modules/live/store.ts`) also selects `team_index`, and `Scored` gains
  `teamIndex: number | null`. The query still groups by the player's id.

## Not in this version

- Custom team names or colours; a teacher moving one child between teams by hand; a shared team
  answer; a personal "star" inside a team.
- Teams in the replay game (dealing is a lobby step of its own).
- Any record of which team a child was on: the game, its players and their names go after 7 days.
- Teams for a game started before this ships: they have `team_count` null and stay individual.

## Known limits

- **A late joiner dilutes their team's average a little**, because they count from zero. That is the
  price of never refusing a child; the alternative (averaging over questions they could answer)
  was judged not worth its extra rule. It goes in the log as a known limit.
- **The teacher cannot see individual scores in team mode.** That is the decision (teams only, on the
  projector, which is the host screen). A game never fed marks, so nothing is lost from a record.
- **A kick mid-game can leave a team of one.** The start gate checks only at the start.
- **A random deal does not balance ability or keep friends apart.** It is the point of "the server
  deals" and the reason for the reshuffle button.
- Teams of 1 are impossible at the start (two per team), but a class of 4 can only make 2 teams.

## Testing

TDD, in the repo's usual places, and inside the globs CLAUDE.md names:

- `modules/live/__tests__/teams.test.ts` (unit, pure): `dealTeams` is a permutation and balanced
  for every count 2 to 6 and every size from `2 × count` to 100; `teamScore` rounds half up on
  integers (3 members, sum 100, and the exact `.5` cases); `teamStandings` ranks ties together and
  breaks the list by index; a team with no live member is absent.
- `modules/live/__tests__/rules.test.ts`: the two views in team mode carry no individual score or
  rank in lobby, question, reveal and ended, and a game without teams serialises exactly as before.
- `routes/__tests__/live.db.test.ts` (real Postgres): dealing needs the host, the lobby and
  `2 × count` players; reshuffle keeps the balance; `count: null` clears it; a join after dealing
  lands in the smallest team; a kick leaves the average; `start` is refused with `teams_not_ready`
  and succeeds after a re-deal; the views over HTTP; and the same suite with `RLS_ENFORCE` on.
- `routes/__tests__/mountOrder.test.ts`: `POST /live-host/games/:id/teams` answers 401 without a
  token, like its siblings.
- Mobile `services/__tests__/liveTeams.test.ts`: the six looks are distinct, carry white at 4.5:1,
  use shapes outside the option shapes, and `maxTeamsFor(players)` is `floor(players ÷ 2)` capped
  at 2 to 6.
- **A real browser run** on a throwaway database, as for the first live game: a host and six
  players in two or three browser contexts, a deal, a reshuffle, a late join, a full game, the
  team podium, and the same game without teams still behaving as before.
  **Not verifiable here:** a real classroom of 30 devices, and a QR scanned by a camera.

## Also ships with it

- A «ما الجديد» entry for teachers (`live-team-mode`, roles `teacher`, no route: the live host
  screen is reached from the presenter, not from a route the entry could name), dated the day it
  merges.
- A line in the chat help's answer on live games (`appHelpRules.ts` / `appHelp.ts`), if its
  tests assert that answer's content; the plan checks and updates the test with it.
- Locale keys in `ar.ts` and `en.ts`; the `game_started` / `game_finished` analytics events gain a
  `teams` property (0 when off).
- The write-up goes at the top of `docs/status-log.md`.
