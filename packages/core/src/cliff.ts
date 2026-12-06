import type { CliffPoint, PlayerPool, SeriesConfig } from '@fse/contracts';

export function gamesIn(format: SeriesConfig['format']): number {
  return format === 'BO1' ? 1 : format === 'BO3' ? 3 : 5;
}

/**
 * Pool Cliff (upper bound): each game a player burns one champion from their own stage-ready pool,
 * so ready(g) = stage-ready champions not yet locked - (g - startGame). Opponent picks that lock
 * champions make the real number lower, which is what the solver accounts for.
 */
export function cliff(
  pools: PlayerPool[],
  cfg: SeriesConfig,
  startGame = 1,
  locked: ReadonlySet<string> = new Set(),
): CliffPoint[] {
  const n = gamesIn(cfg.format);
  const out: CliffPoint[] = [];
  for (const p of pools) {
    const stage = p.entries.filter((e) => e.tier === 'stage' && !locked.has(e.championId)).length;
    for (let g = startGame; g <= n; g++) {
      const stageReady = Math.max(0, stage - (g - startGame));
      out.push({ game: g, playerId: p.playerId, stageReady, atRisk: stageReady <= 1 });
    }
  }
  return out;
}
