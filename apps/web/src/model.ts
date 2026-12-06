import type { CliffPoint, PlayerPool, SeriesPlan, SolveContext } from '@fse/contracts';
import {
  burnCost,
  cliff,
  makeValueModel,
  scoreTableFromChampions,
  solve,
  teamPools,
  type JsonTeam,
  type Sample,
} from '@fse/core';

export type Format = 'BO3' | 'BO5';
export type PlanKind = SeriesPlan['kind'];

export interface AppState {
  ourTeam: string;
  oppTeam: string;
  format: Format;
  kind: PlanKind;
  mustPick: string[];
  mustSave: string[];
}

export interface LedgerRow {
  championId: string;
  playerName: string;
  role: string;
  cost: number;
}

export interface Model {
  ctx: SolveContext;
  plans: SeriesPlan[];
  ourPools: PlayerPool[];
  oppPools: PlayerPool[];
  ourCliff: CliffPoint[];
  oppCliff: CliffPoint[];
  ledger: LedgerRow[];
  oppTeam: JsonTeam | undefined;
}

export function eligibleTeams(sample: Sample): { id: string; name: string }[] {
  return sample.teams
    .filter((t) => teamPools(sample, t.id).length === 5)
    .map((t) => ({ id: t.id, name: t.name ?? t.id }));
}

export function defaultState(sample: Sample): AppState {
  const teams = eligibleTeams(sample);
  return {
    ourTeam: teams[0]?.id ?? '',
    oppTeam: teams[1]?.id ?? teams[0]?.id ?? '',
    format: 'BO5',
    kind: 'safe',
    mustPick: [],
    mustSave: [],
  };
}

export function buildModel(sample: Sample, s: AppState): Model {
  const ourPools = teamPools(sample, s.ourTeam);
  const oppPools = teamPools(sample, s.oppTeam);
  const cfg = { format: s.format, firstSelection: 'side' as const, firstSelectionTeamId: s.ourTeam, patch: 'n/a' };
  const ctx: SolveContext = {
    ourPools,
    oppPools,
    cfg,
    weights: { worstCase: 1, earlyGame: 0.5, denyOpponent: 1, poolRisk: 1 },
    opponentDNA: { firstPickRate: {}, blindRate: {}, flexRate: 0, banRotation: [], poolHHI: 0 },
    constraints: { mustPick: s.mustPick, mustSave: s.mustSave },
    lockedAt: () => new Set<string>(),
    value: makeValueModel(scoreTableFromChampions(sample.champions)),
    startGame: 1,
  };

  const plain: SolveContext = { ...ctx, constraints: {} };
  const ledger: LedgerRow[] = ourPools
    .flatMap((p) =>
      p.entries.map((e) => ({
        championId: e.championId,
        playerName: p.name,
        role: p.role,
        cost: burnCost(e.championId, 1, plain),
      })),
    )
    .filter((r) => Number.isFinite(r.cost));

  return {
    ctx,
    plans: solve(ctx),
    ourPools,
    oppPools,
    ourCliff: cliff(ourPools, cfg),
    oppCliff: cliff(oppPools, cfg),
    ledger,
    oppTeam: sample.teams.find((t) => t.id === s.oppTeam),
  };
}
