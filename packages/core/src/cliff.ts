import type { CliffPoint, PlayerPool, SeriesConfig } from '@fse/contracts';

export function gamesIn(format: SeriesConfig['format']): number {
  return format === 'BO1' ? 1 : format === 'BO3' ? 3 : 5;
}

/**
 * Pool Cliff (upper bound): each game a player burns one champion from their own stage-ready pool,
 * so ready(g) = stage-ready champions - (g - 1). Opponent picks that lock champions make the real
 * number lower, which is what the solver accounts for.
 */
export function cliff(pools: PlayerPool[], cfg: SeriesConfig): CliffPoint[] {
  const n = gamesIn(cfg.format);
  const out: CliffPoint[] = [];
  for (const p of pools) {
    const stage = p.entries.filter((e) => e.tier === 'stage').length;
    for (let g = 1; g <= n; g++) {
      const stageReady = Math.max(0, stage - (g - 1));
      out.push({ game: g, playerId: p.playerId, stageReady, atRisk: stageReady <= 1 });
    }
  }
  return out;
}
