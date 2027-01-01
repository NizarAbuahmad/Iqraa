import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIVE_OPTION_SHAPES } from '../liveGame.ts';
import {
  LIVE_TEAM_FILLS,
  LIVE_TEAM_SHAPES,
  MAX_TEAMS,
  MIN_TEAMS,
  liveTeamLook,
  liveTeamMinContrast,
  maxTeamsFor,
  playerTeam,
  teamAnsweredOf,
  teamPickFromParam,
  teamSizesOf,
  teamsReadyFor,
} from '../liveTeams.ts';

describe('the six team looks', () => {
  it('are six, with distinct fills, shapes and names in both languages', () => {
    assert.equal(LIVE_TEAM_FILLS.length, MAX_TEAMS);
    assert.equal(new Set(LIVE_TEAM_FILLS).size, MAX_TEAMS);
    assert.equal(new Set(LIVE_TEAM_SHAPES).size, MAX_TEAMS);
    for (const lang of ['ar', 'en'] as const) {
      const names = Array.from({ length: MAX_TEAMS }, (_, i) => liveTeamLook(i, lang).name);
      assert.equal(new Set(names).size, MAX_TEAMS, lang);
    }
  });

  it('never reuse an answer option shape, so a team is not mistaken for an option', () => {
    for (const s of LIVE_TEAM_SHAPES) assert.ok(!LIVE_OPTION_SHAPES.includes(s), s);
  });

  it('carry a readable label on every fill (4.5:1), colour is also in the name', () => {
    assert.ok(liveTeamMinContrast() >= 4.5, String(liveTeamMinContrast()));
    assert.match(liveTeamLook(0, 'en').name, /Red/);
    assert.match(liveTeamLook(0, 'ar').name, /الأحمر/);
  });

  it('wrap an out-of-range index instead of failing', () => {
    assert.equal(liveTeamLook(6, 'en').name, liveTeamLook(0, 'en').name);
    assert.equal(liveTeamLook(-1, 'en').name, liveTeamLook(5, 'en').name);
  });
});

describe('maxTeamsFor', () => {
  it('is floor(players / 2), at most six, and zero when two teams do not fit', () => {
    assert.equal(MIN_TEAMS, 2);
    for (const [n, want] of [[0, 0], [3, 0], [4, 2], [5, 2], [6, 3], [11, 5], [12, 6], [100, 6]] as const) {
      assert.equal(maxTeamsFor(n), want, String(n));
    }
  });
});

describe('teamsReadyFor', () => {
  const p = (teamIndex: number | null) => ({ teamIndex });
  it('is true only in a team game where every team has two', () => {
    assert.ok(teamsReadyFor({ teamCount: 2, players: [p(0), p(0), p(1), p(1)] } as never));
    assert.ok(!teamsReadyFor({ teamCount: 2, players: [p(0), p(0), p(1)] } as never));
    assert.ok(!teamsReadyFor({ teamCount: 3, players: [p(0), p(0), p(1), p(1)] } as never));
    assert.ok(teamsReadyFor({ players: [p(null)] } as never), 'a game without teams is always ready');
  });
  it('counts per team', () => {
    assert.deepEqual(teamSizesOf([p(0), p(1), p(1), p(null)], 3), [1, 2, 0]);
  });
});

describe('playerTeam', () => {
  it('is null for a game without teams, and finds the player\'s own standing', () => {
    assert.equal(playerTeam({} as never), null);
    const teams = [
      { index: 0, score: 800, rank: 1, size: 2 },
      { index: 1, score: 300, rank: 2, size: 2 },
    ];
    assert.deepEqual(playerTeam({ team: { index: 1 }, teams }), { teams, standing: teams[1] });
  });
  it('tolerates a missing team index and a stale tab (no team field at all)', () => {
    const teams = [{ index: 0, score: 0, rank: 1, size: 2 }];
    assert.deepEqual(playerTeam({ team: { index: null }, teams }), { teams, standing: null });
    assert.deepEqual(playerTeam({ teams }), { teams, standing: null });
  });
});

describe('teamAnsweredOf (the host\'s per-team "who has answered" row)', () => {
  const p = (teamIndex: number | null | undefined, answeredCurrent: boolean) => ({ teamIndex, answeredCurrent });

  it('counts answers per team, in team order, never in score order', () => {
    const players = [p(1, true), p(0, false), p(1, false), p(0, true), p(0, true), p(1, true)];
    assert.deepEqual(teamAnsweredOf(players, 2), [
      { index: 0, answered: 2, size: 3, done: false },
      { index: 1, answered: 2, size: 3, done: false },
    ]);
  });

  it('marks a team done only when every member has answered', () => {
    const players = [p(0, true), p(0, true), p(1, true), p(1, false)];
    assert.deepEqual(teamAnsweredOf(players, 2).map(t => t.done), [true, false]);
  });

  it('leaves out a team with nobody in it (a kick can empty one) and a child with no team', () => {
    const players = [p(0, true), p(0, false), p(2, true), p(2, true), p(null, true), p(undefined, true)];
    assert.deepEqual(teamAnsweredOf(players, 3).map(t => t.index), [0, 2]);
  });

  it('ignores a team index outside the dealt count rather than showing a ghost team', () => {
    assert.deepEqual(teamAnsweredOf([p(0, true), p(0, true), p(5, true)], 2), [{ index: 0, answered: 2, size: 2, done: true }]);
  });

  it('is empty without teams, so a plain game shows no row', () => {
    assert.deepEqual(teamAnsweredOf([p(null, true)], 0), []);
    assert.deepEqual(teamAnsweredOf([], 3), []);
  });
});

describe('teamPickFromParam (the replay lobby\'s stepper starts at the old game\'s team count)', () => {
  it('takes a whole number from 2 to 6, as the route param arrives (a string)', () => {
    for (let n = MIN_TEAMS; n <= MAX_TEAMS; n++) assert.equal(teamPickFromParam(String(n)), n);
  });

  it('takes the first of a repeated param', () => {
    assert.equal(teamPickFromParam(['4', '2']), 4);
  });

  it('falls back to 2 for anything else: missing, empty, out of range, not a whole number', () => {
    for (const bad of [undefined, null, '', '0', '1', '7', '-3', '2.5', '3x', 'abc', ' ', [], 4, {}]) {
      assert.equal(teamPickFromParam(bad), MIN_TEAMS, JSON.stringify(bad));
    }
  });
});

// Layout facts found in a real browser run (2026-12-18) that no pure function can see, pinned by reading the
// screen's source, as `paperOrder.test.ts` does for the quiz picker.
describe('the host screen\'s team layout', () => {
  const src = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../app/ai-tools/classroom/live-host.tsx'), 'utf8');

  it('gives the lobby\'s players card no flex: a flexed card collapsed to its padding on the web, so the chips overflowed it and the teams card covered them', () => {
    const style = /playersCard:\s*\{([^}]*)\}/.exec(src);
    assert.ok(style, 'styles.playersCard is gone: update this test');
    assert.ok(!/\bflex\b/.test(style[1]!), 'styles.playersCard must not set flex');
    const use = /styles\.playersCard,\s*\{([^}]*)\}/.exec(src);
    assert.ok(use, 'the players card\'s inline style is gone: update this test');
    assert.ok(!/\bflex\b/.test(use[1]!), 'the players card must not be given flex inline either');
  });

  it('draws the "every team needs two" hint once: the card and the footer both showed it on the same condition', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const card = readFileSync(resolve(here, '../../components/live/TeamsLobbyCard.tsx'), 'utf8');
    const drawn = (src: string) => (src.match(/t\('liveTeamsNotReady'\)/g) ?? []).length;
    assert.equal(drawn(src), 1, 'the host screen\'s footer owns the hint, beside the disabled Start button');
    assert.equal(drawn(card), 0, 'the teams card must not draw it again');
  });

  it('sends the replay to its lobby with the old game\'s team count, and reads it back for the stepper', () => {
    assert.ok(src.includes('&teams=${game.teamCount}'), 'the replay must build a teams param from the finished game\'s count');
    assert.match(src, /live-host\?id=\$\{encodeURIComponent\(nextId\)\}\$\{teamsParam\}/, 'and put it on the replay URL');
    assert.match(src, /teamPickFromParam\(/, 'the screen must read the count through teamPickFromParam');
  });

  it('keeps teams four to six with the podium, ahead of the debrief card', () => {
    const arm = src.slice(src.indexOf('body = teamGame ?'));
    const rest = arm.indexOf('teams.slice(3)');
    const debrief = arm.indexOf('{debrief}');
    assert.ok(rest > 0 && debrief > 0, 'the ended team arm changed: update this test');
    assert.ok(rest < debrief, 'the debrief card must come after the last team row');
  });
});
