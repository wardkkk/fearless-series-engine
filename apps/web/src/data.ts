import type { Sample } from '@fse/core';
import sampleJson from '../../../fixtures/sample.json';

/** Synthetic sample that ships with the repo (no GRID data). */
export function loadSample(): Sample {
  return sampleJson as unknown as Sample;
}

/** Locally exported GRID artifacts, served only by the dev server at /local (see vite.config.ts). */
export async function loadLocal(): Promise<Sample | null> {
  try {
    const get = async (n: string) => {
      const r = await fetch(`/local/${n}.json`);
      if (!r.ok) throw new Error(n);
      return r.json();
    };
    const [champions, players, teams, meta] = await Promise.all(['champions', 'players', 'teams', 'meta'].map(get));
    return { meta, champions, players, teams } as Sample;
  } catch {
    return null;
  }
}
