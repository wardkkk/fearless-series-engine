import type { PlayerPool, PoolEntry, Role, Tier } from '@fse/contracts';
import type { ScoreTable } from './value';

/** Same shapes as the local export (research/etl/export.py) and fixtures/sample.json. */
export interface JsonPoolEntry {
  c: string;
  role: Role;
  tier: Tier;
  games: number;
  wins: number;
  lastSeen: string;
}
export interface JsonPlayer {
  id: string;
  name: string | null;
  team: string | null;
  role: Role | null;
  pool: JsonPoolEntry[];
}
export interface JsonChampion {
  id: string;
  name: string;
  roles: Role[];
  score: Partial<Record<Role, { games: number; wr: number }>>;
}
export interface JsonTeam {
  id: string;
  name: string | null;
  games?: number;
  dna?: { banRotation?: { c: string; rate: number }[]; poolHHI?: number | null };
}
export interface Sample {
  meta: Record<string, unknown>;
  champions: JsonChampion[];
  players: JsonPlayer[];
  teams: JsonTeam[];
}

export const SHRINK_K = 10;

/** Win rate shrunk toward 50% (small samples count for less), centered on 0. */
export function entryScore(games: number, wins: number): number {
  return (wins + SHRINK_K * 0.5) / (games + SHRINK_K) - 0.5;
}

export function poolFromJson(p: JsonPlayer): PlayerPool | null {
  if (!p.role) return null;
  const role = p.role;
  const entries: PoolEntry[] = p.pool
    .filter((e) => e.role === role)
    .map((e) => ({
      championId: e.c,
      games: e.games,
      wins: e.wins,
      lastSeen: e.lastSeen,
      tier: e.tier,
      score: entryScore(e.games, e.wins),
    }));
  return { playerId: p.id, name: p.name ?? p.id, teamId: p.team ?? '', role, entries };
}

export function scoreTableFromChampions(champions: JsonChampion[]): ScoreTable {
  const table: ScoreTable = {};
  for (const c of champions) {
    const row: Partial<Record<Role, number>> = {};
    for (const [role, s] of Object.entries(c.score) as [Role, { games: number; wr: number }][]) {
      row[role] = s.wr - 0.5;
    }
    table[c.id] = row;
  }
  return table;
}

/** One player per role: the one with the most games on that team. */
export function teamPools(sample: Sample, teamId: string): PlayerPool[] {
  const best = new Map<Role, { pool: PlayerPool; games: number }>();
  for (const p of sample.players) {
    if (p.team !== teamId) continue;
    const pool = poolFromJson(p);
    if (!pool) continue;
    const games = pool.entries.reduce((s, e) => s + e.games, 0);
    const cur = best.get(pool.role);
    if (!cur || games > cur.games) best.set(pool.role, { pool, games });
  }
  return [...best.values()].map((b) => b.pool);
}
