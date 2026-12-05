import type { PlayerPool, Role, SolveContext } from '@fse/contracts';
import { makeValueModel } from './value';

/** Tiny hand-made pools for rule tests: entries are [championId, score]. */
export function pool(playerId: string, role: Role, entries: [string, number][]): PlayerPool {
  return {
    playerId,
    name: playerId,
    teamId: playerId.split('-')[0] ?? '',
    role,
    entries: entries.map(([championId, score]) => ({
      championId,
      games: 20,
      wins: 10,
      lastSeen: '2026-10-01',
      tier: 'stage' as const,
      score,
    })),
  };
}

export function ctxOf(ours: PlayerPool[], opp: PlayerPool[], over: Partial<SolveContext> = {}): SolveContext {
  return {
    ourPools: ours,
    oppPools: opp,
    cfg: { format: 'BO3', firstSelection: 'side', firstSelectionTeamId: 'a', patch: 'test' },
    weights: { worstCase: 1, earlyGame: 0.5, denyOpponent: 1, poolRisk: 1 },
    opponentDNA: { firstPickRate: {}, blindRate: {}, flexRate: 0, banRotation: [], poolHHI: 0 },
    constraints: {},
    lockedAt: () => new Set<string>(),
    value: makeValueModel({}),
    startGame: 1,
    ...over,
  };
}
