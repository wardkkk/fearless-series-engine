import { describe, expect, it } from 'vitest';
import type { JsonPlayer, JsonPoolEntry, Sample } from './load';
import { entryScore, poolFromJson, teamPools } from './load';

function poolEntry(c: string, role: JsonPoolEntry['role'], games: number): JsonPoolEntry {
  return { c, role, tier: 'stage', games, wins: Math.floor(games / 2), lastSeen: '2025-01-01' };
}

function player(id: string, team: string | null, role: JsonPlayer['role'], pool: JsonPoolEntry[]): JsonPlayer {
  return { id, name: id, team, role, pool };
}

describe('entryScore', () => {
  it('shrinks extreme win rates toward zero more for smaller samples', () => {
    const smallSample = entryScore(2, 2);
    const largeSample = entryScore(40, 40);

    expect(smallSample).toBeCloseTo(1 / 12);
    expect(Math.abs(smallSample)).toBeLessThan(Math.abs(largeSample));
    expect(entryScore(20, 10)).toBe(0);
  });
});

describe('poolFromJson', () => {
  it('ignores players without a role', () => {
    expect(poolFromJson(player('unassigned', 'alpha', null, [poolEntry('champion', 'MID', 10)]))).toBeNull();
  });

  it('ignores entries from other roles', () => {
    const pool = poolFromJson(player('mid-player', 'alpha', 'MID', [
      poolEntry('mid-champion', 'MID', 10),
      poolEntry('top-champion', 'TOP', 20),
    ]));

    expect(pool?.entries.map((entry) => entry.championId)).toEqual(['mid-champion']);
  });
});

describe('teamPools', () => {
  it('keeps the player with the most games for each role on the requested team', () => {
    const sample: Sample = {
      meta: {},
      champions: [],
      teams: [],
      players: [
        player('mid-most-total-games', 'alpha', 'MID', [
          poolEntry('mid-one', 'MID', 20),
          poolEntry('mid-two', 'MID', 20),
          poolEntry('foreign-top', 'TOP', 100),
        ]),
        player('top-player', 'alpha', 'TOP', [poolEntry('top-one', 'TOP', 10)]),
        player('mid-fewer-total-games', 'alpha', 'MID', [poolEntry('mid-three', 'MID', 30)]),
        player('other-team-mid', 'beta', 'MID', [poolEntry('mid-three', 'MID', 100)]),
      ],
    };

    const pools = teamPools(sample, 'alpha');

    expect(pools).toHaveLength(2);
    expect(pools.find((pool) => pool.role === 'MID')?.playerId).toBe('mid-most-total-games');
    expect(pools.find((pool) => pool.role === 'TOP')?.playerId).toBe('top-player');
  });
});