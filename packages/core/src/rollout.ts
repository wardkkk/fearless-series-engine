import type { PlayerPool, PoolEntry, Side, SolveContext } from '@fse/contracts';
import { gamesIn } from './cliff';

/** Placeholder for "this player has no champion left": the pool cliff made visible. */
export const NO_PICK = '__none__';
export const NO_PICK_PENALTY = -0.2;

export interface ForcedPick {
  championId: string;
  atGame: number;
  playerId: string;
}
export interface ForbiddenPick {
  championId: string;
  atGame: number;
}
export interface Rollout {
  startGame: number;
  lockedBefore: ReadonlySet<string>;
  forced?: ForcedPick[];
  forbidden?: ForbiddenPick[];
}
export interface GameResult {
  game: number;
  ours: Record<string, string>; // playerId -> championId (or NO_PICK)
  theirs: Record<string, string>;
  oursValue: number;
  theirsValue: number;
  diff: number;
}
export interface RolloutResult {
  feasible: boolean;
  games: GameResult[];
}

export function entryValue(ctx: SolveContext, pool: PlayerPool, e: PoolEntry, side: Side): number {
  return ctx.value.lineupValue([{ championId: e.championId, role: pool.role }], side) + e.score;
}

interface LineupResult {
  feasible: boolean;
  picks: Record<string, string>;
  value: number;
}

/**
 * Greedy lineup for one team in one game. `taken` = champions that cannot be picked
 * (locked from earlier games, or already picked by the other team this game).
 */
export function pickLineup(
  ctx: SolveContext,
  pools: PlayerPool[],
  taken: ReadonlySet<string>,
  forced: { championId: string; playerId: string }[],
  forbidden: ReadonlySet<string>,
  side: Side,
): LineupResult {
  const picks: Record<string, string> = {};
  const used = new Set<string>();
  const assigned = new Set<string>();
  let value = 0;

  for (const f of forced) {
    const pool = pools.find((p) => p.playerId === f.playerId);
    const entry = pool?.entries.find((e) => e.championId === f.championId);
    if (!pool || !entry || taken.has(f.championId) || used.has(f.championId) || assigned.has(f.playerId)) {
      return { feasible: false, picks, value };
    }
    picks[f.playerId] = f.championId;
    used.add(f.championId);
    assigned.add(f.playerId);
    value += entryValue(ctx, pool, entry, side);
  }

  const rest = pools
    .filter((p) => !assigned.has(p.playerId))
    .map((p) => ({
      p,
      list: p.entries
        .filter((e) => !taken.has(e.championId) && !forbidden.has(e.championId))
        .map((e) => ({ c: e.championId, v: entryValue(ctx, p, e, side) }))
        .sort((a, b) => b.v - a.v),
    }));
  // Players whose best option is worth the most choose first.
  rest.sort((a, b) => (b.list[0]?.v ?? -Infinity) - (a.list[0]?.v ?? -Infinity));

  for (const { p, list } of rest) {
    const pick = list.find((x) => !used.has(x.c));
    if (pick) {
      picks[p.playerId] = pick.c;
      used.add(pick.c);
      value += pick.v;
    } else {
      picks[p.playerId] = NO_PICK;
      value += NO_PICK_PENALTY;
    }
  }
  return { feasible: true, picks, value };
}

/**
 * Plays the rest of the series with a deterministic policy, locking champions game by game
 * (picks of BOTH teams lock; bans never do). We choose first, then the opponent takes the best
 * of what is left. Simplification: bans and real pick order are not modeled in v0.
 */
export function rollout(ctx: SolveContext, r: Rollout): RolloutResult {
  const last = gamesIn(ctx.cfg.format);
  const locked = new Set(r.lockedBefore);
  const games: GameResult[] = [];

  for (let g = r.startGame; g <= last; g++) {
    const forced = (r.forced ?? []).filter((f) => f.atGame === g);
    const forb = new Set((r.forbidden ?? []).filter((f) => f.atGame === g).map((f) => f.championId));

    const ours = pickLineup(ctx, ctx.ourPools, locked, forced, forb, 'blue');
    if (!ours.feasible) return { feasible: false, games };

    const takenByThem = new Set(locked);
    for (const c of Object.values(ours.picks)) if (c !== NO_PICK) takenByThem.add(c);
    const theirs = pickLineup(ctx, ctx.oppPools, takenByThem, [], new Set(), 'red');

    for (const c of Object.values(ours.picks)) if (c !== NO_PICK) locked.add(c);
    for (const c of Object.values(theirs.picks)) if (c !== NO_PICK) locked.add(c);

    games.push({
      game: g,
      ours: ours.picks,
      theirs: theirs.picks,
      oursValue: ours.value,
      theirsValue: theirs.value,
      diff: ours.value - theirs.value,
    });
  }
  return { feasible: true, games };
}

export function sumDiff(games: GameResult[]): number {
  return games.reduce((s, g) => s + g.diff, 0);
}
