import type { Sample } from '@fse/core';
import sampleJson from '../../../fixtures/sample.json';

export interface Rate {
  k: number;
  n: number;
  rate: number;
  lo: number;
  hi: number;
}
/** Output of research/etl/backtest.py (aggregates only, computed locally). */
export interface Backtest {
  gamesConsidered: number;
  gamesWithDepthGap: number;
  medianDepthGap: number | null;
  deeperPoolWins: Rate | null;
  strengthMatched: Rate | null;
  betterRecordBaseline: Rate | null;
  games2to3: Rate | null;
  games4to5: Rate | null;
}
export interface LocalData {
  sample: Sample;
  backtest: Backtest | null;
}

/** Synthetic sample that ships with the repo (no GRID data). */
export function loadSample(): Sample {
  return sampleJson as unknown as Sample;
}

/** Locally exported GRID artifacts, served only by the dev server at /local (see vite.config.ts). */
export async function loadLocal(): Promise<LocalData | null> {
  const get = async (n: string) => {
    const r = await fetch(`/local/${n}.json`);
    if (!r.ok) throw new Error(n);
    return r.json();
  };
  try {
    const [champions, players, teams, meta] = await Promise.all(['champions', 'players', 'teams', 'meta'].map(get));
    let backtest: Backtest | null = null;
    try {
      backtest = (await get('backtest')) as Backtest;
    } catch {
      backtest = null;
    }
    return { sample: { meta, champions, players, teams } as Sample, backtest };
  } catch {
    return null;
  }
}

/** Replace player names with a neutral label, for demos that must not show individuals. */
export function anonymizePlayers(sample: Sample): Sample {
  return { ...sample, players: sample.players.map((p) => ({ ...p, name: 'Player' })) };
}
