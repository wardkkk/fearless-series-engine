import type { Role, ValueModel } from '@fse/contracts';

/** champion -> role -> centered score (win rate minus 0.5, already shrunk toward 0). */
export type ScoreTable = Record<string, Partial<Record<Role, number>>>;

/**
 * v0 value model: a champion's value in a role is its centered, shrunk win rate.
 * Side and synergies are not modeled yet (the interface leaves room for them).
 */
export function makeValueModel(table: ScoreTable): ValueModel {
  return {
    lineupValue(lineup) {
      return lineup.reduce((sum, l) => sum + (table[l.championId]?.[l.role] ?? 0), 0);
    },
  };
}
