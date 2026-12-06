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
  played: number; // games already played in the series (0 = not started)
  locked: string[]; // champions picked so far by either team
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
  startGame: number;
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
    played: 0,
    locked: [],
  };
}

export function buildModel(sample: Sample, s: AppState): Model {
  const ourPools = teamPools(sample, s.ourTeam);
  const oppPools = teamPools(sample, s.oppTeam);
  const last = s.format === 'BO3' ? 3 : 5;
  const start = Math.min(Math.max(0, s.played), last - 1) + 1;
  const lockedSet = new Set(s.locked);
  const cfg = { format: s.format, firstSelection: 'side' as const, firstSelectionTeamId: s.ourTeam, patch: 'n/a' };
  const ctx: SolveContext = {
    ourPools,
    oppPools,
    cfg,
    weights: { worstCase: 1, earlyGame: 0.5, denyOpponent: 1, poolRisk: 1 },
    opponentDNA: { firstPickRate: {}, blindRate: {}, flexRate: 0, banRotation: [], poolHHI: 0 },
    constraints: { mustPick: s.mustPick, mustSave: s.mustSave },
    lockedAt: () => lockedSet,
    value: makeValueModel(scoreTableFromChampions(sample.champions)),
    startGame: start,
  };

  const plain: SolveContext = { ...ctx, constraints: {} };
  const ledger: LedgerRow[] = ourPools
    .flatMap((p) =>
      p.entries.map((e) => ({
        championId: e.championId,
        playerName: p.name,
        role: p.role,
        cost: burnCost(e.championId, start, plain),
      })),
    )
    .filter((r) => Number.isFinite(r.cost) && !lockedSet.has(r.championId));

  return {
    ctx,
    plans: solve(ctx),
    ourPools,
    oppPools,
    ourCliff: cliff(ourPools, cfg, start, lockedSet),
    oppCliff: cliff(oppPools, cfg, start, lockedSet),
    ledger,
    oppTeam: sample.teams.find((t) => t.id === s.oppTeam),
    startGame: start,
  };
}
