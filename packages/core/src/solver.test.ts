import { describe, expect, it } from 'vitest';
import sampleJson from '../../../fixtures/sample.json';
import { cliff } from './cliff';
import { entryScore, scoreTableFromChampions, teamPools, type Sample } from './load';
import { NO_PICK, rollout } from './rollout';
import { burnCost, solve } from './solver';
import { ctxOf, pool } from './testkit';
import { makeValueModel } from './value';

const sample = sampleJson as unknown as Sample;

function sampleCtx() {
  return ctxOf(teamPools(sample, 'alpha'), teamPools(sample, 'beta'), {
    cfg: { format: 'BO5', firstSelection: 'side', firstSelectionTeamId: 'alpha', patch: 'synthetic' },
    value: makeValueModel(scoreTableFromChampions(sample.champions)),
  });
}

describe('burnCost (sequential locking)', () => {
  it('is positive when the opponent would take the champion if we hold it back', () => {
    const ours = [pool('a-mid', 'MID', [['X', 0.1], ['Y', 0.09], ['R', 0.05]])];
    const opp = [pool('b-mid', 'MID', [['X', 0.1], ['Z', 0.01]])];
    expect(burnCost('X', 1, ctxOf(ours, opp))).toBeGreaterThan(0);
  });

  it('is zero (no phantom cost) for an uncontested champion when the pool is deep enough', () => {
    const ours = [pool('a-mid', 'MID', [['Q', 0.1], ['Y', 0.09], ['R', 0.05]])];
    const opp = [pool('b-mid', 'MID', [['A', 0.02], ['B', 0.01], ['C', 0.0]])];
    expect(burnCost('Q', 1, ctxOf(ours, opp))).toBeCloseTo(0, 9);
  });

  it('is -Infinity when we cannot play the champion', () => {
    const ours = [pool('a-mid', 'MID', [['Q', 0.1]])];
    const opp = [pool('b-mid', 'MID', [['A', 0.02]])];
    expect(burnCost('Nobody', 1, ctxOf(ours, opp))).toBe(-Infinity);
  });
});

describe('rollout', () => {
  it('never reuses a champion across games, for either team', () => {
    const res = rollout(sampleCtx(), { startGame: 1, lockedBefore: new Set() });
    const all: string[] = [];
    for (const g of res.games) {
      for (const c of [...Object.values(g.ours), ...Object.values(g.theirs)]) if (c !== NO_PICK) all.push(c);
    }
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
  });

  it('never picks a champion that was locked before the start', () => {
    const res = rollout(sampleCtx(), { startGame: 1, lockedBefore: new Set(['Azir', 'Jinx']) });
    const all = res.games.flatMap((g) => [...Object.values(g.ours), ...Object.values(g.theirs)]);
    expect(all).not.toContain('Azir');
    expect(all).not.toContain('Jinx');
  });
});

describe('solve', () => {
  it('returns safe, tempo and sacrifice plans with no champion reused across games', () => {
    const plans = solve(sampleCtx());
    expect(plans.map((p) => p.kind)).toEqual(['safe', 'tempo', 'sacrifice']);
    for (const plan of plans) {
      expect(plan.games).toHaveLength(5);
      const picks = plan.games.flatMap((g) => g.targets.map((t) => t.championId)).filter((c) => c !== NO_PICK);
      expect(new Set(picks).size).toBe(picks.length);
      expect(plan.reasons.length).toBeLessThanOrEqual(3);
    }
  });

  it('shows the pool cliff: a 4-champion SUP pool cannot cover 5 games', () => {
    const plan = solve(sampleCtx())[0];
    expect(plan).toBeDefined();
    const supPicks = plan!.games.map((g) => g.targets.find((t) => t.role === 'SUP')?.championId);
    expect(supPicks).toContain(NO_PICK);
  });

  it('respects mustSave and mustPick for the first planned game', () => {
    const base = sampleCtx();
    const top = base.ourPools.find((p) => p.role === 'MID')!;
    const best = [...top.entries].sort((a, b) => b.score - a.score)[0]!.championId;
    const saved = solve({ ...base, constraints: { mustSave: [best] } })[0]!;
    expect(saved.games[0]!.targets.map((t) => t.championId)).not.toContain(best);
    const forced = solve({ ...base, constraints: { mustPick: [best] } })[0]!;
    expect(forced.games[0]!.targets.map((t) => t.championId)).toContain(best);
  });

  it('plans only the remaining games and skips champions locked by games already played', () => {
    const base = sampleCtx();
    const lockedChamp = base.ourPools[0]!.entries[0]!.championId;
    const plans = solve({ ...base, startGame: 3, lockedAt: () => new Set([lockedChamp]) });
    const plan = plans[0]!;
    expect(plan.games.map((g) => g.game)).toEqual([3, 4, 5]);
    expect(plan.games.flatMap((g) => g.targets.map((t) => t.championId))).not.toContain(lockedChamp);
  });
});

describe('cliff and scoring', () => {
  it('counts stage-ready champions down by one per game', () => {
    const pools = teamPools(sample, 'alpha');
    const points = cliff(pools, { format: 'BO5', firstSelection: 'side', firstSelectionTeamId: 'alpha', patch: 'x' });
    expect(points).toHaveLength(pools.length * 5);
    const sup = pools.find((p) => p.role === 'SUP')!;
    const g1 = points.find((p) => p.playerId === sup.playerId && p.game === 1)!;
    const g5 = points.find((p) => p.playerId === sup.playerId && p.game === 5)!;
    expect(g5.stageReady).toBeLessThanOrEqual(g1.stageReady);
    expect(g5.atRisk).toBe(true);
  });

  it('shrinks small samples toward zero', () => {
    expect(Math.abs(entryScore(2, 2))).toBeLessThan(Math.abs(entryScore(40, 40)));
  });
});
