import type { GamePlan, Reason, SeriesPlan, SolveContext, Weights } from '@fse/contracts';
import { gamesIn } from './cliff';
import {
  NO_PICK,
  entryValue,
  rollout,
  sumDiff,
  type ForcedPick,
  type GameResult,
  type Rollout,
  type RolloutResult,
} from './rollout';

const K_CANDIDATES = 4;
const KINDS: SeriesPlan['kind'][] = ['safe', 'tempo', 'sacrifice'];

function baseRollout(ctx: SolveContext): Rollout {
  const start = ctx.startGame ?? 1;
  return {
    startGame: start,
    lockedBefore: ctx.lockedAt(start),
    forced: [],
    forbidden: (ctx.constraints.mustSave ?? []).map((c) => ({ championId: c, atGame: start })),
  };
}

/** The player of ours who would get the most value out of a champion (null if nobody has it). */
function bestOwner(ctx: SolveContext, championId: string): string | null {
  let best: { id: string; v: number } | null = null;
  for (const p of ctx.ourPools) {
    const e = p.entries.find((x) => x.championId === championId);
    if (!e) continue;
    const v = entryValue(ctx, p, e, 'blue');
    if (!best || v > best.v) best = { id: p.playerId, v };
  }
  return best ? best.id : null;
}

/**
 * Cost of spending a champion now: the whole rest of the series with the champion spent at
 * `spendAtGame`, minus the same series with it held back that game. Both paths start from the
 * same locked set and lock sequentially (opponent picks lock champions for us too).
 * Positive = spending now is better; negative = costly; -Infinity = we cannot play it.
 */
export function burnCost(championId: string, spendAtGame: number, ctx: SolveContext): number {
  const owner = bestOwner(ctx, championId);
  if (!owner) return -Infinity;
  const base: Rollout = { startGame: spendAtGame, lockedBefore: ctx.lockedAt(spendAtGame) };
  const spend = rollout(ctx, { ...base, forced: [{ championId, atGame: spendAtGame, playerId: owner }] });
  if (!spend.feasible) return -Infinity;
  const save = rollout(ctx, { ...base, forbidden: [{ championId, atGame: spendAtGame }] });
  return sumDiff(spend.games) - sumDiff(save.games);
}

function gameWeight(g: number, last: number, w: Weights): number {
  return 1 + w.earlyGame * ((last - g) / Math.max(1, last - 1));
}

/** One engine, three objectives over the same rollouts. */
function objective(kind: SeriesPlan['kind'], games: GameResult[], last: number, w: Weights): number {
  if (games.length === 0) return 0;
  if (kind === 'safe') {
    return Math.min(...games.map((g) => g.diff)) + 0.001 * sumDiff(games);
  }
  if (kind === 'tempo') {
    return games.reduce((s, g) => s + gameWeight(g.game, last, w) * g.diff, 0);
  }
  return games.reduce((s, g) => s + g.oursValue - (1 + w.denyOpponent) * g.theirsValue, 0);
}

function lockedBeforeGame(base: Rollout, res: RolloutResult, g: number): Set<string> {
  const locked = new Set(base.lockedBefore);
  for (const gr of res.games) {
    if (gr.game >= g) break;
    for (const c of Object.values(gr.ours)) if (c !== NO_PICK) locked.add(c);
    for (const c of Object.values(gr.theirs)) if (c !== NO_PICK) locked.add(c);
  }
  return locked;
}

function buildPlan(ctx: SolveContext, kind: SeriesPlan['kind']): SeriesPlan | null {
  const base = baseRollout(ctx);
  const start = base.startGame;
  const last = gamesIn(ctx.cfg.format);
  const forced: ForcedPick[] = [];
  const margins: Reason[] = [];
  const alts = new Map<string, string[]>();

  const score = (picks: ForcedPick[]): number => {
    const res = rollout(ctx, { ...base, forced: picks });
    return res.feasible ? objective(kind, res.games, last, ctx.weights) : -Infinity;
  };

  for (const c of ctx.constraints.mustPick ?? []) {
    const owner = bestOwner(ctx, c);
    if (owner && !forced.some((f) => f.playerId === owner && f.atGame === start)) {
      forced.push({ championId: c, atGame: start, playerId: owner });
    }
  }

  for (let g = start; g <= last; g++) {
    // Locks at game g depend only on earlier games, which are already decided.
    const locked = lockedBeforeGame(base, rollout(ctx, { ...base, forced }), g);
    const forb = new Set((base.forbidden ?? []).filter((f) => f.atGame === g).map((f) => f.championId));

    const decided = new Set(forced.filter((f) => f.atGame === g).map((f) => f.playerId));
    const order = ctx.ourPools
      .filter((p) => !decided.has(p.playerId))
      .map((p) => ({
        p,
        cands: p.entries
          .filter((e) => !locked.has(e.championId) && !forb.has(e.championId))
          .map((e) => ({ c: e.championId, v: entryValue(ctx, p, e, 'blue') }))
          .sort((a, b) => b.v - a.v)
          .slice(0, K_CANDIDATES),
      }))
      .sort((a, b) => (b.cands[0]?.v ?? -Infinity) - (a.cands[0]?.v ?? -Infinity));

    for (const { p, cands } of order) {
      if (cands.length === 0) continue; // pool exhausted: the rollout will show NO_PICK
      const scored = cands
        .map((x) => ({ c: x.c, obj: score([...forced, { championId: x.c, atGame: g, playerId: p.playerId }]) }))
        .filter((x) => Number.isFinite(x.obj))
        .sort((a, b) => b.obj - a.obj);
      const top = scored[0];
      if (!top) continue;
      forced.push({ championId: top.c, atGame: g, playerId: p.playerId });
      alts.set(`${g}|${p.playerId}`, scored.slice(1).map((x) => x.c));
      const runnerUp = scored[1];
      if (runnerUp) {
        margins.push({ code: 'ownPoolDelta', playerId: p.playerId, championId: top.c, delta: top.obj - runnerUp.obj });
      }
    }
  }

  const final = rollout(ctx, { ...base, forced });
  if (!final.feasible) return null;

  const games: GamePlan[] = final.games.map((gr) => {
    const later = new Set<string>();
    for (const g2 of final.games) {
      if (g2.game <= gr.game) continue;
      for (const c of Object.values(g2.ours)) if (c !== NO_PICK) later.add(c);
    }
    return {
      game: gr.game,
      bans: [], // v0: bans are not modeled
      targets: ctx.ourPools.map((p) => ({
        role: p.role,
        championId: gr.ours[p.playerId] ?? NO_PICK,
        altIds: alts.get(`${gr.game}|${p.playerId}`) ?? [],
      })),
      saveList: [...later].slice(0, 5),
      value: gr.diff,
      worstCase: gr.diff, // v0: the opponent already plays its best response, so no separate worst case
    };
  });

  return {
    kind,
    games,
    seriesValue: sumDiff(final.games),
    robustness: Math.min(...final.games.map((g) => g.diff)),
    reasons: margins.sort((a, b) => b.delta - a.delta).slice(0, 3),
  };
}

export function solve(ctx: SolveContext): SeriesPlan[] {
  const plans: SeriesPlan[] = [];
  for (const kind of KINDS) {
    const plan = buildPlan(ctx, kind);
    if (plan) plans.push(plan);
  }
  return plans;
}
